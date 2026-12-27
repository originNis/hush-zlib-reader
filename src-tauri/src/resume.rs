use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};
use tauri::{AppHandle, Url, WebviewWindow};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bookmark {
    pub address: String,
    pub reading: bool,
}

fn storage(_app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(windows)]
    let dir = super::profile().map_err(|e| e.to_string())?;
    #[cfg(not(windows))]
    let dir = {
        use tauri::Manager;
        _app.path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
    };
    Ok(dir.join("last-page.json"))
}

fn book(url: &Url) -> bool {
    url.path()
        .strip_prefix("/book/")
        .is_some_and(|s| !s.is_empty())
}

// Never store signed reader links, login redirects, fragments or query parameters.
fn safe_page(url: &Url) -> Option<Url> {
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    if !book(url) && !url.path().starts_with("/s/") && url.path() != "/profile" {
        return None;
    }
    let mut clean = url.clone();
    clean.set_query(None);
    clean.set_fragment(None);
    Some(clean)
}

#[tauri::command]
pub fn last_page(window: WebviewWindow) -> Result<Option<Bookmark>, String> {
    use tauri::Manager;
    if window.label() != "main" {
        return Err("仅启动页可以读取上次阅读记录".into());
    }
    let data = match fs::read(storage(window.app_handle())?) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("无法读取上次阅读记录".into()),
    };
    let saved: Bookmark = serde_json::from_slice(&data).map_err(|_| "无法解析阅读记录")?;
    let url = Url::parse(&saved.address).map_err(|_| "无效的阅读记录")?;
    if safe_page(&url).as_ref() != Some(&url) || (saved.reading && !book(&url)) {
        return Ok(None);
    }
    Ok(Some(saved))
}

pub struct Tracker {
    start: Url,
    pending: bool,
    detail: Option<Url>,
}

impl Tracker {
    pub fn new(start: Url, pending: bool) -> Self {
        Self {
            start,
            pending,
            detail: None,
        }
    }

    fn visit(&mut self, url: &Url) -> Option<(Bookmark, bool)> {
        let reading = super::site::is_litera(url) && url.path().starts_with("/read/");
        let address = if reading {
            self.detail.clone()?
        } else {
            if self.start.origin() != url.origin() {
                return None;
            }
            let page = safe_page(url)?;
            self.detail = book(&page).then(|| page.clone());
            page
        };
        let follow =
            self.pending && !reading && book(&address) && address.path() == self.start.path();
        self.pending = false;
        Some((
            Bookmark {
                address: address.to_string(),
                reading: reading || follow,
            },
            follow,
        ))
    }

    pub fn loaded(&mut self, view: &WebviewWindow, url: &Url) {
        use tauri::Manager;
        if let Some((page, follow)) = self.visit(url) {
            if save(view.app_handle(), &page).is_err() {
                eprintln!("Failed to save local reading history");
            }
            if follow {
                let _ = view.eval(include_str!("../reader/resume.js"));
            }
        }
    }
}

fn save(app: &AppHandle, page: &Bookmark) -> Result<(), String> {
    let file = storage(app)?;
    let data = serde_json::to_vec(page).map_err(|e| e.to_string())?;
    let tmp = file.with_extension("tmp");
    fs::create_dir_all(file.parent().unwrap())
        .and_then(|_| fs::write(&tmp, data))
        .and_then(|_| fs::rename(tmp, file))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn tracks_the_book_without_storing_the_signed_reader_link() {
        let mut session = Tracker::new(url("https://library.example/"), false);
        assert!(session
            .visit(&url("https://library.example/login"))
            .is_none());
        assert!(session
            .visit(&url("https://other.example/book/a"))
            .is_none());
        let (search, _) = session
            .visit(&url("https://library.example/s/novel?q=secret"))
            .unwrap();
        assert_eq!(search.address, "https://library.example/s/novel");
        let detail = url("https://library.example/book/a/title.html?from=home#details");
        assert!(!session.visit(&detail).unwrap().0.reading);
        let (saved, _) = session
            .visit(&url(
                "https://reader.library.example/read/hash?signature=private",
            ))
            .unwrap();
        assert!(saved.reading);
        assert_eq!(saved.address, "https://library.example/book/a/title.html");
    }

    #[test]
    fn follows_only_once_so_back_returns_to_details() {
        let page = url("https://library.example/book/a/title.html");
        let mut session = Tracker::new(page.clone(), true);
        assert!(session.visit(&page).unwrap().1);
        assert!(!session.visit(&page).unwrap().1);
        let mut browsing = Tracker::new(page.clone(), false);
        assert!(!browsing.visit(&page).unwrap().1);
    }
}
