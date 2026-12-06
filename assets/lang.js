/* Site language preference.
 *
 * - The English home page is the default entry point. Send visitors to the
 *   Chinese home page when they chose Chinese earlier, or when the system
 *   language is Chinese and no choice has been made yet. An explicit /zh/
 *   URL is never redirected.
 * - Remember the choice made with a language switch or a footer language
 *   link.
 * - Keep Home and guide links on the English-only pages in the remembered
 *   language, so moving between pages does not silently switch languages.
 */
(() => {
  const KEY = "dublane:lang";

  function read() {
    try {
      return window.localStorage.getItem(KEY);
    } catch (error) {
      return null;
    }
  }

  function save(value) {
    try {
      window.localStorage.setItem(KEY, value);
    } catch (error) {
      /* Storage can be blocked; the links still work without it. */
    }
  }

  // Record every explicit choice. Registered before the redirect so a click
  // fired during the first paint is never lost.
  document.addEventListener("click", (event) => {
    const target = event.target;
    const link = target && target.closest ? target.closest("[data-set-lang]") : null;
    if (link) save(link.getAttribute("data-set-lang"));
  });

  const stored = read();

  if (document.documentElement.hasAttribute("data-home-en")) {
    let wantsChinese = stored === "zh";
    if (!stored) {
      const languages =
        navigator.languages && navigator.languages.length
          ? navigator.languages
          : [navigator.language || ""];
      wantsChinese = /^zh\b/i.test(languages[0] || "");
    }
    if (wantsChinese) {
      window.location.replace("zh/" + window.location.search + window.location.hash);
      return;
    }
  }

  const lang = stored === "zh" || stored === "en" ? stored : null;

  // The script runs in <head>, before the body exists, so defer the link
  // rewriting until the document has been parsed.
  function apply() {
    if (!lang) return;

    document.querySelectorAll("[data-home-link]").forEach((link) => {
      const href = link.getAttribute(lang === "zh" ? "data-home-zh" : "data-home-en");
      if (href) link.setAttribute("href", href);
    });

    document.querySelectorAll("[data-guide-link]").forEach((link) => {
      const href = link.getAttribute(lang === "zh" ? "data-guide-zh" : "data-guide-en");
      if (href) link.setAttribute("href", href);
    });

    // Pricing is English-only; show Chinese readers the way back.
    if (lang === "zh") {
      document.querySelectorAll("[data-zh-note]").forEach((note) => {
        note.hidden = false;
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
