// PhoneBridge desktop app: Tauri shell around the phonebridge core.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use phonebridge as pb;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use std::io::Read;
use std::net::TcpStream;
use std::time::Duration;
use tauri::ipc::{Channel, InvokeResponseBody};
use std::io::Write;
use tauri::{Manager, RunEvent, State, WindowEvent};

// Everything needed to talk to the phone ships inside the app.
static SERVER_JAR: &[u8] = include_bytes!("../resources/scrcpy-server");
const SERVER_VERSION: &str = "5.0.1";
#[cfg(windows)]
static ADB_EXE: &[u8] = include_bytes!("../resources/adb.exe");
#[cfg(windows)]
static ADB_API: &[u8] = include_bytes!("../resources/AdbWinApi.dll");
#[cfg(windows)]
static ADB_USB: &[u8] = include_bytes!("../resources/AdbWinUsbApi.dll");

/// Unpack the bundled adb on first run (Windows). Other systems download it once.
fn ensure_embedded_adb() {
    #[cfg(windows)]
    {
        let dir = pb::tools_dir().join("platform-tools");
        let _ = std::fs::create_dir_all(&dir);
        for (name, bytes) in [("adb.exe", ADB_EXE), ("AdbWinApi.dll", ADB_API), ("AdbWinUsbApi.dll", ADB_USB)] {
            let p = dir.join(name);
            if std::fs::metadata(&p).map(|m| m.len() as usize != bytes.len()).unwrap_or(true) {
                let _ = std::fs::write(&p, bytes);
            }
        }
    }
}

struct LiveInfo {
    control: Option<Arc<Mutex<TcpStream>>>,
    stop: Arc<AtomicBool>,
    port: u16,
    serial: String,
}

struct Running {
    id: u32,
    label: String,
    recording: Option<String>,
    child: Child,
    live: Option<LiveInfo>,
    aux: Option<Child>, // audio-only helper for in-app streams
    window: Option<String>, // label of the mirror window showing this stream
}

fn cleanup(r: &mut Running) {
    let _ = r.child.kill();
    if let Some(l) = r.live.take() {
        l.stop.store(true, Ordering::Relaxed);
        if let Some(adb) = pb::find_tool("adb") {
            let _ = pb::adb_cmd(&adb, &Some(l.serial.clone())).args(["forward", "--remove", &format!("tcp:{}", l.port)]).output();
        }
    }
    if let Some(mut a) = r.aux.take() {
        let _ = a.kill();
    }
}

#[derive(Default)]
struct Inner {
    running: Vec<Running>,
    iphone: Option<Child>,
    call_stop: Option<Arc<AtomicBool>>,
    next_id: u32,
    // serial -> (model, screen size, max fps)
    info: HashMap<String, (String, Option<String>, u32)>,
    usb_iphone: Option<(std::time::Instant, bool)>,
    speed: HashMap<String, u32>,
    next_win: u32,
    last_reconnect: Option<std::time::Instant>,
}

struct AppState(Mutex<Inner>);

#[derive(Serialize, Clone)]
struct DeviceDto {
    serial: String,
    model: String,
    size: Option<String>,
    max_fps: u32,
    battery: Option<u32>,
    link_mbps: Option<u32>,
}

#[derive(Serialize)]
struct RunningDto {
    id: u32,
    label: String,
    recording: Option<String>,
    live: bool,
}

#[derive(Serialize)]
struct Status {
    tools_ready: bool,
    scrcpy: bool,
    devices: Vec<DeviceDto>,
    blocked: Option<&'static str>,
    running: Vec<RunningDto>,
    iphone: bool,
    iphone_usb: bool,
    uxplay: bool,
    os: &'static str,
}

#[derive(Deserialize)]
struct Settings {
    res: String,         // "native" | "1080" | "720"
    fps: Option<u32>,    // None = phone's maximum
    bitrate: u32,        // Mbps
    audio: bool,
    record: bool,
}

#[derive(Serialize)]
struct AppDto {
    name: String,
    package: String,
}

fn out_of(cmd: &mut Command) -> String {
    cmd.stderr(Stdio::null()).output().map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default()
}

/// Is an iPhone/iPad plugged in over USB? (Detection only; mirroring itself uses AirPlay.)
fn detect_iphone_usb() -> bool {
    if cfg!(windows) {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-Command",
            "(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.FriendlyName -match 'iPhone|iPad|Apple Mobile Device' }).Count -gt 0"]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000);
        }
        out_of(&mut c).trim().eq_ignore_ascii_case("true")
    } else if cfg!(target_os = "macos") {
        let o = out_of(Command::new("system_profiler").arg("SPUSBDataType"));
        o.contains("iPhone") || o.contains("iPad")
    } else {
        let o = out_of(&mut Command::new("lsusb"));
        o.contains("iPhone") || o.contains("iPad")
    }
}

/// Measure how fast data really moves between phone and PC over adb (megabits per second).
fn measure_link(adb: &std::path::Path, serial: &str) -> Option<u32> {
    let t = std::time::Instant::now();
    let out = pb::adb_cmd(adb, &Some(serial.to_string())).args(["exec-out", "dd", "if=/dev/zero", "bs=1048576", "count=24"]).stderr(Stdio::null()).output().ok()?;
    let secs = t.elapsed().as_secs_f64().max(0.05);
    if out.stdout.len() < 4_000_000 { return None; }
    Some((out.stdout.len() as f64 * 8.0 / 1e6 / secs) as u32)
}

fn b64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len() / 3 * 4 + 4);
    for c in data.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

fn ts() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn user_dir(sub: &str) -> PathBuf {
    let base = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).unwrap_or_else(|_| ".".into());
    let dir = PathBuf::from(base).join(sub).join("PhoneBridge");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

#[tauri::command]
async fn status(state: State<'_, AppState>) -> Result<Status, String> {
    ensure_embedded_adb();
    let adb = pb::find_tool("adb");
    let tools_ready = adb.is_some();
    let mut devices = Vec::new();
    let mut blocked: Option<&'static str> = None;
    if let (Some(adb), true) = (adb.as_ref(), tools_ready) {
        let _ = pb::adb_cmd(adb, &None).arg("start-server").stdout(Stdio::null()).stderr(Stdio::null()).status();
        for l in out_of(pb::adb_cmd(adb, &None).arg("devices")).lines().skip(1) {
            match l.split_once('\t').map(|(_, st)| st.trim()) {
                Some("unauthorized") => blocked = Some("unauthorized"),
                Some("offline") => { blocked.get_or_insert("offline"); }
                _ => {}
            }
        }
        for serial in pb::list_devices(adb) {
            let cached = state.0.lock().unwrap().info.get(&serial).cloned();
            let (model, size, max_fps) = match cached {
                Some(c) => c,
                None => {
                    let ser = Some(serial.clone());
                    let model = out_of(pb::adb_cmd(adb, &ser).args(["shell", "getprop", "ro.product.model"])).trim().to_string();
                    let (size, fps) = pb::detect_display(adb, &ser);
                    let c = (if model.is_empty() { serial.clone() } else { model }, size, fps);
                    state.0.lock().unwrap().info.insert(serial.clone(), c.clone());
                    c
                }
            };
            let battery: Option<u32> = None;
            let link_mbps = {
                let known = state.0.lock().unwrap().speed.get(&serial).copied();
                match known {
                    Some(v) => Some(v),
                    None if state.0.lock().unwrap().running.is_empty() => {
                        let v = measure_link(adb, &serial);
                        if let Some(v) = v { state.0.lock().unwrap().speed.insert(serial.clone(), v); }
                        v
                    }
                    None => None,
                }
            };
            devices.push(DeviceDto { serial, model, size, max_fps, battery, link_mbps });
        }
    }
    if devices.is_empty() { state.0.lock().unwrap().speed.clear(); }
    if devices.is_empty() && blocked == Some("unauthorized") {
        // Re-raise the "Allow USB debugging?" prompt on the phone every ~15 s until accepted.
        let due = state.0.lock().unwrap().last_reconnect.map_or(true, |t| t.elapsed().as_secs() >= 15);
        if due {
            if let Some(adb) = adb.as_ref() {
                let _ = pb::adb_cmd(adb, &None).args(["reconnect"]).output();
            }
            state.0.lock().unwrap().last_reconnect = Some(std::time::Instant::now());
        }
    }
    if devices.is_empty() && blocked == Some("offline") {
        if let Some(adb) = adb.as_ref() {
            let _ = pb::adb_cmd(adb, &None).args(["reconnect", "offline"]).output();
        }
    }
    let stale = state.0.lock().unwrap().usb_iphone.map_or(true, |(t, _)| t.elapsed().as_secs() >= 6);
    if stale {
        let v = detect_iphone_usb();
        state.0.lock().unwrap().usb_iphone = Some((std::time::Instant::now(), v));
    }
    let mut st = state.0.lock().unwrap();
    let mut i = 0;
    while i < st.running.len() {
        if matches!(st.running[i].child.try_wait(), Ok(None)) {
            i += 1;
        } else {
            let mut r = st.running.remove(i);
            cleanup(&mut r);
        }
    }
    if let Some(c) = st.iphone.as_mut() {
        if !matches!(c.try_wait(), Ok(None)) {
            st.iphone = None;
        }
    }
    Ok(Status {
        tools_ready,
        scrcpy: pb::find_tool("scrcpy").is_some(),
        devices: devices.clone(),
        blocked: if devices.is_empty() { blocked } else { None },
        running: st.running.iter().map(|r| RunningDto { id: r.id, label: r.label.clone(), recording: r.recording.clone(), live: r.live.is_some() }).collect(),
        iphone: st.iphone.is_some(),
        iphone_usb: st.usb_iphone.map_or(false, |(_, v)| v),
        uxplay: pb::find_tool("uxplay").is_some(),
        os: if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "macos" } else { "linux" },
    })
}

#[tauri::command]
async fn install_tools() -> Result<(), String> {
    pb::install_tools();
    Ok(())
}

#[tauri::command]
async fn start_source(
    kind: String,
    label: String,
    serial: String,
    s: Settings,
    state: State<'_, AppState>,
) -> Result<u32, String> {
    let scrcpy = pb::find_tool("scrcpy").ok_or("scrcpy not installed")?;
    let fps = s.fps.unwrap_or_else(|| state.0.lock().unwrap().info.get(&serial).map(|i| i.2).unwrap_or(60)).max(15);
    let mut cmd = Command::new(scrcpy);
    cmd.args(["-s", &serial, "--stay-awake", "--max-fps", &fps.to_string(), "--video-bit-rate", &format!("{}M", s.bitrate)]);
    cmd.args(["--window-title", &format!("PhoneBridge - {label}")]);
    match s.res.as_str() {
        "1080" => { cmd.args(["--max-size", "1920"]); }
        "720" => { cmd.args(["--max-size", "1280"]); }
        _ => {}
    }
    match kind.as_str() {
        "screen" => {}
        "camera_back" => { cmd.args(["--video-source=camera", "--camera-facing=back"]); }
        "camera_front" => { cmd.args(["--video-source=camera", "--camera-facing=front"]); }
        k if k.starts_with("app:") => { cmd.args(["--new-display", &format!("--start-app={}", &k[4..])]); }
        _ => return Err("unknown source".into()),
    }
    let mut recording = None;
    if s.record {
        let path = user_dir("Videos").join(format!("phonebridge-{}.mp4", ts()));
        cmd.arg(format!("--record={}", path.display()));
        recording = Some(path.display().to_string());
    }
    let first = state.0.lock().unwrap().running.is_empty();
    if !s.audio || !first {
        cmd.arg("--no-audio");
    }
    cmd.stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let child = cmd.spawn().map_err(|e| format!("Could not start scrcpy: {e}"))?;
    let mut st = state.0.lock().unwrap();
    st.next_id += 1;
    let id = st.next_id;
    st.running.push(Running { id, label, recording, child, live: None, aux: None, window: None });
    Ok(id)
}


fn scrcpy_version(scrcpy: &PathBuf) -> String {
    let mut c = Command::new(scrcpy);
    c.arg("--version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    out_of(&mut c).split_whitespace().nth(1).unwrap_or("3.3").to_string()
}

/// Live in-app video: run scrcpy's server on the phone, read its raw H.264 stream
/// over an adb tunnel, and hand packets to the web view (decoded there with WebCodecs).
#[tauri::command]
async fn start_stream(
    kind: String,
    label: String,
    serial: String,
    s: Settings,
    control: Option<bool>,
    window: Option<String>,
    on_data: Channel<InvokeResponseBody>,
    state: State<'_, AppState>,
) -> Result<u32, String> {
    let adb = pb::find_tool("adb").ok_or("adb not installed")?;
    let jar = std::env::temp_dir().join("phonebridge-server.jar");
    std::fs::write(&jar, SERVER_JAR).map_err(|e| format!("cannot write server file: {e}"))?;
    let version = SERVER_VERSION.to_string();
    let ser = Some(serial.clone());

    let push = pb::adb_cmd(&adb, &ser).arg("push").arg(&jar).arg("/data/local/tmp/scrcpy-server.jar").output().map_err(|e| e.to_string())?;
    if !push.status.success() {
        return Err(format!("Could not send server to phone: {}", String::from_utf8_lossy(&push.stderr)));
    }
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos() as u64 ^ d.as_secs()).unwrap_or(1);
    let scid = format!("{:08x}", (nanos & 0x7fff_ffff) as u32);
    let fw = out_of(pb::adb_cmd(&adb, &ser).args(["forward", "tcp:0", &format!("localabstract:scrcpy_{scid}")]));
    let port: u16 = fw.trim().parse().map_err(|_| format!("adb forward failed: {fw}"))?;

    let fps = s.fps.unwrap_or_else(|| state.0.lock().unwrap().info.get(&serial).map(|i| i.2).unwrap_or(60)).max(15);
    let mut a: Vec<String> = vec![
        "shell".into(), "CLASSPATH=/data/local/tmp/scrcpy-server.jar".into(), "app_process".into(), "/".into(),
        "com.genymobile.scrcpy.Server".into(), version, format!("scid={scid}"), "log_level=info".into(),
        "tunnel_forward=true".into(), format!("audio={}", s.audio), format!("control={}", control.unwrap_or(false)), "video_codec=h264".into(),
        format!("max_fps={fps}"), format!("video_bit_rate={}", s.bitrate as u64 * 1_000_000),
    ];
    // Real-time priority always. Low-bitrate presets: zero-buffer latency mode. Quality presets: H.264 High profile for sharper detail.
    a.push(if s.bitrate <= 20 { "video_codec_options=priority:int=0,latency:int=0" } else { "video_codec_options=priority:int=0,profile:int=8,level:int=16384" }.into());
    if s.audio { a.push("audio_codec=raw".into()); }
    match s.res.as_str() {
        "native" => {}
        "1080" => a.push("max_size=1920".into()),
        "720" => a.push("max_size=1280".into()),
        n => if let Ok(v) = n.parse::<u32>() { if v >= 320 { a.push(format!("max_size={v}")); } },
    }
    match kind.as_str() {
        "screen" => {}
        "camera_back" => { a.push("video_source=camera".into()); a.push("camera_facing=back".into()); }
        "camera_front" => { a.push("video_source=camera".into()); a.push("camera_facing=front".into()); }
        k if k.starts_with("app:") => { a.push("new_display=".into()); a.push(format!("start_app={}", &k[4..])); }
        _ => return Err("unknown source".into()),
    }
    let mut child = pb::adb_cmd(&adb, &ser).args(&a).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    let log = Arc::new(Mutex::new(String::new()));
    for pipe in [child.stdout.take().map(|p| Box::new(p) as Box<dyn Read + Send>), child.stderr.take().map(|p| Box::new(p) as Box<dyn Read + Send>)].into_iter().flatten() {
        let log = log.clone();
        std::thread::spawn(move || {
            let mut p = pipe;
            let mut buf = [0u8; 512];
            while let Ok(n) = p.read(&mut buf) {
                if n == 0 { break; }
                let mut l = log.lock().unwrap();
                if l.len() < 4000 { l.push_str(&String::from_utf8_lossy(&buf[..n])); }
            }
        });
    }
    let fail = |child: &mut Child, port: u16, msg: String| -> String {
        let _ = child.kill();
        let _ = pb::adb_cmd(&adb, &ser).args(["forward", "--remove", &format!("tcp:{port}")]).output();
        msg
    };

    // Connect (retry while the server starts) and read the dummy byte.
    let mut sock: Option<TcpStream> = None;
    for _ in 0..60 {
        if let Ok(mut t) = TcpStream::connect(("127.0.0.1", port)) {
            let _ = t.set_read_timeout(Some(Duration::from_secs(3)));
            let mut b = [0u8; 1];
            if t.read_exact(&mut b).is_ok() {
                sock = Some(t);
                break;
            }
        }
        if !matches!(child.try_wait(), Ok(None)) { break; }
        std::thread::sleep(Duration::from_millis(150));
    }
    let Some(mut sock) = sock else {
        let l = log.lock().unwrap().clone();
        return Err(fail(&mut child, port, format!("Could not start the live stream. {}", l.trim())));
    };
    // Audio socket (raw PCM): connects right after video, before control.
    let mut audio_sock: Option<TcpStream> = None;
    if s.audio {
        for _ in 0..30 {
            if let Ok(a) = TcpStream::connect(("127.0.0.1", port)) { audio_sock = Some(a); break; }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
    let mut ctl: Option<Arc<Mutex<TcpStream>>> = None;
    if control.unwrap_or(false) {
        for _ in 0..30 {
            if let Ok(c) = TcpStream::connect(("127.0.0.1", port)) {
                let _ = c.set_nodelay(true);
                // drain messages the phone sends back (clipboard etc.) so it never blocks
                if let Ok(mut rd) = c.try_clone() {
                    std::thread::spawn(move || {
                        let mut b = [0u8; 4096];
                        while let Ok(n) = rd.read(&mut b) { if n == 0 { break; } }
                    });
                }
                ctl = Some(Arc::new(Mutex::new(c)));
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
    let mut head = [0u8; 68]; // 64 device name + 4 codec id
    if sock.read_exact(&mut head).is_err() {
        let l = log.lock().unwrap().clone();
        return Err(fail(&mut child, port, format!("Stream handshake failed. {}", l.trim())));
    }
    let _ = sock.set_read_timeout(None);
    let stop = Arc::new(AtomicBool::new(false));
    if let Some(mut asock) = audio_sock {
        let tx = on_data.clone();
        let stop_a = stop.clone();
        std::thread::spawn(move || {
            let _ = asock.set_read_timeout(Some(Duration::from_secs(5)));
            let mut codec = [0u8; 4];
            if asock.read_exact(&mut codec).is_err() { return; }
            if u32::from_be_bytes(codec) <= 1 { return; } // audio unavailable on this phone
            let _ = asock.set_read_timeout(None);
            loop {
                if stop_a.load(Ordering::Relaxed) { break; }
                let mut hd = [0u8; 12];
                if asock.read_exact(&mut hd).is_err() { break; }
                let size = u32::from_be_bytes(hd[8..12].try_into().unwrap()) as usize;
                if size > 4_000_000 { break; }
                let mut buf = vec![0u8; 1 + size];
                buf[0] = 4;
                if asock.read_exact(&mut buf[1..]).is_err() { break; }
                if hd[0] & 0x40 != 0 { continue; } // config packet (none for raw)
                if tx.send(InvokeResponseBody::Raw(buf)).is_err() { break; }
            }
        });
    }
    let stop2 = stop.clone();
    std::thread::spawn(move || {
        let mut sock = sock;
        loop {
            if stop2.load(Ordering::Relaxed) { break; }
            let mut hd = [0u8; 12];
            if sock.read_exact(&mut hd).is_err() { break; }
            if hd[0] & 0x80 != 0 {
                // session packet: new video size (sent at start and on rotation)
                let mut meta = vec![0u8];
                meta.extend_from_slice(&hd[4..12]);
                if on_data.send(InvokeResponseBody::Raw(meta)).is_err() { break; }
                continue;
            }
            let pf = u64::from_be_bytes(hd[0..8].try_into().unwrap());
            let size = u32::from_be_bytes(hd[8..12].try_into().unwrap()) as usize;
            if size > 32_000_000 { break; }
            let mut buf = vec![0u8; 9 + size];
            buf[0] = if pf >> 62 & 1 == 1 { 1 } else if pf >> 61 & 1 == 1 { 2 } else { 3 };
            buf[1..9].copy_from_slice(&(pf & ((1u64 << 61) - 1)).to_be_bytes());
            if sock.read_exact(&mut buf[9..]).is_err() { break; }
            if on_data.send(InvokeResponseBody::Raw(buf)).is_err() { break; }
        }
    });

    let mut st = state.0.lock().unwrap();
    let aux: Option<Child> = None;
    st.next_id += 1;
    let id = st.next_id;
    st.running.push(Running { id, label, recording: None, child, live: Some(LiveInfo { control: ctl, stop, port, serial }), aux, window });
    Ok(id)
}

fn app_icon() -> tauri::image::Image<'static> {
    tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png")).expect("app icon")
}

/// Windows draws the taskbar button from the window's "big" icon, so set both sizes explicitly.
#[cfg(windows)]
fn set_window_icons(hwnd: isize) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{CreateIconFromResourceEx, SendMessageW, ICON_BIG, ICON_SMALL, WM_SETICON};
    static PNG: &[u8] = include_bytes!("../icons/icon-256.png");
    unsafe {
        for (kind, size) in [(ICON_BIG, 256), (ICON_SMALL, 32)] {
            let h = CreateIconFromResourceEx(PNG.as_ptr(), PNG.len() as u32, 1, 0x0003_0000, size, size, 0);
            if !h.is_null() {
                SendMessageW(hwnd as _, WM_SETICON, kind as usize, h as isize);
            }
        }
    }
}
#[cfg(not(windows))]
fn set_window_icons(_hwnd: isize) {}

fn apply_icons(w: &tauri::WebviewWindow) {
    let _ = w.set_icon(app_icon());
    #[cfg(windows)]
    if let Ok(h) = w.hwnd() {
        set_window_icons(h.0 as isize);
    }
}

fn pct(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) }).collect()
}

/// Open the interactive mirror in its own window (click = touch, plus Back/Home).
#[tauri::command]
async fn open_mirror(app: tauri::AppHandle, kind: String, label: String, serial: String, s: Settings, state: State<'_, AppState>) -> Result<(), String> {
    let (n, size) = {
        let mut st = state.0.lock().unwrap();
        st.next_win += 1;
        (st.next_win, st.info.get(&serial).and_then(|i| i.1.clone()))
    };
    let (dw, dh) = size
        .and_then(|z| z.split_once('x').map(|(a, b)| (a.trim().parse::<f64>().unwrap_or(1080.0), b.trim().parse::<f64>().unwrap_or(2400.0))))
        .unwrap_or((1080.0, 2400.0));
    let (mut h, toolbar) = (820.0_f64, 0.0_f64);
    let mut w = (h * dw / dh).max(300.0);
    if w > 1100.0 { w = 1100.0; h = w * dh / dw; }
    let label_w = format!("mirror-{n}");
    let url = format!(
        "mirror.html?kind={}&label={}&serial={}&res={}&fps={}&bitrate={}&audio={}",
        pct(&kind), pct(&label), pct(&serial), pct(&s.res), s.fps.map(|f| f.to_string()).unwrap_or_else(|| "max".into()), s.bitrate, if s.audio { 1 } else { 0 }
    );
    let win = tauri::WebviewWindowBuilder::new(&app, &label_w, tauri::WebviewUrl::App(url.into()))
        .title(format!("PhoneBridge - {label}"))
        .icon(app_icon()).map_err(|e| e.to_string())?
        .inner_size(w, h + toolbar)
        .min_inner_size(240.0, 360.0)
        .center()
        .build()
        .map_err(|e| e.to_string())?;
    apply_icons(&win);
    Ok(())
}

fn send_ctl(id: u32, state: &State<'_, AppState>, msg: &[u8]) -> Result<(), String> {
    let ctl = {
        let st = state.0.lock().unwrap();
        st.running.iter().find(|r| r.id == id).and_then(|r| r.live.as_ref()).and_then(|l| l.control.clone())
    };
    let ctl = ctl.ok_or("not controllable")?;
    let mut c = ctl.lock().unwrap();
    c.write_all(msg).map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_touch(id: u32, action: u8, x: u32, y: u32, w: u16, h: u16, state: State<'_, AppState>) -> Result<(), String> {
    let mut m = Vec::with_capacity(32);
    m.push(2u8);
    m.push(action);
    m.extend_from_slice(&0xFFFF_FFFF_FFFF_FFFEu64.to_be_bytes()); // generic finger
    m.extend_from_slice(&x.to_be_bytes());
    m.extend_from_slice(&y.to_be_bytes());
    m.extend_from_slice(&w.to_be_bytes());
    m.extend_from_slice(&h.to_be_bytes());
    m.extend_from_slice(&(if action == 1 { 0u16 } else { 0xFFFF }).to_be_bytes());
    m.extend_from_slice(&0u32.to_be_bytes());
    m.extend_from_slice(&0u32.to_be_bytes());
    send_ctl(id, &state, &m)
}

#[tauri::command]
async fn send_key(id: u32, keycode: u32, state: State<'_, AppState>) -> Result<(), String> {
    for action in [0u8, 1u8] {
        let mut m = vec![0u8, action];
        m.extend_from_slice(&keycode.to_be_bytes());
        m.extend_from_slice(&0u32.to_be_bytes());
        m.extend_from_slice(&0u32.to_be_bytes());
        send_ctl(id, &state, &m)?;
    }
    Ok(())
}

#[tauri::command]
async fn send_scroll(id: u32, x: u32, y: u32, w: u16, h: u16, hs: i16, vs: i16, state: State<'_, AppState>) -> Result<(), String> {
    let mut m = vec![3u8];
    m.extend_from_slice(&x.to_be_bytes());
    m.extend_from_slice(&y.to_be_bytes());
    m.extend_from_slice(&w.to_be_bytes());
    m.extend_from_slice(&h.to_be_bytes());
    m.extend_from_slice(&hs.to_be_bytes());
    m.extend_from_slice(&vs.to_be_bytes());
    m.extend_from_slice(&0u32.to_be_bytes());
    send_ctl(id, &state, &m)
}

#[tauri::command]
async fn stop_source(app: tauri::AppHandle, id: u32, state: State<'_, AppState>) -> Result<(), String> {
    let mut win = None;
    {
        let mut st = state.0.lock().unwrap();
        if let Some(i) = st.running.iter().position(|r| r.id == id) {
            let mut r = st.running.remove(i);
            win = r.window.clone();
            cleanup(&mut r);
        }
    }
    if let Some(w) = win.and_then(|l| app.get_webview_window(&l)) {
        let _ = w.close();
    }
    Ok(())
}

#[tauri::command]
async fn list_apps(serial: String) -> Result<Vec<AppDto>, String> {
    Ok(pb::list_apps(&serial).into_iter().map(|(name, package)| AppDto { name, package }).collect())
}

#[tauri::command]
async fn screenshot(serial: String) -> Result<String, String> {
    let adb = pb::find_tool("adb").ok_or("adb not installed")?;
    let out = pb::adb_cmd(&adb, &Some(serial)).args(["exec-out", "screencap", "-p"]).output().map_err(|e| e.to_string())?;
    if out.stdout.len() < 100 {
        return Err("Could not capture the screen. Is the phone unlocked?".into());
    }
    let path = user_dir("Pictures").join(format!("phonebridge-{}.png", ts()));
    std::fs::write(&path, out.stdout).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
async fn preview(serial: String) -> Result<String, String> {
    let adb = pb::find_tool("adb").ok_or("adb not installed")?;
    let out = pb::adb_cmd(&adb, &Some(serial)).args(["exec-out", "screencap", "-p"]).output().map_err(|e| e.to_string())?;
    if out.stdout.len() < 100 {
        return Err("Preview unavailable (phone locked?)".into());
    }
    Ok(format!("data:image/png;base64,{}", b64(&out.stdout)))
}

#[tauri::command]
async fn open_dir(kind: String) -> Result<(), String> {
    let dir = user_dir(if kind == "videos" { "Videos" } else { "Pictures" });
    if cfg!(windows) {
        let _ = Command::new("explorer.exe").arg(dir).spawn();
    } else if cfg!(target_os = "macos") {
        let _ = Command::new("open").arg(dir).spawn();
    } else {
        let _ = Command::new("xdg-open").arg(dir).spawn();
    }
    Ok(())
}

#[tauri::command]
async fn reveal(path: String) -> Result<(), String> {
    if cfg!(windows) {
        let _ = Command::new("explorer.exe").arg(format!("/select,{path}")).spawn();
    } else if cfg!(target_os = "macos") {
        let _ = Command::new("open").args(["-R", &path]).spawn();
    } else if let Some(dir) = PathBuf::from(&path).parent() {
        let _ = Command::new("xdg-open").arg(dir).spawn();
    }
    Ok(())
}

#[tauri::command]
async fn start_iphone(height: u32, fps: u32, state: State<'_, AppState>) -> Result<(), String> {
    let child = pb::start_iphone_with(height, fps)?;
    state.0.lock().unwrap().iphone = Some(child);
    Ok(())
}

#[tauri::command]
async fn stop_iphone(state: State<'_, AppState>) -> Result<(), String> {
    if let Some(mut c) = state.0.lock().unwrap().iphone.take() {
        let _ = c.kill();
    }
    Ok(())
}

#[tauri::command]
async fn set_calls(serial: String, on: bool, state: State<'_, AppState>) -> Result<(), String> {
    let mut st = state.0.lock().unwrap();
    if let Some(stop) = st.call_stop.take() {
        stop.store(true, Ordering::Relaxed);
    }
    if on {
        if let Some(adb) = pb::find_tool("adb") {
            let stop = Arc::new(AtomicBool::new(false));
            let st2 = stop.clone();
            std::thread::spawn(move || pb::watch_calls(adb, Some(serial), st2));
            st.call_stop = Some(stop);
        }
    }
    Ok(())
}

fn main() {
    let app = tauri::Builder::default()
        .manage(AppState(Mutex::new(Inner::default())))
        .setup(|app| {
            if let Some(w) = app.get_webview_window("main") {
                apply_icons(&w);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                let label = window.label().to_string();
                if label.starts_with("mirror-") {
                    let state = window.state::<AppState>();
                    let mut st = state.0.lock().unwrap();
                    while let Some(i) = st.running.iter().position(|r| r.window.as_deref() == Some(label.as_str())) {
                        let mut r = st.running.remove(i);
                        cleanup(&mut r);
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            status, install_tools, start_source, start_stream, open_mirror, send_touch, send_key, send_scroll, stop_source, list_apps, screenshot, preview, open_dir, reveal, start_iphone, stop_iphone, set_calls
        ])
        .build(tauri::generate_context!())
        .expect("error while building PhoneBridge");
    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            use tauri::Manager;
            let state = handle.state::<AppState>();
            let mut st = state.0.lock().unwrap();
            for r in st.running.iter_mut() {
                cleanup(r);
            }
            if let Some(c) = st.iphone.as_mut() {
                let _ = c.kill();
            }
            if let Some(s) = st.call_stop.take() {
                s.store(true, Ordering::Relaxed);
            }
        }
    });
}
