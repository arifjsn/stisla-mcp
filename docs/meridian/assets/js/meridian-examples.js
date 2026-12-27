(function () {
  function currentTheme() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
  function broadcast(theme) {
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-theme", theme: theme }, "*"); } catch (e) {} });
  }
  window.addEventListener("stisla:themechange", function (e) { broadcast((e.detail && e.detail.theme) || currentTheme()); });
  window.addEventListener("message", function (e) {
    if (!e.data || e.data.type !== "stisla-demo-height") return;
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) {
      if (f.contentWindow === e.source) { f.style.height = Math.max(96, Math.min(Number(e.data.height) || 240, 2600)) + "px"; }
    });
  });
  function requestHeights() {
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-demo-height-request" }, "*"); } catch (e) {} });
  }
  function sync() { broadcast(currentTheme()); requestHeights(); }
  window.addEventListener("load", function () { sync(); setTimeout(sync, 800); setTimeout(sync, 2200); });
  document.querySelectorAll("iframe.demo-frame").forEach(function (f) { f.addEventListener("load", sync); });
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
})();
