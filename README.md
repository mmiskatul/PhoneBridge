# PhoneBridge

[![Release](https://img.shields.io/github/v/release/mmiskatul/PhoneBridge?style=flat-square&color=black)](https://github.com/mmiskatul/PhoneBridge/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-black?style=flat-square)](LICENSE)
![Platforms](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-black?style=flat-square)

**Free, open-source phone mirroring for your computer.** Plug in your phone, choose how it should look, press **Start mirroring**, and your phone appears live in its own window that you can click, scroll and control. No account, no subscription, no cloud: everything stays between your phone and your computer.

**Latest version: [v0.1.3](https://github.com/mmiskatul/PhoneBridge/releases/latest)** · [See all versions](#release-history) (v0.1.0, v0.1.1, v0.1.2, v0.1.3)

<p align="center">
  <img src="docs/images/connected.png" alt="PhoneBridge main window" width="760">
</p>

## Contents
- [Features](#features)
- [Download](#download)
- [Install](#install): [Windows](#windows) · [macOS](#macos) · [Linux](#linux) · [Command line](#command-line-cli)
- [Set up your phone](#set-up-your-phone)
- [Using PhoneBridge](#using-phonebridge) · [Using it in OBS](#using-phonebridge-in-obs-or-other-recording-software)
- [iPhone](#iphone)
- [Troubleshooting](#troubleshooting)
- [Update and uninstall](#update-and-uninstall)
- [Release history](#release-history) (v0.1.0, v0.1.1, v0.1.2, v0.1.3)
- [Build from source](#build-from-source)
- [Known limits](#known-limits)

## Features
- **Android over USB:** your phone's full resolution (for example 1440×3200) at up to its refresh rate (for example 120 fps).
- **Control from the computer:** click, drag and scroll in the mirror window to use the phone. Back and Home are one click away.
- **Phone sound on your computer.**
- **Picks the right "maximum" for you:** it measures how fast your USB cable really is and never offers a sharpness your cable can't carry.
- **Window follows your phone:** rotate the phone and the window rotates with it, growing and shrinking around its own center so it stays where you put it.
- **Plug and play:** open the app with the phone connected. It asks the phone for permission automatically.
- Screenshots straight from the main window or with **Ctrl + S**.
- **Real installers** for Windows (`.exe`), macOS (`.dmg`) and Linux (`.deb`, `.rpm`, `.AppImage`).
- **iPhone** wireless mirroring through AirPlay.
- On Windows the app is **self-contained**: `adb` and the phone-side server are built in.

## Download
Get the latest version from the **[Releases page](https://github.com/mmiskatul/PhoneBridge/releases/latest)**. The easiest way is the **installer** for your system:

| Your system | Installer (recommended) |
|---|---|
| **Windows** 10 / 11 (64-bit) | [`PhoneBridge-Setup.exe`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-Setup.exe) |
| **macOS** Apple Silicon (M1, M2, M3, M4) | [`PhoneBridge-macos-arm64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-macos-arm64.dmg) |
| **macOS** Intel | [`PhoneBridge-macos-x64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-macos-x64.dmg) |
| **Linux** Debian, Ubuntu, Mint | [`PhoneBridge-linux-x64.deb`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-linux-x64.deb) |
| **Linux** Fedora, openSUSE | [`PhoneBridge-linux-x64.rpm`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-linux-x64.rpm) |
| **Linux** any distribution | [`PhoneBridge-linux-x64.AppImage`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/PhoneBridge-linux-x64.AppImage) |

Prefer a portable folder or a terminal tool? Those are on the same page:

| System | Portable app (no installer) | Command line |
|---|---|---|
| **Windows** | [`phonebridge-app-windows-x64.zip`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-app-windows-x64.zip) | [`phonebridge-windows-x64.zip`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-windows-x64.zip) |
| **macOS** Apple Silicon | [`phonebridge-app-macos-arm64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-app-macos-arm64.tar.gz) | [`phonebridge-macos-arm64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-macos-arm64.tar.gz) |
| **macOS** Intel | [`phonebridge-app-macos-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-app-macos-x64.tar.gz) | [`phonebridge-macos-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-macos-x64.tar.gz) |
| **Linux** x86-64 | [`phonebridge-app-linux-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-app-linux-x64.tar.gz) | [`phonebridge-linux-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/latest/download/phonebridge-linux-x64.tar.gz) |

> **Status:** Windows is the most tested system. The macOS and Linux installers are built automatically on every change, but have had much less real-world testing. Please [report problems](https://github.com/mmiskatul/PhoneBridge/issues).

> **"Unknown publisher" warnings:** the installers aren't code-signed yet, so Windows and macOS will ask you to confirm the first run. The steps for each system are below.

## Install

### Windows
**With the installer (recommended)**
1. Download **`PhoneBridge-Setup.exe`** from the table above.
2. Double-click it. If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway** (the app isn't code-signed yet).
3. Follow the wizard. You can choose a desktop shortcut. It installs only for you, so **no administrator rights are needed**.
4. Open **PhoneBridge** from the Start menu.

It installs to `%LOCALAPPDATA%\PhoneBridge`, adds PhoneBridge to **Settings › Apps**, and updating is just running a newer installer.

**Without the installer (portable zip)**
1. Download **`phonebridge-app-windows-x64.zip`**, right-click it › **Properties** › tick **Unblock** › **OK**.
2. Right-click the zip › **Extract All…**, open the folder, click the address bar, type `powershell` and press Enter, then run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File install.ps1
   ```

**Good to know**
- Windows 10 needs the free *Microsoft Edge WebView2 Runtime* (Windows 11 already has it): <https://developer.microsoft.com/microsoft-edge/webview2/>
- Nothing else is needed: `adb` and the phone-side server are inside the app.

### macOS
**With the disk image (recommended)**
1. Pick the right download: **Apple menu › About This Mac**. If it says *Chip: Apple M…* take **arm64**, if it says *Processor: Intel* take **x64**.
2. Open the `.dmg` and drag **PhoneBridge** into **Applications**.
3. The first time, **right-click** PhoneBridge in Applications and choose **Open**, then **Open** again. macOS asks because the app isn't signed yet. If it says the app is "damaged", open **Terminal** and run:
   ```bash
   xattr -dr com.apple.quarantine /Applications/PhoneBridge.app
   ```

On first start the app downloads Android's `adb` tool (about 10 MB) into `~/.phonebridge/tools`. macOS 13 or newer is recommended, because the app uses the system web view's video decoder.

**Without the installer:** download the `phonebridge-app-macos-*.tar.gz`, extract it, run `xattr -dr com.apple.quarantine .` in that folder, then `./phonebridge-app`.

### Linux
Pick **one**:

- **Debian, Ubuntu, Mint** (`.deb`): it installs the libraries it needs by itself.
  ```bash
  sudo apt install ./PhoneBridge-linux-x64.deb
  ```
- **Fedora, openSUSE** (`.rpm`):
  ```bash
  sudo dnf install ./PhoneBridge-linux-x64.rpm
  ```
- **Any distribution** (`.AppImage`, nothing to install):
  ```bash
  chmod +x PhoneBridge-linux-x64.AppImage
  ./PhoneBridge-linux-x64.AppImage
  ```
  If it says it can't run, install FUSE 2 (`sudo apt install libfuse2`) or start it with `--appimage-extract-and-run`.

After a `.deb` or `.rpm` install, open **PhoneBridge** from your applications menu, or run `phonebridge-app` in a terminal.

If your phone is never detected, allow USB access for Android devices (the "udev rules"):
```bash
# Debian / Ubuntu
sudo apt install android-sdk-platform-tools-common
# then unplug and replug the phone
```
On other distributions, install the package called `android-udev-rules` or `android-tools`. On first start the app downloads Android's `adb` tool (about 10 MB) into `~/.phonebridge/tools`.

> **Linux note:** the app's window uses WebKitGTK. Live video relies on the web view's built-in video decoder, which some WebKitGTK versions don't provide. If the mirror window stays black on your system, use the **command line** version below, which uses the standard scrcpy window.

**Portable archive:** `phonebridge-app-linux-x64.tar.gz` (extract it, install the libraries `libwebkit2gtk-4.1-0 libgtk-3-0` yourself, run `./phonebridge-app`).

### Command line (CLI)
The command-line version opens the standard scrcpy window. It downloads `adb` and `scrcpy` for you on the first run and works on every system.

**Option 1. Download:** get `phonebridge-<system>` from the table above, extract it and run `phonebridge`.

**Option 2. Install with Rust** (any system):
```bash
# 1. install Rust from https://rustup.rs
# 2. then:
git clone https://github.com/mmiskatul/PhoneBridge.git
cd PhoneBridge
cargo install --path .        # installs the `phonebridge` command
phonebridge                   # mirror the connected Android phone
```

| Command | What it does |
|---|---|
| `phonebridge` | Mirror at native resolution and the highest refresh rate |
| `phonebridge --wifi` | Switch the USB phone to wireless ADB, then unplug |
| `phonebridge --iphone` | Receive an iPhone over AirPlay (needs UxPlay) |
| `phonebridge --no-audio` | Screen only |
| `phonebridge --no-calls` | Turn off the incoming-call alert |
| `phonebridge -s SERIAL` | Pick a device when several are connected |
| `phonebridge -- --video-bit-rate 40M` | Pass any option through to scrcpy |

## Set up your phone
Do this once. It takes about a minute.

1. **Turn on Developer options.** Settings › About phone › tap **Build number** 7 times. (On some phones it's under Software information.)
2. **Turn on USB debugging.** Settings › Developer options › **USB debugging**.
3. **Plug in the USB cable.** Use a good data cable, not a charge-only one.
4. When the phone asks **"Allow USB debugging?"**, tick **Always allow from this computer** and tap **Allow**.

PhoneBridge asks the phone for permission by itself as soon as it's plugged in. If you tapped "Deny" by mistake, it asks again every few seconds.

<p align="center">
  <img src="docs/images/connect.png" alt="Waiting for a phone" width="46%">
  <img src="docs/images/allow.png" alt="Asking the phone for permission" width="46%">
</p>

## Using PhoneBridge
1. Open **PhoneBridge** with the phone connected.
2. Click **How should it look?** (a pop-up opens next to it) and choose one:

   | Choice | Good for | Picture size | Smoothness | Sharpness |
   |---|---|---|---|---|
   | **Best picture** (default) | Watching, showing your screen | Your phone's full size | Your phone's best | Your cable's best |
   | **Balanced** | Everyday use | Full HD | Your phone's best | 24 Mbps |
   | **Fast response** | Games, typing, quick reactions | Full HD | 60 per second | 12 Mbps |
   | **Battery saver** | Long sessions | HD | 30 per second | 6 Mbps |

3. Press **Start mirroring**. Your phone opens in its own window.

<p align="center"><img src="docs/images/preset_pop.png" alt="Choosing how it should look" width="70%"></p>

**More options** sits right under it, so everything is visible at once. It lets you change each part yourself:

- **Picture size:** lists the exact sizes for *your* phone, for example `Max · 1440×3200`, `QHD · 1152×2560`, `Full HD · 864×1920`. Smaller is faster.
- **Smoothness:** how many pictures per second. Your phone's best is shown (for example 120).
- **Sharpness:** how much detail is sent. **Max** is measured from your real USB cable (the speed is shown with your phone's details), so it never promises more than the cable can carry. A faster cable or port allows more.
- **Phone sound:** a switch in the main window. It plays the phone's audio on the computer.

### The mirror window
The mirror window is just your phone, nothing else. When you rotate the phone, the window rotates with it: tall for portrait, wide and big for landscape. It resizes **around its own center**, so it grows and shrinks equally on the left and right (and top and bottom) instead of from one corner, and it never moves off the screen.

<p align="center">
  <img src="docs/images/mirror_p.png" alt="Mirror window, portrait" width="26%">
  &nbsp;&nbsp;
  <img src="docs/images/mirror_l.png" alt="Mirror window, landscape" width="64%">
</p>

| Action | How |
|---|---|
| Tap, drag, scroll | Click, drag, mouse wheel |
| **Back** | Right-click, or **Esc** / **Backspace** |
| **Home** | Middle-click, or the **Home** key |
| **Recent apps** | **Ctrl + R** |
| **Screenshot** | **Ctrl + S** (saved in *Pictures › PhoneBridge*) |
| Sound on / off | **M** |
| **Stop mirroring** | Close the window |

### Using PhoneBridge in OBS (or other recording software)
Add a **Window Capture** source and pick **`[PhoneBridge.exe]: PhoneBridge - Screen`**. The picture is just the phone, with no toolbar or borders around it.

Because the window changes size when you rotate the phone, keep it centered on your canvas like this:
1. Right-click the source › **Transform** › **Edit Transform**.
2. Set **Positional Alignment** to **Center**.
3. Set **Position** to half your canvas size (for example **960 × 540** on a 1920×1080 canvas).

OBS anchors a Window Capture at its top-left corner by default, which is why a bigger window would otherwise grow toward the right.

## iPhone
iPhones don't allow USB debugging, so PhoneBridge uses **AirPlay**: your computer pretends to be an AirPlay screen, and your iPhone mirrors to it over Wi-Fi.

<p align="center"><img src="docs/images/iphone.png" alt="iPhone mode" width="70%"></p>

1. Install the free **[UxPlay](https://github.com/FDH2/UxPlay)** receiver:
   - **macOS:** `brew install uxplay`
   - **Linux (Debian / Ubuntu):** `sudo apt install uxplay`
   - **Windows:** UxPlay has no ready-made Windows download. You need to build it yourself (see its page) and install *Apple Bonjour* (it comes with iTunes).
2. In PhoneBridge, switch to **iPhone** and press **Start receiver**.
3. On the iPhone: **Control Center › Screen Mirroring › PhoneBridge**.

Both devices must be on the **same Wi-Fi**. iPhone mirroring is wireless, so it's less sharp than the Android USB connection.

## Troubleshooting

| Problem | What to try |
|---|---|
| **"No phone connected"** | Use a data cable (not charge-only). Check *USB debugging* is on. On the phone, pull down the notification and set USB mode to **File transfer**. Try another USB port. |
| **"Tap Allow on your phone"** | Unlock the phone. A box "Allow USB debugging?" should appear. Tick *Always allow* and tap **Allow**. If there's no box, unplug and replug the cable. |
| **Picture is blocky or soft** | Choose **Best picture**, and in *More options* set *Picture size* to the top entry and *Sharpness* to **Max**. |
| **Picture is delayed (lag)** | Choose **Fast response**. A faster USB port (blue, USB 3) and a good cable help a lot. |
| **No sound** | Phone sound needs Android 11 or newer, and the switch must be on *before* you press Start. Click once inside the mirror window (browsers wait for a click before playing sound), and press **M** if it was muted. |
| **Black window for one app** | Some apps (banking, some video apps) block screen capture on purpose. This can't be changed. |
| **"Windows protected your PC" (SmartScreen)** | The app isn't code-signed yet. Click **More info**, then **Run anyway**. To avoid it, unblock the zip before extracting (right-click › Properties › Unblock). |
| **PowerShell says the script is "not digitally signed" or from an "untrusted publisher"** | The script still has the "downloaded from the internet" mark. Run the install command exactly as shown (it uses `-ExecutionPolicy Bypass`), or first run `Get-ChildItem -Recurse \| Unblock-File` in the extracted folder. |
| **In OBS the phone grows to the right when I rotate** | OBS anchors the source at its top-left corner. Set the source's **Positional Alignment** to **Center** (see [Using PhoneBridge in OBS](#using-phonebridge-in-obs-or-other-recording-software)). |
| **AppImage won't start (Linux)** | Install FUSE 2 (`sudo apt install libfuse2`), or run it with `--appimage-extract-and-run`. |
| **Window doesn't open (Linux)** | Your WebKitGTK may lack the video decoder. Use the [command line](#command-line-cli) version. |
| **Phone shows "Unauthorized" again** | Android turns USB permission off after a while unless you ticked *Always allow*. Tick it. |
| **Max sharpness is lower than I expected** | The number comes from a real speed test of your cable. A faster cable or a USB 3 port raises it. |

Still stuck? [Open an issue](https://github.com/mmiskatul/PhoneBridge/issues) and say your system, phone model, and what you see.

## Update and uninstall
**Update:** download the newest installer from [Releases](https://github.com/mmiskatul/PhoneBridge/releases/latest) and run it. Your settings are kept.

**Uninstall**
- **Windows:** **Settings › Apps › Installed apps › PhoneBridge › Uninstall**. (Portable install: delete `%LOCALAPPDATA%\PhoneBridge` and the shortcuts.)
- **macOS:** drag PhoneBridge from Applications to the Bin, and delete `~/.phonebridge`.
- **Linux:** `sudo apt remove phone-bridge` for the `.deb`, `sudo dnf remove phone-bridge` for the `.rpm`; for the AppImage just delete the file. Optionally delete `~/.phonebridge`.

## Release history
Every version, oldest first. Click a version to open or close it. The newest version (open below) is always on the [Releases page](https://github.com/mmiskatul/PhoneBridge/releases/latest). Dates are UTC.

| Version | Date | In short | Files |
|---|---|---|---|
| [**v0.1.0**](https://github.com/mmiskatul/PhoneBridge/releases/tag/v0.1.0) | 6 Dec 2026 | First release | Portable apps and command-line tool |
| [**v0.1.1**](https://github.com/mmiskatul/PhoneBridge/releases/tag/v0.1.1) | 6 Dec 2026 | Real installers for every system, one-place layout, app icon | Installers, portable apps, command-line tool |
| [**v0.1.2**](https://github.com/mmiskatul/PhoneBridge/releases/tag/v0.1.2) | 6 Dec 2026 | The window rotates around its own center | Installers, portable apps, command-line tool |
| [**v0.1.3**](https://github.com/mmiskatul/PhoneBridge/releases/tag/v0.1.3) | 6 Dec 2026 | Documentation update, same app as v0.1.2 | Installers, portable apps, command-line tool |

<details>
<summary><b>v0.1.0</b>: first release · 6 Dec 2026</summary>

The first public version of PhoneBridge.

- **Android mirroring over USB** at the phone's full resolution and refresh rate, in its own window, with phone sound on the computer.
- **Control from the computer:** click, drag and scroll in the mirror window. The mirror window is just the phone, with no toolbar (right-click Back, middle-click Home, Ctrl+R Recent apps, Ctrl+S Screenshot, M sound), and it follows the phone when it rotates.
- **Settings in plain words:** Best picture, Balanced, Fast response and Battery saver (opened from pop-ups), plus exact picture sizes for your phone.
- **Max sharpness from a real speed test of your USB cable**, so it never asks for more than the cable can carry.
- **Faster and sharper mirroring:** real-time encoder settings, dropping stale frames so you always see the newest picture, and the H.264 High profile for the quality presets.
- **OBS-style look:** Open Sans font, OBS-like dark colors, a blue highlight, square corners and compact controls, with a summary card for your phone.
- **Plug and play:** the app asks the phone for permission by itself, then waits for you to press **Start mirroring**.
- **More sources:** the back or front camera, or one single app in its own window.
- **iPhone** mirroring over AirPlay (needs UxPlay), and the `phonebridge` command-line tool.
- On Windows the app is self-contained: `adb` and the phone-side server are built in.

Files: [`phonebridge-app-windows-x64.zip`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.0/phonebridge-app-windows-x64.zip) · [`phonebridge-app-macos-arm64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.0/phonebridge-app-macos-arm64.tar.gz) · [`phonebridge-app-macos-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.0/phonebridge-app-macos-x64.tar.gz) · [`phonebridge-app-linux-x64.tar.gz`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.0/phonebridge-app-linux-x64.tar.gz), and the command-line tool for each system. There were no installers yet.

</details>

<details>
<summary><b>v0.1.1</b>: installers, one-place layout, app icon · 6 Dec 2026</summary>

- **Real installers for every system:** `PhoneBridge-Setup.exe` (Windows), a `.dmg` for macOS (Apple Silicon and Intel), and a `.deb`, `.rpm` and `.AppImage` for Linux. Windows help for the SmartScreen and PowerShell warnings was added to this README.
- **Everything in one place:** **More options** (Picture size, Smoothness, Sharpness) now sits directly under your phone's details in the main window instead of in a pop-up, with **How should it look?** right under the details. The USB cable note was dropped, because the speed is already shown with the phone's details.
- **Start mirroring** and **Screenshot** share one row.
- **App icon everywhere:** the real icon (a bold B over a bridge arch) in the app's header and on the taskbar button, and the installer refreshes Windows' icon cache.
- **First version of rotation around the center:** the mirror window resizes around its own center when the phone rotates.
- **Removed:** More sources (the cameras and the single-app picker).

Files: [`PhoneBridge-Setup.exe`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-Setup.exe) · [`PhoneBridge-macos-arm64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-macos-arm64.dmg) · [`PhoneBridge-macos-x64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-macos-x64.dmg) · [`PhoneBridge-linux-x64.deb`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-linux-x64.deb) · [`PhoneBridge-linux-x64.rpm`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-linux-x64.rpm) · [`PhoneBridge-linux-x64.AppImage`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.1/PhoneBridge-linux-x64.AppImage), plus the portable apps and command-line tool.

</details>

<details>
<summary><b>v0.1.2</b>: rotation around the center · 6 Dec 2026</summary>

A small fix for the mirror window.

- **The mirror window now rotates around its own center.** When you rotate the phone, the window grows or shrinks equally on the left and right (and top and bottom) and stays where it was, instead of growing from one side. The resize waits until Windows has finished before re-centering, so it lands exactly in the middle.
- **A new mirror window opens centered** on the screen.
- Includes everything from v0.1.1.

Files: [`PhoneBridge-Setup.exe`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-Setup.exe) · [`PhoneBridge-macos-arm64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-macos-arm64.dmg) · [`PhoneBridge-macos-x64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-macos-x64.dmg) · [`PhoneBridge-linux-x64.deb`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-linux-x64.deb) · [`PhoneBridge-linux-x64.rpm`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-linux-x64.rpm) · [`PhoneBridge-linux-x64.AppImage`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.2/PhoneBridge-linux-x64.AppImage), plus the portable apps and command-line tool.

</details>

<details open>
<summary><b>v0.1.3</b> (latest): documentation update · 6 Dec 2026</summary>

A documentation release. **The app is the same as v0.1.2**; only the version number changes.

- **Release history in the README:** every version is listed, oldest first, each one collapsible, with direct download links.
- **Using PhoneBridge in OBS:** a new section that explains how to keep the phone centered when it rotates.
- **Install steps lead with the installers** for Windows, macOS and Linux, with the first-run warning steps.
- **Build from source** now shows how to build every installer yourself, and the known limits were updated.

Files: [`PhoneBridge-Setup.exe`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-Setup.exe) · [`PhoneBridge-macos-arm64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-macos-arm64.dmg) · [`PhoneBridge-macos-x64.dmg`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-macos-x64.dmg) · [`PhoneBridge-linux-x64.deb`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-linux-x64.deb) · [`PhoneBridge-linux-x64.rpm`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-linux-x64.rpm) · [`PhoneBridge-linux-x64.AppImage`](https://github.com/mmiskatul/PhoneBridge/releases/download/v0.1.3/PhoneBridge-linux-x64.AppImage), plus the portable apps and command-line tool.

</details>

## Build from source
You need [Rust](https://rustup.rs). On Linux also install:
`libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libayatana-appindicator3-dev`.

```bash
git clone https://github.com/mmiskatul/PhoneBridge.git
cd PhoneBridge
cargo build --release -p phonebridge-app    # the app   -> target/release/phonebridge-app
cargo build --release                       # the CLI   -> target/release/phonebridge
```

On Windows, `installer/install.ps1` installs the app you just built.

**Build the installers yourself**

| System | How |
|---|---|
| Windows `PhoneBridge-Setup.exe` | Install [Inno Setup](https://jrsoftware.org/isinfo.php), build the app, then run `iscc installer\PhoneBridge.iss`. The file appears in `dist/`. |
| macOS `.dmg` | `npm install -g @tauri-apps/cli@2`, then `tauri build --bundles dmg` |
| Linux `.deb` / `.rpm` | `npm install -g @tauri-apps/cli@2`, then `tauri build --bundles deb,rpm` |
| Linux `.AppImage` | `tauri build --bundles appimage` |

The macOS and Linux installers are written to `target/release/bundle/`.

| Folder | Purpose |
|---|---|
| `src/` | Core library and the `phonebridge` command-line tool |
| `src-tauri/` | The desktop app (Tauri, Rust) with the bundled `adb` and phone-side server |
| `ui/` | The app's interface (plain HTML, CSS and JavaScript) |
| `installer/` | Windows install script and the Inno Setup installer script |
| `.github/workflows/` | Builds for every system and publishes releases |
| `docs/images/` | Screenshots used in this README |
| `site/` | Download page for the project website |

Releases are built automatically by GitHub Actions: pushing a tag like `v0.1.2` builds the app, the portable archives, the command-line tool and every installer for all systems, and attaches the files to a release. See what changed in each version on the [Releases page](https://github.com/mmiskatul/PhoneBridge/releases).

## Known limits
- **Phone call audio** can't be captured by any computer app on Android. PhoneBridge alerts you to incoming calls and opens Phone Link on Windows, so you can answer with your headset over Bluetooth.
- **Your computer's microphone can't be sent into the phone** on a normal (non-rooted) Android phone.
- iPhone mirroring is wireless (AirPlay) and needs UxPlay.
- Recording is only available in the command-line version, for example `phonebridge -- --record=video.mp4`.
- The installers and apps aren't code-signed yet, so Windows and macOS ask you to confirm the first run.
- macOS and Linux have had little real-world testing so far.
- The screenshots in this README show the real interface with sample content, not a real phone.

## Credits and license
MIT licensed, see [LICENSE](LICENSE). PhoneBridge builds on [scrcpy](https://github.com/Genymobile/scrcpy) and Android `adb` (Apache-2.0), and optionally [UxPlay](https://github.com/FDH2/UxPlay). Bundled components are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
