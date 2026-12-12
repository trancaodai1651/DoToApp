use std::{
    fs,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, Manager, ipc::{InvokeBody, Request}};
use tauri_plugin_dialog::DialogExt;

fn preference(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(|err| err.to_string())?.join("frame-studio-directory"))
}

fn directory(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    match fs::read_to_string(preference(app)?) {
        Ok(value) => {
            let candidate = PathBuf::from(value);
            Ok(if candidate.is_absolute() { candidate.canonicalize().ok().filter(|path| path.is_dir()) } else { None })
        }
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.to_string()),
    }
}

#[tauri::command]
pub async fn studio_choose_directory(app: AppHandle) -> Result<Option<String>, String> {
    let mut picker = app.dialog().file().set_title("Chọn thư mục xuất ảnh");
    if let Some(last) = directory(&app)? {
        picker = picker.set_directory(last);
    }
    let Some(selected) = picker.blocking_pick_folder() else { return Ok(None) };
    let selected = selected.into_path().map_err(|err| err.to_string())?
        .canonicalize().map_err(|err| err.to_string())?;
    if !selected.is_dir() {
        return Err("Thư mục đã chọn không tồn tại.".into());
    }
    let name = selected.to_str().ok_or("Thư mục cần có đường dẫn Unicode hợp lệ.")?;
    let config = preference(&app)?;
    fs::create_dir_all(config.parent().ok_or("Không tìm thấy thư mục cấu hình.")?).map_err(|err| err.to_string())?;
    fs::write(config, name).map_err(|err| err.to_string())?;
    Ok(Some(name.to_string()))
}

#[tauri::command]
pub fn studio_directory(app: AppHandle) -> Result<Option<String>, String> {
    Ok(directory(&app)?.map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub fn studio_open_directory(app: AppHandle) -> Result<(), String> {
    let selected = directory(&app)?.ok_or("Hãy chọn thư mục lưu ảnh.")?;
    #[cfg(target_os = "windows")]
    let program = "explorer.exe";
    #[cfg(target_os = "macos")]
    let program = "open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let program = "xdg-open";
    Command::new(program).arg(selected).spawn().map(|_| ()).map_err(|err| err.to_string())
}

fn validate_name(name: &str) -> Result<(&str, &str), String> {
    let (stem, ext) = name.rsplit_once('.').ok_or("Tên ảnh thiếu phần mở rộng.")?;
    let device = stem.split('.').next().unwrap_or_default().to_ascii_uppercase();
    if stem.trim_matches([' ', '.']).is_empty() || name.len() > 250
        || name.chars().any(|ch| ch.is_control() || "<>:\"/\\|?*".contains(ch))
        || matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (device.starts_with("COM") || device.starts_with("LPT"))
            && device[3..].chars().count() == 1 && "123456789¹²³".contains(&device[3..])
        || !matches!(ext, "png" | "jpg" | "webp")
    {
        return Err("Tên ảnh không hợp lệ.".into());
    }
    Ok((stem, ext))
}

fn write_image(dir: &Path, name: &str, collision: &str, bytes: &[u8]) -> Result<Option<String>, String> {
    let (stem, ext) = validate_name(name)?;
    let valid_image = match ext {
        "png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "jpg" => bytes.starts_with(b"\xff\xd8\xff"),
        "webp" => bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP"),
        _ => false,
    };
    if !valid_image || bytes.len() > 150 * 1024 * 1024 || !matches!(collision, "replace" | "skip" | "increment") {
        return Err("Dữ liệu ảnh hoặc chính sách trùng tên không hợp lệ.".into());
    }
    let mut temporary = tempfile::NamedTempFile::new_in(dir).map_err(|err| err.to_string())?;
    temporary.write_all(bytes).and_then(|_| temporary.as_file().sync_all()).map_err(|err| err.to_string())?;
    if collision == "replace" {
        temporary.persist(dir.join(name)).map_err(|err| err.to_string())?;
        return Ok(Some(name.to_owned()));
    }
    for index in 1..=10_000 {
        let candidate = if index == 1 { name.to_owned() } else { format!("{stem}_{index}.{ext}") };
        match temporary.persist_noclobber(dir.join(&candidate)) {
            Ok(_) => return Ok(Some(candidate)),
            Err(err) if err.error.kind() == ErrorKind::AlreadyExists => {
                if collision == "skip" { return Ok(None); }
                temporary = err.file;
            }
            Err(err) => return Err(err.to_string()),
        }
    }
    Err("Có quá nhiều tệp trùng tên.".into())
}

#[tauri::command]
pub fn studio_write_image(app: AppHandle, request: Request<'_>) -> Result<Option<String>, String> {
    let name = request.headers().get("x-doto-filename").and_then(|value| value.to_str().ok())
        .ok_or("Thiếu tên ảnh.")?;
    let name = percent_encoding::percent_decode_str(name).decode_utf8().map_err(|err| err.to_string())?;
    let collision = request.headers().get("x-doto-collision").and_then(|value| value.to_str().ok())
        .ok_or("Thiếu lựa chọn xử lý tên trùng.")?;
    let InvokeBody::Raw(bytes) = request.body() else { return Err("Thiếu dữ liệu ảnh.".into()) };
    let dir = directory(&app)?.ok_or("Hãy chọn thư mục lưu ảnh.")?;
    write_image(&dir, &name, collision, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn writes_with_collision_policy_and_rejects_paths() {
        let folder = tempfile::tempdir().unwrap();
        let dir = folder.path();
        let png = b"\x89PNG\r\n\x1a\n\x01";
        let second = b"\x89PNG\r\n\x1a\n\x02";
        assert_eq!(write_image(dir, "mẫu.png", "increment", png).unwrap(), Some("mẫu.png".into()));
        assert_eq!(write_image(dir, "mẫu.png", "skip", png).unwrap(), None);
        assert_eq!(write_image(dir, "mẫu.png", "increment", png).unwrap(), Some("mẫu_2.png".into()));
        assert_eq!(write_image(dir, "mẫu.png", "replace", second).unwrap(), Some("mẫu.png".into()));
        assert_eq!(fs::read(dir.join("mẫu.png")).unwrap(), second);
        assert!(write_image(dir, "../outside.png", "replace", png).is_err());
        assert!(write_image(dir, "COM¹.png", "replace", png).is_err());
        assert!(write_image(dir, "script.png", "replace", b"invalid").is_err());
    }
}
