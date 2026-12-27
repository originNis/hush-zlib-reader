import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const navigation = readFileSync(new URL("../src-tauri/reader/navigation.js", import.meta.url), "utf8");

function page(t, markup) {
  const { window } = new JSDOM(markup, { runScripts: "outside-only", url: "https://reader.example/read/story" });
  t.after(() => window.close());
  const moves = [];
  window.history.go = delta => moves.push(delta);
  window.eval(navigation);
  function press(options = {}) {
    const event = new window.KeyboardEvent("keydown", { key: "F3", cancelable: true, ...options });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { window, moves, press };
}

test("F3 leaves the reader in one step even after chapter changes", t => {
  const { window, moves, press } = page(t, '<div id="idrviewer"><div id="viewport-root"></div></div>');
  window.history.pushState({}, "", "#chapter2");
  window.history.pushState({}, "", "#chapter3");
  assert.equal(press(), true);
  assert.deepEqual(moves, [-3]);
});

test("library navigation backs up once and does not intercept other shortcuts", t => {
  const { window, moves, press } = page(t, "<main>Library</main>");
  window.history.pushState({}, "", "#result");
  assert.equal(press({ key: "F2" }), false);
  assert.equal(press({ ctrlKey: true }), false);
  assert.equal(press(), true);
  press({ repeat: true });
  assert.deepEqual(moves, [-1]);
});
