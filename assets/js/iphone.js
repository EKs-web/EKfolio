/* Folio: iPhone touch extras. Only runs when device-detect.js set html.is-iphone. */
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("is-iphone")) return;

  /* The app height follows the iOS toolbars so fixed overlays and full height sections
     never sit under the URL bar or the home indicator. */
  var syncHeight = function () {
    root.style.setProperty("--app-h", window.innerHeight + "px");
  };
  syncHeight();
  window.addEventListener("resize", syncHeight, { passive: true });
  window.addEventListener("orientationchange", function () {
    window.setTimeout(syncHeight, 260);
  }, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncHeight, { passive: true });
  }

  /* A touchstart listener lets iOS apply the :active pressed states. */
  document.addEventListener("touchstart", function () {}, { passive: true });

  /* Swipe down on an open photo lightbox to dismiss it. */
  ["archive-lightbox", "showcase-lightbox"].forEach(function (id) {
    var box = document.getElementById(id);
    if (!box) return;
    var startX = 0;
    var startY = 0;
    var tracking = false;
    box.addEventListener("touchstart", function (event) {
      if (event.touches.length !== 1) { tracking = false; return; }
      tracking = true;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });
    box.addEventListener("touchcancel", function () { tracking = false; }, { passive: true });
    box.addEventListener("touchend", function (event) {
      if (!tracking) return;
      tracking = false;
      var touch = event.changedTouches[0];
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;
      if (dy > 90 && Math.abs(dx) < 70) {
        var close = box.querySelector(".lightbox-close");
        if (close) close.click();
      }
    }, { passive: true });
  });

  /* Keep the active tab centred in the horizontal photo archive tab strip. */
  var tabs = document.getElementById("showcase-tabs");
  if (tabs) {
    var centerTab = function (tab) {
      if (!tab) return;
      var strip = tabs.getBoundingClientRect();
      var rect = tab.getBoundingClientRect();
      var target = tabs.scrollLeft + (rect.left - strip.left) - (tabs.clientWidth - rect.width) / 2;
      tabs.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
    };
    tabs.addEventListener("click", function (event) {
      var tab = event.target.closest ? event.target.closest(".archive-filter") : null;
      if (tab) window.setTimeout(function () { centerTab(tab); }, 60);
    });
    if (window.MutationObserver) {
      var watcher = new MutationObserver(function () {
        centerTab(tabs.querySelector(".archive-filter.is-active"));
      });
      watcher.observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    centerTab(tabs.querySelector(".archive-filter.is-active"));
  }
})();
