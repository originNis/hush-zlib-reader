#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod resume;
mod site;
use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            site::open_site,
            resume::last_page,
            site::reader_frame
        ])
        .setup(|app| {
            let launcher = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("HushZlibReader")
                .inner_size(520.0, 480.0)
                .min_inner_size(420.0, 450.0)
                .center();
            #[cfg(windows)]
            let launcher = launcher.data_directory(profile()?);
            launcher.build()?;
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
    dir.canonicalize()
}
