use serde::Serialize;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

#[derive(Serialize)]
pub struct DesktopRuntimeInfo {
    pub os: &'static str,
    pub arch: &'static str,
    pub is_macos_universal_ready: bool,
    pub automation_worker_url: &'static str,
}

#[tauri::command]
fn get_desktop_runtime_info() -> DesktopRuntimeInfo {
    DesktopRuntimeInfo {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        is_macos_universal_ready: true,
        automation_worker_url: "http://127.0.0.1:3001",
    }
}

/// Token ngẫu nhiên sinh mỗi lần mở app: worker coi request mang token này là của Owner trên máy host.
/// Website lạ trong trình duyệt không đọc được token (chỉ webview của app gọi được lệnh này).
struct LocalToken(String);

fn new_local_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("không lấy được số ngẫu nhiên từ hệ điều hành");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[tauri::command]
fn get_local_token(state: tauri::State<LocalToken>) -> String {
    // Bản debug dùng worker do `npm run dev:all` chạy (không biết token) → giao diện dùng đăng nhập thường.
    if cfg!(debug_assertions) {
        String::new()
    } else {
        state.0.clone()
    }
}

/// Người dùng bật "giữ host chạy khi đóng cửa sổ" (worker ghi file này trong app-data).
fn keep_running_on_close(app: &AppHandle) -> bool {
    let Ok(dir) = app.path().app_data_dir() else {
        return false;
    };
    std::fs::read_to_string(dir.join("host-settings.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|v| v.get("keepRunningOnClose").and_then(|b| b.as_bool()))
        .unwrap_or(false)
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Dừng worker êm: SIGTERM để worker hủy cây tiến trình của các task, sau 3 giây mới kill.
fn stop_worker(child: &mut Child) {
    #[cfg(unix)]
    {
        let _ = Command::new("kill")
            .args(["-TERM", &child.id().to_string()])
            .status();
        for _ in 0..30 {
            if let Ok(Some(_)) = child.try_wait() {
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// Tiến trình Automation Worker (Node + server.mjs) do app khởi động. Được tắt khi thoát app.
struct WorkerProcess(Mutex<Option<Child>>);

/// Tìm thư mục worker trong resource của app. Tauri có thể giữ cấu trúc thư mục hoặc không,
/// nên thử cả hai vị trí.
fn find_worker_dir(app: &AppHandle) -> Option<PathBuf> {
    let resources = app.path().resource_dir().ok()?;
    [
        resources.join("worker"),
        resources.join("resources").join("worker"),
    ]
    .into_iter()
    .find(|dir| dir.join("server.mjs").is_file())
}

#[cfg(unix)]
fn ensure_executable(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = std::fs::metadata(path) {
        let mut perms = meta.permissions();
        if perms.mode() & 0o111 == 0 {
            perms.set_mode(0o755);
            let _ = std::fs::set_permissions(path, perms);
        }
    }
}

#[cfg(not(unix))]
fn ensure_executable(_path: &Path) {}

/// Khởi động worker với Node runtime đóng gói sẵn. Dữ liệu (profile trình duyệt, state) nằm trong
/// thư mục app-data của hệ điều hành, không nằm trong thư mục cài đặt. Log ghi vào worker.log.
fn spawn_worker(app: &AppHandle, token: &str) -> Option<Child> {
    let worker_dir = find_worker_dir(app)?;
    let node_name = if cfg!(windows) { "node.exe" } else { "node" };
    let node = worker_dir.join("bin").join(node_name);
    if !node.is_file() {
        return None;
    }
    ensure_executable(&node);

    let data_dir = app.path().app_data_dir().ok()?;
    std::fs::create_dir_all(&data_dir).ok()?;
    let log = File::create(data_dir.join("worker.log")).ok()?;
    let log_err = log.try_clone().ok()?;

    let mut command = Command::new(node);
    command
        .arg("server.mjs")
        .current_dir(&worker_dir)
        .env("DOTO_DATA_DIR", &data_dir)
        .env("DOTO_API_PORT", "3001")
        .env("DOTO_LOCAL_TOKEN", token)
        .env("DOTO_WEB_DIST", worker_dir.join("dist"))
        // Slicer sidecar BambuStudio (nếu bản cài có) nằm cạnh thư mục worker: <resources>/bambu-slicer/
        .env(
            "DOTO_SLICER_RESOURCE_DIR",
            worker_dir.parent().unwrap_or(&worker_dir),
        )
        .stdin(Stdio::null())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(log_err));

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }

    command.spawn().ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_desktop_runtime_info,
            get_local_token
        ])
        .setup(|app| {
            let token = new_local_token();
            // Khi `tauri dev`, worker đã được `npm run dev:all` chạy nên không khởi động thêm.
            let child = if cfg!(debug_assertions) {
                None
            } else {
                spawn_worker(app.handle(), &token)
            };
            app.manage(LocalToken(token));
            app.manage(WorkerProcess(Mutex::new(child)));

            let open = MenuItem::with_id(app, "open", "Mở DoToApp", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Thoát và dừng host", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            let mut tray = TrayIconBuilder::new()
                .tooltip("DoToApp")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if keep_running_on_close(window.app_handle()) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building DoTo OmniGrowth Tauri application")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                if let Some(state) = app_handle.try_state::<WorkerProcess>() {
                    if let Ok(mut guard) = state.0.lock() {
                        if let Some(child) = guard.as_mut() {
                            stop_worker(child);
                        }
                    }
                }
            }
        });
}
