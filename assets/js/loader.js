(function () {
  "use strict";

  var root = document.documentElement;
  var loader = document.getElementById("page-loader");
  if (!loader) return;

  root.classList.add("is-loading");
  if (document.body) document.body.setAttribute("aria-busy", "true");

  var reduced = false;
  try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  /* The iPhone edition keeps the full desktop loader, iOS Reduce Motion or not. */
  if (root.classList.contains("is-iphone")) reduced = false;

  var pctEl = loader.querySelector("[data-loader-pct]");
  var wordEl = loader.querySelector("[data-loader-word]");
  var factEl = loader.querySelector("[data-loader-fact-text]");
  var arc = loader.querySelector(".dial-arc");
  var FACTS = [
    "The Wright brothers' first powered flight on 17 December 1903 lasted 12 seconds and covered 120 feet.",
    "The Boeing 747 first flew on 9 February 1969 and entered service with Pan Am on 22 January 1970.",
    "Concorde entered passenger service on 21 January 1976 and flew London to New York in about three hours.",
    "The SR-71 Blackbird set the air-breathing crewed speed record in July 1976 at 2,193 mph.",
    "The de Havilland Comet, the world's first commercial jet airliner, entered service in May 1952.",
    "Alcock and Brown made the first nonstop transatlantic flight in June 1919, landing in a bog in Ireland.",
    "Amelia Earhart became the first woman to fly solo across the Atlantic in May 1932.",
    "The Airbus A380 made its first flight on 27 April 2005."
  ];
  var factIndex = 0;
  var factTimer = 0;
  var factSwapTimer = 0;
  var CIRC = 2 * Math.PI * 54;

  if (arc) {
    arc.style.strokeDasharray = CIRC.toFixed(2);
    arc.style.strokeDashoffset = CIRC.toFixed(2);
  }

  var MIN_SHOW = reduced ? 700 : 3500;
  var TWEEN = reduced ? 0 : 550;
  var SOFT_CAP = 7000;
  var HARD_CAP = 9500;

  var start = (window.performance && performance.now) ? performance.now() : Date.now();
  var now = function () { return (window.performance && performance.now) ? performance.now() : Date.now(); };
  var progress = 0;
  var startProgress = 0;
  var loaded = document.readyState === "complete";
  var finishing = false;
  var finishAt = 0;
  var done = false;
  var raf = 0;

  if (!location.hash && "scrollRestoration" in history) {
    try { history.scrollRestoration = "manual"; } catch (e) {}
  }
  if (!location.hash) {
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function render(p) {
    var clamped = Math.max(0, Math.min(1, p));
    if (pctEl) pctEl.textContent = String(Math.round(clamped * 100));
    if (arc) arc.style.strokeDashoffset = (CIRC * (1 - clamped)).toFixed(2);
  }

  function settleScroll() {
    if (location.hash) {
      var target = null;
      try { target = document.querySelector(location.hash); } catch (e) {}
      if (target) {
        var margin = parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
        var top = target.getBoundingClientRect().top + window.scrollY - margin;
        if (Math.abs(top - window.scrollY) > 4) {
          try { window.scrollTo({ top: Math.max(0, top), behavior: "instant" }); }
          catch (e) { window.scrollTo(0, Math.max(0, top)); }
        }
      }
    } else {
      try { window.scrollTo(0, 0); } catch (e) {}
    }
  }

  function stopFacts() {
    if (factTimer) { window.clearInterval(factTimer); factTimer = 0; }
    if (factSwapTimer) { window.clearTimeout(factSwapTimer); factSwapTimer = 0; }
  }

  function startFacts() {
    if (!factEl || FACTS.length < 2) return;
    factTimer = window.setInterval(function () {
      if (done || finishing) { stopFacts(); return; }
      factIndex = (factIndex + 1) % FACTS.length;
      var nextFact = FACTS[factIndex];
      if (reduced) { factEl.textContent = nextFact; return; }
      if (factSwapTimer) window.clearTimeout(factSwapTimer);
      factEl.classList.add("is-swapping");
      factSwapTimer = window.setTimeout(function () {
        factSwapTimer = 0;
        if (done || !factEl) return;
        factEl.textContent = nextFact;
        factEl.classList.remove("is-swapping");
      }, 240);
    }, 1400);
  }

  function removeLoader() {
    if (root) root.classList.remove("is-loading");
    if (document.body) document.body.removeAttribute("aria-busy");
    if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
    loader = null;
    settleScroll();
  }

  function dismiss() {
    if (done) return;
    done = true;
    stopFacts();
    if (raf) cancelAnimationFrame(raf);
    render(1);
    loader.classList.add("is-leaving");
    root.classList.remove("is-loading");
    if (document.body) document.body.removeAttribute("aria-busy");
    settleScroll();
    window.setTimeout(removeLoader, reduced ? 40 : 620);
    window.setTimeout(removeLoader, 1800);
  }

  function finish() {
    if (finishing || done) return;
    finishing = true;
    finishAt = now();
    startProgress = progress;
    stopFacts();
    if (wordEl) wordEl.textContent = "READY";
    if (TWEEN <= 0) {
      progress = 1;
      render(1);
      dismiss();
    }
  }

  function tick() {
    if (done) return;
    var t = now();
    var elapsed = t - start;

    if (finishing) {
      var ft = TWEEN > 0 ? Math.min(1, (t - finishAt) / TWEEN) : 1;
      progress = startProgress + (1 - startProgress) * easeOut(ft);
      render(progress);
      if (ft >= 1) { dismiss(); return; }
    } else {
      var target = loaded ? 0.9 : 0.88 * (1 - Math.exp(-elapsed / 2000));
      progress += (target - progress) * 0.09;
      render(progress);
    }
    raf = requestAnimationFrame(tick);
  }

  function onLoaded() {
    loaded = true;
    if (finishing || done) return;
    var elapsed = now() - start;
    var wait = Math.max(0, MIN_SHOW - elapsed);
    window.setTimeout(finish, wait);
  }

  if (loaded) onLoaded();
  else window.addEventListener("load", onLoaded, { once: true });

  // Safety nets: never hang the page, even if "load" never fires or rAF is throttled.
  window.setTimeout(finish, SOFT_CAP);
  window.setTimeout(function () {
    if (done) return;
    done = true;
    stopFacts();
    if (raf) cancelAnimationFrame(raf);
    render(1);
    if (loader) loader.classList.add("is-leaving");
    root.classList.remove("is-loading");
    if (document.body) document.body.removeAttribute("aria-busy");
    settleScroll();
    window.setTimeout(removeLoader, reduced ? 40 : 620);
  }, HARD_CAP);

  render(0);
  startFacts();
  if (reduced) {
    // Keep the dial legible without motion.
    render(loaded ? 0.9 : 0.35);
    progress = loaded ? 0.9 : 0.35;
  }
  raf = requestAnimationFrame(tick);
}());
