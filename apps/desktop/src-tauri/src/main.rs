#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use reqwest::{Client, Url, header};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use std::path::PathBuf;
use std::time::{Duration, Instant};
use sysinfo::{Components, Disks, Networks, System};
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
    use super::{allowed, parse_gpu};

    #[test]
    fn reads_one_nvidia_smi_row() {
        let gpu = parse_gpu("NVIDIA GeForce RTX 2070 SUPER, 7, 52, 5735, 8192, 16.95").unwrap();
        assert_eq!(gpu.name.as_deref(), Some("GeForce RTX 2070 SUPER"));
        assert_eq!((gpu.load, gpu.temp, gpu.vram_used, gpu.vram_total), (Some(7.0), Some(52.0), Some(5.6), Some(8.0)));
        assert_eq!(gpu.power, Some(17.0));
        let laptop = parse_gpu("Quadro T500, 3, 41, 100, 4096, [N/A]").unwrap();
        assert_eq!((laptop.load, laptop.power), (Some(3.0), None));
        assert_eq!(parse_gpu("broken"), None);
        assert_eq!(parse_gpu("X, 900, 52, 1, 1, 1").unwrap().load, None);
    }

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
    uptime: u64,
    net_down: Option<f64>,
    net_up: Option<f64>,
    cpu_clock: Option<u64>,
    cpu_temp: Option<f32>,
    gpu_name: Option<String>,
    gpu_load: Option<f64>,
    gpu_temp: Option<f64>,
    gpu_vram_used: Option<f64>,
    gpu_vram_total: Option<f64>,
    gpu_power: Option<f64>,
}

struct Probe {
    system: System,
    networks: Networks,
    components: Components,
    traffic: Option<(Instant, u64, u64)>,
    nvidia: Option<PathBuf>,
}

#[derive(Default, Debug, PartialEq)]
struct Gpu {
    name: Option<String>,
    load: Option<f64>,
    temp: Option<f64>,
    vram_used: Option<f64>,
    vram_total: Option<f64>,
    power: Option<f64>,
}

const GPU_FIELDS: &str =
    "--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw";

fn tidy(text: &str) -> String {
    text.chars().filter(|character| !character.is_control()).take(80).collect()
}

fn round(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

// One CSV row from nvidia-smi. Fields such as "[N/A]" stay empty.
fn parse_gpu(line: &str) -> Option<Gpu> {
    let fields: Vec<&str> = line.split(',').map(str::trim).collect();
    if fields.len() != 6 {
        return None;
    }
    let number = |index: usize, low: f64, high: f64| {
        fields[index]
            .parse::<f64>()
            .ok()
            .filter(|value| value.is_finite() && (low..=high).contains(value))
    };
    let gibibytes = |index| number(index, 0.0, 10_000_000.0).map(|value| round(value / 1024.0));
    Some(Gpu {
        name: Some(tidy(fields[0].trim_start_matches("NVIDIA "))).filter(|name| !name.is_empty()),
        load: number(1, 0.0, 100.0),
        temp: number(2, -50.0, 150.0),
        vram_used: gibibytes(3),
        vram_total: gibibytes(4).filter(|total| *total > 0.0),
        power: number(5, 0.0, 5000.0).map(round),
    })
}

// Only fixed install locations, never a lookup through PATH.
#[cfg(any(windows, target_os = "linux"))]
fn nvidia_tool() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    #[cfg(windows)]
    {
        if let Some(root) = std::env::var_os("SystemRoot") {
            candidates.push(PathBuf::from(root).join("System32").join("nvidia-smi.exe"));
        }
        if let Some(files) = std::env::var_os("ProgramFiles") {
            candidates.push(PathBuf::from(files).join("NVIDIA Corporation").join("NVSMI").join("nvidia-smi.exe"));
        }
    }
    #[cfg(target_os = "linux")]
    candidates.push(PathBuf::from("/usr/bin/nvidia-smi"));
    candidates.into_iter().find(|path| path.is_file())
}

#[cfg(not(any(windows, target_os = "linux")))]
fn nvidia_tool() -> Option<PathBuf> {
    None
}

fn read_gpu(tool: &PathBuf) -> Option<Gpu> {
    let mut command = std::process::Command::new(tool);
    command.args([GPU_FIELDS, "--format=csv,noheader,nounits"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let output = command.output().ok().filter(|output| output.status.success())?;
    parse_gpu(String::from_utf8_lossy(&output.stdout).lines().next()?)
}

fn cpu_temperature(components: &Components) -> Option<f32> {
    let readings: Vec<(String, f32)> = components
        .list()
        .iter()
        .filter_map(|part| Some((part.label().to_lowercase(), part.temperature()?)))
        .filter(|(_, value)| value.is_finite() && (1.0..=125.0).contains(value))
        .collect();
    let pick = |words: &[&str], wanted: bool| {
        readings
            .iter()
            .filter(|(label, _)| words.iter().any(|word| label.contains(word)) == wanted)
            .map(|(_, value)| *value)
            .reduce(f32::max)
    };
    pick(&["cpu", "package", "tctl", "tdie", "core", "soc"], true)
        .or_else(|| pick(&["gpu", "nvme", "ssd", "battery", "wifi", "drive"], false))
        .map(|value| (value * 10.0).round() / 10.0)
}

fn traffic(networks: &Networks) -> (u64, u64) {
    networks
        .list()
        .iter()
        .filter(|(name, _)| {
            let name = name.to_lowercase();
            name != "lo" && !name.contains("loopback")
        })
        .fold((0, 0), |(down, up), (_, data)| {
            (down + data.total_received(), up + data.total_transmitted())
        })
}

#[tauri::command(async)]
fn device_reading(
    window: tauri::WebviewWindow,
    metrics: tauri::State<'_, Mutex<Option<Probe>>>,
) -> Result<DeviceReading, String> {
    let mut sample = metrics.lock().map_err(|_| "Không đọc được thông số thiết bị.")?;
    let probe = sample.get_or_insert_with(|| {
        let mut system = System::new();
        system.refresh_cpu_usage();
        let networks = Networks::new_with_refreshed_list();
        let (down, up) = traffic(&networks);
        let started = Instant::now();
        std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
        Probe {
            system,
            networks,
            components: Components::new_with_refreshed_list(),
            traffic: Some((started, down, up)),
            nvidia: nvidia_tool(),
        }
    });
    probe.system.refresh_cpu_usage();
    probe.system.refresh_cpu_frequency();
    probe.system.refresh_memory();
    probe.networks.refresh(true);
    probe.components.refresh(false);
    let now = Instant::now();
    let (down, up) = traffic(&probe.networks);
    let rates = probe.traffic.and_then(|(then, old_down, old_up)| {
        let seconds = now.duration_since(then).as_secs_f64();
        (seconds >= 0.1).then(|| {
            (
                round(down.saturating_sub(old_down) as f64 / seconds),
                round(up.saturating_sub(old_up) as f64 / seconds),
            )
        })
    });
    probe.traffic = Some((now, down, up));
    let gpu = probe.nvidia.as_ref().and_then(read_gpu).unwrap_or_default();
    let system = &probe.system;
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
        cpu_loads: system.cpus().iter().take(256)
            .map(|cpu| (cpu.cpu_usage().clamp(0.0, 100.0) * 10.0).round() / 10.0).collect(),
        cpu_name: system.cpus().first().map(|cpu| tidy(cpu.brand())),
        disk_free: disk.map(|disk| disk.available_space() as f64 / 1_073_741_824.0),
        uptime: System::uptime(),
        net_down: rates.map(|rate| rate.0),
        net_up: rates.map(|rate| rate.1),
        cpu_clock: system.cpus().first().map(|cpu| cpu.frequency()).filter(|clock| (1..100_000).contains(clock)),
        cpu_temp: cpu_temperature(&probe.components),
        gpu_name: gpu.name,
        gpu_load: gpu.load,
        gpu_temp: gpu.temp,
        gpu_vram_used: gpu.vram_used,
        gpu_vram_total: gpu.vram_total,
        gpu_power: gpu.power,
    })
}

mod frame_studio;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let client = Client::builder()
                .https_only(true)
                .redirect(reqwest::redirect::Policy::none())
                .timeout(Duration::from_secs(20))
                .build()?;
            app.manage(client);
            Ok(())
        })
        .manage(Mutex::<Option<Probe>>::new(None))
        .invoke_handler(tauri::generate_handler![
            api_request, device_reading, frame_studio::studio_choose_directory,
            frame_studio::studio_directory, frame_studio::studio_open_directory, frame_studio::studio_write_image
        ])
        .run(tauri::generate_context!())
        .expect("start DotoApp");
}
