use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

#[derive(Default)]
pub struct BossKey {
    active: Mutex<Option<Shortcut>>,
    minimized: AtomicBool,
    hidden: Mutex<Vec<String>>,
}

// Register first so conflicts never disable the previous working shortcut.
fn replace(
    active: &mut Option<Shortcut>,
    next: Shortcut,
    register: impl Fn(Shortcut) -> bool,
    unregister: impl Fn(Shortcut) -> bool,
) -> Result<(), &'static str> {
    if *active == Some(next) {
        return Ok(());
    }
    if !register(next) {
        return Err("快捷键已被占用或系统不支持，请换一个。");
    }
    if let Some(old) = *active {
        if !unregister(old) {
            unregister(next);
            return Err("无法释放原快捷键，请重试。");
        }
    }
    *active = Some(next);
    Ok(())
}

#[tauri::command]
pub fn bind_boss_key(
    window: WebviewWindow,
    state: State<'_, BossKey>,
    binding: String,
    minimized: bool,
) -> Result<(), &'static str> {
    if window.label() != "main" && !window.label().starts_with("prefs-") {
        return Err("请在启动页设置快捷键。");
    }
    let next = binding
        .parse::<Shortcut>()
        .map_err(|_| "不支持此快捷键。")?;
    let manager = window.global_shortcut();
    let mut active = state.active.lock().unwrap();
    replace(
        &mut active,
        next,
        |key| manager.register(key).is_ok(),
        |key| manager.unregister(key).is_ok(),
    )?;
    state.minimized.store(minimized, Ordering::Relaxed);
    Ok(())
}

// Disable the compositor's fade before the first hotkey.
#[cfg(windows)]
pub fn disable_transitions(window: &WebviewWindow) {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_TRANSITIONS_FORCEDISABLED};
    if let Ok(hwnd) = window.hwnd() {
        let disabled = 1i32;
        // SAFETY: the live window owns hwnd and DWM copies the BOOL synchronously.
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_TRANSITIONS_FORCEDISABLED,
                std::ptr::from_ref(&disabled).cast(),
                std::mem::size_of_val(&disabled) as u32,
            );
        }
    }
}

// Pair native hide with native minimized restore. Calling show() first
// would briefly expose the book and activate the window.
#[cfg(windows)]
fn change_visibility(window: &WebviewWindow, hiding: bool, minimized: bool) -> tauri::Result<()> {
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE, SW_SHOWMINNOACTIVE};
    if minimized {
        let hwnd = window.hwnd()?;
        let mode = if hiding { SW_HIDE } else { SW_SHOWMINNOACTIVE };
        // SAFETY: WM_HOTKEY runs on the window thread. ShowWindow returns
        // the previous visibility, not a success flag.
        unsafe {
            let _ = ShowWindow(hwnd, mode);
        }
        Ok(())
    } else if hiding {
        window.hide()
    } else {
        window.show()
    }
}

#[cfg(not(windows))]
fn change_visibility(window: &WebviewWindow, hiding: bool, minimized: bool) -> tauri::Result<()> {
    if hiding {
        window.hide()
    } else if minimized {
        window.minimize()
    } else {
        window.show()
    }
}

pub fn toggle(app: &AppHandle) {
    let state = app.state::<BossKey>();
    let minimized = state.minimized.load(Ordering::Relaxed);
    let mut hidden = state.hidden.lock().unwrap();
    if hidden.is_empty() {
        for window in app.webview_windows().into_values() {
            if window.label().starts_with("prefs-") {
                let _ = window.destroy();
                continue;
            }
            if window.is_visible().unwrap_or(false)
                && change_visibility(&window, true, minimized).is_ok()
            {
                hidden.push(window.label().to_owned());
            }
        }
    } else {
        let mut focus = None;
        for label in hidden.drain(..) {
            if let Some(window) = app.get_webview_window(&label) {
                if change_visibility(&window, false, minimized).is_ok() && !minimized {
                    let _ = window.unminimize();
                    focus = Some(window);
                }
            }
        }
        if let Some(window) = focus {
            let _ = window.set_focus();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_parse_and_conflict_keeps_previous_binding() {
        let old = "Control+Backslash".parse().unwrap();
        let next = "Super+Backslash".parse().unwrap();
        let mut active = Some(old);
        assert!(replace(&mut active, next, |_| false, |_| panic!()).is_err());
        assert_eq!(active, Some(old));
        replace(&mut active, old, |_| panic!(), |_| panic!()).unwrap();
        replace(&mut active, next, |k| k == next, |k| k == old).unwrap();
        assert_eq!(active, Some(next));
    }
}
