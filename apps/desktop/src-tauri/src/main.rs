#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use reqwest::{Client, Url, header};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use std::time::Duration;
use sysinfo::{Disks, System};
use tauri::Manager;

const ORIGIN: &str = "https://doto.cloud09.id.vn";
const COOKIE: &str = "dotoapp_session";
const MAX_BYTES: usize = 4 * 1024 * 1024;

#[derive(Serialize)]
struct Reply {
    status: u16,
    body: Value,
}

fn allowed(path: &str, write: bool) -> bool {
    if matches!(path, "/hosts/master/media" | "/hosts/backup/media")
        || !write && path == "/infrastructure/postgres-backup" {
        return true;
    }
    if path == "/infrastructure/postgres" {
        return true;
    }
    if !write && matches!(path, "/hosts/master/hardware" | "/hosts/backup/hardware") {
        return true;
    }
    if matches!(path, "/hosts/master/wireless" | "/hosts/backup/wireless") {
        return true;
    }
    if write && matches!(path, "/usb-screens/master/trial" | "/usb-screens/backup/trial" | "/usb-screens/master/render" | "/usb-screens/backup/render") {
        return true;
    }
    if write && matches!(path, "/usb-screens/master/device" | "/usb-screens/backup/device") {
        return true;
    }
    if matches!(path, "/usb-screens/master" | "/usb-screens/backup" | "/usb-screens/master/assets" | "/usb-screens/backup/assets") {
        return true;
    }
    if !write {
        return matches!(
            path,
            "/health/ready"
                | "/auth/me"
                | "/dashboard"
                | "/stock"
                | "/mappings"
                | "/orders"
                | "/orders/freshness"
                | "/jobs"
                | "/proposals"
                | "/providers"
                | "/audit"
                | "/stock/transfers"
                | "/capabilities"
                | "/pilots"
                | "/shop-browser"
                | "/marketplace/products"
                | "/marketplace/product-detail"
                | "/marketplace/draft-shops"
                | "/marketplace/vouchers"
                | "/marketplace/product-drafts"
                | "/marketplace/product-draft"
                | "/marketplace/tiktok-product-update"
                | "/marketplace/orders"
                | "/marketplace/order-coverage"
                | "/marketplace/order-fulfillment"
                | "/order-notices"
        );
    }
    if matches!(
        path,
        "/auth/login"
            | "/auth/logout"
            | "/stock"
            | "/stock/count"
            | "/stock/allocate"
            | "/mappings"
            | "/orders/preview"
            | "/orders/import"
            | "/orders/return"
            | "/proposals/campaign"
            | "/proposals/profit"
            | "/proposals/ads"
            | "/proposals/seo"
            | "/proposals/content"
            | "/providers"
            | "/stock/transfers"
            | "/pilots"
            | "/pilots/preview"
            | "/shop-browser"
            | "/shop-browser/action"
            | "/marketplace/product-groups"
            | "/marketplace/product-drafts"
            | "/marketplace/product-drafts/edit"
            | "/marketplace/product-drafts/archive"
            | "/marketplace/tiktok-product-update/preview"
            | "/marketplace/tiktok-product-update/confirm"
            | "/marketplace/tiktok-product-update/recheck"
            | "/marketplace/tiktok-product-update/close"
            | "/marketplace/competitor"
            | "/marketplace/competitor/remove"
            | "/marketplace/order-fulfillment/refresh"
            | "/marketplace/order-fulfillment/notes"
            | "/order-notices"
    ) {
        return true;
    }
    let parts: Vec<_> = path.split('/').collect();
    matches!(
        parts.as_slice(),
        ["", "proposals", _, "review" | "finish"]
            | ["", "jobs", _, "resolve"]
            | ["", "stock", "transfers", _]
    )
}

#[cfg(test)]
mod tests {
    use super::allowed;

    #[test]
    fn permits_only_the_existing_csv_pilot_routes() {
        assert!(allowed("/capabilities", false));
        assert!(allowed("/pilots", false));
        assert!(allowed("/pilots", true));
        assert!(allowed("/pilots/preview", true));
        assert!(!allowed("/capabilities", true));
        assert!(!allowed("/pilots/preview", false));
        assert!(!allowed("/pilots/sessions", true));
    }

    #[test]
    fn permits_only_the_shop_browser_json_routes() {
        assert!(allowed("/shop-browser", false));
        assert!(allowed("/shop-browser", true));
        assert!(allowed("/shop-browser/action", true));
        assert!(!allowed("/shop-browser/action", false));
        assert!(!allowed("/shop-browser/debug", true));
    }
}

fn valid_token(token: &str) -> bool {
    token.len() == 43
        && token
            .bytes()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, b'-' | b'_'))
}

#[tauri::command]
async fn api_request(
    client: tauri::State<'_, Client>,
    path: String,
    payload: Option<Value>,
) -> Result<Reply, String> {
    let rejected = || "Yêu cầu không được phép.".to_string();
    if path.len() > 1024 || !path.starts_with('/') || path.contains('#') {
        return Err(rejected());
    }
    let url = Url::parse(&format!("{ORIGIN}/api{path}")).map_err(|_| rejected())?;
    let relative = url.path().strip_prefix("/api").ok_or_else(rejected)?;
    if !allowed(relative, payload.is_some()) {
        return Err(rejected());
    }

    let store = keyring::Entry::new("vn.id.cloud09.dotoapp", "session")
        .map_err(|_| "Không mở được kho mật khẩu của hệ điều hành.".to_string())?;
    let mut request = match payload {
        Some(body) => {
            let request = client
                .post(url.clone())
                .header(header::ORIGIN, ORIGIN)
                .json(&body);
            if relative == "/shop-browser/action"
                && body.get("action").and_then(Value::as_str) == Some("save")
            {
                request.timeout(Duration::from_secs(40))
            } else {
                request
            }
        }
        None => client.get(url.clone()),
    };
    if relative != "/auth/login" {
        match store.get_password() {
            Ok(token) if valid_token(&token) => {
                request = if matches!(relative, "/usb-screens/master/device" | "/usb-screens/backup/device") {
                    request.bearer_auth(token)
                } else {
                    request.header(header::COOKIE, format!("{COOKIE}={token}"))
                }
            }
            Ok(_) | Err(keyring::Error::NoEntry) => {}
            Err(_) => return Err("Không đọc được phiên trong kho mật khẩu.".into()),
        }
    }

    let mut response = request
        .send()
        .await
        .map_err(|_| "Không kết nối được DotoApp.".to_string())?;
    let status = response.status();
    if relative == "/auth/login" && status.is_success() {
        let prefix = format!("{COOKIE}=");
        let token = response
            .headers()
            .get_all(header::SET_COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .filter_map(|value| value.split(';').next()?.strip_prefix(&prefix))
            .find(|value| valid_token(value))
            .ok_or("Máy chủ chưa tạo phiên DotoApp.")?;
        store
            .set_password(token)
            .map_err(|_| "Không lưu được phiên trong kho mật khẩu.".to_string())?;
    } else if (relative == "/auth/logout" && status.is_success()) || status.as_u16() == 401 {
        match store.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => {}
            Err(_) => return Err("Không xóa được phiên trong kho mật khẩu.".into()),
        }
    }

    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Phản hồi bị gián đoạn.".to_string())?
    {
        if bytes.len() + chunk.len() > MAX_BYTES {
            return Err("Phản hồi vượt giới hạn.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    Ok(Reply {
        status: status.as_u16(),
        body,
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DeviceReading {
    cores: usize,
    width: Option<u32>,
    height: Option<u32>,
    cpu: Option<f32>,
    ram: Option<f64>,
    ram_total: Option<f64>,
    disk: Option<f64>,
    cpu_loads: Vec<f32>,
    cpu_name: Option<String>,
    disk_free: Option<f64>,
}

#[tauri::command(async)]
fn device_reading(
    window: tauri::WebviewWindow,
    metrics: tauri::State<'_, Mutex<Option<System>>>,
) -> Result<DeviceReading, String> {
    let mut sample = metrics.lock().map_err(|_| "Không đọc được thông số thiết bị.")?;
    let system = sample.get_or_insert_with(|| {
        let mut initial = System::new();
        initial.refresh_cpu_usage();
        std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
        initial
    });
    system.refresh_cpu_usage();
    system.refresh_memory();
    let monitor = window.current_monitor().ok().flatten();
    let mount_info = Disks::new_with_refreshed_list();
    let disk = std::env::current_exe().ok().and_then(|path| {
        mount_info.iter()
            .filter(|disk| path.starts_with(disk.mount_point()) && disk.total_space() > 0)
            .max_by_key(|disk| disk.mount_point().components().count())
    });
    let total = system.total_memory() as f64;
    let cores = system.cpus().len();
    Ok(DeviceReading {
        cores,
        width: monitor.as_ref().map(|screen| screen.size().width),
        height: monitor.as_ref().map(|screen| screen.size().height),
        cpu: (cores > 0).then(|| system.global_cpu_usage().clamp(0.0, 100.0)),
        ram: (total > 0.0).then(|| (100.0 * system.used_memory() as f64 / total).clamp(0.0, 100.0)),
        ram_total: (total > 0.0).then(|| total / 1_073_741_824.0),
        disk: disk.map(|disk| (100.0 * (1.0 - disk.available_space() as f64 / disk.total_space() as f64)).clamp(0.0, 100.0)),
        cpu_loads: system.cpus().iter().take(256).map(|cpu| cpu.cpu_usage().clamp(0.0, 100.0)).collect(),
        cpu_name: system.cpus().first().map(|cpu| cpu.brand().chars()
            .filter(|character| !character.is_control()).take(80).collect::<String>()),
        disk_free: disk.map(|disk| disk.available_space() as f64 / 1_073_741_824.0),
    })
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let client = Client::builder()
                .https_only(true)
                .redirect(reqwest::redirect::Policy::none())
                .timeout(Duration::from_secs(20))
                .build()?;
            app.manage(client);
            Ok(())
        })
        .manage(Mutex::<Option<System>>::new(None))
        .invoke_handler(tauri::generate_handler![api_request, device_reading])
        .run(tauri::generate_context!())
        .expect("start DotoApp");
}
