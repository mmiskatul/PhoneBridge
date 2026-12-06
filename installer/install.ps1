# PhoneBridge installer for Windows (per-user, no admin needed).
# Run: powershell -ExecutionPolicy Bypass -File install.ps1
$ErrorActionPreference = 'Stop'
$src  = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA 'PhoneBridge'
New-Item -ItemType Directory -Force $dest | Out-Null

function Find-Src($name) {
    foreach ($p in @((Join-Path $src $name), (Join-Path $src "..\target\release\$name"))) { if (Test-Path $p) { return $p } }
    throw "Missing $name"
}
Get-Process -Name 'PhoneBridge','phonebridge-app' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
Copy-Item (Find-Src 'phonebridge-app.exe') (Join-Path $dest 'PhoneBridge.exe') -Force
try { Copy-Item (Find-Src 'phonebridge.exe') (Join-Path $dest 'phonebridge-cli.exe') -Force } catch {}
Remove-Item (Join-Path $dest 'phonebridge-gui.exe') -Force -ErrorAction SilentlyContinue

$shell = New-Object -ComObject WScript.Shell
foreach ($t in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'PhoneBridge.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'PhoneBridge.lnk'))) {
    $s = $shell.CreateShortcut($t)
    $s.TargetPath = Join-Path $dest 'PhoneBridge.exe'
    $s.WorkingDirectory = $dest
    $s.IconLocation = (Join-Path $dest 'PhoneBridge.exe') + ',0'
    $s.Description = 'PhoneBridge - phone mirroring'
    $s.Save()
}
# Make Windows pick up the new icon instead of a stale cached one.
try { & "$env:SystemRoot\System32\ie4uinit.exe" -ClearIconCache; & "$env:SystemRoot\System32\ie4uinit.exe" -show } catch {}
Write-Host "Installed to $dest. Open PhoneBridge from the Start menu or desktop."
