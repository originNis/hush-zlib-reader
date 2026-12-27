use std::sync::Mutex;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

#[derive(Default)]
pub struct BossKey {
    active: Mutex<Option<Shortcut>>,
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
) -> Result<(), &'static str> {
    if window.label() != "main" {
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
    )
}

// Disable the compositor's fade before the first hotkey. Keep using Tauri's
// hide/show so the native visibility flags and the framework stay in sync.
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

pub fn toggle(app: &AppHandle) {
    let state = app.state::<BossKey>();
    let mut hidden = state.hidden.lock().unwrap();
    if hidden.is_empty() {
        for window in app.webview_windows().into_values() {
            if window.is_visible().unwrap_or(false) && window.hide().is_ok() {
                hidden.push(window.label().to_owned());
            }
        }
    } else {
        let mut focus = None;
        for label in hidden.drain(..) {
            if let Some(window) = app.get_webview_window(&label) {
                if window.show().is_ok() {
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
