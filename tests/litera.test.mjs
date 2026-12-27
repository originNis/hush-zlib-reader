import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const source = name => readFileSync(new URL("../src-tauri/reader/" + name, import.meta.url), "utf8");
const script = source("litera.js").replace("/* HUSH_CSS */", source("litera.css"));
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

test("keeps illustrations and their sources while hiding reader controls", t => {
  const { el, css, key } = fixture(t, `
    <section class="book-section">
      <picture><source srcset="pic.webp"><img src="pic.png" alt="插图"></picture>
      <svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="green"/></svg>
      <figure style="background-image: url(cover.png)"></figure>
    </section>`);
  const image = el("img");
  key("F2");
  for (const selector of ["picture", "img", "svg", "figure"]) {
    assert.notEqual(css(selector).display, "none", selector);
  }
  assert.equal(css("img").opacity, "1");
  assert.equal(el("source").getAttribute("srcset"), "pic.webp");
  assert.match(css("figure").backgroundImage, /cover\.png/);
  assert.equal(css("#progressBar").display, "none");
  key("F2");
  assert.equal(el("img"), image);
  assert.equal(image.getAttribute("src"), "pic.png");
});
