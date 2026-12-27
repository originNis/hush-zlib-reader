// Only run on the top-level Litera viewer. Never read book contents or session URLs.
(() => {
  if (window !== window.top || document.getElementById("hush-tools")) return;
  const root = document.documentElement;
  const viewer = "#idrviewer #viewport-root";
  const selector = viewer + " .book-section";
  const litera = () => document.querySelector("#controls #btnSideToggle") &&
    document.getElementById("progressBar") && document.querySelector(selector);

  /* HUSH_IMAGES */

  // Only remember numeric scroll offsets. Litera remains in charge of chapter
  // changes and paginated layouts, and its own restored position takes priority.
  function trackScroll(resuming) {
    const id = location.pathname.match(/\/book\/([A-Za-z0-9_-]+)\//)?.[1];
    if (!id) return;
    const key = "hush:scroll:" + id;
    const reader = document.getElementById("idrviewer");
    let saved;
    try { saved = resuming && JSON.parse(localStorage.getItem(key)); } catch { return; }
    let pending, writeTimer, restoreTimer;
    function flush() {
      clearTimeout(writeTimer);
      if (!pending) return;
      try { localStorage.setItem(key, JSON.stringify(pending)); } catch { /* storage disabled */ }
      pending = null;
    }

    function record(event) {
      const el = event.target === document ? document.scrollingElement : event.target;
      const section = reader.querySelector(".book-section");
      if (!section || !el?.contains?.(section)) return;
      const range = el.scrollHeight - el.clientHeight;
      if (range < 1 || el.clientHeight < 1) return;
      if (el.scrollTop > 0) clearTimeout(restoreTimer);
      pending = { top: Math.max(0, el.scrollTop), range };
      clearTimeout(writeTimer);
      writeTimer = setTimeout(flush, 180);
    }
    document.addEventListener("scroll", record, true);
    window.addEventListener("pagehide", flush);
    if (!saved || !(saved.range > 0) || !Number.isFinite(saved.top) || saved.top <= 0) return;
    function cancel() { clearTimeout(restoreTimer); }
    for (const event of ["wheel", "pointerdown", "keydown", "touchstart", "pagehide"]) {
      window.addEventListener(event, cancel, { capture: true, once: true });
    }
    restoreTimer = setTimeout(() => {
      if (location.hash) return;
      for (let el = reader.querySelector(".book-section"); el; el = el.parentElement) {
        if (el.scrollTop > 0) return;
        const range = el.scrollHeight - el.clientHeight;
        if (range < 1 || el.clientHeight < 1) continue;
        if (el !== document.scrollingElement && !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        const fraction = Math.min(1, saved.top / saved.range);
        el.scrollTop = Math.round(fraction * range);
        return;
      }
    }, 900);
  }

  function install() {
    if (document.getElementById("hush-tools")) return;
    const style = document.createElement("style");
    style.textContent = `/* HUSH_CSS */`;
    document.head.append(style);
    const host = document.createElement("div");
    host.id = "hush-tools";
    const panel = host.attachShadow({ mode: "open" });
    panel.innerHTML = `
      <style>
        :host { all: initial; position: fixed; top: 58px; right: 14px; z-index: 2147483646 }
        section { display: flex; gap: 9px; align-items: center; color: #f6fff9;
          padding: 5px; background: #153e36; border-radius: 14px;
          box-shadow: 0 3px 16px #09282226; font: 13px/1.4 system-ui,sans-serif }
        button { background: none; border: 0; color: inherit; font: inherit;
          padding: 6px 10px; border-radius: 10px; cursor: pointer }
        button:hover, button:focus-visible { background: #ffffff26 }
        label { display: flex; align-items: center; gap: 6px }
        input { width: 78px; accent-color: #a3e1c1; margin: 0 }
        output { min-width: 36px; font-variant-numeric: tabular-nums }
        :host(:not([active])) .focus { display: none }
        :host([active]) { top: 0; right: 0; padding: 8px; opacity: 0; transition: opacity .14s }
        :host([active]:hover), :host([active]:focus-within) { opacity: 1 }
        #drag { cursor: move; touch-action: none; padding: 5px }
        @media (max-width: 380px) { section { gap: 2px } input { width: 44px } }
      </style>
      <section aria-label="阅读工具">
        <button class="focus" id="drag" title="拖动窗口" aria-label="拖动窗口">⠿</button>
        <label class="focus">底色<input type="range" min="0" max="100" value="0" aria-label="背景不透明度"><output>0%</output></label>
        <button class="focus" id="ink" title="切换黑白字色">白字</button>
        <button id="toggle" title="切换纯文字模式 (F2)">纯文字 · F2</button>
      </section>`;
    document.body.append(host);
    trackScroll(/* HUSH_RESUMING */false);

    const toggle = panel.getElementById("toggle");
    const slider = panel.querySelector("input");
    const ink = panel.getElementById("ink");
    let active = false;
    let lightText = false;
    let restoreImages;

    function paint() {
      const opacity = Number(slider.value) / 100;
      panel.querySelector("output").textContent = slider.value + "%";
      root.style.setProperty("--hush-paper", lightText
        ? "rgba(15,22,22," + opacity + ")" : "rgba(250,249,242," + opacity + ")");
      root.style.setProperty("--hush-ink", lightText ? "#ffffff" : "#17231f");
      root.style.setProperty("--hush-halo", lightText ? "#000a" : "#fffc");
      ink.textContent = lightText ? "黑字" : "白字";
    }

    function frame(action) {
      // If a site blocks the native bridge, the page itself still works.
      window.__TAURI_INTERNALS__?.invoke("reader_frame", { action })
        .catch(() => console.warn("HushZlibReader: native frame unavailable"));
    }

    panel.getElementById("drag").onmousedown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      frame("drag");
    };

    function switchMode(next) {
      active = next;
      frame(active ? "plain" : "restore");
      root.toggleAttribute("data-hush", active);
      host.toggleAttribute("active", active);
      toggle.textContent = active ? "还原" : "纯文字 · F2";
      toggle.setAttribute("aria-pressed", String(active));
      if (active) {
        paint();
        restoreImages = collapseImages(selector);
      } else {
        restoreImages?.();
        restoreImages = undefined;
        for (const key of ["paper", "ink", "halo"]) root.style.removeProperty("--hush-" + key);
      }
      panel.activeElement?.blur();
      window.dispatchEvent(new Event("resize"));
    }

    toggle.onclick = () => switchMode(!active);
    slider.oninput = paint;
    slider.onchange = () => slider.blur();
    ink.onclick = () => { lightText = !lightText; paint(); ink.blur(); };
    window.addEventListener("keydown", event => {
      if (event.repeat || event.isComposing || event.target?.isContentEditable ||
          event.target?.matches?.("input, textarea, select")) return;
      if (event.key !== "F2" && !(active && event.key === "Escape")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      switchMode(!active);
    }, true);
  }

  if (litera()) return install();
  // Chapters can arrive long after the document is ready.
  const observer = new MutationObserver(() => {
    if (litera()) {
      observer.disconnect();
      install();
    }
  });
  window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
  observer.observe(root, { childList: true, subtree: true });
})();
