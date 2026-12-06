//! PhoneBridge: phone screen + audio via scrcpy, plus incoming-call handling.
//! Single static binary. Downloads adb and scrcpy on first run.

use std::env;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

pub const EXE: &str = if cfg!(windows) { ".exe" } else { "" };
pub const PHONE_LINK_APP: &str = r"shell:AppsFolder\Microsoft.YourPhone_8wekyb3d8bbwe!App";

pub fn log(msg: &str) {
    println!("[phonebridge] {msg}");
}

pub fn die(msg: &str) -> ! {
    eprintln!("[phonebridge] {msg}");
    std::process::exit(1);
}

pub fn home_dir() -> PathBuf {
    if let Ok(p) = env::var("PHONEBRIDGE_HOME") {
        return PathBuf::from(p);
    }
    let base = env::var("USERPROFILE").or_else(|_| env::var("HOME")).unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join(".phonebridge")
}

pub fn tools_dir() -> PathBuf {
    home_dir().join("tools")
}

pub fn find_in(dir: &Path, name: &str) -> Option<PathBuf> {
    for entry in fs::read_dir(dir).ok()?.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if let Some(f) = find_in(&p, name) {
                return Some(f);
            }
        } else if p.file_name().map(|n| n == name).unwrap_or(false) {
            return Some(p);
        }
    }
    None
}

pub fn find_tool(name: &str) -> Option<PathBuf> {
    let file = format!("{name}{EXE}");
    if let Some(p) = find_in(&tools_dir(), &file) {
        return Some(p);
    }
    let path = env::var_os("PATH")?;
    env::split_paths(&path).map(|d| d.join(&file)).find(|p| p.is_file())
}

pub fn download(url: &str, dest: &Path) {
    let resp = ureq::get(url).call().unwrap_or_else(|e| die(&format!("download failed: {e}")));
    let mut out = File::create(dest).unwrap_or_else(|e| die(&format!("cannot write {}: {e}", dest.display())));
    io::copy(&mut resp.into_reader(), &mut out).unwrap_or_else(|e| die(&format!("download failed: {e}")));
}

pub fn extract_zip(archive: &Path, dest: &Path) {
    let mut z = zip::ZipArchive::new(File::open(archive).unwrap()).unwrap_or_else(|e| die(&format!("bad zip: {e}")));
    for i in 0..z.len() {
        let mut f = z.by_index(i).unwrap();
        let Some(rel) = f.enclosed_name() else { continue }; // blocks path traversal
        let out = dest.join(rel);
        if f.is_dir() {
            fs::create_dir_all(&out).ok();
        } else {
            if let Some(parent) = out.parent() {
                fs::create_dir_all(parent).ok();
            }
            let mut buf = Vec::new();
            f.read_to_end(&mut buf).unwrap();
            fs::write(&out, buf).unwrap();
        }
    }
}

pub fn extract_targz(archive: &Path, dest: &Path) {
    let gz = flate2::read::GzDecoder::new(File::open(archive).unwrap());
    tar::Archive::new(gz).unpack(dest).unwrap_or_else(|e| die(&format!("bad archive: {e}")));
}

#[cfg(unix)]
pub fn make_executable(dir: &Path) {
    use std::os::unix::fs::PermissionsExt;
    for name in ["adb", "scrcpy"] {
        if let Some(p) = find_in(dir, name) {
            let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o755));
        }
    }
}
#[cfg(not(unix))]
pub fn make_executable(_dir: &Path) {}

pub fn platform_tools_url() -> &'static str {
    if cfg!(windows) {
        "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
    } else if cfg!(target_os = "macos") {
        "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip"
    } else {
        "https://dl.google.com/android/repository/platform-tools-latest-linux.zip"
    }
}

pub fn scrcpy_asset(tag: &str) -> (String, bool) {
    if cfg!(windows) {
        (format!("scrcpy-win64-{tag}.zip"), true)
    } else if cfg!(target_os = "macos") {
        let arch = if cfg!(target_arch = "aarch64") { "aarch64" } else { "x86_64" };
        (format!("scrcpy-macos-{arch}-{tag}.tar.gz"), false)
    } else {
        (format!("scrcpy-linux-x86_64-{tag}.tar.gz"), false)
    }
}

pub fn install_tools() {
    let tools = tools_dir();
    fs::create_dir_all(&tools).unwrap_or_else(|e| die(&format!("cannot create {}: {e}", tools.display())));

    if find_tool("adb").is_none() {
        log("Downloading Android platform-tools (adb)...");
        let z = tools.join("platform-tools.zip");
        download(platform_tools_url(), &z);
        extract_zip(&z, &tools);
        let _ = fs::remove_file(&z);
    }
    if find_tool("scrcpy").is_none() {
        log("Downloading scrcpy...");
        // /releases/latest redirects to /releases/tag/<tag>; no API, so no rate limit.
        let resp = ureq::get("https://github.com/Genymobile/scrcpy/releases/latest")
            .call()
            .unwrap_or_else(|e| die(&format!("cannot reach GitHub: {e}")));
        let tag = resp.get_url().rsplit('/').next().unwrap_or("").to_string();
        if !tag.starts_with('v') {
            die("could not determine latest scrcpy version");
        }
        let (name, is_zip) = scrcpy_asset(&tag);
        let url = format!("https://github.com/Genymobile/scrcpy/releases/download/{tag}/{name}");
        let archive = tools.join(&name);
        download(&url, &archive);
        let dest = tools.join("scrcpy");
        fs::create_dir_all(&dest).ok();
        if is_zip { extract_zip(&archive, &dest) } else { extract_targz(&archive, &dest) }
        let _ = fs::remove_file(&archive);
    }
    make_executable(&tools);
    log("Tools ready.");
}

pub fn adb_cmd(adb: &Path, serial: &Option<String>) -> Command {
    let mut c = Command::new(adb);
    if let Some(s) = serial {
        c.arg("-s").arg(s);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: no flashing console windows
    }
    c
}

pub fn list_devices(adb: &Path) -> Vec<String> {
    let out = adb_cmd(adb, &None).arg("devices").output().map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
    out.lines().skip(1).filter(|l| l.ends_with("\tdevice")).map(|l| l.split('\t').next().unwrap().to_string()).collect()
}

pub fn enable_wifi(adb: &Path, serial: &Option<String>) {
    let out = adb_cmd(adb, serial).args(["shell", "ip", "route"]).output().map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
    let ip = out.split("src ").nth(1).and_then(|s| s.split_whitespace().next()).unwrap_or_else(|| die("could not detect the phone's Wi-Fi IP"));
    let _ = adb_cmd(adb, serial).args(["tcpip", "5555"]).status();
    thread::sleep(Duration::from_secs(2));
    let _ = Command::new(adb).args(["connect", &format!("{ip}:5555")]).status();
    log("Wi-Fi ADB on. You can unplug USB and run `phonebridge` again.");
}

/// Ask the phone for its physical screen size and highest supported refresh rate.
pub fn detect_display(adb: &Path, serial: &Option<String>) -> (Option<String>, u32) {
    let run = |args: &[&str]| {
        adb_cmd(adb, serial).args(args).stderr(Stdio::null()).output()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default()
    };
    let size = run(&["shell", "wm", "size"]).lines()
        .find_map(|l| l.strip_prefix("Physical size:").map(|s| s.trim().to_string()));
    let dump = run(&["shell", "dumpsys", "display"]);
    let mut max = 0.0f32;
    for part in dump.split("fps=").skip(1) {
        let num: String = part.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
        if let Ok(v) = num.parse::<f32>() {
            if v <= 240.0 && v > max {
                max = v;
            }
        }
    }
    let fps = if max >= 30.0 { max.round() as u32 } else { 60 };
    (size, fps)
}

pub fn notify_call() {
    if cfg!(windows) {
        print!("\x07");
        let _ = Command::new("explorer.exe").arg(PHONE_LINK_APP).spawn();
    } else if cfg!(target_os = "macos") {
        let _ = Command::new("osascript").args(["-e", r#"display notification "Incoming call on your phone" with title "PhoneBridge""#]).spawn();
    } else {
        let _ = Command::new("notify-send").args(["PhoneBridge", "Incoming call on your phone"]).spawn();
    }
}

pub fn watch_calls(adb: PathBuf, serial: Option<String>, stop: Arc<AtomicBool>) {
    let mut prev = 0;
    while !stop.load(Ordering::Relaxed) {
        let out = adb_cmd(&adb, &serial)
            .args(["shell", "dumpsys", "telephony.registry"])
            .stderr(Stdio::null())
            .output()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
            .unwrap_or_default();
        let state = out.split("mCallState=").nth(1).and_then(|s| s.chars().next()).and_then(|c| c.to_digit(10)).unwrap_or(0);
        if state != prev {
            if state == 1 {
                log("Incoming call.");
                notify_call();
            }
            prev = state;
        }
        thread::sleep(Duration::from_secs(1));
    }
}


/// How to get UxPlay (the open-source AirPlay receiver) on this platform.
pub fn iphone_install_hint() -> String {
    let how = if cfg!(target_os = "macos") {
        "brew install uxplay"
    } else if cfg!(windows) {
        "download the UxPlay Windows installer from https://github.com/FDH2/UxPlay/releases and install Apple Bonjour (comes with iTunes)"
    } else {
        "sudo apt install uxplay   (or your distro's package)"
    };
    format!("iPhone mirroring needs UxPlay (AirPlay receiver). Install it: {how}. Then restart PhoneBridge.")
}

/// Start an AirPlay receiver named "PhoneBridge". On the iPhone: Control Center > Screen Mirroring > PhoneBridge.
pub fn start_iphone() -> Result<std::process::Child, String> {
    start_iphone_with(1080, 60)
}

/// Same, with a chosen height (e.g. 720, 1080, 1440) and frame rate.
pub fn start_iphone_with(height: u32, fps: u32) -> Result<std::process::Child, String> {
    let exe = find_tool("uxplay").ok_or_else(iphone_install_hint)?;
    let mut cmd = Command::new(exe);
    cmd.args(["-n", "PhoneBridge", "-s", &format!("{}x{}@{}", height * 16 / 9, height, fps)]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    cmd.spawn().map_err(|e| format!("could not start uxplay: {e}"))
}

/// Installed apps on the phone as (display name, package id), via `scrcpy --list-apps`.
pub fn list_apps(serial: &str) -> Vec<(String, String)> {
    let Some(scrcpy) = find_tool("scrcpy") else { return Vec::new() };
    let mut cmd = Command::new(scrcpy);
    cmd.args(["-s", serial, "--list-apps"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = cmd.output().map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
    let mut apps: Vec<(String, String)> = out
        .lines()
        .filter_map(|l| {
            let l = l.trim_start();
            let rest = l.strip_prefix("* ").or_else(|| l.strip_prefix("- "))?;
            let mut parts: Vec<&str> = rest.split_whitespace().collect();
            let pkg = parts.pop()?.to_string();
            if parts.is_empty() || !pkg.contains('.') {
                return None;
            }
            Some((parts.join(" "), pkg))
        })
        .collect();
    apps.sort_by(|a, b| a.0.to_lowercase().cmp(&b.0.to_lowercase()));
    apps
}
