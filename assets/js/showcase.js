/* Photo showcase space: a separate archive overlay (Commercial Airliners, Cars, Animals)
   driven by window.FOLIO_SHOWCASE. Mirrors the military archive's markup so its CSS applies. */
(function () {
  "use strict";

  const manifest = window.FOLIO_SHOWCASE && Array.isArray(window.FOLIO_SHOWCASE.spaces) ? window.FOLIO_SHOWCASE.spaces : [];
  const overlay = document.getElementById("dShowcase");
  const tabsHost = document.getElementById("showcase-tabs");
  const grid = document.getElementById("showcase-grid");
  const openButton = document.getElementById("open-showcase-btn");
  const carsButton = document.getElementById("open-cars-btn");
  const animalsButton = document.getElementById("open-wild-btn");
  const airlinersButton = document.getElementById("open-airliners-btn");
  const backButton = document.getElementById("showcase-back");
  const lightbox = document.getElementById("showcase-lightbox");
  const lightboxInner = lightbox ? lightbox.querySelector(".lightbox-inner") : null;
  const lightboxMedia = document.getElementById("showcase-lightbox-media");
  const lightboxBar = lightbox ? lightbox.querySelector(".lightbox-bar") : null;
  const lightboxTitle = document.getElementById("showcase-lightbox-title");
  const lightboxMeta = document.getElementById("showcase-lightbox-meta");
  const lightboxClose = document.getElementById("showcase-lightbox-close");
  const totalEl = document.getElementById("showcase-total");
  const spaceCountEl = document.getElementById("showcase-space-count");
  const reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const isIphone = document.documentElement.classList.contains("is-iphone");

  if (!overlay || !tabsHost || !grid || !manifest.length) return;

  let activeSpace = manifest[0];
  let lightboxRatio = 0;
  let lightboxTrigger = null;
  let returnAnchorId = "dJets";
  let returnTarget = openButton;

  const prettyLabel = function (space) {
    return String(space.label || space.id || "Photos").toLowerCase();
  };

  /* ---- lightbox ---- */
  const fitLightboxFrame = function () {
    if (!lightboxInner || !lightboxMedia) return;
    if (!lightboxRatio) {
      lightboxInner.style.width = "";
      lightboxMedia.style.aspectRatio = "";
      return;
    }
    const gutter = 48;
    const barHeight = lightboxBar ? lightboxBar.offsetHeight : 84;
    const maxW = Math.min(920, window.innerWidth - gutter);
    const maxH = Math.max(220, window.innerHeight - gutter - barHeight);
    let boxW = maxW;
    let boxH = maxW / lightboxRatio;
    if (boxH > maxH) {
      boxH = maxH;
      boxW = Math.max(160, maxH * lightboxRatio);
    }
    lightboxInner.style.width = Math.round(boxW) + "px";
    lightboxMedia.style.aspectRatio = Math.round(boxW) + " / " + Math.round(boxH);
  };

  const openLightbox = function (photo, trigger) {
    if (!lightbox || !lightboxMedia) return;
    lightboxTrigger = trigger || null;
    const ratio = photo.w && photo.h ? photo.w / photo.h : 16 / 9;
    lightboxRatio = ratio;
    lightboxMedia.replaceChildren();
    const img = document.createElement("img");
    img.src = photo.src;
    img.alt = photo.title || "Showcase photo";
    if (photo.w) img.width = photo.w;
    if (photo.h) img.height = photo.h;
    lightboxMedia.appendChild(img);
    if (lightboxTitle) lightboxTitle.textContent = photo.title || "Frame";
    if (lightboxMeta) lightboxMeta.textContent = photo.meta || "";
    lightbox.hidden = false;
    fitLightboxFrame();
    void lightbox.offsetWidth;
    lightbox.classList.add("is-open");
    if (lightboxClose) lightboxClose.focus({ preventScroll: true });
  };

  const closeLightbox = function () {
    if (!lightbox || lightbox.hidden) return;
    lightbox.classList.remove("is-open");
    const settle = function () {
      if (!lightbox.classList.contains("is-open")) {
        lightbox.hidden = true;
        lightboxRatio = 0;
        if (lightboxMedia) lightboxMedia.replaceChildren();
        fitLightboxFrame();
      }
    };
    if ((reducedMotion.matches && !isIphone)) settle();
    else window.setTimeout(settle, 300);
    if (lightboxTrigger && document.contains(lightboxTrigger)) lightboxTrigger.focus({ preventScroll: true });
    lightboxTrigger = null;
  };

  /* ---- cards ---- */
  const makeCard = function (space, photo) {
    const card = document.createElement("article");
    card.className = "photo-card is-loading";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.dataset.title = photo.title || "Frame";
    card.dataset.meta = photo.meta || "";
    card.setAttribute("aria-label", (photo.title || "Frame") + ": view larger");

    const frame = document.createElement("div");
    frame.className = "photo-frame";
    const img = document.createElement("img");
    img.src = photo.src;
    img.alt = photo.title ? photo.title + ": " + (space.label || "showcase") : "Showcase photo";
    img.loading = "lazy";
    img.decoding = "async";
    if (photo.w) img.width = photo.w;
    if (photo.h) img.height = photo.h;
    const settle = function () { card.classList.remove("is-loading"); };
    img.addEventListener("load", settle, { once: true });
    img.addEventListener("error", settle, { once: true });
    if (img.complete) settle();
    frame.appendChild(img);

    const badge = document.createElement("span");
    badge.className = "photo-badge";
    badge.textContent = space.badge || space.label || "Photo";
    frame.appendChild(badge);

    const caption = document.createElement("div");
    caption.className = "photo-caption";
    const h3 = document.createElement("h3");
    h3.textContent = photo.title || "Frame";
    const p = document.createElement("p");
    p.textContent = photo.meta || "";
    caption.appendChild(h3);
    caption.appendChild(p);

    card.appendChild(frame);
    card.appendChild(caption);

    const activate = function () { openLightbox(photo, card); };
    card.addEventListener("click", activate);
    card.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        activate();
      }
    });
    return card;
  };

  const renderSpace = function (space, tabId) {
    activeSpace = space;
    grid.replaceChildren();
    grid.setAttribute("aria-labelledby", tabId);
    const photos = Array.isArray(space.photos) ? space.photos : [];
    if (!photos.length) {
      const empty = document.createElement("p");
      empty.className = "showcase-empty";
      empty.textContent = "No " + prettyLabel(space) + " yet: more coming.";
      grid.appendChild(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    photos.forEach(function (photo) { fragment.appendChild(makeCard(space, photo)); });
    grid.appendChild(fragment);
  };

  /* ---- tabs ---- */
  const tabs = [];
  const selectTab = function (tab, render) {
    tabs.forEach(function (t) {
      const on = t === tab;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    if (render !== false) renderSpace(tab._space, tab.id);
  };

  manifest.forEach(function (space, index) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "archive-filter showcase-tab";
    tab.id = "showcase-tab-" + (space.id || index);
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", "showcase-grid");
    tab.setAttribute("aria-selected", "false");
    tab.tabIndex = -1;
    tab.dataset.space = space.id || String(index);
    tab._space = space;
    const label = document.createElement("span");
    label.textContent = space.label || space.id || "Space";
    const count = document.createElement("span");
    count.className = "tab-count";
    const total = Array.isArray(space.photos) ? space.photos.length : 0;
    count.textContent = String(total);
    tab.appendChild(label);
    tab.appendChild(count);
    tab.addEventListener("click", function () { selectTab(tab); });
    tab.addEventListener("keydown", function (event) {
      const i = tabs.indexOf(tab);
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        const next = tabs[(i + 1) % tabs.length];
        next.focus();
        selectTab(next);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        const prev = tabs[(i - 1 + tabs.length) % tabs.length];
        prev.focus();
        selectTab(prev);
      } else if (event.key === "Home") {
        event.preventDefault();
        tabs[0].focus();
        selectTab(tabs[0]);
      } else if (event.key === "End") {
        event.preventDefault();
        const last = tabs[tabs.length - 1];
        last.focus();
        selectTab(last);
      }
    });
    tabsHost.appendChild(tab);
    tabs.push(tab);
  });

  if (totalEl) {
    totalEl.textContent = String(manifest.reduce(function (sum, space) {
      return sum + (Array.isArray(space.photos) ? space.photos.length : 0);
    }, 0));
  }
  if (spaceCountEl) spaceCountEl.textContent = String(manifest.length);

  if (tabs.length) selectTab(tabs[0]);

  /* ---- overlay open / close ---- */
  const openShowcase = function (updateHash) {
    if (document.body.classList.contains("archive-open")) {
      document.body.classList.remove("archive-open");
      const military = document.getElementById("dMilitary");
      if (military) military.setAttribute("aria-hidden", "true");
    }
    document.body.classList.add("showcase-open");
    overlay.setAttribute("aria-hidden", "false");
    closeLightbox();
    window.scrollTo({ top: 0, behavior: "instant" });
    if (updateHash !== false && history.replaceState) history.replaceState(null, "", "#dShowcase");
    if (backButton) backButton.focus({ preventScroll: true });
  };

  const closeShowcase = function (returnToJets) {
    closeLightbox();
    document.body.classList.remove("showcase-open");
    overlay.setAttribute("aria-hidden", "true");
    if (history.replaceState && window.location.hash === "#dShowcase") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (returnToJets === false) return;
    const anchor = document.getElementById(returnAnchorId) || document.getElementById("dJets");
    if (anchor) anchor.scrollIntoView({ behavior: (reducedMotion.matches && !isIphone) ? "auto" : "smooth", block: "start" });
    if (returnTarget) returnTarget.focus({ preventScroll: true });
  };

  const selectSpace = function (spaceId) {
    if (!spaceId) return;
    const tab = tabs.find(function (t) { return t.dataset.space === spaceId; });
    if (tab) selectTab(tab);
  };

  const openSpace = function (spaceId, updateHash, anchorId, trigger) {
    selectSpace(spaceId);
    returnAnchorId = anchorId || "dJets";
    returnTarget = trigger || openButton;
    openShowcase(updateHash);
  };

  if (openButton) openButton.addEventListener("click", function () { openSpace(null, true, "dJets", openButton); });
  if (carsButton) carsButton.addEventListener("click", function () { openSpace("cars", true, "dGarage", carsButton); });
  if (animalsButton) animalsButton.addEventListener("click", function () { openSpace("animals", true, "dWild", animalsButton); });
  if (airlinersButton) airlinersButton.addEventListener("click", function () { openSpace("airliners", true, "dTerminal", airlinersButton); });
  if (backButton) backButton.addEventListener("click", function () { closeShowcase(true); });

  window.FolioShowcase = {
    open: function (spaceId) {
      const anchorId = spaceId === "cars" ? "dGarage" : spaceId === "animals" ? "dWild" : spaceId === "airliners" ? "dTerminal" : "dJets";
      const trigger = spaceId === "cars" ? carsButton : spaceId === "animals" ? animalsButton : spaceId === "airliners" ? airlinersButton : openButton;
      openSpace(spaceId, true, anchorId, trigger);
    },
    close: function () { closeShowcase(true); }
  };
  document.querySelectorAll('.nav-link, .wordmark, .mobile-panel a, .nav-cta').forEach(function (link) {
    link.addEventListener("click", function () { closeShowcase(false); });
  });

  if (lightbox) {
    if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) closeLightbox();
    });
  }

  window.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      if (lightbox && !lightbox.hidden) { closeLightbox(); return; }
      if (document.body.classList.contains("showcase-open")) closeShowcase();
    }
  });

  window.addEventListener("resize", function () {
    if (lightbox && !lightbox.hidden) fitLightboxFrame();
  }, { passive: true });

  if (window.location.hash === "#dShowcase") openShowcase(false);
})();
