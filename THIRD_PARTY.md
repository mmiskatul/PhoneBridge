# Third-party components

PhoneBridge bundles these open-source components (both Apache License 2.0):

- **scrcpy server** (`src-tauri/resources/scrcpy-server`), from https://github.com/Genymobile/scrcpy, runs on the phone to capture the screen.
- **Android Platform-Tools `adb`** (`src-tauri/resources/adb.exe`, `AdbWinApi.dll`, `AdbWinUsbApi.dll`), from https://developer.android.com/tools/releases/platform-tools, used on Windows to talk to the phone.

- **Open Sans** font (`ui/fonts/OpenSans.ttf`), by Steve Matteson, from Google Fonts. SIL Open Font License 1.1.

Optional: UxPlay (GPL-3.0) is used for iPhone AirPlay mirroring if the user installs it separately.
