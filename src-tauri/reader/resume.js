// Run once on the remembered detail page, using only a fresh Read Online link.
(() => {
  const find = () => {
    const links = document.querySelectorAll('a[href*="/read/"]');
    for (const link of links) {
      const target = new URL(link.href, location.href);
      if (target.protocol !== "https:" || target.username || target.password ||
          !target.pathname.startsWith("/read/")) continue;
      if (target.hostname === "reader." + location.hostname ||
          target.hostname === "litera-reader.com" ||
          target.hostname.endsWith(".litera-reader.com")) return target;
    }
  };
  const observer = new MutationObserver(follow);
  const timeout = setTimeout(cancel, 12000);
  function cancel() {
    clearTimeout(timeout);
    observer.disconnect();
    window.removeEventListener("pagehide", cancel);
    window.removeEventListener("pointerdown", cancel, true);
  }
  function follow() {
    const target = find();
    if (!target) return;
    cancel();
    location.assign(target.href);
  }
  window.addEventListener("pagehide", cancel);
  window.addEventListener("pointerdown", cancel, true);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  follow();
})();
