// Keep Litera's original elements in place so pagination, lazy loading and
// native click handlers survive the round trip out of reading mode.
function collapseImages(selector) {
  const candidates = 'picture, img, svg, figure, [style*="background"]';
  const markers = new Map();
  const bookSizes = new WeakMap();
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

  function previewSize(art, w, h) {
    const book = bookSizes.get(art);
    // SVG wrappers sometimes have a tall empty viewport around the artwork.
    const scale = Math.min((innerWidth - 36) / w, (innerHeight - 36) / h,
      book ? Math.min(book.width / w, book.height / h) : 1);
    return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  }

  // Litera can revoke a blob URL once the page has decoded it. Draw from
  // the live node while it still owns the pixels. Never read them back.
  function drawOriginal(art) {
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
    const [width, height] = previewSize(art, w, h);
    const canvas = document.createElement("canvas");
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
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
      width: width + "px", height: height + "px"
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

  function loadPreview(art, card, position) {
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
      const original = drawOriginal(art);
      if (original) {
        stop();
        content.replaceChildren(original);
        position();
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
        const [width, height] = previewSize(art, w, h);
        Object.assign(image.style, {
          display: "block", borderRadius: "6px", objectFit: "contain",
          width: width + "px", height: height + "px"
        });
        content.replaceChildren(image);
        position();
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
    const card = document.createElement("div");
    card.id = "hush-preview";
    card.setAttribute("role", "status");
    function position() {
      const w = card.offsetWidth, h = card.offsetHeight;
      const x = box.left + box.width / 2;
      const y = box.bottom + 8 + h <= innerHeight - 12 ? box.bottom + 8
        : box.top - 8 - h >= 12 ? box.top - 8 - h : (innerHeight - h) / 2;
      card.style.left = Math.max(12 + w / 2, Math.min(innerWidth - 12 - w / 2, x)) + "px";
      card.style.top = y + "px";
    }
    preview = card;
    document.body.append(card);
    stopLoading = loadPreview(art, card, position);
    position();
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
    const items = [...node.querySelectorAll(candidates)];
    if (node.matches(candidates)) items.unshift(node);
    // Read layout before collapsing any images in the chapter.
    for (const art of items) {
      if (markers.has(art) || !art.closest(selector)) continue;
      const source = art.matches("picture") ? art.querySelector("img") : art;
      const rect = source?.getBoundingClientRect();
      if (rect?.width >= 12 && rect.height >= 12) bookSizes.set(art, rect);
    }
    items.forEach(mark);
  }

  function restore(marker, art) {
    if (current === marker) dismiss();
    art.removeAttribute("data-hush-art");
    marker.remove();
    markers.delete(art);
    bookSizes.delete(art);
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
