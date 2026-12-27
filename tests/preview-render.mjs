// Local rendering test. Run with Node and a Chromium-family browser in headless mode.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const cache = resolve(".cache", "preview-test");
mkdirSync(cache, { recursive: true });
const file = join(cache, "index.html");
const source = name => readFileSync("src-tauri/reader/" + name, "utf8");
const script = source("litera.js")
  .replace("/* HUSH_IMAGES */", () => source("images.js"))
  .replace("/* HUSH_CSS */", () => source("litera.css"));

const svg = (w,h) => "data:image/svg+xml;base64," + Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="teal"/></svg>`
).toString("base64");
const dot = svg(1,1), art = svg(800,600);
writeFileSync(file, `<!doctype html>
<style>body { margin:0 } body > div img { width:1px!important;height:1px!important } #printed {width:280px!important;height:210px!important} #full {width:680px!important;height:510px!important}</style>
<nav id="controls"><button id="btnSideToggle"></button></nav>
<div id="progressBar"></div>
<div id="idrviewer"><div id="viewport-root"><section class="book-section">
<p>lazy <img src="${dot}" data-src="${art}"></p>
<p>normal <img src="${art}"></p>
<p>placeholder only <img src="${dot}"></p>
<p>late <img src="${dot}"></p>
<p>wrapped <svg width="100%" height="100%"><image href="${art}"></image></svg></p>
<p>unavailable <svg viewBox="0 0 600 800"><image width="600" height="800" href="missing.png"/></svg></p>
<p>decoded <img id="original"></p>
<p>decoded SVG <svg viewBox="0 0 600 800"><image id="wrapped" width="600" height="800"/></svg></p>
<p>intrinsic SVG <svg width="100%" height="100%"><image id="intrinsic"/></svg></p>
<p>printed <img id="printed" src="${art}"></p>
<p>large <img id="full" src="${art}"></p>
</section></div></div>
<script>
const source = document.createElement("canvas");
source.width = 600;
source.height = 800;
const brush = source.getContext("2d");
brush.fillStyle = "teal";
brush.fillRect(0,0,600,800);
const ready = new Promise(resolve => source.toBlob(blob => {
  const url = URL.createObjectURL(blob);
  const a = document.querySelector("#original"), b = document.querySelector("#wrapped");
  const c = document.querySelector("#intrinsic");
  const loaded = [a,b,c].map(node => new Promise(done => node.onload = done));
  a.src = url;
  c.setAttribute("href", url);
  b.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
  Promise.all(loaded).then(() => { URL.revokeObjectURL(url); resolve(); });
}));
</script>
<script>${script}</script>
<script>
const wait = n => new Promise(r => setTimeout(r,n));
window.onunhandledrejection = e => {document.title = String(e.reason)};
window.onload = async () => {
  await ready;
  const panel = document.querySelector("#hush-tools").shadowRoot;
  const settings = panel.getElementById("settings");
  let requested;
  window.__TAURI_INTERNALS__ = { invoke: async (_, args) => { requested = args; } };
  const text = document.querySelector(".book-section p");
  const alpha = () => {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.fillStyle = getComputedStyle(text).webkitTextFillColor;
    ctx.fillRect(0,0,1,1);
    return ctx.getImageData(0,0,1,1).data[3];
  };
  function adjust(value) {
    window.dispatchEvent(new CustomEvent("hush-fade", { detail: value }));
  }
  if (settings.nextElementSibling.id !== "toggle") throw Error("button order");
  settings.click();
  adjust(50);
  if (Math.abs(alpha() - 128) > 1 || localStorage.getItem("hush:reader:text-transparency") !== "50")
    throw Error("native text transparency");
  settings.click();
  if (requested.action !== "settings" || requested.fade !== 50) throw Error("shared settings");
  const press = key => window.dispatchEvent(new KeyboardEvent("keydown", {key}));
  press("F2");
  if (Math.abs(alpha() - 128) > 1) throw Error("F2 text transparency");
  settings.focus();
  if (panel.host.getClientRects().length || panel.activeElement) throw Error("toolbar still reachable");
  press("Escape");
  if (!panel.host.getClientRects().length) throw Error("toolbar not restored");
  press("F2");
  const paper = getComputedStyle(document.documentElement).backgroundColor;
  adjust(100);
  if (alpha() !== 0 || getComputedStyle(document.documentElement).backgroundColor !== paper)
    throw Error("independent text transparency");
  adjust(0);
  if (alpha() !== 255 || !document.documentElement.hasAttribute("data-hush"))
    throw Error("close settings");
  const sizes = [];
  for (const [i, marker] of [...document.querySelectorAll(".hush-image")].entries()) {
    const before = getComputedStyle(marker).color;
    const text = getComputedStyle(marker.parentElement);
    if (before !== text.color || getComputedStyle(marker).font !== text.font) throw Error("marker typography");
    marker.dispatchEvent(new MouseEvent("mouseenter"));
    const bar = getComputedStyle(marker, "::after");
    if (bar.animationName !== "hush-wait" || bar.animationDuration !== "1s") throw Error("progress");
    if (i === 3) setTimeout(() => marker.nextElementSibling.src = "${art}", 1050);
    await wait(1350);
    if (getComputedStyle(marker, "::after").animationName === "hush-wait") throw Error("progress still visible");
    const style = getComputedStyle(marker);
    if (style.color === before || style.backgroundColor !== "rgba(0, 0, 0, 0)") throw Error("marker hover");
    const card = document.querySelector("#hush-preview");
    const content = card?.shadowRoot || card;
    const img = content?.querySelector("img,canvas");
    const rect = img?.getBoundingClientRect();
    if (rect && (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight)) throw Error("clipped");
    let pixel;
    if (img) {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(img, 0, 0, 1, 1);
      pixel = Array.from(ctx.getImageData(0, 0, 1, 1).data);
    }
    sizes.push([rect?.width || 0, rect?.height || 0, content?.textContent.includes("F2") && card.offsetWidth > 110, pixel]);
    marker.dispatchEvent(new MouseEvent("mouseleave"));
  }
  document.title = JSON.stringify(sizes);
};
</script>`);
const html = execFileSync(process.env.CHROMIUM || (process.platform === "win32"
  ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
  : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"), [
  "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
  "--disable-sync", "--disable-gpu", "--disable-extensions", "--disable-crash-reporter",
  "--user-data-dir=" + join(cache, "profile"), "--window-size=900,800", "--virtual-time-budget=22000",
  "--dump-dom", pathToFileURL(file).href
], { windowsHide:true, timeout:30000, encoding:"utf8", stdio:["ignore","pipe","ignore"] });
const title = html.match(/<title>(.*?)<\/title>/)?.[1];
assert.ok(title?.startsWith("["), title || "Render timed out");
const sizes = JSON.parse(title);
console.log("Rendered previews [width, height, fallback, RGBA]:",sizes);
assert.equal(sizes.length,11);
for (const i of [0,1,3,4,6,7,8,9,10]) {
  assert.ok(sizes[i][0] > 100 && sizes[i][1] > 100, "image size " + i);
  assert.deepEqual(sizes[i][3], [0,128,128,255], "image content " + i);
}
for (const i of [2,5]) assert.equal(sizes[i][2],true, "unavailable " + i);

assert.deepEqual(sizes[9].slice(0,2), [280,210]);
assert.deepEqual(sizes[10].slice(0,2), [680,510]);
