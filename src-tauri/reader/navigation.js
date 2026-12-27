// Install at document start, before Litera adds in-book history entries.
(() => {
  if (window.top !== window) return;
  const entryLength = history.length;
  const firstIndex = window.navigation?.currentEntry?.index;
  window.addEventListener("keydown", event => {
    if (event.key !== "F3" || event.isComposing || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;

    // Skip chapter fragments, but keep normal back behaviour in the library.
    let steps = 1;
    if (document.querySelector("#idrviewer #viewport-root")) {
      const index = window.navigation?.currentEntry?.index;
      const extra = firstIndex >= 0 && index >= 0
        ? index - firstIndex
        : history.length - entryLength;
      steps += Math.max(0, extra);
    }
    history.go(-steps);
  }, true);
})();
