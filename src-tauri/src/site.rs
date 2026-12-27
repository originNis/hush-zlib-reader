use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

static NEXT: AtomicUsize = AtomicUsize::new(0);

fn site_url(address: &str) -> Result<Url, String> {
    let url = Url::parse(address).map_err(|_| "无效地址")?;
    if url.scheme() != "https"
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("请使用不含账号、参数或锚点的 HTTPS 入口。".into());
    }
    Ok(url)
}

#[tauri::command]
pub async fn open_site(window: WebviewWindow, address: String) -> Result<(), String> {
    if window.label() != "main" {
        return Err("只允许从启动页打开书库".into());
    }
    let url = site_url(&address)?;
    open_reader(window.app_handle(), url).map_err(|e| e.to_string())?;
    window.hide().map_err(|e| e.to_string())
}

fn open_reader(app: &AppHandle, url: Url) -> tauri::Result<WebviewWindow> {
    let label = format!("reader-{}", NEXT.fetch_add(1, Ordering::Relaxed));
    let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(url))
        .title("HushZlibReader")
        .inner_size(960.0, 720.0)
        .min_inner_size(280.0, 160.0)
        .center()
        .on_navigation(|url| url.scheme() == "https");
    #[cfg(windows)]
    let builder = builder.data_directory(super::profile()?);
    let reader = builder.build()?;
    let handle = app.clone();
    reader.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            if !handle
                .webview_windows()
                .keys()
                .any(|k| k.starts_with("reader-") && k != &label)
            {
                if let Some(home) = handle.get_webview_window("main") {
                    let _ = home.show();
                    let _ = home.set_focus();
                }
            }
        }
    });
    Ok(reader)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_new_library_hosts_but_not_credentials_or_session_links() {
        assert!(site_url("https://example.org/books/").is_ok());
        for bad in [
            "http://example.org",
            "file:///etc",
            "javascript:void(0)",
            "https://user:pass@example.org",
            "https://example.org/?key=private",
            "https://example.org/#secret",
        ] {
            assert!(site_url(bad).is_err(), "{bad}");
        }
    }
}
