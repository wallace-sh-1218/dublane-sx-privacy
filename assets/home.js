/* Screenshot carousel on the landing pages.
   The track scrolls with CSS scroll-snap on its own; this file only adds
   arrow buttons, dot state and keyboard support. */
(() => {
  const root = document.querySelector("[data-carousel]");
  if (!root) return;

  const track = root.querySelector(".shots-track");
  const slides = Array.from(track.children);
  const dots = Array.from(root.querySelectorAll("[data-shot-to]"));
  const prev = root.querySelector("[data-shot-prev]");
  const next = root.querySelector("[data-shot-next]");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  let scrollTimer = 0;

  function current() {
    const middle = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    slides.forEach((slide, index) => {
      const centre = slide.offsetLeft + slide.clientWidth / 2;
      const distance = Math.abs(centre - middle);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  }

  function go(index) {
    const target = Math.max(0, Math.min(slides.length - 1, index));
    track.scrollTo({
      left: slides[target].offsetLeft,
      behavior: reduce.matches ? "auto" : "smooth",
    });
  }

  function sync() {
    const active = current();
    dots.forEach((dot, index) => {
      const on = index === active;
      dot.classList.toggle("on", on);
      dot.setAttribute("aria-current", on ? "true" : "false");
    });
  }

  dots.forEach((dot, index) => {
    dot.addEventListener("click", () => go(index));
  });

  if (prev) prev.addEventListener("click", () => go(current() - 1));
  if (next) next.addEventListener("click", () => go(current() + 1));

  track.addEventListener(
    "scroll",
    () => {
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(sync, 80);
    },
    { passive: true },
  );

  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(current() + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(current() - 1);
    }
  });

  sync();
})();

/* Recommend the download for the visitor's OS: ring the matching button,
   move it first and drop a short badge on it, and point the topbar button at
   the same platform. Best-effort by user agent - unknown platforms leave the
   buttons exactly as authored, so nothing is guessed for them. */
(() => {
  const ua = navigator.userAgent;
  const win = /Windows NT/.test(ua);
  const mac = /Mac OS X|Macintosh/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  const rec = win ? "windows" : mac ? "macos" : "";
  if (!rec) return;
  const pick = document.querySelector(`[data-dl="${rec}"]`);
  if (pick) {
    pick.classList.add("recommended");
    const tag = document.createElement("span");
    tag.className = "rec-tag";
    tag.textContent = pick.dataset.recLabel || "Recommended";
    pick.appendChild(tag);
  }
  const top = document.querySelector("[data-dl-top]");
  if (top && pick) {
    const href = pick.getAttribute("href");
    if (href) top.setAttribute("href", href);
  }
})();
