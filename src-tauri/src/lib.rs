use serde::Serialize;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, RunEvent};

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
fn spawn_worker(app: &AppHandle) -> Option<Child> {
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
        .invoke_handler(tauri::generate_handler![get_desktop_runtime_info])
        .setup(|app| {
            // Khi `tauri dev`, worker đã được `npm run dev:all` chạy nên không khởi động thêm.
            let child = if cfg!(debug_assertions) {
                None
            } else {
                spawn_worker(app.handle())
            };
            app.manage(WorkerProcess(Mutex::new(child)));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building DoTo OmniGrowth Tauri application")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                if let Some(state) = app_handle.try_state::<WorkerProcess>() {
                    if let Ok(mut guard) = state.0.lock() {
                        if let Some(child) = guard.as_mut() {
                            let _ = child.kill();
                            let _ = child.wait();
                        }
                    }
                }
            }
        });
}
