    /* Military archive gallery: the archive is one long line of frames, and this makes it
       travel sideways under the wheel, a drag, a swipe or the keyboard, with a rail that
       reports how far along the line the visitor is. Only the gallery scrolls sideways;
       the page itself never does. */
    (function () {
      "use strict";
      const grid = document.getElementById("archive-grid");
      if (!grid) return;
      const gallery = grid.parentElement;
      const railFill = gallery ? gallery.querySelector(".gallery-rail span") : null;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const isIphone = document.documentElement.classList.contains("is-iphone");
      const cards = function () { return Array.from(grid.querySelectorAll(".photo-card")); };
      const maxScroll = function () { return Math.max(0, grid.scrollWidth - grid.clientWidth); };
      const scrollBehavior = function () { return (reducedMotion.matches && !isIphone) ? "auto" : "smooth"; };
      const gap = function () {
        const styles = window.getComputedStyle(grid);
        return parseFloat(styles.columnGap || styles.gap) || 18;
      };
      const stepSize = function () {
        const first = cards().find(function (card) { return !card.hidden; });
        return (first ? first.getBoundingClientRect().width : grid.clientWidth * 0.7) + gap();
      };

      /* Rail and edge state, repainted at most once a frame. */
      let paintFrame = 0;
      const paint = function () {
        paintFrame = 0;
        const max = maxScroll();
        const progress = max > 1 ? Math.min(1, Math.max(0, grid.scrollLeft / max)) : 0;
        if (railFill) railFill.style.setProperty("--progress", progress.toFixed(4));
        if (gallery) {
          gallery.classList.toggle("is-at-start", grid.scrollLeft <= 1);
          gallery.classList.toggle("is-at-end", grid.scrollLeft >= max - 1);
        }
      };
      const queuePaint = function () { if (!paintFrame) paintFrame = window.requestAnimationFrame(paint); };
      grid.addEventListener("scroll", queuePaint, { passive: true });
      window.addEventListener("resize", queuePaint);
      if ("ResizeObserver" in window) new ResizeObserver(queuePaint).observe(grid);
      paint();

      /* Wheel: a vertical wheel travels the line while there is line left, and hands the
         gesture back to the page at either end, so nobody gets trapped in the gallery. */
      let wheelIdle = 0;
      grid.addEventListener("wheel", function (event) {
        if (event.ctrlKey || event.metaKey) return;
        const max = maxScroll();
        if (max <= 1) return;
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (!delta) return;
        if ((delta < 0 && grid.scrollLeft <= 1) || (delta > 0 && grid.scrollLeft >= max - 1)) return;
        event.preventDefault();
        grid.classList.add("is-free");
        window.clearTimeout(wheelIdle);
        wheelIdle = window.setTimeout(function () { grid.classList.remove("is-free"); }, 170);
        const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? grid.clientWidth : 1;
        grid.scrollLeft += delta * scale;
      }, { passive: false });

      /* Drag: a mouse pull moves the row, and the click that ends a real drag is swallowed
         so a photo is not opened by the same gesture that scrolled past it. */
      let drag = null;
      let suppressClickUntil = 0;
      const endDrag = function () {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        window.removeEventListener("pointermove", onDragMove);
        window.removeEventListener("pointerup", endDrag);
        window.removeEventListener("pointercancel", endDrag);
        grid.classList.remove("is-dragging");
        document.body.classList.remove("is-gallery-dragging");
        if (moved) suppressClickUntil = performance.now() + 320;
        window.clearTimeout(wheelIdle);
        wheelIdle = window.setTimeout(function () { grid.classList.remove("is-free"); }, 120);
      };
      const onDragMove = function (event) {
        if (!drag) return;
        const dx = event.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) > 8) {
          drag.moved = true;
          grid.classList.add("is-dragging");
          document.body.classList.add("is-gallery-dragging");
        }
        if (!drag.moved) return;
        event.preventDefault();
        grid.scrollLeft = drag.left - dx;
      };
      grid.addEventListener("pointerdown", function (event) {
        if (event.pointerType === "touch" || event.button !== 0) return;
        if (maxScroll() <= 1) return;
        drag = { x: event.clientX, left: grid.scrollLeft, moved: false };
        grid.classList.add("is-free");
        window.addEventListener("pointermove", onDragMove);
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);
      });
      grid.addEventListener("click", function (event) {
        if (performance.now() < suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);

      /* Keyboard: the row itself takes focus and moves card by card, and arrows on a card
         walk to its neighbour so a keyboard visitor can travel without the pointer. */
      const revealCard = function (card) {
        const box = card.getBoundingClientRect();
        const view = grid.getBoundingClientRect();
        if (box.left < view.left - 1 || box.right > view.right + 1) {
          grid.scrollBy({ left: box.left - view.left - 2, behavior: scrollBehavior() });
        }
      };
      grid.addEventListener("keydown", function (event) {
        const max = maxScroll();
        const onCard = event.target !== grid && grid.contains(event.target) ? event.target.closest(".photo-card") : null;
        if (onCard) {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          const list = cards().filter(function (card) { return !card.hidden; });
          const next = list[list.indexOf(onCard) + (event.key === "ArrowRight" ? 1 : -1)];
          if (!next) return;
          event.preventDefault();
          next.focus({ preventScroll: true });
          revealCard(next);
          return;
        }
        if (event.target !== grid || max <= 1) return;
        let handled = true;
        if (event.key === "ArrowRight") grid.scrollBy({ left: stepSize(), behavior: scrollBehavior() });
        else if (event.key === "ArrowLeft") grid.scrollBy({ left: -stepSize(), behavior: scrollBehavior() });
        else if (event.key === "PageDown") grid.scrollBy({ left: grid.clientWidth * 0.9, behavior: scrollBehavior() });
        else if (event.key === "PageUp") grid.scrollBy({ left: -grid.clientWidth * 0.9, behavior: scrollBehavior() });
        else if (event.key === "Home") grid.scrollTo({ left: 0, behavior: scrollBehavior() });
        else if (event.key === "End") grid.scrollTo({ left: max, behavior: scrollBehavior() });
        else handled = false;
        if (handled) event.preventDefault();
      });

      /* A new filter starts the line again at its first frame. */
      let resetTimer = 0;
      if ("MutationObserver" in window) {
        const resetObserver = new MutationObserver(function () {
          window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(function () {
            grid.scrollLeft = 0;
            paint();
          }, 80);
        });
        cards().forEach(function (card) {
          resetObserver.observe(card, { attributes: true, attributeFilter: ["hidden"] });
        });
      }
    }());
