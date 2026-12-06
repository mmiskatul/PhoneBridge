; PhoneBridge Windows installer (Inno Setup). Per-user install, no administrator rights needed.
#ifndef AppVersion
  #define AppVersion "0.1.1"
#endif

[Setup]
AppId={{6F3D2B9A-4C1E-4B7A-9E55-3A2D7C0F1B84}
AppName=PhoneBridge
AppVersion={#AppVersion}
AppVerName=PhoneBridge {#AppVersion}
AppPublisher=mmiskatul
AppPublisherURL=https://github.com/mmiskatul/PhoneBridge
AppSupportURL=https://github.com/mmiskatul/PhoneBridge/issues
AppUpdatesURL=https://github.com/mmiskatul/PhoneBridge/releases
DefaultDirName={localappdata}\PhoneBridge
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=PhoneBridge-Setup
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\PhoneBridge.exe
UninstallDisplayName=PhoneBridge
LicenseFile=..\LICENSE
Compression=lzma2/ultra
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "..\target\release\phonebridge-app.exe"; DestDir: "{app}"; DestName: "PhoneBridge.exe"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD_PARTY.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\PhoneBridge"; Filename: "{app}\PhoneBridge.exe"; IconFilename: "{app}\PhoneBridge.exe"
Name: "{autodesktop}\PhoneBridge"; Filename: "{app}\PhoneBridge.exe"; IconFilename: "{app}\PhoneBridge.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\PhoneBridge.exe"; Description: "Open PhoneBridge"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{%USERPROFILE}\.phonebridge"
