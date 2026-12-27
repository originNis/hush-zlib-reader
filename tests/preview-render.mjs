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
<style>body { margin:0 } body > div img { width:1px!important;height:1px!important }</style>
<nav id="controls"><button id="btnSideToggle"></button></nav>
<div id="progressBar"></div>
<div id="idrviewer"><div id="viewport-root"><section class="book-section">
<p>lazy <img src="${dot}" data-src="${art}"></p>
<p>normal <img src="${art}"></p>
<p>placeholder only <img src="${dot}"></p>
<p>late <img src="${dot}"></p>
<p>wrapped <svg width="100%" height="100%"><image href="${art}"></image></svg></p>
</section></div></div>
<script>${script}</script>
<script>
const wait = n => new Promise(r => setTimeout(r,n));
window.onload = async () => {
  window.dispatchEvent(new KeyboardEvent("keydown", {key:"F2"}));
  const sizes = [];
  for (const [i, marker] of [...document.querySelectorAll(".hush-image")].entries()) {
    const before = getComputedStyle(marker).color;
    const text = getComputedStyle(marker.parentElement);
    if (before !== text.color || getComputedStyle(marker).font !== text.font) throw Error("marker typography");
    marker.dispatchEvent(new MouseEvent("mouseenter"));
    if (i === 3) setTimeout(() => marker.nextElementSibling.src = "${art}", 1050);
    await wait(1350);
    const style = getComputedStyle(marker);
    if (style.color === before || style.backgroundColor !== "rgba(0, 0, 0, 0)") throw Error("marker hover");
    const card = document.querySelector("#hush-preview");
    const content = card?.shadowRoot || card;
    const img = content?.querySelector("img,canvas");
    const rect = img?.getBoundingClientRect();
    sizes.push([rect?.width || 0, rect?.height || 0, content?.textContent.includes("F2") && card.offsetWidth > 110]);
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
  "--user-data-dir=" + join(cache, "profile"), "--window-size=840,620", "--virtual-time-budget=10500",
  "--dump-dom", pathToFileURL(file).href
], { windowsHide:true, timeout:30000, encoding:"utf8", stdio:["ignore","pipe","ignore"] });
const sizes = JSON.parse(html.match(/<title>(.*?)<\/title>/)?.[1] || "[]");
console.log("Rendered previews [width, height, fallback]:",sizes);
assert.equal(sizes.length,5);
for (const i of [0,1,3,4]) assert.ok(sizes[i][0] > 100 && sizes[i][1] > 100);
assert.equal(sizes[2][2],true);
