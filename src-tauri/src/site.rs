use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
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
pub async fn open_site(
    window: WebviewWindow,
    address: String,
    resume: Option<bool>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("只允许从启动页打开书库".into());
    }
    let url = if resume.unwrap_or(false) {
        Url::parse(&address)
            .ok()
            .filter(can_resume)
            .ok_or("上次地址不可用，请从首页进入")?
    } else {
        site_url(&address)?
    };
    open_reader(window.app_handle(), url, None).map_err(|e| e.to_string())?;
    window.hide().map_err(|e| e.to_string())
}

// Litera can open an empty tab first and assign the book URL afterwards.
fn can_navigate(url: &Url) -> bool {
    url.as_str() == "about:blank"
        || (url.scheme() == "https" && url.username().is_empty() && url.password().is_none())
}

fn is_litera(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    url.scheme() == "https"
        && ((host.starts_with("reader.") && url.path().starts_with("/read/"))
            || host == "litera-reader.com"
            || host.ends_with(".litera-reader.com"))
}

// Do not remember authentication, callback or unrelated external pages.
fn can_resume(url: &Url) -> bool {
    let path = url.path();
    url.scheme() == "https"
        && can_navigate(url)
        && ((is_litera(url) && path.starts_with("/read/"))
            || path.starts_with("/book/")
            || path.starts_with("/s/")
            || path == "/profile")
}

// The remote page can only change its own frame, never the launcher or other windows.
#[tauri::command]
pub async fn reader_frame(window: WebviewWindow, action: String) -> Result<(), String> {
    if !window.label().starts_with("reader-")
        || !is_litera(&window.url().map_err(|e| e.to_string())?)
    {
        return Err("Not a Litera viewer".into());
    }
    match action.as_str() {
        "plain" => window.set_decorations(false),
        "restore" => window.set_decorations(true),
        "drag" => window.start_dragging(),
        _ => return Err("Unknown frame action".into()),
    }
    .map_err(|e| e.to_string())
}

// Only reader links should replace the current document. Login popups may
// need a real opener to complete their handshake.
fn in_place(url: &Url) -> bool {
    can_navigate(url) && is_litera(url)
}

fn open_reader(
    app: &AppHandle,
    url: Url,
    popup: Option<(NewWindowFeatures, String)>,
) -> tauri::Result<WebviewWindow> {
    let label = format!("reader-{}", NEXT.fetch_add(1, Ordering::Relaxed));
    let primary = popup.is_none();
    let parent = app.clone();
    let source_label = label.clone();
    let bridge_label = label.clone();
    let bridge_app = app.clone();
    let blank_opener = std::sync::Mutex::new(popup.as_ref().map(|(_, opener)| opener.clone()));
    let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(url))
        .title("HushZlibReader")
        .transparent(true)
        .shadow(false)
        .inner_size(960.0, 720.0)
        .min_inner_size(280.0, 160.0)
        .center()
        .initialization_script(include_str!("../reader/navigation.js"))
        .on_navigation(move |target| {
            if !can_navigate(target) {
                return false;
            }
            if target.as_str() == "about:blank" {
                return true;
            }
            // A blank popup may receive its destination asynchronously. Only
            // its first real navigation belongs to the original opener.
            let opener = blank_opener.lock().unwrap().take();
            if let Some(opener) = opener.filter(|_| in_place(target)) {
                if let Some(source) = bridge_app.get_webview_window(&opener) {
                    let target = target.clone();
                    let bridge = bridge_app.get_webview_window(&bridge_label);
                    tauri::async_runtime::spawn(async move {
                        if source.navigate(target.clone()).is_ok() {
                            if let Some(view) = bridge {
                                let _ = view.destroy();
                            }
                            let _ = source.set_focus();
                        } else if let Some(view) = bridge {
                            let _ = view.navigate(target);
                        }
                    });
                    return false;
                }
            }
            true
        })
        .on_page_load(move |view, page| {
            if primary
                && page.event() == tauri::webview::PageLoadEvent::Finished
                && can_resume(page.url())
            {
                // Send only to the local launcher, never broadcast a signed URL to other webviews.
                let _ = view.emit_to(
                    EventTarget::webview_window("main"),
                    "last-page",
                    page.url().as_str(),
                );
            }
            if page.event() == tauri::webview::PageLoadEvent::Started {
                let _ = view.set_decorations(true);
            } else if is_litera(page.url()) {
                let script = include_str!("../reader/litera.js")
                    .replace("/* HUSH_IMAGES */", include_str!("../reader/images.js"))
                    .replace("/* HUSH_CSS */", include_str!("../reader/litera.css"));
                if view.eval(&script).is_err() {
                    eprintln!("Could not load the Litera controls");
                }
            }
            if let Some(host) = page.url().host_str() {
                let _ = view.set_title(&format!("{host}  ·  HushZlibReader"));
            }
        })
        .on_new_window(move |target, features| {
            if !can_navigate(&target) {
                return NewWindowResponse::Deny;
            }
            if in_place(&target) {
                if let Some(source) = parent.get_webview_window(&source_label) {
                    tauri::async_runtime::spawn(async move {
                        if source.navigate(target).is_err() {
                            eprintln!("Could not navigate to the reader");
                        }
                    });
                    return NewWindowResponse::Deny;
                }
            }
            // Share the opener's WebView2 environment or WKWebView configuration.
            let blank = Url::parse("about:blank").unwrap();
            match open_reader(&parent, blank, Some((features, source_label.clone()))) {
                Ok(window) => NewWindowResponse::Create { window },
                Err(error) => {
                    eprintln!("Cannot create reader window: {error}");
                    NewWindowResponse::Deny
                }
            }
        });
    let builder = match popup {
        Some((features, _)) => builder.window_features(features),
        None => builder,
    };
    #[cfg(windows)]
    let builder = builder.data_directory(super::profile()?);
    let reader = builder.build()?;
    #[cfg(windows)]
    super::boss::disable_transitions(&reader);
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
    fn restores_the_exact_reading_link_but_not_login_or_callback_pages() {
        let link =
            "https://reader.example/read/hash/book/id?extension=epub&signature=sample#chapter";
        let url = Url::parse(link).unwrap();
        assert!(can_resume(&url));
        assert_eq!(url.as_str(), link);
        for url in [
            "https://example.org/login?callback=x",
            "https://example.org/auth",
            "https://example.org/read/id",
            "file:///book/1",
            "https://u@reader.example/read/id",
        ] {
            assert!(!can_resume(&Url::parse(url).unwrap()));
        }
    }

    #[test]
    fn reader_links_replace_the_current_page_but_login_popups_do_not() {
        for (url, expected) in [
            ("https://reader.z-library.sk/read/book?extension=epub", true),
            ("https://reader.other.example/read/42", true),
            ("https://litera-reader.com/read/42", true),
            ("https://example.org/login", false),
            ("about:blank", false),
            ("https://user@reader.example/read/book", false),
        ] {
            assert_eq!(in_place(&Url::parse(url).unwrap()), expected, "{url}");
        }
    }

    #[test]
    fn restricts_reader_actions_to_reader_pages() {
        for url in [
            "https://reader.z-library.sk/read/example",
            "https://reader.new.example/read/1",
            "https://litera-reader.com/",
        ] {
            assert!(is_litera(&Url::parse(url).unwrap()));
        }
        for url in [
            "https://reader.example/login",
            "https://litera-reader.com.example/read/1",
            "https://z-library.sk/",
        ] {
            assert!(!is_litera(&Url::parse(url).unwrap()));
        }
    }

    #[test]
    fn handles_intermediate_popup_without_allowing_local_navigation() {
        for url in ["about:blank", "https://litera-reader.com/book?id=10"] {
            assert!(can_navigate(&Url::parse(url).unwrap()));
        }
        for url in [
            "file:///secret",
            "javascript:void(0)",
            "tauri://localhost",
            "http://example.org",
        ] {
            assert!(!can_navigate(&Url::parse(url).unwrap()));
        }
    }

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
