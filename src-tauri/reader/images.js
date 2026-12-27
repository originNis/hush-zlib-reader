// Keep Litera's original elements in place so pagination, lazy loading and
// native click handlers survive the round trip out of reading mode.
function collapseImages(selector) {
  const candidates = 'picture, img, svg, figure, [style*="background"]';
  const markers = new Map();
  const events = new AbortController();
  const options = { signal: events.signal };
  let current, timer, preview;

  function dismiss() {
    clearTimeout(timer);
    preview?.remove();
    current?.removeAttribute("data-preview");
    current?.setAttribute("aria-expanded", "false");
    preview = current = null;
  }

  function imageSource(art) {
    const img = art.matches("img") ? art : art.querySelector("img");
    if (img) return img.currentSrc || img.src || img.dataset.src;
    if (art.matches("svg")) {
      const svg = new XMLSerializer().serializeToString(art);
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    }
    const background = getComputedStyle(art).backgroundImage;
    return /^url\(["']?(.+?)["']?\)$/.exec(background)?.[1];
  }

  function expand(art, marker) {
    if (current !== marker || !marker.isConnected || !art.isConnected) return dismiss();
    marker.setAttribute("aria-expanded", "true");
    marker.setAttribute("data-preview", "open");
    const box = marker.getBoundingClientRect();
    const below = innerHeight - box.bottom >= box.top;
    const space = below ? innerHeight - box.bottom : box.top;
    const width = Math.min(640, innerWidth - 28);
    const center = Math.min(innerWidth - width / 2 - 12,
      Math.max(width / 2 + 12, box.left + box.width / 2));

    const card = document.createElement("div");
    card.id = "hush-preview";
    card.setAttribute("role", "status");
    card.style.left = center + "px";
    card.style[below ? "top" : "bottom"] =
      (below ? box.bottom : innerHeight - box.top) + 8 + "px";
    const image = document.createElement("img");
    image.alt = art.querySelector("img")?.alt || art.getAttribute("alt") || "插图";
    image.style.maxWidth = width - 12 + "px";
    image.style.maxHeight = Math.max(24, space - 36) + "px";
    card.textContent = "正在载入图片…";
    image.onload = () => card.replaceChildren(image);
    image.onerror = () => { card.textContent = "图片未载入，按 F2 查看原页"; };
    const src = imageSource(art);
    if (src) image.src = src;
    else image.onerror();
    preview = card;
    document.body.append(card);
  }

  function mark(art) {
    if (markers.has(art) || !art.closest(selector) ||
        art.parentElement?.closest("picture, svg")) return;
    if (!art.matches("picture, img, svg")) {
      // Never collapse text or a caption along with a CSS illustration.
      if (art.children.length || art.textContent.trim() || !imageSource(art)) return;
    }
    const marker = document.createElement("span");
    marker.className = "hush-image";
    marker.textContent = "[图片]";
    marker.tabIndex = 0;
    marker.setAttribute("role", "button");
    marker.setAttribute("aria-label", "图片，悬停一秒或按回车预览");
    marker.setAttribute("aria-expanded", "false");
    marker.onmouseenter = () => {
      dismiss();
      current = marker;
      marker.setAttribute("data-preview", "waiting");
      timer = setTimeout(() => expand(art, marker), 1000);
    };
    marker.onmouseleave = marker.onblur = () => {
      if (current === marker) dismiss();
    };
    marker.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
    };
    marker.onkeydown = event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const wasOpen = current === marker && preview;
      dismiss();
      if (!wasOpen) {
        current = marker;
        expand(art, marker);
      }
    };
    art.setAttribute("data-hush-art", "");
    art.before(marker);
    markers.set(art, marker);
  }

  function scan(node) {
    if (node.nodeType !== 1 || node.classList.contains("hush-image")) return;
    if (node.matches(candidates)) mark(node);
    node.querySelectorAll(candidates).forEach(mark);
  }

  function restore(marker, art) {
    if (current === marker) dismiss();
    art.removeAttribute("data-hush-art");
    marker.remove();
    markers.delete(art);
  }

  const observer = new MutationObserver(records => {
    if (records.some(record => record.removedNodes.length)) {
      markers.forEach((marker, art) => {
        if (!art.isConnected || marker.parentNode !== art.parentNode) restore(marker, art);
      });
    }
    for (const record of records) record.addedNodes.forEach(scan);
  });
  const reader = document.getElementById("idrviewer");
  scan(reader);
  observer.observe(reader, { childList: true, subtree: true });
  window.addEventListener("scroll", dismiss, { ...options, capture: true });
  for (const event of ["resize", "blur", "pagehide"]) window.addEventListener(event, dismiss, options);
  return () => {
    observer.disconnect();
    events.abort();
    dismiss();
    markers.forEach(restore);
  };
}
