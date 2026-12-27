import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowUpRight, Bookmark, ChevronRight, Globe2, RotateCcw, Settings } from "lucide-react";
import "./style.css";

const defaultSite = "https://z-library.sk/";
const key = "library-url";
const lastKey = "last-page";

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

function pageLabel(url: URL) {
  if (url.pathname.startsWith("/read/") && !url.pathname.includes("/book/")) return "上次阅读的书籍";
  const slug = url.pathname.split("/").filter(Boolean).at(-1) || "";
  try {
    return decodeURIComponent(slug).replace(/\.html?$/i, "").replaceAll("-", " ") || url.hostname;
  } catch {
    return url.hostname;
  }
}

function Launcher() {
  const [site, setSite] = useState(() => localStorage.getItem(key) || defaultSite);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(site);
  const [warning, setWarning] = useState("");
  const [last, setLast] = useState(savedPage);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const subscription = listen<string>("last-page", ({ payload }) => {
      localStorage.setItem(lastKey, payload);
      setLast(savedPage());
    }, { target: { kind: "WebviewWindow", label: "main" } });
    return () => { void subscription.then(stop => stop()); };
  }, []);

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

  function saveSite(event: FormEvent) {
    event.preventDefault();
    try {
      const url = new URL(draft.trim());
      if (url.protocol !== "https:" || url.username || url.password || /[?#]/.test(url.href)) {
        throw new TypeError();
      }
      localStorage.setItem(key, url.href);
      setSite(url.href);
      dialog.current?.close();
    } catch (e) {
      setWarning(e instanceof TypeError ? "请输入 HTTPS 地址，不含账号、参数或锚点。" : "无法保存地址，请检查本机存储。");
    }
  }

  return <main>
    <header><img src="/mark.svg" width="34" alt="" />HushZlibReader
      <button className="settings" disabled={busy} aria-haspopup="dialog" onClick={() => {
        setDraft(site);
        setWarning("");
        setError("");
        dialog.current?.showModal();
      }}><Settings size={17} aria-hidden="true" />设置</button>
    </header>
    <h1>从哪里开始阅读？</h1>
    <button className="resume" disabled={busy || !last} onClick={() => open(true)}
      title={last?.hostname}>
      <Bookmark size={21} aria-hidden="true" />
      <span>
        <strong>{last?.pathname.startsWith("/read/") ? "继续上次阅读" : "打开上次页面"}</strong>
        <span className="location">
          {last ? last.hostname + " · " + pageLabel(last) : "搜索或打开图书后，即可从这里继续"}
        </span>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
    <button className="enter" disabled={busy} onClick={() => open(false)}>
      进入 Z-Library 首页 <ArrowUpRight size={18} />
    </button>
    {error && <small role="alert" className="error">{error}</small>}
    <dialog ref={dialog} aria-labelledby="settings-title">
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
        <footer>
          <button type="button" onClick={() => dialog.current?.close()}>取消</button>
          <button className="enter">保存</button>
        </footer>
      </form>
    </dialog>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Launcher />);
