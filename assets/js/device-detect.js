/* Device detection for Folio.
   iPhone visitors get the iPhone layout (html.is-iphone), computers and laptops keep
   the desktop site untouched. Add ?device=iphone or ?device=desktop to force one. */
(function () {
  "use strict";

  var root = document.documentElement;
  var ua = navigator.userAgent || "";
  var platform = navigator.platform || "";
  var forced = "";

  try {
    forced = new URLSearchParams(window.location.search).get("device") || "";
    if (forced === "iphone" || forced === "desktop") {
      window.sessionStorage.setItem("folio-device", forced);
    } else {
      forced = window.sessionStorage.getItem("folio-device") || "";
    }
  } catch (error) {
    forced = "";
  }

  var isIPhone = /iPhone|iPod/i.test(ua) || platform === "iPhone" || platform === "iPod";
  /* iPad reports a Macintosh user agent since iPadOS 13, so an iPad stays on desktop. */

  if (forced === "iphone") isIPhone = true;
  if (forced === "desktop") isIPhone = false;

  root.classList.toggle("is-iphone", isIPhone);
  root.setAttribute("data-device", isIPhone ? "iphone" : "desktop");
})();
