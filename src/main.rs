use phonebridge::*;
use std::env;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;

const HELP: &str = "phonebridge - phone screen + audio on your PC, with call handling

USAGE: phonebridge [OPTIONS] [-- SCRCPY_ARGS...]

OPTIONS:
  --setup        only download adb + scrcpy
  --wifi         switch USB phone to wireless ADB
  --iphone       receive an iPhone screen over AirPlay (needs UxPlay)
  --no-audio     screen only
  --no-calls     disable the call watcher
  -s <SERIAL>    device serial when several are connected
  -h, --help     show this help";

fn main() {
    let mut setup = false;
    let mut wifi = false;
    let mut iphone = false;
    let mut no_audio = false;
    let mut no_calls = false;
    let mut serial: Option<String> = None;
    let mut extra: Vec<String> = Vec::new();

    let mut args = env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--setup" => setup = true,
            "--wifi" => wifi = true,
            "--iphone" => iphone = true,
            "--no-audio" => no_audio = true,
            "--no-calls" => no_calls = true,
            "-s" | "--serial" => serial = Some(args.next().unwrap_or_else(|| die("-s needs a value"))),
            "-h" | "--help" => {
                println!("{HELP}");
                return;
            }
            "--" => {
                extra.extend(args.by_ref());
            }
            other => die(&format!("unknown option: {other}\n\n{HELP}")),
        }
    }

    if iphone {
        match start_iphone() {
            Ok(mut child) => {
                log("AirPlay receiver ready. On the iPhone: Control Center > Screen Mirroring > PhoneBridge.");
                let _ = child.wait();
            }
            Err(e) => die(&e),
        }
        return;
    }
    if setup {
        install_tools();
        return;
    }
    if find_tool("adb").is_none() || find_tool("scrcpy").is_none() {
        install_tools();
    }
    let adb = find_tool("adb").unwrap_or_else(|| die("adb not found"));
    let scrcpy = find_tool("scrcpy").unwrap_or_else(|| die("scrcpy not found"));

    let _ = Command::new(&adb).arg("start-server").stdout(Stdio::null()).stderr(Stdio::null()).status();
    let devices = list_devices(&adb);
    if devices.is_empty() {
        die("No phone found. Enable Developer options > USB debugging, plug in USB, and accept the prompt on the phone.");
    }
    if serial.is_none() {
        if devices.len() > 1 {
            die(&format!("Several devices connected; choose one with -s: {}", devices.join(", ")));
        }
        serial = Some(devices[0].clone());
    }

    if wifi {
        enable_wifi(&adb, &serial);
        return;
    }

    let stop = Arc::new(AtomicBool::new(false));
    if !no_calls {
        let (a, s, st) = (adb.clone(), serial.clone(), stop.clone());
        thread::spawn(move || watch_calls(a, s, st));
        log("Call watcher on.");
    }

    let mut cmd = Command::new(&scrcpy);
    // Auto quality: native resolution, highest refresh rate the phone's display supports.
    // User args (after `--`) override these.
    let (size, fps) = detect_display(&adb, &serial);
    log(&format!("Phone display: {} @ up to {fps} fps", size.as_deref().unwrap_or("unknown size")));
    let bitrate = if fps > 60 { "40M" } else { "24M" };
    cmd.args(["--stay-awake", "--window-title", "PhoneBridge", "--max-fps", &fps.to_string(), "--video-bit-rate", bitrate]);
    if let Some(s) = &serial {
        cmd.arg("-s").arg(s);
    }
    if no_audio {
        cmd.arg("--no-audio");
    }
    cmd.args(&extra);
    let _ = cmd.status();
    stop.store(true, Ordering::Relaxed);
}
