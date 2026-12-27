import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const source = name => readFileSync(new URL("../src-tauri/reader/" + name, import.meta.url), "utf8");
const script = source("litera.js")
  .replace("/* HUSH_IMAGES */", source("images.js"))
  .replace("/* HUSH_CSS */", source("litera.css"));
const flow = '<div class="single-mode"><section class="book-section"><p>正文</p><img></section></div>';

function fixture(t, content = flow) {
  const dom = new JSDOM(`<!doctype html><html><body>
    <header><nav id="controls"><button id="btnSideToggle"></button></nav>
    <div id="progressBar"></div></header>
    <nav id="sidebar"></nav>
    <div id="idrviewer"><div id="viewport-root">${content}</div></div>
    <div id="modals-root">Login</div>
  </body></html>`, { runScripts: "outside-only" });
  t.after(() => {
    window.dispatchEvent(new window.Event("pagehide"));
    window.close();
  });
  const { window } = dom;
  const { document } = window;
  const el = selector => document.querySelector(selector);
  const css = selector => window.getComputedStyle(el(selector));
  const key = key => window.dispatchEvent(new window.KeyboardEvent("keydown", { key }));
  window.eval(script);
  return { window, el, css, key };
}

test("does not apply to a login, canvas or unrecognized viewer", t => {
  const { el, key } = fixture(t, "<canvas></canvas>");
  key("F2");
  assert.equal(el("#hush-tools, [data-hush]"), null);
});

test("waits for text, attaches once and preserves native chapter nodes", async t => {
  const { window, el, css, key } = fixture(t, "");
  el("#viewport-root").innerHTML = flow;
  await Promise.resolve();
  window.eval(script);
  assert.equal(window.document.querySelectorAll("#hush-tools").length, 1);
  const text = el("p");
  key("F2");
  for (const selector of ["#controls", "#progressBar", "#sidebar"]) {
    assert.equal(css(selector).display, "none", selector);
  }
  assert.notEqual(css("#modals-root").display, "none");
  assert.equal(css("#idrviewer").backgroundColor, "rgba(0, 0, 0, 0)");
  assert.equal(css("p").opacity, "1");
  assert.equal(el("p"), text);
  key("Escape");
  assert.notEqual(css("#sidebar").display, "none");
  assert.equal(el("[data-hush]"), null);
  assert.equal(el("p"), text);
});

test("change background opacity and contrast independently and restore styles", t => {
  const { window, el, css } = fixture(t);
  const panel = el("#hush-tools").shadowRoot;
  const toggle = panel.getElementById("toggle");
  const range = panel.querySelector("input");
  toggle.click();
  const vars = el("html").style;
  const initialInk = vars.getPropertyValue("--hush-ink");
  assert.equal(vars.getPropertyValue("--hush-paper"), "rgba(250,249,242,0)");
  range.value = 35;
  range.dispatchEvent(new window.Event("input"));
  assert.equal(vars.getPropertyValue("--hush-paper"), "rgba(250,249,242,0.35)");
  assert.equal(vars.getPropertyValue("--hush-ink"), initialInk);
  panel.getElementById("ink").click();
  assert.equal(vars.getPropertyValue("--hush-ink"), "#ffffff");
  assert.equal(css("body").opacity, "1");
  toggle.click();
  assert.equal(vars.getPropertyValue("--hush-paper"), "");
});
test("only uses the local frame bridge on explicit toggle and drag", t => {
  const { window, el, key } = fixture(t);
  const requests = [];
  window.__TAURI_INTERNALS__ = {
    invoke: async (name, { action }) => requests.push([name, action])
  };
  key("F2");
  const drag = el("#hush-tools").shadowRoot.getElementById("drag");
  drag.dispatchEvent(new window.MouseEvent("mousedown", { button: 0 }));
  key("Escape");
  assert.deepEqual(requests, ["plain", "drag", "restore"].map(action => ["reader_frame", action]));
});

function illustrated(t) {
  const page = fixture(t, `
    <section class="book-section">
      <p>第一段<picture><source srcset="pic.webp"><img src="pic.png" alt="插图"></picture>下一段</p>
      <svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="green"/></svg>
      <figure style="background-image: url(cover.png)"></figure>
    </section>`);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { window, key, el } = page;
  window.setTimeout = globalThis.setTimeout;
  window.clearTimeout = globalThis.clearTimeout;
  key("F2");
  const markers = () => [...window.document.querySelectorAll(".hush-image")];
  const hover = (index, type = "mouseenter") =>
    markers()[index].dispatchEvent(new window.MouseEvent(type));
  return { ...page, markers, hover, preview: () => el("#hush-preview") };
}

test("F2 substitutes one inline marker per illustration, then restores the original nodes", t => {
  const { el, css, key, markers } = illustrated(t);
  const image = el("img");
  assert.equal(el("p").textContent, "第一段[图片]下一段");
  assert.equal(markers().length, 3);
  for (const selector of ["picture", "svg", "figure"]) {
    assert.equal(css(selector).opacity, "0", selector);
    assert.equal(css(selector).position, "absolute", selector);
  }
  assert.equal(css(".hush-image").display, "inline");
  assert.equal(css(".hush-image").backgroundColor, "rgba(0, 0, 0, 0)");
  assert.equal(css("#progressBar").display, "none");
  key("F2");
  assert.equal(markers().length, 0);
  assert.equal(el("[data-hush-art]"), null);
  assert.equal(el("img"), image);
  assert.equal(image.getAttribute("src"), "pic.png");
  assert.equal(el("source").getAttribute("srcset"), "pic.webp");
  assert.match(css("figure").backgroundImage, /cover\.png/);
  key("F2");
  assert.equal(markers().length, 3);
});

test("hover highlights immediately, waits 1000 ms, then closes on leave", t => {
  const { markers, hover, preview, window } = illustrated(t);
  hover(0);
  assert.equal(markers()[0].dataset.preview, "waiting");
  t.mock.timers.tick(999);
  assert.equal(preview(), null);
  t.mock.timers.tick(1);
  assert.equal(markers()[0].getAttribute("aria-expanded"), "true");
  assert.equal(window.getComputedStyle(preview()).pointerEvents, "none");
  hover(0, "mouseleave");
  assert.equal(preview(), null);
});

test("early exit, switching targets and leaving F2 cancel any pending previews", t => {
  const { hover, preview, key } = illustrated(t);
  hover(0);
  t.mock.timers.tick(700);
  hover(0, "mouseleave");
  t.mock.timers.tick(500);
  assert.equal(preview(), null);
  hover(1);
  t.mock.timers.tick(500);
  hover(2);
  t.mock.timers.tick(500);
  assert.equal(preview(), null);
  key("Escape");
  t.mock.timers.tick(1000);
  assert.equal(preview(), null);
});

test("new chapters gain markers and removed illustrations dismiss the preview", async t => {
  const { el, markers, hover, preview } = illustrated(t);
  el(".book-section").innerHTML = '<p>新章节<img src="new.jpg"></p>';
  await Promise.resolve();
  assert.equal(markers().length, 1);
  hover(0);
  t.mock.timers.tick(1000);
  assert.ok(preview());
  el("img").remove();
  await Promise.resolve();
  assert.equal(preview(), null);
  assert.equal(markers().length, 0);
});

test("preview uses the hovered source and ignores late loads after dismissal", t => {
  const { window, hover, preview, key } = illustrated(t);
  const doc = window.document;
  const create = doc.createElement.bind(doc);
  const requests = [];
  t.mock.method(doc, "createElement", tag => {
    const node = create(tag);
    if (tag === "img") {
      Object.defineProperties(node, {
        naturalWidth: { value: 800 },
        naturalHeight: { value: 600 }
      });
      requests.push(node);
    }
    return node;
  });
  hover(0);
  t.mock.timers.tick(999);
  assert.equal(requests.length, 0);
  t.mock.timers.tick(1);
  assert.equal(requests[0].getAttribute("src"), "pic.png");
  hover(0, "mouseleave");
  hover(1);
  t.mock.timers.tick(1000);
  requests[0].dispatchEvent(new window.Event("load"));
  assert.equal(preview().shadowRoot.querySelector("img"), null);
  requests[1].dispatchEvent(new window.Event("load"));
  assert.match(preview().shadowRoot.querySelector("img").src, /^data:image\/svg\+xml/);
  hover(2);
  t.mock.timers.tick(1000);
  assert.equal(requests[2].getAttribute("src"), "cover.png");
  requests[2].dispatchEvent(new window.Event("error"));
  assert.match(preview().shadowRoot.textContent, /F2/);
  key("F2");
  assert.equal(preview(), null);
});

test("resume restores relative scroll only when the reader has not restored progress", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const initial of [0, 300]) {
    const dom = new JSDOM(`<div id="controls"><button id="btnSideToggle"></button></div>
      <div id="progressBar"></div><div id="idrviewer">
      <div id="viewport-root" style="overflow-y:auto"><section class="book-section"></section></div></div>`,
      { runScripts: "outside-only", url: "https://reader.example/read/hash/book/a/title?token=private" });
    const { window } = dom;
    t.after(() => window.close());
    window.setTimeout = globalThis.setTimeout;
    window.clearTimeout = globalThis.clearTimeout;
    window.localStorage.setItem("hush:scroll:a", JSON.stringify({ top: 125, range: 500 }));
    const area = window.document.querySelector("#viewport-root");
    Object.defineProperties(area, { clientHeight: { value: 300 }, scrollHeight: { value: 1300 } });
    area.scrollTop = initial;
    window.eval(script.replace("/* HUSH_RESUMING */false", "true"));
    t.mock.timers.tick(1000);
    assert.equal(area.scrollTop, initial || 250);
    area.scrollTop = 620;
    area.dispatchEvent(new window.Event("scroll"));
    window.dispatchEvent(new window.Event("pagehide"));
    assert.deepEqual(JSON.parse(window.localStorage.getItem("hush:scroll:a")), { top: 620, range: 1000 });
  }
});
