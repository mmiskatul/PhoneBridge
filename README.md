# PhoneBridge

Free, open-source phone mirroring for Windows, macOS and Linux. Plug in your phone, press **Start mirroring**, and it appears live in its own window that you can click, scroll and control. No account, no subscription, no cloud.

- **Android:** over a USB cable. Native resolution up to your phone's refresh rate (for example 1440×3200 at 120 fps). Phone sound plays on your PC. Click, drag and scroll in the mirror window to use the phone.
- **iPhone:** wireless through AirPlay (needs the free [UxPlay](https://github.com/FDH2/UxPlay) receiver).
- **Plug and play:** open the app with the phone connected. It asks the phone for permission. Tap **Allow**, choose how it should look (Best picture, Balanced, Fast response or Battery saver) and press **Start mirroring**.
- Screenshots, back and front camera as sources, or open a single app in its own window.
- On Windows the app is self-contained: `adb` and the phone-side server are built in, nothing else to install.

## Install

### Windows (app)
1. Download the latest Windows zip from the [Releases](../../releases) page (or build it yourself, see below).
2. Unzip it and run `install.ps1`:
   ```powershell
   powershell -ExecutionPolicy Bypass -File install.ps1
   ```
   This copies PhoneBridge to `%LOCALAPPDATA%\PhoneBridge` and adds **PhoneBridge** to your desktop and Start menu. No administrator rights needed.

### macOS and Linux (app)
Download the archive for your system from [Releases](../../releases), extract it and run `phonebridge-app`. On first run the app downloads Android `adb` (about 10 MB) automatically.

Linux also needs the web view libraries: `sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0` (Debian/Ubuntu).

### Command line (any system)
The CLI mirrors with the standard scrcpy window and downloads `adb` and `scrcpy` for you on first run.

```bash
# install Rust first: https://rustup.rs
git clone https://github.com/mmiskatul/PhoneBridge.git
cd PhoneBridge
cargo install --path .        # installs the `phonebridge` command
phonebridge                   # mirror the connected Android phone
```

CLI options:

| Command | What it does |
|---|---|
| `phonebridge` | Mirror with automatic quality (native resolution, max refresh rate) |
| `phonebridge --wifi` | Switch the USB phone to wireless ADB, then unplug |
| `phonebridge --iphone` | Receive an iPhone over AirPlay (needs UxPlay) |
| `phonebridge --no-audio` | Screen only |
| `phonebridge --no-calls` | Turn off the incoming-call alert |
| `phonebridge -s SERIAL` | Choose a device when several are connected |
| `phonebridge -- --video-bit-rate 40M` | Pass any option through to scrcpy |

## Mirror window controls
The mirror window is just the phone screen, with no toolbar. When the phone rotates, the window rotates with it.

| Action | How |
|---|---|
| Tap / drag / scroll | Click, drag, mouse wheel |
| Back | Right-click, or Esc / Backspace |
| Home | Middle-click, or the Home key |
| Recent apps | Ctrl+R |
| Screenshot | Ctrl+S |
| Sound on/off | M |
| Stop mirroring | Close the window |

## Set up your Android phone (once)
1. Settings › About phone › tap **Build number** 7 times.
2. Settings › Developer options › turn on **USB debugging**.
3. Plug in the USB cable. When the phone asks **Allow USB debugging?**, tick **Always allow from this computer** and tap **Allow**.

## Set up iPhone
1. Install UxPlay and, on Windows, Apple Bonjour (it comes with iTunes). Mac: `brew install uxplay`. Linux: `sudo apt install uxplay`.
2. In PhoneBridge choose **iPhone** and press **Start receiver**.
3. On the iPhone: Control Center › Screen Mirroring › **PhoneBridge**. Both devices must be on the same Wi-Fi.

## Build from source
Requirements: [Rust](https://rustup.rs). Linux also needs `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libayatana-appindicator3-dev`.

```bash
cargo build --release -p phonebridge-app   # the desktop app  -> target/release/phonebridge-app
cargo build --release                      # the CLI          -> target/release/phonebridge
```

On Windows, `installer/install.ps1` installs the app you just built.

## Known limits
- **Phone call audio** cannot be captured by any PC app on Android. PhoneBridge alerts you to incoming calls and opens Phone Link on Windows, so you can answer with your PC headset over Bluetooth.
- **Your PC microphone cannot be sent into the phone** on a normal (non-rooted) Android phone. Use Bluetooth hands-free (Phone Link) for calls.
- Recording and the separate scrcpy window need the optional scrcpy download (Tools menu in the CLI).
- iPhone mirroring is wireless and lower quality than the Android cable connection; per-app and camera sources are Android only.
- macOS and Linux builds are compiled by CI but have had little testing.

## Project layout
| Path | Purpose |
|---|---|
| `src/` | Core library and the `phonebridge` command-line tool |
| `src-tauri/` | Desktop app (Tauri, Rust) and the bundled adb / phone server |
| `ui/` | The app's interface (plain HTML, CSS, JavaScript) |
| `installer/` | Windows install script |
| `site/` | Download page for the project website |

## License
MIT. Bundled third-party components are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
