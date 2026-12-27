(function () {
  var key = "stisla-mcp-theme";
  function currentTheme() { return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function broadcast(theme) {
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-theme", theme: theme }, "*"); } catch (e) {} });
  }
  function applyTheme(theme) {
    if (theme === "dark") document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem(key, theme); } catch (e) {}
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      var icon = b.querySelector("i[data-lucide]");
      if (icon) { icon.setAttribute("data-lucide", theme === "dark" ? "sun" : "moon"); if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); }
    });
    broadcast(theme);
  }
  function init() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) { b.addEventListener("click", function () { applyTheme(currentTheme() === "dark" ? "light" : "dark"); }); });
    document.querySelectorAll("[data-copy]").forEach(function (b) {
      b.addEventListener("click", function () {
        var el = document.getElementById("snippet-" + b.getAttribute("data-copy"));
        if (!el) return;
        var txt = el.textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { if (window.Stisla && Stisla.toast) Stisla.toast.success("Copied"); });
        else { var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
      });
    });
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-copy-code]");
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      var host = btn.closest(".code-details") || btn.parentElement;
      var code = host && host.querySelector("code");
      if (!code) return;
      var text = code.textContent;
      function done() {
        var old = btn.textContent; btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = old; }, 1400);
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
      function fallback() {
        var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (err) {}
        ta.remove(); done();
      }
    });
    window.addEventListener("message", function (e) {
      if (!e.data || e.data.type !== "stisla-demo-height") return;
      document.querySelectorAll("iframe.demo-frame").forEach(function (f) {
        if (f.contentWindow === e.source) { var h = Math.max(96, Math.min(Number(e.data.height) || 240, 1400)); f.style.height = h + "px"; }
      });
    });
    function requestHeights() {
      document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-demo-height-request" }, "*"); } catch (e) {} });
    }
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) {
      f.addEventListener("load", function () {
        try { f.contentWindow.postMessage({ type: "stisla-theme", theme: currentTheme() }, "*"); } catch (e) {}
        requestHeights();
      });
    });
    requestHeights();
    setTimeout(requestHeights, 1000);
    setTimeout(requestHeights, 2500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
