fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["api_request", "device_reading", "studio_choose_directory", "studio_directory", "studio_open_directory", "studio_write_image"])),
    )
    .expect("Tauri build configuration");
}
