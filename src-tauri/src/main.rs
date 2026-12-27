#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod boss;
mod site;
use tauri::{WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::ShortcutState;

fn main() {
    tauri::Builder::default()
        .manage(boss::BossKey::default())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, event| {
                    if event.state == ShortcutState::Pressed {
                        boss::toggle(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            boss::bind_boss_key,
            site::open_site,
            site::set_reader_fade,
            site::reader_frame
        ])
        .setup(|app| {
            let launcher = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("HushZlibReader")
                .inner_size(340.0, 161.0)
                .min_inner_size(300.0, 100.0)
                .center();
            #[cfg(windows)]
            let launcher = launcher.data_directory(profile()?);
            let window = launcher.build()?;
            #[cfg(windows)]
            boss::disable_transitions(&window);
            #[cfg(not(windows))]
            let _ = window;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Could not run HushZlibReader");
}

#[cfg(windows)]
fn profile() -> std::io::Result<std::path::PathBuf> {
    // Keep WebView2 cookies and caches next to the portable executable by default.
    let dir = match std::env::var_os("WEBVIEW2_USER_DATA_FOLDER") {
        Some(path) => std::path::PathBuf::from(path),
        None => std::env::current_exe()?.with_file_name("HushZlibReader.data"),
    };
    std::fs::create_dir_all(&dir)?;
    // WebView2 on Windows 10 fails to persist cookies when the user-data
    // directory has the verbatim prefix added by std::fs::canonicalize.
    dunce::canonicalize(dir)
}
