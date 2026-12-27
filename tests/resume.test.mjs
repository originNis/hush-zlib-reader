import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import vm from "node:vm";

const script = readFileSync(new URL("../src-tauri/reader/resume.js", import.meta.url), "utf8");
function detail(t) {
  const { window } = new JSDOM("<main></main>");
  const urls = [];
  const { document, MutationObserver } = window;
  const location = { href: "https://books.example/book/12", hostname: "books.example",
    assign: url => urls.push(url) };
  t.after(() => {
    window.dispatchEvent(new window.Event("pagehide"));
    window.close();
  });
  vm.runInNewContext(script, { URL, location, document, MutationObserver, window, setTimeout, clearTimeout });
  return { window, urls, document };
}

test("resume waits for a fresh reader link and follows it exactly once", async t => {
  const { document, urls } = detail(t);
  document.body.innerHTML = '<a href="https://unrelated.example/read/1">wrong host</a>';
  await Promise.resolve();
  assert.deepEqual(urls, []);
  const target = "https://reader.books.example/read/example?signature=fresh";
  document.querySelector("a").href = target;
  await Promise.resolve();
  document.querySelector("a").href = target + "2";
  await Promise.resolve();
  assert.deepEqual(urls, [target]);
});

test("a user gesture cancels pending automatic navigation", async t => {
  const { document, urls, window } = detail(t);
  window.dispatchEvent(new window.Event("pointerdown"));
  document.body.innerHTML = '<a href="https://reader.books.example/read/12">reader</a>';
  await Promise.resolve();
  assert.deepEqual(urls, []);
});
