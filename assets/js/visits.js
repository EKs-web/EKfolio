/* Folio: silent visitor counter. Pings Abacus once per browser per calendar day.
   Local previews (localhost, 127.0.0.1, file://) never count. Never throws or logs. */
(function () {
  "use strict";

  try {
    var host = window.location.hostname;
    var protocol = window.location.protocol;
    if (!host || host === "localhost" || host === "127.0.0.1" || protocol === "file:") return;
    if (typeof window.fetch !== "function") return;

    var now = new Date();
    var month = String(now.getMonth() + 1);
    var day = String(now.getDate());
    if (month.length < 2) month = "0" + month;
    if (day.length < 2) day = "0" + day;
    var today = now.getFullYear() + "-" + month + "-" + day;

    var storageKey = "folio-visit-day";
    var lastVisit = "";
    try {
      lastVisit = window.localStorage.getItem(storageKey) || "";
    } catch (error) {
      lastVisit = "";
    }
    if (lastVisit === today) return;

    try {
      window.localStorage.setItem(storageKey, today);
    } catch (error) {}

    window.fetch("https://abacus.jasoncameron.dev/hit/ekfolio-visits/views", {
      method: "GET",
      mode: "cors",
      keepalive: true,
      credentials: "omit",
      cache: "no-store"
    }).catch(function () {});
  } catch (error) {}
})();
