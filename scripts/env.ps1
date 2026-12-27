# Dot-source in PowerShell 7 before running pnpm, cargo or the desktop app.
$cache = Join-Path (Split-Path $PSScriptRoot -Parent) '.cache'
foreach ($name in 'tmp','local','roaming','pnpm','npm','webview','tauri','corepack','xdg') {
  New-Item -ItemType Directory -Force -Path (Join-Path $cache $name) | Out-Null
}
$env:TEMP = $env:TMP = $env:TMPDIR = "$cache\tmp"
$env:LOCALAPPDATA = "$cache\local"
$env:APPDATA = "$cache\roaming"
$env:XDG_CACHE_HOME = "$cache\xdg"
$env:COREPACK_HOME = "$cache\corepack"
$env:npm_config_cache = "$cache\npm"
$env:pnpm_config_cache_dir = "$cache\pnpm"
$env:TAURI_DIR = "$cache\tauri"
$env:WEBVIEW2_USER_DATA_FOLDER = "$cache\webview"
$env:CARGO_TARGET_DIR = Join-Path (Split-Path $PSScriptRoot -Parent) 'src-tauri\target'
if ((Get-Item $PSScriptRoot).PSDrive.Name -eq 'E') {
  $env:CARGO_HOME = 'E:\develop\cargo'
  $env:RUSTUP_HOME = 'E:\develop\rustup'
  $env:PNPM_HOME = 'E:\develop\pnpm'
  $env:pnpm_config_store_dir = 'E:\develop\pnpm\store'
}
