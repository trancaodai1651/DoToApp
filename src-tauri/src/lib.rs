use serde::Serialize;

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_desktop_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running DoTo OmniGrowth Tauri application");
}
