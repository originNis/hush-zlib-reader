import { useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { ArrowUpRight, BookOpen, Globe2, RotateCcw } from "lucide-react";
import "./style.css";

const defaultSite = "https://z-library.sk/";
const demo = "https://litera-reader.com/";
const key = "library-url";

function Launcher() {
  const [site, setSite] = useState(() => localStorage.getItem(key) || defaultSite);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(address: string, save: boolean) {
    setBusy(true);
    setError("");
    try {
      const url = new URL(address.trim());
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
        throw new TypeError();
      }
      await invoke("open_site", { address: url.href });
      if (save) localStorage.setItem(key, url.href);
    } catch (e) {
      setError(e instanceof TypeError ? "请输入 HTTPS 站点地址，不含账号、参数或锚点。" : String(e));
    } finally {
      setBusy(false);
    }
  }

  function enter(event: FormEvent) {
    event.preventDefault();
    void open(site, true);
  }

  return <main>
    <header><img src="/mark.svg" width="34" alt="" />HushZlibReader</header>
    <h1>从书库开始阅读</h1>
    <p>打开书籍，选择「在线阅读」进入 Litera Reader。</p>
    <form onSubmit={enter}>
      <div className="row">
        <label htmlFor="site">Z-Library 入口</label>
        <button type="button" disabled={busy || site === defaultSite}
          onClick={() => { setSite(defaultSite); setError(""); }}>
          <RotateCcw size={13} />恢复默认
        </button>
      </div>
      <div className="field">
        <Globe2 size={17} />
        <input id="site" autoComplete="off" spellCheck={false} required value={site}
          onChange={e => setSite(e.target.value)} />
      </div>
      <small role="status" className={error ? "error" : ""}>
        {error || "入口仅保存在本机。请确认域名可信后再登录。"}
      </small>
      <button className="enter" disabled={busy}>保存并进入书库 <ArrowUpRight size={18} /></button>
    </form>
    <button className="demo" disabled={busy} onClick={() => open(demo, false)}>
      <BookOpen size={16}/>用 Litera 示例书体验阅读
    </button>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Launcher />);
