// Only run on the top-level Litera viewer. Never read book contents or session URLs.
(() => {
  if (window !== window.top || document.getElementById("hush-tools")) return;
  const root = document.documentElement;
  const viewer = "#idrviewer #viewport-root";
  const selector = viewer + " .book-section";
  const litera = () => document.querySelector("#controls #btnSideToggle") &&
    document.getElementById("progressBar") && document.querySelector(selector);

  /* HUSH_IMAGES */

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
        #settings { display: flex; align-items: center; gap: 5px; white-space: nowrap;
          padding: 4px 6px; border-radius: 7px; font-size: 13px; font-weight: 500 }
        @media (max-width: 395px) {
          section { gap: 2px } section input { width: 44px }
          button { padding: 6px } :host([active]) #settings span { display: none }
        }
      </style>
      <section aria-label="阅读工具">
        <button class="focus" id="drag" title="拖动窗口" aria-label="拖动窗口">⠿</button>
        <label class="focus">底色<input type="range" min="0" max="100" value="0" aria-label="背景不透明度"><output>0%</output></label>
        <button class="focus" id="ink" title="切换黑白字色">白字</button>
        <button id="settings" title="阅读设置" aria-label="设置" aria-haspopup="dialog">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>
          </svg><span>设置</span>
        </button>
        <button id="toggle" title="切换纯文字模式 (F2)">纯文字 · F2</button>
      </section>`;
    document.body.append(host);

    const toggle = panel.getElementById("toggle");
    const slider = panel.querySelector("input");
    const ink = panel.getElementById("ink");
    const settings = panel.getElementById("settings");
    let fade = 0;
    const fadeKey = "hush:reader:text-transparency";
    try {
      const saved = Number(localStorage.getItem(fadeKey));
      if (saved >= 0 && saved <= 100) fade = saved;
    } catch { /* Storage can be disabled by the site. */ }
    let active = false;
    let lightText = false;
    let restoreImages;

    function paintText() {
      const alpha = 1 - fade / 100;
      if (alpha === 1) root.style.removeProperty("--hush-text-strength");
      else root.style.setProperty("--hush-text-strength", (100 - fade) + "%");
      root.toggleAttribute("data-hush-fade", alpha !== 1);
      if (!active) return;
      const ink = lightText ? "#ffffff" : "#17231f";
      root.style.setProperty("--hush-ink", alpha === 1 ? ink :
        "color-mix(in srgb, " + ink + " var(--hush-text-strength), transparent)");
      root.style.setProperty("--hush-halo", "rgba(" +
        (lightText ? "0,0,0," : "255,255,255,") + alpha * (lightText ? 2/3 : 0.8) + ")");
    }

    function paint() {
      const opacity = Number(slider.value) / 100;
      panel.querySelector("output").textContent = slider.value + "%";
      root.style.setProperty("--hush-paper", lightText
        ? "rgba(15,22,22," + opacity + ")" : "rgba(250,249,242," + opacity + ")");
      paintText();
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

    paintText();
    settings.onclick = () => {
      settings.blur();
      window.__TAURI_INTERNALS__?.invoke("reader_frame", { action: "settings", fade })
        .catch(() => console.warn("HushZlibReader: settings unavailable"));
    };
    window.addEventListener("hush-fade", ({ detail }) => {
      if (!Number.isInteger(detail) || detail < 0 || detail > 100) return;
      fade = detail;
      paintText();
      try { localStorage.setItem(fadeKey, String(fade)); } catch { /* Session only. */ }
    });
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
