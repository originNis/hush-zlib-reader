// Keep Litera's original elements in place so pagination, lazy loading and
// native click handlers survive the round trip out of reading mode.
function collapseImages(selector) {
  const candidates = 'picture, img, svg, figure, [style*="background"]';
  const markers = new Map();
  const events = new AbortController();
  const options = { signal: events.signal };
  let current, timer, preview, stopLoading;

  function dismiss() {
    clearTimeout(timer);
    stopLoading?.();
    stopLoading = undefined;
    preview?.remove();
    current?.removeAttribute("data-preview");
    current?.setAttribute("aria-expanded", "false");
    preview = current = null;
  }

  function backgroundSource(art) {
    const background = getComputedStyle(art).backgroundImage;
    return /^url\(["']?(.+?)["']?\)$/.exec(background)?.[1];
  }

  function usable(image) {
    return image.naturalWidth > 2 && image.naturalHeight > 2 &&
      Math.max(image.naturalWidth, image.naturalHeight) >= 12;
  }

  // Litera can revoke a blob URL once the page has decoded it. Draw from
  // the live node while it still owns the pixels. Never read them back.
  function drawOriginal(art, width, height) {
    const image = art.matches("img") ? art : art.querySelector("img, image");
    if (!image) return;
    let w, h;
    if (image.matches("img")) {
      if (!image.complete || !usable(image)) return;
      w = image.naturalWidth;
      h = image.naturalHeight;
    } else {
      // The outer SVG is collapsed to 1px. Its viewBox or the image's
      // intrinsic bounding box still gives us the illustration's aspect ratio.
      const box = art.viewBox?.baseVal;
      const bounds = box?.width && box.height ? box : image.getBBox?.();
      if (!bounds || bounds.width < 3 || bounds.height < 3) return;
      w = bounds.width;
      h = bounds.height;
    }
    const scale = Math.min(width / w, height / h, 1);
    const canvas = document.createElement("canvas");
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(w * scale * ratio));
    canvas.height = Math.max(1, Math.round(h * scale * ratio));
    try {
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    } catch {
      // An incomplete source may still be replaced by the site's lazy loader.
      return;
    }
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", image.getAttribute("alt") || "插图");
    Object.assign(canvas.style, {
      display: "block", borderRadius: "6px",
      width: Math.round(w * scale) + "px", height: Math.round(h * scale) + "px"
    });
    return canvas;
  }

  function sources(art) {
    const img = art.matches("img") ? art : art.querySelector("img");
    if (img) {
      const lazy = [img.dataset.src, img.dataset.original, img.dataset.lazySrc,
        img.dataset.originalSrc, img.dataset.url];
      const urls = [img.currentSrc, img.src];
      // A successfully loaded 1×1 spacer is not an illustration.
      return usable(img)
        ? [...urls, ...lazy, backgroundSource(img)]
        : [...lazy, ...urls, backgroundSource(img)];
    }
    if (art.matches("svg")) {
      // A serialized SVG with an external image can "load" successfully
      // but only show the browser's broken-image icon. Serialize vectors only.
      const embedded = art.querySelector("image");
      if (embedded) return [embedded.getAttribute("href") || embedded.getAttribute("xlink:href")];
      const copy = art.cloneNode(true);
      copy.removeAttribute("data-hush-art");
      const svg = new XMLSerializer().serializeToString(copy);
      return ["data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)];
    }
    return [backgroundSource(art)];
  }

  function loadPreview(art, card, width, height) {
    // Keep site-wide img rules (including !important) out of the preview.
    const content = card.attachShadow({ mode: "open" });
    const attempted = new Set();
    const observer = new MutationObserver(load);
    let pending;
    function stop() {
      observer.disconnect();
      art.removeEventListener("load", load, true);
      if (pending) pending.onload = pending.onerror = null;
    }
    function load() {
      const original = drawOriginal(art, width, height);
      if (original) {
        stop();
        content.replaceChildren(original);
        return;
      }
      if (pending) return;
      const url = sources(art).find(src => src && !attempted.has(src));
      if (!url) {
        // A lazy loader may still replace the source while the pointer rests.
        content.textContent = "图片未载入，按 F2 查看原页";
        return;
      }
      attempted.add(url);
      content.textContent = "正在载入图片…";
      const image = document.createElement("img");
      pending = image;
      image.alt = art.querySelector("img")?.alt || art.getAttribute("alt") || "插图";
      image.onerror = () => {
        image.onload = image.onerror = null;
        pending = undefined;
        load();
      };
      image.onload = () => {
        const w = image.naturalWidth, h = image.naturalHeight;
        if (!usable(image)) return image.onerror();
        stop();
        const scale = Math.min(width / w, height / h, 1);
        Object.assign(image.style, {
          display: "block", borderRadius: "6px", objectFit: "contain",
          width: Math.round(w * scale) + "px", height: Math.round(h * scale) + "px"
        });
        content.replaceChildren(image);
      };
      image.src = url;
    }
    observer.observe(art, { attributes: true, subtree: true, childList: true });
    art.addEventListener("load", load, true);
    load();
    return stop;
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
    preview = card;
    document.body.append(card);
    stopLoading = loadPreview(art, card, width - 12, Math.max(24, space - 36));
  }

  function mark(art) {
    if (markers.has(art) || !art.closest(selector) ||
        art.parentElement?.closest("picture, svg")) return;
    if (!art.matches("picture, img, svg")) {
      // Never collapse text or a caption along with a CSS illustration.
      if (art.children.length || art.textContent.trim() || !backgroundSource(art)) return;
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
