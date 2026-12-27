import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowUpRight, Bookmark, Globe2, RotateCcw, Settings } from "lucide-react";
import "./style.css";

const currentWindow = getCurrentWindow();
const readerPrefs = /^prefs-\d+-(\d+)$/.exec(currentWindow.label);
const defaultSite = "https://z-library.sk/";
const key = "library-url";
const lastKey = "last-page";

const minimizeKey = "boss-restore-minimized";
const hotkeyKey = "boss-key";
const mac = navigator.platform.startsWith("Mac");
const defaultBinding = mac ? "Super+Backslash" : "Control+Backslash";

function label(binding: string) {
  return binding.replace("Control", "Ctrl").replace("Super", mac ? "⌘" : "Win")
    .replace("Alt", mac ? "⌥" : "Alt").replace("Backslash", "\\")
    .replace(/(Key|Digit)([A-Z0-9])$/, "$2").replaceAll("+", " + ");
}

function savedPage() {
  const saved = localStorage.getItem(lastKey);
  if (!saved) return null;
  try {
    const url = new URL(saved);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function Launcher() {
  const [fade, setFade] = useState(Number(readerPrefs?.[1] || 0));
  const [site, setSite] = useState(() => localStorage.getItem(key) || defaultSite);
  const home = useRef<HTMLElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(site);
  const [binding, setBinding] = useState(() => localStorage.getItem(hotkeyKey) || defaultBinding);
  const [minimized, setMinimized] = useState(() => localStorage.getItem(minimizeKey) === "true");
  const [draftMinimized, setDraftMinimized] = useState(minimized);
  const [shortcut, setShortcut] = useState(binding);
  const [keyError, setKeyError] = useState("");
  const [inactive, setInactive] = useState(false);
  const [warning, setWarning] = useState("");
  const [last, setLast] = useState(savedPage);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (readerPrefs) {
      dialog.current?.showModal();
      const dismiss = () => { void currentWindow.destroy(); };
      document.documentElement.addEventListener("mouseleave", dismiss);
      window.addEventListener("blur", dismiss);
      return () => {
        document.documentElement.removeEventListener("mouseleave", dismiss);
        window.removeEventListener("blur", dismiss);
      };
    }
    function syncSettings(event: StorageEvent) {
      if (event.key === key) setSite(event.newValue || defaultSite);
      if (event.key === hotkeyKey) {
        setBinding(event.newValue || defaultBinding);
        setInactive(false);
      }
      if (event.key === minimizeKey) setMinimized(event.newValue === "true");
    }
    window.addEventListener("storage", syncSettings);
    void invoke("bind_boss_key", { binding, minimized }).catch(() => setInactive(true));
    const subscription = listen<string>("last-page", ({ payload }) => {
      localStorage.setItem(lastKey, payload);
      setLast(savedPage());
    }, { target: { kind: "WebviewWindow", label: "main" } });
    return () => { window.removeEventListener("storage", syncSettings); void subscription.then(stop => stop()); };
  }, []);

  useEffect(() => {
    const panel = readerPrefs || settingsOpen ? dialog.current!.firstElementChild! : home.current!;
    const observer = new ResizeObserver(() => {
      const content = Math.ceil(panel.getBoundingClientRect().height);
      if (!content) return;
      const height = Math.min(content + (settingsOpen ? 20 : 0), window.screen.availHeight - 48);
      if (Math.abs(innerHeight - height) > 1) {
        void currentWindow.setSize(new LogicalSize(innerWidth, height)).catch(() => {});
      }
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [settingsOpen]);

  async function open(resume: boolean) {
    setBusy(true);
    setError("");
    try {
      const url = new URL(resume && last ? last.href : site.trim());
      if (url.protocol !== "https:" || url.username || url.password || (!resume && (url.search || url.hash))) {
        throw new TypeError();
      }
      await invoke("open_site", { address: url.href, resume });
    } catch (e) {
      setError(e instanceof TypeError ? "请输入 HTTPS 站点地址，不含账号、参数或锚点。" : String(e));
    } finally {
      setBusy(false);
    }
  }

  function record(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Tab" || e.key === "Escape") return;
    e.preventDefault();
    if (e.repeat || /^(Control|Shift|Alt|Meta)$/.test(e.key)) return;
    const fn = /^F([1-9]|1[0-9]|2[0-4])$/.test(e.code);
    const modified = e.ctrlKey || e.metaKey || e.altKey;
    if ((!fn && !(modified && /^(Key[A-Z]|Digit[0-9]|Backslash|Space)$/.test(e.code)))
        || (!modified && !e.shiftKey && ["F2", "F3"].includes(e.code))) {
      setKeyError("请选择功能键或组合键，F2 和 F3 已用于阅读。");
      return;
    }
    setShortcut([e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift",
      e.metaKey && "Super", e.code].filter(Boolean).join("+"));
    setKeyError("");
  }

  function closeSettings() {
    if (readerPrefs) void currentWindow.destroy();
    else dialog.current?.close();
  }

  async function saveSite(event: FormEvent) {
    event.preventDefault();
    try {
      const url = new URL(draft.trim());
      if (url.protocol !== "https:" || url.username || url.password || /[?#]/.test(url.href)) {
        throw new TypeError();
      }
      setBusy(true);
      if (readerPrefs || shortcut !== binding || draftMinimized !== minimized || inactive) {
        try {
          await invoke("bind_boss_key", { binding: shortcut, minimized: draftMinimized });
        } catch (err) {
          setKeyError(String(err));
          return;
        }
        setInactive(false);
        setBinding(shortcut);
        setMinimized(draftMinimized);
        localStorage.setItem(minimizeKey, String(draftMinimized));
        localStorage.setItem(hotkeyKey, shortcut);
      }
      localStorage.setItem(key, url.href);
      setSite(url.href);
      closeSettings();
    } catch (e) {
      setWarning(e instanceof TypeError ? "请输入 HTTPS 地址，不含账号、参数或锚点。" : "无法保存地址，请检查本机存储。");
    } finally {
      setBusy(false);
    }
  }

  return <main ref={home}>
    {!readerPrefs && <>
    <button className="settings" disabled={busy} aria-haspopup="dialog" onClick={() => {
      setDraft(site);
      setShortcut(binding);
      setDraftMinimized(minimized);
      setKeyError("");
      setWarning("");
      setError("");
      setSettingsOpen(true);
      dialog.current?.showModal();
    }}><Settings size={17} aria-hidden="true" />设置</button>
    <button className="enter" disabled={busy} onClick={() => open(false)}>
      进入 Z-Library <ArrowUpRight size={18} aria-hidden="true" />
    </button>
    {last && <button className="resume" disabled={busy} onClick={() => open(true)} title={last.hostname}>
      <Bookmark size={17} aria-hidden="true" />继续阅读
    </button>}
    {error && <small role="alert" className="error">{error}</small>}
    {inactive && <small className="error" role="alert">老板键 {label(binding)} 注册失败，请在设置中更换。</small>}
    </>}
    <dialog className={readerPrefs ? "reader-prefs" : undefined} onClose={() => setSettingsOpen(false)}
      onCancel={e => { e.preventDefault(); if (!busy) closeSettings(); }} ref={dialog} aria-labelledby="settings-title">
      <div className="settings-content">
        <h2 id="settings-title">设置</h2>
        <form onSubmit={saveSite}>
          <div className="row">
            <label htmlFor="site">Z-Library 地址</label>
            <button type="button" disabled={draft === defaultSite}
              onClick={() => { setDraft(defaultSite); setWarning(""); }}>
              <RotateCcw size={13} />恢复默认
            </button>
          </div>
          <div className="field">
            <Globe2 size={17} />
            <input id="site" autoComplete="off" spellCheck={false} required value={draft} aria-describedby="site-note"
              onChange={e => { setDraft(e.target.value); setWarning(""); }} />
          </div>
          <small id="site-note" role="status" className={warning ? "error" : ""}>
            {warning || "地址仅保存在本机。登录前请核对域名。"}
          </small>
          <div className="row">
            <label htmlFor="boss">全局老板键</label>
            <button type="button" disabled={shortcut === defaultBinding}
              onClick={() => { setShortcut(defaultBinding); setKeyError(""); }}>
              <RotateCcw size={13} />恢复默认
            </button>
          </div>
          <div className="field">
            <input id="boss" readOnly value={label(shortcut)} aria-describedby="boss-note"
              onKeyDown={record} disabled={busy} />
            <span className="record">按键录入</span>
          </div>
          <small id="boss-note" role="status" className={keyError ? "error" : ""}>
            {keyError || "点击上框后按下新快捷键。保存后可全局隐藏或恢复窗口。"}
          </small>
          <label className="row restore-option">
            老板键恢复时最小化
            <input type="checkbox" role="switch" checked={draftMinimized} disabled={busy}
              onChange={e => setDraftMinimized(e.target.checked)} />
          </label>
          {readerPrefs && <label className="row fade-control">
            文字透明度
            <input id="fade" type="range" min="0" max="100" value={fade}
              onChange={e => {
                const value = e.target.valueAsNumber;
                setFade(value);
                void invoke("set_reader_fade", { value });
              }} />
            <output>{fade}%</output>
          </label>}
          <footer>
            <button disabled={busy} type="button" onClick={closeSettings}>取消</button>
            <button className="enter" disabled={busy}>保存</button>
          </footer>
        </form>
      </div>
    </dialog>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Launcher />);
