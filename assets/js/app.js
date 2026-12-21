    (function () {
      "use strict";
      document.documentElement.classList.add("js");

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const mobile = window.matchMedia("(max-width: 767px)");
      const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
      /* The iPhone edition (html.is-iphone) runs the same motion as the desktop site,
         rebuilt for touch and scroll. Computers and laptops keep the original gates. */
      const isIPhone = function () { return document.documentElement.classList.contains("is-iphone"); };
      /* The iPhone edition always plays the desktop motion, even with iOS Reduce Motion on;
         every other device keeps honouring the system setting. */
      const motionReduced = function () { return reducedMotion.matches && !isIPhone(); };
      const scrollMotionOn = function () { return !motionReduced() && (!mobile.matches || isIPhone()); };
      const tiltOn = function () { return !motionReduced() && (finePointer.matches || isIPhone()); };
      const hero = document.getElementById("top");
      const heroFrames = document.querySelector(".hero-frames");
      const header = document.getElementById("site-header");
      const menu = document.getElementById("mobile-menu");
      const navLinks = Array.from(document.querySelectorAll(".nav-link"));
      const indicator = document.querySelector(".nav-indicator");
      const journey = document.getElementById("dJourney");
      const journeyTrack = document.getElementById("journey-track");
      const orbs = Array.from(document.querySelectorAll("[data-depth]"));
      let frame = 0;
      let journeyStart = 0;
      let journeyDistance = 0;
      let journeyTravel = 0;
      let pointerX = 0;
      let pointerY = 0;

      const setActiveLink = function (sectionId) {
        const map = { dAbout: "dAbout", dWork: "dWork", dModel: "dWork", dJets: "dJets", dTerminal: "dJets", dScramble: "dJets", dJourney: "dWork", dContact: "dContact" };
        const target = map[sectionId];
        navLinks.forEach(function (link) {
          const active = link.getAttribute("href") === "#" + target;
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
        const activeLink = navLinks.find(function (link) { return link.getAttribute("href") === "#" + target; });
        if (activeLink && indicator) {
          const navBox = activeLink.parentElement.getBoundingClientRect();
          const linkBox = activeLink.getBoundingClientRect();
          indicator.style.left = (linkBox.left - navBox.left) + "px";
          indicator.style.width = linkBox.width + "px";
          indicator.classList.add("is-visible");
        } else if (indicator) indicator.classList.remove("is-visible");
      };

      if ("IntersectionObserver" in window) {
        const activeSections = new Set();
        const spy = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) activeSections.add(entry.target.id);
            else activeSections.delete(entry.target.id);
          });
          const candidates = Array.from(activeSections).map(function (id) {
            const element = document.getElementById(id);
            return element ? { id: id, distance: Math.abs(element.getBoundingClientRect().top - window.innerHeight * 0.4) } : null;
          }).filter(Boolean).sort(function (a, b) { return a.distance - b.distance; });
          if (candidates.length) setActiveLink(candidates[0].id);
          else setActiveLink(null);
        }, { rootMargin: "-18% 0px -58% 0px", threshold: 0 });
        ["dAbout", "dWork", "dModel", "dJets", "dTerminal", "dJourney", "dContact"].forEach(function (id) {
          const section = document.getElementById(id);
          if (section) spy.observe(section);
        });
      }

      const closeMenu = function (returnFocus) {
        if (!menu || !menu.open) return;
        menu.open = false;
        if (returnFocus) menu.querySelector("summary").focus();
      };
      if (menu) {
        menu.addEventListener("click", function (event) {
          const link = event.target.closest("a[href^='#']");
          if (link) closeMenu(false);
        });
        menu.addEventListener("keydown", function (event) {
          if (!menu.open) return;
          if (event.key === "Escape") {
            event.preventDefault();
            closeMenu(true);
          } else if (event.key === "Tab") {
            const focusable = Array.from(menu.querySelectorAll("a[href],summary")).filter(function (node) { return node.offsetParent !== null; });
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }
        });
        menu.addEventListener("toggle", function () {
          const summary = menu.querySelector("summary");
          if (summary) summary.setAttribute("aria-label", menu.open ? "Close menu" : "Open menu");
          document.body.classList.toggle("menu-open", menu.open);
        });
      }

      document.addEventListener("click", function (event) {
        const link = event.target.closest("a[href^='#']");
        if (!link) return;
        const id = decodeURIComponent(link.getAttribute("href").slice(1));
        const target = document.getElementById(id);
        if (!target) return;
        event.preventDefault();
        history.pushState(null, "", "#" + id);
        const top = target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 12;
        window.scrollTo({ top: Math.max(0, top), behavior: motionReduced() ? "auto" : "smooth" });
      });

      /* Motion helpers: one small spring shared by the card tilt, the photo plate and the
         magnetic controls. Every spring is stepped from the single rAF loop below. */
      const makeSpring = function (stiffness, damping) {
        return { value: 0, target: 0, velocity: 0, stiffness: stiffness, damping: damping };
      };
      const stepSpring = function (spring) {
        spring.velocity = (spring.velocity + (spring.target - spring.value) * spring.stiffness) * spring.damping;
        spring.value += spring.velocity;
        if (Math.abs(spring.target - spring.value) < 0.004 && Math.abs(spring.velocity) < 0.004) {
          spring.value = spring.target;
          spring.velocity = 0;
          return false;
        }
        return true;
      };

      /* Project cards: the tilt is sprung rather than eased, a soft glare follows the
         pointer, and a clipped photo plate trails it. Fine pointers only, and never when
         the visitor asked for reduced motion. */
      const cardMotion = Array.from(document.querySelectorAll(".project-card")).map(function (card) {
        return {
          card: card,
          plate: card.querySelector(".project-reveal"),
          rx: makeSpring(0.11, 0.76),
          ry: makeSpring(0.11, 0.76),
          lift: makeSpring(0.12, 0.78),
          px: makeSpring(0.16, 0.74),
          py: makeSpring(0.16, 0.74),
          hovering: false
        };
      });

      const stepCards = function () {
        let busy = false;
        cardMotion.forEach(function (item) {
          const rxMoving = stepSpring(item.rx);
          const ryMoving = stepSpring(item.ry);
          const liftMoving = stepSpring(item.lift);
          const pxMoving = stepSpring(item.px);
          const pyMoving = stepSpring(item.py);
          if (rxMoving || ryMoving || liftMoving || pxMoving || pyMoving) busy = true;
          if (item.hovering || busy) {
            item.card.style.transform = "translateY(" + (-4 * item.lift.value).toFixed(2) + "px) perspective(900px) rotateX(" + item.rx.value.toFixed(2) + "deg) rotateY(" + item.ry.value.toFixed(2) + "deg)";
          } else {
            item.card.style.removeProperty("transform");
          }
          if (item.plate) {
            const scale = (0.94 + 0.06 * item.lift.value).toFixed(3);
            item.plate.style.transform = "translate3d(" + item.px.value.toFixed(1) + "px," + item.py.value.toFixed(1) + "px,0) translate(-50%,-50%) scale(" + scale + ")";
          }
        });
        return busy;
      };

      if (tiltOn()) {
        cardMotion.forEach(function (item) {
          const card = item.card;
          const release = function () {
            item.rx.target = 0;
            item.ry.target = 0;
            item.lift.target = 0;
            item.px.target = item.px.value;
            item.py.target = item.py.value;
            item.hovering = false;
            card.classList.remove("is-hovering");
            card.style.setProperty("--mx", "50%");
            card.style.setProperty("--my", "50%");
            requestFrame();
          };
          const follow = function (event) {
            if (motionReduced()) return;
            if (!isIPhone() && (event.pointerType === "touch" || mobile.matches)) return;
            const box = card.getBoundingClientRect();
            const x = event.clientX - box.left;
            const y = event.clientY - box.top;
            card.style.setProperty("--mx", x + "px");
            card.style.setProperty("--my", y + "px");
            item.rx.target = ((y / box.height) - 0.5) * -9;
            item.ry.target = ((x / box.width) - 0.5) * 9;
            item.px.target = x;
            item.py.target = y;
            item.lift.target = 1;
            if (!item.hovering) {
              item.hovering = true;
              card.classList.add("is-hovering");
            }
            requestFrame();
          };
          card.addEventListener("pointerenter", function (event) {
            if (event.pointerType === "touch" && !isIPhone()) return;
            const box = card.getBoundingClientRect();
            item.px.value = event.clientX - box.left;
            item.py.value = event.clientY - box.top;
          });
          card.addEventListener("pointermove", follow, { passive: true });
          card.addEventListener("pointerleave", release);
          /* Touch: the plate follows the finger while it rests on the card and the card
             springs back when the finger lifts or the browser takes over the scroll. */
          ["pointerup", "pointercancel"].forEach(function (type) {
            card.addEventListener(type, function (event) {
              if (event.pointerType === "touch" && isIPhone()) release();
            }, { passive: true });
          });
        });
      }

      /* Magnetic controls: the button leans a few pixels toward the pointer, then springs
         back when it leaves. Translation only, so nothing reflows. */
      const magnets = [];
      if (tiltOn()) {
        document.querySelectorAll(".hero-actions .button, .nav-cta, #launch-jet, .social-pill").forEach(function (el) {
          const state = { el: el, x: makeSpring(0.18, 0.72), y: makeSpring(0.18, 0.72) };
          const release = function () {
            state.x.target = 0;
            state.y.target = 0;
            el.classList.remove("is-magnet");
            requestFrame();
          };
          el.classList.add("magnetic");
          el.addEventListener("pointermove", function (event) {
            if (event.pointerType === "touch" && !isIPhone()) return;
            const box = el.getBoundingClientRect();
            state.x.target = Math.max(-9, Math.min(9, (event.clientX - (box.left + box.width / 2)) * 0.32));
            state.y.target = Math.max(-7, Math.min(7, (event.clientY - (box.top + box.height / 2)) * 0.32));
            el.classList.add("is-magnet");
            requestFrame();
          }, { passive: true });
          el.addEventListener("pointerleave", release);
          ["pointerup", "pointercancel"].forEach(function (type) {
            el.addEventListener(type, function (event) {
              if (event.pointerType === "touch" && isIPhone()) release();
            }, { passive: true });
          });
          magnets.push(state);
        });
      }

      const stepMagnets = function () {
        let busy = false;
        magnets.forEach(function (state) {
          const movingX = stepSpring(state.x);
          const movingY = stepSpring(state.y);
          if (movingX || movingY) busy = true;
          state.el.style.setProperty("--mag-x", state.x.value.toFixed(2) + "px");
          state.el.style.setProperty("--mag-y", state.y.value.toFixed(2) + "px");
        });
        return busy;
      };

      const journeyBeats = Array.from(document.querySelectorAll(".journey-beat"));
      const journeyProgress = document.getElementById("journey-progress");
      let activeBeat = -1;

      /* The beat in focus follows the travel of the track, so the emphasis and the rail
         stay in step: one beat per quarter of the pinned distance. */
      const focusJourneyBeat = function (progress) {
        if (!journeyBeats.length) return;
        const index = Math.min(journeyBeats.length - 1, Math.max(0, Math.floor(progress * journeyBeats.length)));
        if (index === activeBeat) return;
        activeBeat = index;
        journeyBeats.forEach(function (beat, i) { beat.classList.toggle("is-active", i === index); });
      };

      const measureJourney = function () {
        if (!journey || !journeyTrack || motionReduced() || (mobile.matches && !isIPhone())) {
          journeyDistance = 0;
          journeyTravel = 0;
          if (journey) journey.style.removeProperty("--journey-travel");
          if (journey) journey.style.height = "";
          return;
        }
        journeyDistance = Math.max(0, journeyTrack.scrollWidth - window.innerWidth);
        journeyTravel = journeyDistance;
        journeyStart = journey.getBoundingClientRect().top + window.scrollY;
        journey.style.setProperty("--journey-travel", journeyTravel + "px");
        /* iPhone lets the stylesheet size the pinned section from 100svh so the URL bar
           collapsing does not shift the pin mid-scroll. */
        if (isIPhone()) journey.style.removeProperty("height");
        else journey.style.height = (window.innerHeight + journeyTravel) + "px";
      };

      const updateFrame = function () {
        frame = 0;
        const scrollY = window.scrollY;
        if (header) header.classList.toggle("is-scrolled", scrollY > 80);
        if (scrollMotionOn()) {
          orbs.forEach(function (orb) {
            const depth = Number(orb.getAttribute("data-depth")) || 0;
            const offset = Math.min(160, scrollY * depth);
            const mouseX = pointerX * depth * 10;
            const mouseY = pointerY * depth * 10;
            orb.style.setProperty("--parallax-y", offset + "px");
            orb.style.translate = mouseX + "px " + (offset + mouseY) + "px";
          });
          /* iPhone: the hero plates drift down as the page scrolls away, and lean with a
             finger resting on the hero, the same depth cue the desktop orbs give. */
          if (heroFrames && hero && isIPhone()) {
            const heroHeight = hero.offsetHeight || window.innerHeight;
            const heroProgress = Math.max(0, Math.min(1, scrollY / Math.max(1, heroHeight)));
            const drift = (heroProgress * heroHeight * 0.14).toFixed(1);
            const lean = (pointerX * 16).toFixed(1);
            const dip = (pointerY * 16).toFixed(1);
            heroFrames.style.translate = lean + "px " + (Number(drift) + Number(dip)).toFixed(1) + "px";
          }
          if (journeyDistance > 0 && journey) {
            const progress = Math.max(0, Math.min(1, (scrollY - journeyStart) / Math.max(1, journeyTravel)));
            journeyTrack.style.transform = "translate3d(" + (-progress * journeyDistance) + "px,0,0)";
            if (journeyProgress) journeyProgress.style.setProperty("--journey-progress", progress.toFixed(4));
            focusJourneyBeat(progress);
          }
        } else {
          pointerX = 0;
          pointerY = 0;
          orbs.forEach(function (orb) { orb.style.removeProperty("translate"); });
          if (heroFrames) heroFrames.style.removeProperty("translate");
          if (journeyTrack) journeyTrack.style.removeProperty("transform");
        }
        if (stepCards()) requestFrame();
        if (stepMagnets()) requestFrame();
      };

      const requestFrame = function () {
        if (!frame) frame = window.requestAnimationFrame(updateFrame);
      };
      if (hero && (finePointer.matches || isIPhone())) {
        const releaseHeroPointer = function () {
          pointerX = 0;
          pointerY = 0;
          requestFrame();
        };
        hero.addEventListener("pointermove", function (event) {
          if (motionReduced()) return;
          if (!isIPhone() && (mobile.matches || event.pointerType === "touch")) return;
          const box = hero.getBoundingClientRect();
          pointerX = (event.clientX - box.left) / box.width - 0.5;
          pointerY = (event.clientY - box.top) / box.height - 0.5;
          requestFrame();
        }, { passive: true });
        hero.addEventListener("pointerleave", releaseHeroPointer);
        ["pointerup", "pointercancel"].forEach(function (type) {
          hero.addEventListener(type, function (event) {
            if (event.pointerType === "touch" && isIPhone()) releaseHeroPointer();
          }, { passive: true });
        });
      }
      window.addEventListener("scroll", requestFrame, { passive: true });
      window.addEventListener("resize", function () {
        measureJourney();
        requestFrame();
        if (indicator) {
          const current = navLinks.find(function (link) { return link.getAttribute("aria-current") === "location"; });
          if (current) setActiveLink(current.getAttribute("href").slice(1));
        }
      }, { passive: true });

      /* F-16 sequence: realistic flyby, VFX, screen shake, and transition to Military Archive. */
      const launchButton = document.getElementById("launch-jet");
      const openArchiveButton = document.getElementById("open-archive-btn");
      const archiveSection = document.getElementById("dMilitary");
      const archiveBackButton = document.getElementById("archive-back");
      const archiveFilters = Array.from(document.querySelectorAll(".archive-filter"));
      const photoCards = Array.from(document.querySelectorAll(".photo-card"));
      const lightbox = document.getElementById("archive-lightbox");
      const lightboxMedia = document.getElementById("lightbox-media");
      const lightboxTitle = document.getElementById("lightbox-title");
      const lightboxMeta = document.getElementById("lightbox-meta");
      const lightboxClose = document.getElementById("lightbox-close");
      const muteButton = document.getElementById("mute-toggle");
      const jetStatus = document.getElementById("jet-status");
      const jetAnnouncer = document.getElementById("jet-announcer");
      const jetSection = document.getElementById("dJets");
      /* Project: Garage sequence, same architecture as the F-16 pass, driving the McLaren 720S. */
      const carLaunchButton = document.getElementById("launch-car");
      const garageSection = document.getElementById("dGarage");
      const garageMuteButton = document.getElementById("garage-mute-toggle");
      const garageStatus = document.getElementById("garage-status");
      const garageAnnouncer = document.getElementById("garage-announcer");
      /* Project: Wild sequence, Animals archive pass (synthesized shutter + birdsong, no 3D asset). */
      const wildLaunchButton = document.getElementById("launch-wild");
      const wildMuteButton = document.getElementById("wild-mute-toggle");
      const wildStatus = document.getElementById("wild-status");
      const wildAnnouncer = document.getElementById("wild-announcer");
      const terminalLaunchButton = document.getElementById("launch-terminal");
      const terminalMuteButton = document.getElementById("terminal-mute-toggle");
      const terminalStatus = document.getElementById("terminal-status");
      const terminalAnnouncer = document.getElementById("terminal-announcer");
      let isFlying = false;
      let jetOverlay = null;
      let flightResizeHandler = null;
      let wipeEl = null;
      let wipeTimer = null;
      let flightWatchdog = null;
      const JET_FLIGHT_MS = 1050;
      const JET_HIT_MS = 546;
      /* The airframe is a 8.4 MB GLB. Building the model only on the click meant the mesh was
         still downloading and decoding while the 1050 ms pass played out, so the sky could
         stay empty. One model-viewer is now built and kept warm ahead of the click, and the
         pass reparents that element instead of fetching the asset again. */
      const JET_ASSET_URL = jetSection ? jetSection.dataset.jetAsset : "assets/f16.glb";
      const JET_MODEL_WAIT_MS = 4000;
      let jetModel = null;
      let jetModelState = "idle";
      let jetModelWaiters = [];
      const settleJetModel = function (state) {
        if (jetModelState === state) return;
        jetModelState = state;
        const waiters = jetModelWaiters;
        jetModelWaiters = [];
        waiters.forEach(function (waiter) { waiter(state); });
      };
      const buildJetModel = function () {
        const model = document.createElement("model-viewer");
        model.setAttribute("src", JET_ASSET_URL);
        model.setAttribute("alt", "");
        model.setAttribute("aria-hidden", "true");
        /* Overhead: phi 8deg puts the camera almost straight above the canopy (0deg is
           degenerate for lookAt), and theta 180 maps the mesh's -X nose end to screen
           right, so the nose leads the left-to-right pass. Portrait screens widen the
           radius so the 2.5-unit fuselage is not clipped by the 125vw container. */
        model.setAttribute("camera-orbit", "180deg 8deg " + (window.innerHeight > window.innerWidth ? "190%" : "100%"));
        model.setAttribute("interaction-prompt", "none");
        model.setAttribute("disable-zoom", "");
        model.setAttribute("shadow-intensity", "0.7");
        model.setAttribute("environment-image", "neutral");
        model.setAttribute("exposure", "1.0");
        model.setAttribute("loading", "eager");
        model.addEventListener("load", function () { settleJetModel("ready"); });
        model.addEventListener("error", function () { settleJetModel("failed"); });
        return model;
      };
      const warmJetModel = function () {
        if (jetModel || motionReduced()) return;
        jetModel = buildJetModel();
        jetModel.classList.add("jet-preload");
        document.body.appendChild(jetModel);
        if (jetModelState === "idle") jetModelState = "loading";
      };
      /* Start the download while the visitor is still reading, not after they press Launch. */
      const warmJetModelSoon = function () {
        if (jetModel) return;
        if ("requestIdleCallback" in window) window.requestIdleCallback(warmJetModel, { timeout: 1800 });
        else window.setTimeout(warmJetModel, 600);
      };
      if (document.readyState === "complete") warmJetModelSoon();
      else window.addEventListener("load", warmJetModelSoon, { once: true });
      if (jetSection && "IntersectionObserver" in window) {
        const jetWarmObserver = new IntersectionObserver(function (entries) {
          if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
          jetWarmObserver.disconnect();
          warmJetModel();
        }, { rootMargin: "200% 0px" });
        jetWarmObserver.observe(jetSection);
      }
      ["pointerenter", "focusin", "touchstart"].forEach(function (type) {
        if (launchButton) launchButton.addEventListener(type, warmJetModel, { once: true, passive: true });
      });
      /* Resolves as soon as the airframe is loaded or known to be broken, and never later
         than JET_MODEL_WAIT_MS so a stalled download cannot hold the page hostage. */
      const whenJetModelReady = function (callback) {
        if (jetModelState === "ready" || jetModelState === "failed") { callback(jetModelState); return; }
        let settled = false;
        const finish = function (state) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const index = jetModelWaiters.indexOf(finish);
          if (index >= 0) jetModelWaiters.splice(index, 1);
          callback(state);
        };
        const timer = setTimeout(function () { finish("timeout"); }, JET_MODEL_WAIT_MS);
        jetModelWaiters.push(finish);
      };
      const armFlightWatchdog = function () {
        if (flightWatchdog) clearTimeout(flightWatchdog);
        flightWatchdog = setTimeout(function () {
          flightWatchdog = null;
          if (isFlying) finishFlight();
        }, JET_FLIGHT_MS + 1400);
      };
      let audioContext = null;
      let activeAudio = [];
      let audioSuspendTimer = null;
      let terminalAudioEl = null;
      let terminalAudioFade = null;
      let muted = false;
      try { muted = sessionStorage.getItem("ek-jet-muted") === "1"; } catch (e) { muted = false; }
      const syncMute = function () {
        if (muteButton) { muteButton.setAttribute("aria-pressed", muted ? "true" : "false"); muteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound"); }
        if (garageMuteButton) { garageMuteButton.setAttribute("aria-pressed", muted ? "true" : "false"); garageMuteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound"); }
        if (wildMuteButton) { wildMuteButton.setAttribute("aria-pressed", muted ? "true" : "false"); wildMuteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound"); }
        if (terminalMuteButton) { terminalMuteButton.setAttribute("aria-pressed", muted ? "true" : "false"); terminalMuteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound"); }
      };
      syncMute();
      /* One-way: once military mode has been entered it is never written back off. */
      const safeMilitaryStorage = function (value) { try { if (value) localStorage.setItem("ek-military", "1"); } catch (e) {} };
      /* Permanent: military mode is the site's look and can never be switched off. */
      let militaryAnnounced = false;
      const setMilitary = function () {
        const was = document.body.classList.contains("military-mode");
        document.documentElement.classList.add("military-mode");
        document.body.classList.add("military-mode");
        safeMilitaryStorage(true);
        if (!was && !militaryAnnounced && jetAnnouncer) { militaryAnnounced = true; jetAnnouncer.textContent = "Military mode enabled."; }
      };
      if (document.documentElement.classList.contains("military-mode")) setMilitary(true);

      const showArchive = function () {
        setMilitary(true);
        document.body.classList.add("archive-open");
        if (archiveSection) archiveSection.setAttribute("aria-hidden", "false");
        if (!motionReduced()) revealArchiveCards();
        window.scrollTo({ top: 0, behavior: "instant" });
        if (history.replaceState) history.replaceState(null, "", "#dMilitary");
      };
      /* Dark field that closes over the page. The flight arms it before the jet has left
         the frame, so the archive is never revealed out of an empty, unlit screen. */
      const createWipe = function (fadeInMs) {
        const wipe = document.createElement("div");
        wipe.className = "jet-wipe";
        wipe.setAttribute("aria-hidden", "true");
        const rim = document.createElement("span");
        rim.className = "jet-wipe-rim";
        const field = document.createElement("span");
        field.className = "jet-wipe-field";
        wipe.appendChild(rim);
        wipe.appendChild(field);
        if (fadeInMs) wipe.style.setProperty("--wipe-dur", fadeInMs + "ms");
        document.body.appendChild(wipe);
        void wipe.offsetWidth;
        requestAnimationFrame(function () { wipe.classList.add("is-active"); });
        return wipe;
      };
      const clearWipe = function (wipe, fadeOutMs) {
        if (!wipe) return;
        if (fadeOutMs) wipe.style.setProperty("--wipe-dur", fadeOutMs + "ms");
        wipe.classList.remove("is-active");
        setTimeout(function () { wipe.remove(); }, (fadeOutMs || 540) + 160);
      };
      const openMilitaryArchive = function (withWipe) {
        if (!withWipe || motionReduced()) { showArchive(); return; }
        const wipe = createWipe(300);
        setTimeout(function () { showArchive(); clearWipe(wipe, 360); }, 260);
      };

      const closeMilitaryArchive = function (scrollToJets) {
        if (!document.body.classList.contains("archive-open")) return;
        document.body.classList.remove("archive-open");
        if (archiveSection) archiveSection.setAttribute("aria-hidden", "true");
        if (lightbox && !lightbox.hidden) closeLightbox();
        if (scrollToJets && jetSection) {
          if (history.replaceState) history.replaceState(null, "", "#dJets");
          /* Reading the rect flushes the layout that archive-open was holding back, so the
             target is measured on the real page and the scroll needs no animation frame. */
          const top = Math.max(0, jetSection.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 12);
          if (motionReduced()) {
            window.scrollTo({ top: top, behavior: "auto" });
          } else {
            /* The scroll starts on a task rather than in the click itself: the archive has
               just left the layout and a scroll begun mid-reflow can be dropped. */
            window.setTimeout(function () { window.scrollTo({ top: top, behavior: "smooth" }); }, 60);
          }
        }
      };

      if (openArchiveButton) openArchiveButton.addEventListener("click", function () { openMilitaryArchive(true); });
      if (archiveBackButton) archiveBackButton.addEventListener("click", function () { closeMilitaryArchive(true); });
      document.querySelectorAll('.nav-link, .wordmark, .mobile-panel a, .nav-cta').forEach(function (link) {
        link.addEventListener("click", function () { closeMilitaryArchive(false); });
      });

      /* Counts come from the grid itself so the header can never drift from the cards. */
      const setArchiveCounts = function () {
        const totals = { all: photoCards.length };
        photoCards.forEach(function (card) {
          const key = card.dataset.category || "other";
          totals[key] = (totals[key] || 0) + 1;
        });
        const categories = Object.keys(totals).filter(function (key) { return key !== "all"; }).length;
        document.querySelectorAll("[data-count]").forEach(function (node) {
          const key = node.getAttribute("data-count");
          if (key === "frames") node.textContent = String(totals.all);
          else if (key === "categories") node.textContent = String(categories);
          else if (key in totals) node.textContent = String(totals[key]);
        });
      };
      setArchiveCounts();

      /* Cards arrive and leave in order instead of snapping between filters. */
      let filterTimer = 0;
      const staggerCards = function (cards, className) {
        cards.forEach(function (card, index) {
          card.style.setProperty("--fi", String(Math.min(index, 6)));
          card.classList.add(className);
        });
      };
      const applyArchiveFilter = function (filter, animate) {
        window.clearTimeout(filterTimer);
        const wasHidden = photoCards.map(function (card) { return card.hidden; });
        const matches = function (card) { return filter === "all" || card.dataset.category === filter; };
        photoCards.forEach(function (card) { card.classList.remove("is-entering", "is-leaving"); });
        if (!animate) {
          photoCards.forEach(function (card) { card.hidden = !matches(card); });
          return;
        }
        const leaving = photoCards.filter(function (card) { return !card.hidden && !matches(card); });
        staggerCards(leaving, "is-leaving");
        filterTimer = window.setTimeout(function () {
          photoCards.forEach(function (card) {
            card.classList.remove("is-leaving");
            card.hidden = !matches(card);
          });
          staggerCards(photoCards.filter(function (card, index) { return !card.hidden && wasHidden[index]; }), "is-entering");
        }, leaving.length ? 320 : 0);
      };
      const archiveGrid = document.querySelector(".archive-grid");
      if (archiveGrid) {
        archiveGrid.addEventListener("animationend", function (event) {
          const card = event.target.closest(".photo-card");
          if (card) card.classList.remove("is-entering", "is-leaving");
        });
      }
      const revealArchiveCards = function () {
        staggerCards(photoCards.filter(function (card) { return !card.hidden; }), "is-entering");
      };

      archiveFilters.forEach(function (btn) {
        btn.addEventListener("click", function () {
          const filter = btn.dataset.filter || "all";
          archiveFilters.forEach(function (b) {
            const active = b === btn;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-selected", active ? "true" : "false");
          });
          applyArchiveFilter(filter, !motionReduced());
        });
      });

      /* The lightbox fades and settles instead of snapping on, and hands focus to its
         close button so a keyboard visitor lands inside the dialog. */
      let lightboxTrigger = null;

      /* Frames come in two shapes: the archive is almost all 1600x900 landscape, with a
         single 900x1600 portrait. A fixed 16:10 box strands that portrait as a sliver
         between two bands of empty scrim, so the box takes the photo's own ratio and
         shrinks to whatever the viewport can give it. */
      const lightboxInner = lightbox ? lightbox.querySelector(".lightbox-inner") : null;
      const lightboxBar = lightbox ? lightbox.querySelector(".lightbox-bar") : null;
      let lightboxRatio = 0;

      const fitLightboxFrame = function () {
        if (!lightboxInner || !lightboxMedia) return;
        if (!lightboxRatio) {
          lightboxInner.style.width = "";
          lightboxMedia.style.aspectRatio = "";
          return;
        }
        const gutter = 48;                       /* the dialog's own 24px padding, both sides */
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

      const openLightbox = function () {
        if (!lightbox) return;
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
            fitLightboxFrame();
          }
        };
        if (motionReduced()) settle();
        else window.setTimeout(settle, 300);
        if (lightboxTrigger && document.contains(lightboxTrigger)) lightboxTrigger.focus({ preventScroll: true });
        lightboxTrigger = null;
      };
      window.addEventListener("resize", function () {
        if (lightbox && !lightbox.hidden) fitLightboxFrame();
      }, { passive: true });

      /* Shimmer while a frame is still arriving, and only for the cards near the viewport:
         twenty-two simultaneous animations would cost more than the empty boxes do. */
      photoCards.forEach(function (card) {
        const image = card.querySelector(".photo-frame img");
        if (!image) return;
        const settle = function () { card.classList.remove("is-loading"); };
        image.addEventListener("load", settle, { once: true });
        image.addEventListener("error", settle, { once: true });
      });
      if ("IntersectionObserver" in window) {
        const loadObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            const card = entry.target;
            const image = card.querySelector(".photo-frame img");
            if (!image) return;
            if (entry.isIntersecting) {
              if (!image.complete || !image.naturalWidth) card.classList.add("is-loading");
            } else {
              card.classList.remove("is-loading");
            }
          });
        }, { rootMargin: "240px 0px" });
        photoCards.forEach(function (card) { loadObserver.observe(card); });
      }

      photoCards.forEach(function (card) {
        card.addEventListener("click", function () {
          if (!lightbox || !lightboxMedia) return;
          const img = card.querySelector(".photo-frame img");
          lightboxMedia.replaceChildren();
          lightboxRatio = 0;
          if (img) {
            const clone = document.createElement("img");
            clone.src = img.src;
            clone.alt = img.alt || card.dataset.title || "";
            const attrs = [Number(img.getAttribute("width")), Number(img.getAttribute("height"))];
            if (attrs[0] > 0 && attrs[1] > 0) {
              clone.setAttribute("width", String(attrs[0]));
              clone.setAttribute("height", String(attrs[1]));
              lightboxRatio = attrs[0] / attrs[1];
            }
            /* The frame fills the box the fit above just measured, so no scrim bands sit
               between the photo and its own edges. */
            clone.style.width = "100%";
            clone.style.height = "100%";
            clone.style.maxWidth = "none";
            clone.style.maxHeight = "none";
            clone.style.objectFit = "contain";
            /* A frame whose card lost its dimensions still knows its own shape once decoded. */
            clone.addEventListener("load", function () {
              if (!clone.naturalWidth || !clone.naturalHeight || lightbox.hidden) return;
              const ratio = clone.naturalWidth / clone.naturalHeight;
              if (!lightboxRatio || Math.abs(ratio - lightboxRatio) > 0.001) {
                lightboxRatio = ratio;
                fitLightboxFrame();
              }
            });
            lightboxMedia.appendChild(clone);
          } else {
            const ph = card.querySelector(".photo-placeholder");
            if (ph) lightboxMedia.appendChild(ph.cloneNode(true));
          }
          if (lightboxTitle) lightboxTitle.textContent = card.dataset.title || "Military Photo";
          if (lightboxMeta) lightboxMeta.textContent = card.dataset.meta || "";
          lightboxTrigger = card;
          openLightbox();
        });
      });
      if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
      if (lightbox) lightbox.addEventListener("click", function (e) { if (e.target === lightbox) closeLightbox(); });
      window.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && lightbox && !lightbox.hidden) closeLightbox();
      });
      if (window.location.hash === "#dMilitary") openMilitaryArchive(false);

      const stopTerminalAudio = function () {
        if (terminalAudioFade) { clearInterval(terminalAudioFade); terminalAudioFade = null; }
        if (!terminalAudioEl) return;
        try {
          terminalAudioEl.pause();
          terminalAudioEl.currentTime = 0;
        } catch (e) {}
      };
      const fadeOutTerminalAudio = function (ms) {
        if (!terminalAudioEl || terminalAudioEl.paused) return;
        if (terminalAudioFade) { clearInterval(terminalAudioFade); terminalAudioFade = null; }
        const el = terminalAudioEl;
        const startVolume = el.volume;
        const steps = Math.max(1, Math.round(ms / 30));
        let step = 0;
        terminalAudioFade = setInterval(function () {
          step += 1;
          const progress = Math.min(1, step / steps);
          try { el.volume = Math.max(0, startVolume * (1 - progress)); } catch (e) {}
          if (progress >= 1) {
            clearInterval(terminalAudioFade);
            terminalAudioFade = null;
            try { el.pause(); el.currentTime = 0; el.volume = startVolume; } catch (e) {}
          }
        }, 30);
      };
      const clearAudio = function () {
        activeAudio.forEach(function (node) { try { node.stop(); } catch (e) {} try { node.disconnect(); } catch (e) {} });
        activeAudio = [];
        if (!terminalAudioFade) stopTerminalAudio();
        if (audioSuspendTimer) { clearTimeout(audioSuspendTimer); audioSuspendTimer = null; }
        if (audioContext && audioContext.state === "running") {
          audioSuspendTimer = setTimeout(function () {
            audioSuspendTimer = null;
            if (!activeAudio.length && audioContext && audioContext.state === "running") audioContext.suspend().catch(function () {});
          }, 700);
        }
      };
      const resumeAudio = function (ctx) {
        if (audioSuspendTimer) { clearTimeout(audioSuspendTimer); audioSuspendTimer = null; }
        if (ctx.state === "suspended") {
          const resumed = ctx.resume();
          if (resumed && resumed.catch) resumed.catch(function () {});
        }
      };
      const makeNoiseBuffer = function (ctx, seconds) {
        const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        return buffer;
      };
      /* Three layers, all scheduled against the 1.05s pass: an ignition crack at launch,
         an afterburner roar panned left to right, and an N-wave boom at closest approach.
         Everything runs through one limiter so the layers stack without clipping. */
      const playFlybyAudio = function () {
        if (muted) return;
        try {
          clearAudio();
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          audioContext = audioContext || new AudioContextClass();
          const ctx = audioContext;
          resumeAudio(ctx);
          const now = ctx.currentTime + 0.02;
          const pass = JET_FLIGHT_MS / 1000;
          const hit = now + JET_HIT_MS / 1000;
          const noise = makeNoiseBuffer(ctx, pass + 0.8);
          const track = function (node) { if (node) activeAudio.push(node); return node; };

          const master = track(ctx.createDynamicsCompressor());
          master.threshold.value = -14;
          master.knee.value = 6;
          master.ratio.value = 12;
          master.attack.value = 0.002;
          master.release.value = 0.18;
          master.connect(ctx.destination);

          const noiseVoice = function (when, length, type, freq, q) {
            const src = track(ctx.createBufferSource());
            src.buffer = noise;
            const filter = track(ctx.createBiquadFilter());
            filter.type = type;
            filter.frequency.value = freq;
            if (q) filter.Q.value = q;
            src.connect(filter);
            src.start(when);
            src.stop(when + length);
            return { src: src, filter: filter };
          };

          /* Ignition: dry crack as the burner lights, then a low light-up thump. */
          const crack = noiseVoice(now, 0.22, "highpass", 1700, 0.7);
          const crackGain = track(ctx.createGain());
          crackGain.gain.setValueAtTime(0.0001, now);
          crackGain.gain.exponentialRampToValueAtTime(0.5, now + 0.006);
          crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
          crack.filter.connect(crackGain);
          crackGain.connect(master);

          const ignite = track(ctx.createOscillator()); ignite.type = "sine";
          ignite.frequency.setValueAtTime(168, now);
          ignite.frequency.exponentialRampToValueAtTime(44, now + 0.26);
          const igniteGain = track(ctx.createGain());
          igniteGain.gain.setValueAtTime(0.0001, now);
          igniteGain.gain.exponentialRampToValueAtTime(0.38, now + 0.012);
          igniteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
          ignite.connect(igniteGain);
          igniteGain.connect(master);
          ignite.start(now); ignite.stop(now + 0.36);

          /* Pass-by: bandpass roar sweeping up into the pass, panned hard left to hard right. */
          const roar = noiseVoice(now, pass + 0.45, "bandpass", 220, 0.9);
          roar.filter.frequency.setValueAtTime(200, now);
          roar.filter.frequency.exponentialRampToValueAtTime(2700, hit);
          roar.filter.frequency.exponentialRampToValueAtTime(300, now + pass + 0.4);
          const roarGain = track(ctx.createGain());
          roarGain.gain.setValueAtTime(0.0001, now);
          roarGain.gain.exponentialRampToValueAtTime(0.2, now + 0.1);
          roarGain.gain.exponentialRampToValueAtTime(0.34, hit);
          roarGain.gain.exponentialRampToValueAtTime(0.0001, now + pass + 0.45);
          const panner = track(ctx.createStereoPanner ? ctx.createStereoPanner() : null);
          let roarOut = roar.filter;
          if (panner) {
            panner.pan.setValueAtTime(-0.95, now);
            panner.pan.linearRampToValueAtTime(0, hit);
            panner.pan.linearRampToValueAtTime(0.95, now + pass + 0.3);
            roar.filter.connect(panner);
            roarOut = panner;
          }
          roarOut.connect(roarGain);
          roarGain.connect(master);

          /* Sonic boom: sharp snap, low body, sub sweep down, short decaying tail. */
          const snap = noiseVoice(hit, 0.12, "highpass", 2800, 0.8);
          const snapGain = track(ctx.createGain());
          snapGain.gain.setValueAtTime(0.0001, hit);
          snapGain.gain.exponentialRampToValueAtTime(0.34, hit + 0.004);
          snapGain.gain.exponentialRampToValueAtTime(0.0001, hit + 0.09);
          snap.filter.connect(snapGain);
          snapGain.connect(master);

          const body = noiseVoice(hit, 0.5, "lowpass", 620, 1.1);
          const bodyGain = track(ctx.createGain());
          bodyGain.gain.setValueAtTime(0.0001, hit);
          bodyGain.gain.exponentialRampToValueAtTime(0.62, hit + 0.007);
          bodyGain.gain.exponentialRampToValueAtTime(0.0001, hit + 0.36);
          body.filter.connect(bodyGain);
          bodyGain.connect(master);

          const sub = track(ctx.createOscillator()); sub.type = "sine";
          sub.frequency.setValueAtTime(118, hit);
          sub.frequency.exponentialRampToValueAtTime(26, hit + 0.46);
          const subGain = track(ctx.createGain());
          subGain.gain.setValueAtTime(0.0001, hit);
          subGain.gain.exponentialRampToValueAtTime(0.46, hit + 0.012);
          subGain.gain.exponentialRampToValueAtTime(0.0001, hit + 0.6);
          sub.connect(subGain);
          subGain.connect(master);
          sub.start(hit); sub.stop(hit + 0.62);
        } catch (e) { clearAudio(); }
      };
      const cleanupFlight = function () {
        if (flightWatchdog) { clearTimeout(flightWatchdog); flightWatchdog = null; }
        if (wipeTimer) { clearTimeout(wipeTimer); wipeTimer = null; }
        if (wipeEl) { wipeEl.remove(); wipeEl = null; }
        if (flightResizeHandler) { window.removeEventListener("resize", flightResizeHandler); flightResizeHandler = null; }
        document.body.classList.remove("jet-shaking");
        if (jetOverlay) { jetOverlay.remove(); jetOverlay = null; }
        /* Hand the airframe back to its hidden holder so the next pass is instant too. */
        if (jetModel && jetModelState !== "failed") {
          jetModel.classList.add("jet-preload");
          document.body.appendChild(jetModel);
        }
        isFlying = false;
        if (launchButton) { launchButton.disabled = false; launchButton.setAttribute("aria-pressed", "false"); }
        clearAudio();
      };
      const finishFlight = function () {
        const wipe = wipeEl;
        wipeEl = null;
        cleanupFlight();
        if (jetStatus) jetStatus.textContent = "Sequence complete · entering military archive";
        if (!wipe) { openMilitaryArchive(true); return; }
        /* Hand over under the wipe, then clear it while archive-enter plays underneath. */
        showArchive();
        clearWipe(wipe, 560);
      };
      const toggleMute = function () {
        muted = !muted;
        try { sessionStorage.setItem("ek-jet-muted", muted ? "1" : "0"); } catch (e) {}
        if (muted) clearAudio();
        syncMute();
      };
      if (muteButton) muteButton.addEventListener("click", toggleMute);
      if (garageMuteButton) garageMuteButton.addEventListener("click", toggleMute);
      if (wildMuteButton) wildMuteButton.addEventListener("click", toggleMute);
      if (terminalMuteButton) terminalMuteButton.addEventListener("click", toggleMute);
      window.addEventListener("pagehide", function () { stopTerminalAudio(); });
      const buildJetFallback = function () {
        const wrap = document.createElement("div");
        wrap.className = "jet-fallback";
        wrap.setAttribute("aria-hidden", "true");
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 1200 500");
        const path = document.createElementNS(svgNS, "path");
        path.setAttribute("d", "M-80 278 425 225 604 44Q630 18 654 34L620 219 1055 190Q1110 188 1132 224L1148 251 668 304 620 460 583 463 578 320 146 365 78 430 49 429 65 369-30 386Z");
        path.setAttribute("fill", "#111");
        path.setAttribute("stroke", "#ff2d2d");
        path.setAttribute("stroke-width", "5");
        path.setAttribute("stroke-linejoin", "round");
        svg.appendChild(path);
        wrap.appendChild(svg);
        return wrap;
      };
      const sizeOverlay = function () {
        if (!jetOverlay) return;
        const flyingModel = jetOverlay.querySelector(".jet-flyby");
        if (flyingModel) { flyingModel.style.width = (window.innerWidth * 1.25) + "px"; flyingModel.style.height = (window.innerHeight * 1.25) + "px"; }
      };
      /* The pass itself, run once the airframe is loaded or known to be unavailable, so the
         flight never plays over an empty frame. */
      const beginFlight = function (airframeState) {
        if (jetStatus) jetStatus.textContent = "F-16 afterburner engaged…";
        /* Safety net: on a slow device the flight animation can finish before its listener
           is attached, which would leave the overlay up. The hand-over still happens. */
        armFlightWatchdog();
        jetOverlay = document.createElement("div"); jetOverlay.className = "jet-overlay"; jetOverlay.setAttribute("aria-hidden", "true");

        /* Atmospheric vignette, slipstream speed lines, sonic shockwave & heat flash */
        const vignette = document.createElement("div"); vignette.className = "jet-vignette";
        const speedlines = document.createElement("div"); speedlines.className = "jet-speedlines";
        for (let i = 0; i < 16; i++) {
          const line = document.createElement("span");
          line.className = "jet-speedline";
          line.style.top = (6 + (i * 5.8)) + "%";
          line.style.width = (14 + (i % 5) * 8) + "vw";
          line.style.setProperty("--dur", (150 + (i % 4) * 46) + "ms");
          line.style.setProperty("--delay", ((i * 38) % 230) + "ms");
          speedlines.appendChild(line);
        }
        const shockwave = document.createElement("div"); shockwave.className = "jet-shockwave";
        const flash = document.createElement("div"); flash.className = "jet-flash";

        /* F-16 flyby container: overhead view, nose leading, afterburner plume + contrails */
        const flyby = document.createElement("div"); flyby.className = "jet-flyby";
        const contrailTop = document.createElement("div"); contrailTop.className = "jet-contrail top";
        const contrailBottom = document.createElement("div"); contrailBottom.className = "jet-contrail bottom";
        const afterburner = document.createElement("div"); afterburner.className = "jet-afterburner";
        /* The warmed element already holds the decoded mesh and its uploaded textures, so the
           pass only has to reparent it. A model that failed, or that has not arrived inside
           JET_MODEL_WAIT_MS, is replaced by the vector jet so the pass is never empty; a mesh
           that decoded just as the wait expired still flies, because its own loaded flag is
           the last word. */
        const airframe = jetModel && airframeState !== "failed" && (airframeState === "ready" || jetModel.loaded) ? jetModel : null;
        flyby.appendChild(contrailTop);
        flyby.appendChild(contrailBottom);
        flyby.appendChild(afterburner);
        if (airframe) {
          airframe.classList.remove("jet-preload");
          airframe.setAttribute("camera-orbit", "180deg 8deg " + (window.innerHeight > window.innerWidth ? "190%" : "100%"));
          flyby.appendChild(airframe);
        } else {
          flyby.appendChild(buildJetFallback());
        }

        jetOverlay.appendChild(vignette);
        jetOverlay.appendChild(speedlines);
        jetOverlay.appendChild(flyby);
        jetOverlay.appendChild(shockwave);
        jetOverlay.appendChild(flash);
        document.body.appendChild(jetOverlay);
        sizeOverlay();
        document.body.classList.add("jet-shaking");

        flightResizeHandler = function () { sizeOverlay(); };
        window.addEventListener("resize", flightResizeHandler, { passive: true });
        const onFlybyStart = function (event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationstart", onFlybyStart);
          playFlybyAudio();
        };
        flyby.addEventListener("animationstart", onFlybyStart);
        /* Arm the archive wipe at 62% of the pass: the dark field starts closing while the
           jet is still on screen, and is fully over the page as the tail leaves. */
        wipeTimer = setTimeout(function () {
          wipeTimer = null;
          wipeEl = createWipe(400);
        }, Math.round(JET_FLIGHT_MS * 0.62));
        flyby.addEventListener("animationend", function (event) { if (event.target === flyby) finishFlight(); });
        if (airframe) airframe.addEventListener("error", function () { if (flyby.isConnected && !flyby.querySelector(".jet-fallback")) { airframe.remove(); flyby.appendChild(buildJetFallback()); } }, { once: true });
      };

      if (launchButton) launchButton.addEventListener("click", function () {
        if (isFlying) return;
        isFlying = true;
        setMilitary(true);
        launchButton.disabled = true; launchButton.setAttribute("aria-pressed", "true");
        if (motionReduced()) {
          if (jetStatus) jetStatus.textContent = "F-16 afterburner engaged…";
          armFlightWatchdog();
          const flash = document.createElement("div"); flash.className = "jet-flash"; flash.setAttribute("aria-hidden", "true"); document.body.appendChild(flash);
          flash.addEventListener("animationend", function () { flash.remove(); finishFlight(); }, { once: true });
          if (getComputedStyle(flash).animationName === "none") { flash.remove(); finishFlight(); }
          return;
        }
        warmJetModel();
        if (jetModelState === "ready" || jetModelState === "failed") { beginFlight(jetModelState); return; }
        /* Cold cache or a slow link: the pass holds for the airframe rather than playing to
           an empty frame, and starts on its own the moment the mesh is ready. */
        if (jetStatus) jetStatus.textContent = "Spooling up · loading airframe…";
        whenJetModelReady(function (state) { if (isFlying) beginFlight(state); });
      });

      /* Project: Garage, McLaren 720S ignition sequence. Same shape as the F-16 pass:
         a warmed model-viewer reparented into a fixed overlay, a synthesized V8 rev,
         speed lines, screen shake, and a wipe into the Cars tab of the showcase. */
      const CAR_ASSET_URL = "assets/mclaren.glb";
      const CAR_FLIGHT_MS = 1150;
      const CAR_MODEL_WAIT_MS = 4000;
      let carModel = null;
      let carModelState = "idle";
      let carModelWaiters = [];
      let carOverlay = null;
      let carWipeEl = null;
      let carWipeTimer = null;
      let carFlightWatchdog = null;
      let carResizeHandler = null;
      let carIsFlying = false;

      const settleCarModel = function (state) {
        if (carModelState === state) return;
        carModelState = state;
        const waiters = carModelWaiters;
        carModelWaiters = [];
        waiters.forEach(function (fn) { fn(state); });
      };
      const buildCarModel = function () {
        const model = document.createElement("model-viewer");
        model.setAttribute("src", CAR_ASSET_URL);
        model.setAttribute("alt", "");
        model.setAttribute("aria-hidden", "true");
        model.setAttribute("camera-orbit", window.matchMedia("(orientation: portrait)").matches ? "270deg 78deg 165%" : "270deg 78deg 102%");
        model.setAttribute("field-of-view", "38deg");
        model.setAttribute("interaction-prompt", "none");
        model.setAttribute("disable-zoom", "");
        model.setAttribute("shadow-intensity", "0.4");
        model.setAttribute("environment-image", "neutral");
        model.setAttribute("exposure", "1.25");
        model.setAttribute("loading", "eager");
        model.addEventListener("load", function () { settleCarModel("ready"); });
        model.addEventListener("error", function () { settleCarModel("failed"); });
        return model;
      };
      const warmCarModel = function () {
        if (carModel || motionReduced()) return;
        carModel = buildCarModel();
        carModel.classList.add("car-preload");
        document.body.appendChild(carModel);
        if (carModelState === "idle") carModelState = "loading";
      };
      /* Start the download while the visitor is still reading, not after they press Ignition. */
      const warmCarModelSoon = function () {
        if (carModel) return;
        if ("requestIdleCallback" in window) window.requestIdleCallback(warmCarModel, { timeout: 2600 });
        else window.setTimeout(warmCarModel, 900);
      };
      if (document.readyState === "complete") warmCarModelSoon();
      else window.addEventListener("load", warmCarModelSoon, { once: true });
      if (garageSection && "IntersectionObserver" in window) {
        const carWarmObserver = new IntersectionObserver(function (entries) {
          if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
          carWarmObserver.disconnect();
          warmCarModel();
        }, { rootMargin: "150% 0px" });
        carWarmObserver.observe(garageSection);
      }
      ["pointerenter", "focusin", "touchstart"].forEach(function (type) {
        if (carLaunchButton) carLaunchButton.addEventListener(type, warmCarModel, { once: true, passive: true });
      });
      /* Resolves as soon as the car is loaded or known to be broken, and never later
         than CAR_MODEL_WAIT_MS so a stalled download cannot hold the page hostage. */
      const whenCarModelReady = function (callback) {
        if (carModelState === "ready" || carModelState === "failed") { callback(carModelState); return; }
        let settled = false;
        const finish = function (state) {
          if (settled) return;
          settled = true;
          callback(state);
        };
        carModelWaiters.push(finish);
        window.setTimeout(function () { finish(carModelState === "ready" ? "ready" : "timeout"); }, CAR_MODEL_WAIT_MS);
      };
      const armCarFlightWatchdog = function () {
        if (carFlightWatchdog) clearTimeout(carFlightWatchdog);
        carFlightWatchdog = setTimeout(function () {
          carFlightWatchdog = null;
          if (carIsFlying) finishCarFlight();
        }, CAR_FLIGHT_MS + 1400);
      };
      const sizeCarOverlay = function () {
        if (!carOverlay) return;
        const flying = carOverlay.querySelector(".car-flyby");
        if (!flying) return;
        flying.style.width = Math.round(window.innerWidth * 1.25) + "px";
        flying.style.height = Math.round(window.innerHeight * 1.25) + "px";
      };
      /* V8 rev: starter crank, stacked firing orders through a soft-clip waveshaper, exhaust
         noise and overrun crackle, all panned left to right across the pass. */
      const playCarAudio = function () {
        if (muted) return;
        try {
          clearAudio();
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          audioContext = audioContext || new AudioContextClass();
          const ctx = audioContext;
          resumeAudio(ctx);
          const now = ctx.currentTime + 0.01;
          const pass = CAR_FLIGHT_MS / 1000;
          const hit = now + pass * 0.5;
          const end = now + pass + 0.35;
          const master = ctx.createGain();
          master.gain.setValueAtTime(0.0001, now);
          master.gain.exponentialRampToValueAtTime(0.9, now + 0.07);
          master.gain.setValueAtTime(0.9, end - 0.35);
          master.gain.exponentialRampToValueAtTime(0.0001, end);
          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.value = -16; limiter.knee.value = 16; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.18;
          master.connect(limiter);
          limiter.connect(ctx.destination);
          const track = function (node) { activeAudio.push(node); return node; };
          const pan = ctx.createStereoPanner ? track(ctx.createStereoPanner()) : null;
          let out = master;
          if (pan) {
            pan.pan.setValueAtTime(-0.85, now);
            pan.pan.linearRampToValueAtTime(0.85, end);
            pan.connect(master);
            out = pan;
          }
          /* Starter motor: a short dry crank before the engine catches. */
          const starter = track(ctx.createOscillator());
          const starterGain = ctx.createGain();
          starter.type = "sawtooth";
          starter.frequency.setValueAtTime(46, now);
          starter.frequency.linearRampToValueAtTime(128, now + 0.14);
          starterGain.gain.setValueAtTime(0.0001, now);
          starterGain.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
          starterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
          const starterFilter = ctx.createBiquadFilter();
          starterFilter.type = "bandpass"; starterFilter.frequency.value = 520; starterFilter.Q.value = 1.4;
          starter.connect(starterFilter); starterFilter.connect(starterGain); starterGain.connect(out);
          starter.start(now); starter.stop(now + 0.18);
          /* Twin-turbo V8: stacked sawtooth firing orders through a soft-clip waveshaper. */
          const shaper = ctx.createWaveShaper();
          const curve = new Float32Array(256);
          for (let i = 0; i < 256; i++) { const x = (i / 127.5) - 1; curve[i] = Math.tanh(x * 2.6); }
          shaper.curve = curve;
          shaper.oversample = "2x";
          const engineFilter = track(ctx.createBiquadFilter());
          engineFilter.type = "lowpass";
          engineFilter.Q.value = 2.4;
          engineFilter.frequency.setValueAtTime(420, now);
          engineFilter.frequency.exponentialRampToValueAtTime(2100, hit);
          engineFilter.frequency.exponentialRampToValueAtTime(3200, hit + 0.16);
          engineFilter.frequency.exponentialRampToValueAtTime(900, end);
          const engineGain = ctx.createGain();
          engineGain.gain.setValueAtTime(0.0001, now + 0.10);
          engineGain.gain.exponentialRampToValueAtTime(0.34, now + 0.2);
          engineGain.gain.exponentialRampToValueAtTime(0.5, hit);
          engineGain.gain.exponentialRampToValueAtTime(0.42, hit + 0.2);
          engineGain.gain.exponentialRampToValueAtTime(0.0001, end);
          [[1, 1], [0.5, 0.55], [1.5, 0.35], [2.01, 0.22]].forEach(function (pair) {
            const osc = track(ctx.createOscillator());
            const g = ctx.createGain();
            osc.type = "sawtooth";
            const base = 52 * pair[0];
            const peak = 290 * pair[0];
            osc.frequency.setValueAtTime(base, now);
            osc.frequency.exponentialRampToValueAtTime(base * 1.5, now + 0.14);
            osc.frequency.exponentialRampToValueAtTime(peak, hit);
            osc.frequency.exponentialRampToValueAtTime(peak * 1.12, hit + 0.16);
            osc.frequency.exponentialRampToValueAtTime(base * 1.35, end);
            g.gain.value = pair[1];
            osc.connect(g); g.connect(shaper);
            osc.start(now); osc.stop(end + 0.05);
          });
          shaper.connect(engineFilter);
          engineFilter.connect(engineGain);
          engineGain.connect(out);
          /* Exhaust / tyre roar: band-passed noise swelling as the car passes. */
          const noise = track(ctx.createBufferSource());
          noise.buffer = makeNoiseBuffer(ctx, pass + 0.5);
          const noiseFilter = track(ctx.createBiquadFilter());
          noiseFilter.type = "bandpass";
          noiseFilter.Q.value = 0.9;
          noiseFilter.frequency.setValueAtTime(650, now);
          noiseFilter.frequency.exponentialRampToValueAtTime(1700, hit);
          noiseFilter.frequency.exponentialRampToValueAtTime(520, end);
          const noiseGain = ctx.createGain();
          noiseGain.gain.setValueAtTime(0.0001, now);
          noiseGain.gain.exponentialRampToValueAtTime(0.22, hit);
          noiseGain.gain.exponentialRampToValueAtTime(0.0001, end);
          noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(out);
          noise.start(now); noise.stop(end + 0.05);
          /* Overrun crackle: three short pops as the throttle lifts. */
          const pop = function (at, length, level, freq) {
            const src = track(ctx.createBufferSource());
            src.buffer = makeNoiseBuffer(ctx, length);
            const f = track(ctx.createBiquadFilter());
            f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.1;
            const g = ctx.createGain();
            g.gain.setValueAtTime(level, at);
            g.gain.exponentialRampToValueAtTime(0.0001, at + length);
            src.connect(f); f.connect(g); g.connect(out);
            src.start(at); src.stop(at + length);
          };
          pop(hit + 0.16, 0.09, 0.5, 240);
          pop(hit + 0.28, 0.07, 0.38, 320);
          pop(hit + 0.4, 0.06, 0.26, 420);
        } catch (e) {}
      };
      const cleanupCarFlight = function () {
        if (carFlightWatchdog) { clearTimeout(carFlightWatchdog); carFlightWatchdog = null; }
        if (carWipeTimer) { clearTimeout(carWipeTimer); carWipeTimer = null; }
        if (carWipeEl) { carWipeEl.remove(); carWipeEl = null; }
        if (carResizeHandler) { window.removeEventListener("resize", carResizeHandler); carResizeHandler = null; }
        document.body.classList.remove("car-shaking");
        if (carOverlay) {
          const model = carOverlay.querySelector(".car-flyby model-viewer");
          if (model) {
            model.classList.add("car-preload");
            model.style.width = "";
            model.style.height = "";
            document.body.appendChild(model);
          }
          carOverlay.remove();
          carOverlay = null;
        }
        carIsFlying = false;
        if (carLaunchButton) {
          carLaunchButton.disabled = false;
          carLaunchButton.setAttribute("aria-pressed", "false");
        }
        clearAudio();
      };
      const finishCarFlight = function () {
        const wipe = carWipeEl;
        carWipeEl = null;
        cleanupCarFlight();
        if (garageStatus) garageStatus.textContent = "Sequence complete · entering the garage archive";
        if (garageAnnouncer) garageAnnouncer.textContent = "Ignition sequence complete. Opening the car archive.";
        const openCars = function () {
          if (window.FolioShowcase && typeof window.FolioShowcase.open === "function") window.FolioShowcase.open("cars");
        };
        if (!wipe) { openCars(); return; }
        openCars();
        clearWipe(wipe, 560);
      };
      const beginCarFlight = function (modelState) {
        if (garageStatus) garageStatus.textContent = "McLaren 720S rolling out…";
        armCarFlightWatchdog();
        carOverlay = document.createElement("div");
        carOverlay.className = "jet-overlay car-overlay";
        carOverlay.setAttribute("aria-hidden", "true");
        const vignette = document.createElement("div"); vignette.className = "jet-vignette";
        const flash = document.createElement("div"); flash.className = "jet-flash"; flash.setAttribute("aria-hidden", "true");
        const flyby = document.createElement("div"); flyby.className = "car-flyby";
        /* The warmed element already holds the decoded mesh, so the pass only has to reparent it. */
        if (modelState !== "failed" && carModel) {
          carModel.classList.remove("car-preload");
          flyby.appendChild(carModel);
        }
        const speedlines = document.createElement("div"); speedlines.className = "jet-speedlines";
        for (let i = 0; i < 16; i++) {
          const line = document.createElement("span");
          line.className = "jet-speedline";
          line.style.top = (6 + i * 5.8) + "%";
          line.style.width = (16 + (i % 5) * 9) + "vw";
          line.style.setProperty("--dur", (160 + (i % 4) * 46) + "ms");
          line.style.setProperty("--delay", ((i * 37) % 220) + "ms");
          speedlines.appendChild(line);
        }
        carOverlay.appendChild(vignette);
        carOverlay.appendChild(flyby);
        carOverlay.appendChild(speedlines);
        carOverlay.appendChild(flash);
        document.body.appendChild(carOverlay);
        sizeCarOverlay();
        document.body.classList.add("car-shaking");
        carResizeHandler = function () { sizeCarOverlay(); };
        window.addEventListener("resize", carResizeHandler, { passive: true });
        const onStart = function (event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationstart", onStart);
          playCarAudio();
        };
        flyby.addEventListener("animationstart", onStart);
        flyby.addEventListener("animationend", function onEnd(event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationend", onEnd);
          finishCarFlight();
        });
        /* The dark wipe starts closing while the car is still on screen. */
        carWipeTimer = setTimeout(function () {
          carWipeTimer = null;
          if (!carIsFlying) return;
          carWipeEl = createWipe(300);
        }, Math.round(CAR_FLIGHT_MS * 0.62));
      };
      if (carLaunchButton) carLaunchButton.addEventListener("click", function () {
        if (carIsFlying) return;
        carIsFlying = true;
        setMilitary(true);
        carLaunchButton.disabled = true;
        carLaunchButton.setAttribute("aria-pressed", "true");
        if (motionReduced()) {
          if (garageStatus) garageStatus.textContent = "Ignition sequence engaged…";
          if (garageAnnouncer) garageAnnouncer.textContent = "Ignition sequence engaged. Opening the car archive.";
          armCarFlightWatchdog();
          const flash = document.createElement("div");
          flash.className = "jet-flash";
          flash.setAttribute("aria-hidden", "true");
          document.body.appendChild(flash);
          let done = false;
          const go = function () { if (done) return; done = true; flash.remove(); finishCarFlight(); };
          flash.addEventListener("animationend", go);
          window.setTimeout(go, 420);
          return;
        }
        warmCarModel();
        if (carModelState === "ready" || carModelState === "failed") { beginCarFlight(carModelState); return; }
        if (garageStatus) garageStatus.textContent = "Warming the engine · loading the McLaren…";
        whenCarModelReady(function (state) { if (carIsFlying) beginCarFlight(state); });
      });

      /* Project: Wild, Animals field pass: a vector flock crossing a fixed overlay,
         a synthesized camera shutter and two answering birds, the aperture snapping
         shut, then a wipe opens the Animals tab. */
      const WILD_FLIGHT_MS = 1150;
      let wildOverlay = null;
      let wildWipeEl = null;
      let wildWipeTimer = null;
      let wildFlightWatchdog = null;
      let wildResizeHandler = null;
      let wildIsFlying = false;

      const armWildFlightWatchdog = function () {
        if (wildFlightWatchdog) clearTimeout(wildFlightWatchdog);
        wildFlightWatchdog = setTimeout(function () {
          wildFlightWatchdog = null;
          if (wildIsFlying) finishWildFlight();
        }, WILD_FLIGHT_MS + 1400);
      };
      const sizeWildOverlay = function () {
        if (!wildOverlay) return;
        const flying = wildOverlay.querySelector(".wild-flyby");
        if (!flying) return;
        flying.style.width = Math.round(window.innerWidth * 1.25) + "px";
        flying.style.height = Math.round(window.innerHeight * 1.25) + "px";
      };
      const cleanupWildFlight = function () {
        if (wildFlightWatchdog) { clearTimeout(wildFlightWatchdog); wildFlightWatchdog = null; }
        if (wildWipeTimer) { clearTimeout(wildWipeTimer); wildWipeTimer = null; }
        if (wildWipeEl) { wildWipeEl.remove(); wildWipeEl = null; }
        if (wildResizeHandler) { window.removeEventListener("resize", wildResizeHandler); wildResizeHandler = null; }
        document.body.classList.remove("wild-shaking");
        if (wildOverlay) {
          wildOverlay.remove();
          wildOverlay = null;
        }
        wildIsFlying = false;
        if (wildLaunchButton) {
          wildLaunchButton.disabled = false;
          wildLaunchButton.setAttribute("aria-pressed", "false");
        }
        clearAudio();
      };
      const finishWildFlight = function () {
        if (!wildIsFlying) return;
        const wipe = wildWipeEl;
        wildWipeEl = null;
        cleanupWildFlight();
        if (wildStatus) wildStatus.textContent = "Sequence complete · entering the wildlife archive";
        if (wildAnnouncer) wildAnnouncer.textContent = "Shutter sequence complete. Opening the wildlife archive.";
        const openWild = function () {
          if (window.FolioShowcase && typeof window.FolioShowcase.open === "function") window.FolioShowcase.open("animals");
        };
        if (!wipe) { openWild(); return; }
        openWild();
        clearWipe(wipe, 560);
      };
      /* Shutter clicks (mirror up, curtain close, re-cock) through a band-passed noise burst
         plus a low body thump, and two short rising bird whistles answering left to right. */
      const playWildAudio = function () {
        if (muted) return;
        try {
          clearAudio();
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          audioContext = audioContext || new AudioContextClass();
          const ctx = audioContext;
          resumeAudio(ctx);
          const now = ctx.currentTime + 0.02;
          const track = function (node) { if (node) activeAudio.push(node); return node; };
          const master = track(ctx.createGain());
          master.gain.value = 0.8;
          master.connect(ctx.destination);
          const noiseBuffer = makeNoiseBuffer(ctx, 1.6);
          const panInto = function (node, pan) {
            if (ctx.createStereoPanner) {
              const panner = track(ctx.createStereoPanner());
              panner.pan.value = pan || 0;
              node.connect(panner);
              panner.connect(master);
            } else node.connect(master);
          };
          const click = function (when, freq, gain, pan) {
            const src = track(ctx.createBufferSource());
            src.buffer = noiseBuffer;
            const filter = track(ctx.createBiquadFilter());
            filter.type = "bandpass";
            filter.Q.value = 1.4;
            filter.frequency.setValueAtTime(freq * 0.55, when);
            filter.frequency.exponentialRampToValueAtTime(freq, when + 0.006);
            const g = track(ctx.createGain());
            g.gain.setValueAtTime(0.0001, when);
            g.gain.exponentialRampToValueAtTime(gain, when + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
            src.connect(filter); filter.connect(g);
            panInto(g, pan);
            src.start(when); src.stop(when + 0.06);
          };
          const thump = function (when, gain) {
            const osc = track(ctx.createOscillator());
            osc.type = "sine";
            osc.frequency.setValueAtTime(190, when);
            osc.frequency.exponentialRampToValueAtTime(70, when + 0.05);
            const g = track(ctx.createGain());
            g.gain.setValueAtTime(0.0001, when);
            g.gain.exponentialRampToValueAtTime(gain, when + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
            osc.connect(g);
            g.connect(master);
            osc.start(when); osc.stop(when + 0.09);
          };
          click(now + 0.02, 3200, 0.7, -0.15); thump(now + 0.02, 0.45);
          click(now + 0.09, 2400, 0.5, 0.15);
          click(now + 0.5, 3000, 0.55, 0.05);
          const chirp = function (when, f0, f1, dur, gain, pan) {
            const osc = track(ctx.createOscillator());
            osc.type = "sine";
            osc.frequency.setValueAtTime(f0, when);
            osc.frequency.exponentialRampToValueAtTime(f1, when + dur * 0.72);
            osc.frequency.exponentialRampToValueAtTime(f0 * 1.06, when + dur);
            const g = track(ctx.createGain());
            g.gain.setValueAtTime(0.0001, when);
            g.gain.exponentialRampToValueAtTime(gain, when + 0.018);
            g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
            osc.connect(g);
            panInto(g, pan);
            osc.start(when); osc.stop(when + dur + 0.03);
          };
          const birdA = now + 0.24;
          chirp(birdA, 2500, 3900, 0.085, 0.16, -0.55);
          chirp(birdA + 0.12, 2700, 4200, 0.07, 0.14, -0.45);
          chirp(birdA + 0.25, 2350, 3600, 0.11, 0.15, -0.35);
          const birdB = now + 0.62;
          chirp(birdB, 2050, 3100, 0.09, 0.09, 0.6);
          chirp(birdB + 0.13, 2200, 3350, 0.08, 0.08, 0.5);
        } catch (e) {}
      };
      const WILD_FLOCK_SVG = '<svg viewBox="0 0 520 220" aria-hidden="true">'
        + '<g transform="translate(52 46) scale(1.4)"><path class="wild-bird" style="--flap:320ms;--delay:0ms" d="M0 22 Q15 0 30 20 Q45 0 60 22"/></g>'
        + '<g transform="translate(214 118) scale(.95)"><path class="wild-bird" style="--flap:380ms;--delay:90ms" d="M0 22 Q15 0 30 20 Q45 0 60 22"/></g>'
        + '<g transform="translate(346 40) scale(.8)"><path class="wild-bird" style="--flap:290ms;--delay:140ms" d="M0 22 Q15 0 30 20 Q45 0 60 22"/></g>'
        + '<g transform="translate(414 148) scale(.62)"><path class="wild-bird" style="--flap:350ms;--delay:40ms" d="M0 22 Q15 0 30 20 Q45 0 60 22"/></g>'
        + '</svg>';
      const WILD_APERTURE_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true">'
        + '<circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="1.1" opacity=".55"/>'
        + '<polygon points="50,24 72.5,37 72.5,63 50,76 27.5,63 27.5,37" fill="none" stroke="currentColor" stroke-width="1.4"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(60 50 50)"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(120 50 50)"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(180 50 50)"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(240 50 50)"/>'
        + '<path d="M50 24 73 10.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(300 50 50)"/>'
        + '</svg>';
      const beginWildFlight = function () {
        wildOverlay = document.createElement("div");
        wildOverlay.className = "jet-overlay wild-overlay";
        wildOverlay.setAttribute("aria-hidden", "true");
        const vignette = document.createElement("div"); vignette.className = "jet-vignette";
        const flyby = document.createElement("div"); flyby.className = "wild-flyby wild-flyby-vector";
        flyby.innerHTML = WILD_FLOCK_SVG;
        const aperture = document.createElement("div"); aperture.className = "wild-aperture"; aperture.innerHTML = WILD_APERTURE_SVG;
        const flash = document.createElement("div"); flash.className = "jet-flash"; flash.setAttribute("aria-hidden", "true");
        wildOverlay.appendChild(vignette);
        wildOverlay.appendChild(flyby);
        wildOverlay.appendChild(aperture);
        wildOverlay.appendChild(flash);
        document.body.appendChild(wildOverlay);
        sizeWildOverlay();
        wildResizeHandler = function () { sizeWildOverlay(); };
        window.addEventListener("resize", wildResizeHandler, { passive: true });
        document.body.classList.add("wild-shaking");
        const onStart = function (event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationstart", onStart);
          playWildAudio();
        };
        flyby.addEventListener("animationstart", onStart);
        flyby.addEventListener("animationend", function onEnd(event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationend", onEnd);
          finishWildFlight();
        });
        armWildFlightWatchdog();
        /* The dark wipe starts closing while the flock is still on screen. */
        wildWipeTimer = setTimeout(function () {
          wildWipeTimer = null;
          if (!wildIsFlying) return;
          wildWipeEl = createWipe(300);
        }, Math.round(WILD_FLIGHT_MS * 0.62));
      };
      if (wildLaunchButton) wildLaunchButton.addEventListener("click", function () {
        if (wildIsFlying) return;
        wildIsFlying = true;
        setMilitary(true);
        wildLaunchButton.disabled = true;
        wildLaunchButton.setAttribute("aria-pressed", "true");
        if (wildStatus) wildStatus.textContent = "Shutter open…";
        if (motionReduced()) {
          if (wildAnnouncer) wildAnnouncer.textContent = "Shutter sequence engaged. Opening the wildlife archive.";
          armWildFlightWatchdog();
          const flash = document.createElement("div");
          flash.className = "jet-flash";
          flash.setAttribute("aria-hidden", "true");
          document.body.appendChild(flash);
          let done = false;
          const go = function () { if (done) return; done = true; flash.remove(); finishWildFlight(); };
          flash.addEventListener("animationend", go);
          window.setTimeout(go, 420);
          return;
        }
        beginWildFlight();
      });

      /* Project: Terminal, commercial airliners departure pass. The United 777 GLB is
         warmed in a model-viewer, reparented into a fixed overlay and flown across on a
         take-off recording on the Departure switch, then the flash and wipe
         hand over to the airliner archive. */
      const TERMINAL_ASSET_URL = "assets/b777.glb";
      const TERMINAL_FLIGHT_MS = 1150;
      const TERMINAL_MODEL_WAIT_MS = 4000;
      let terminalOverlay = null;
      let terminalWipeEl = null;
      let terminalWipeTimer = null;
      let terminalFlightWatchdog = null;
      let terminalIsFlying = false;
      let terminalModel = null;
      let terminalModelState = "idle";
      let terminalModelWaiters = [];
      const settleTerminalModel = function (state) {
        if (terminalModelState === state) return;
        terminalModelState = state;
        const waiters = terminalModelWaiters;
        terminalModelWaiters = [];
        waiters.forEach(function (fn) { fn(state); });
      };
      const buildTerminalModel = function () {
        const model = document.createElement("model-viewer");
        model.setAttribute("src", TERMINAL_ASSET_URL);
        model.setAttribute("alt", "");
        model.setAttribute("aria-hidden", "true");
        model.setAttribute("camera-orbit", window.matchMedia("(orientation: portrait)").matches ? "270deg 84deg 200%" : "270deg 84deg 124%");
        model.setAttribute("field-of-view", "36deg");
        model.setAttribute("interaction-prompt", "none");
        model.setAttribute("disable-zoom", "");
        model.setAttribute("shadow-intensity", "0.4");
        model.setAttribute("environment-image", "neutral");
        model.setAttribute("exposure", "1.15");
        model.setAttribute("loading", "eager");
        model.addEventListener("load", function () { settleTerminalModel("ready"); });
        model.addEventListener("error", function () { settleTerminalModel("failed"); });
        return model;
      };
      const warmTerminalModel = function () {
        if (terminalModel || motionReduced()) return;
        terminalModel = buildTerminalModel();
        terminalModel.classList.add("terminal-preload");
        document.body.appendChild(terminalModel);
        if (terminalModelState === "idle") terminalModelState = "loading";
      };
      const warmTerminalModelSoon = function () {
        if (terminalModel) return;
        if ("requestIdleCallback" in window) window.requestIdleCallback(warmTerminalModel, { timeout: 2600 });
        else window.setTimeout(warmTerminalModel, 900);
      };
      if (document.readyState === "complete") warmTerminalModelSoon();
      else window.addEventListener("load", warmTerminalModelSoon, { once: true });
      const terminalSection = document.getElementById("dTerminal");
      if (terminalSection && "IntersectionObserver" in window) {
        const terminalWarmObserver = new IntersectionObserver(function (entries) {
          if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
          terminalWarmObserver.disconnect();
          warmTerminalModel();
        }, { rootMargin: "600px 0px" });
        terminalWarmObserver.observe(terminalSection);
      }
      if (terminalLaunchButton) {
        ["pointerenter", "focusin", "touchstart"].forEach(function (type) {
          terminalLaunchButton.addEventListener(type, warmTerminalModel, { once: true, passive: true });
        });
      }
      const whenTerminalModelReady = function (callback) {
        if (terminalModelState === "ready" || terminalModelState === "failed") { callback(terminalModelState); return; }
        let settled = false;
        const finish = function (state) {
          if (settled) return;
          settled = true;
          callback(state);
        };
        terminalModelWaiters.push(finish);
        window.setTimeout(function () { finish(terminalModelState === "ready" ? "ready" : "timeout"); }, TERMINAL_MODEL_WAIT_MS);
      };

      const armTerminalFlightWatchdog = function () {
        if (terminalFlightWatchdog) clearTimeout(terminalFlightWatchdog);
        terminalFlightWatchdog = setTimeout(function () {
          terminalFlightWatchdog = null;
          if (terminalIsFlying) finishTerminalFlight();
        }, TERMINAL_FLIGHT_MS + 1400);
      };
      const cleanupTerminalFlight = function () {
        if (terminalFlightWatchdog) { clearTimeout(terminalFlightWatchdog); terminalFlightWatchdog = null; }
        if (terminalWipeTimer) { clearTimeout(terminalWipeTimer); terminalWipeTimer = null; }
        if (terminalWipeEl) { terminalWipeEl.remove(); terminalWipeEl = null; }
        document.body.classList.remove("terminal-shaking");
        if (terminalModel) {
          terminalModel.classList.add("terminal-preload");
          document.body.appendChild(terminalModel);
        }
        if (terminalOverlay) { terminalOverlay.remove(); terminalOverlay = null; }
        terminalIsFlying = false;
        if (terminalLaunchButton) {
          terminalLaunchButton.disabled = false;
          terminalLaunchButton.setAttribute("aria-pressed", "false");
        }
        if (terminalAudioEl && !terminalAudioEl.paused) fadeOutTerminalAudio(280);
        clearAudio();
      };
      const finishTerminalFlight = function () {
        if (!terminalIsFlying) return;
        const wipe = terminalWipeEl;
        terminalWipeEl = null;
        cleanupTerminalFlight();
        if (terminalStatus) terminalStatus.textContent = "Departure complete · entering the airliner archive";
        if (terminalAnnouncer) terminalAnnouncer.textContent = "Departure sequence complete. Opening the airliner archive.";
        const openAirliners = function () {
          if (window.FolioShowcase && typeof window.FolioShowcase.open === "function") window.FolioShowcase.open("airliners");
        };
        if (!wipe) { openAirliners(); return; }
        openAirliners();
        clearWipe(wipe, 560);
      };
      /* Turbofan spool: a detuned saw pair through a lowpass with air-rush noise,
         then the two-note cabin chime (ding-dong) as the aircraft leaves the gate. */
      const TERMINAL_AUDIO_URL = "assets/audio/terminal-takeoff.mp3";
      const playTerminalAudio = function () {
        if (muted) return;
        try {
          clearAudio();
          if (!terminalAudioEl) {
            terminalAudioEl = new Audio(TERMINAL_AUDIO_URL);
            terminalAudioEl.preload = "auto";
            terminalAudioEl.loop = false;
            terminalAudioEl.setAttribute("playsinline", "");
            terminalAudioEl.setAttribute("aria-hidden", "true");
          }
          if (terminalAudioFade) { clearInterval(terminalAudioFade); terminalAudioFade = null; }
          terminalAudioEl.pause();
          terminalAudioEl.currentTime = 0;
          terminalAudioEl.volume = 0.9;
          const started = terminalAudioEl.play();
          if (started && started.catch) started.catch(function () {});
        } catch (e) {}
      };
      const beginTerminalFlight = function () {
        terminalOverlay = document.createElement("div");
        terminalOverlay.className = "jet-overlay terminal-overlay";
        terminalOverlay.setAttribute("aria-hidden", "true");
        const vignette = document.createElement("div"); vignette.className = "jet-vignette";
        const flyby = document.createElement("div"); flyby.className = "terminal-flyby";
        if (terminalModel && terminalModelState !== "failed") {
          terminalModel.classList.remove("terminal-preload");
          flyby.appendChild(terminalModel);
        }
        const flash = document.createElement("div"); flash.className = "jet-flash"; flash.setAttribute("aria-hidden", "true");
        terminalOverlay.appendChild(vignette);
        terminalOverlay.appendChild(flyby);
        terminalOverlay.appendChild(flash);
        document.body.appendChild(terminalOverlay);
        document.body.classList.add("terminal-shaking");
        if (terminalStatus) terminalStatus.textContent = "Departure sequence · pushback from gate 07";
        if (terminalAnnouncer) terminalAnnouncer.textContent = "Departure sequence engaged. Opening the airliner archive.";
        flyby.addEventListener("animationend", function onEnd(event) {
          if (event.target !== flyby) return;
          flyby.removeEventListener("animationend", onEnd);
          finishTerminalFlight();
        });
        armTerminalFlightWatchdog();
        /* The dark wipe starts closing while the airliner is still on screen. */
        terminalWipeTimer = setTimeout(function () {
          terminalWipeTimer = null;
          if (!terminalIsFlying) return;
          terminalWipeEl = createWipe(300);
        }, Math.round(TERMINAL_FLIGHT_MS * 0.62));
      };
      if (terminalLaunchButton) terminalLaunchButton.addEventListener("click", function () {
        if (terminalIsFlying) return;
        terminalIsFlying = true;
        terminalLaunchButton.disabled = true;
        terminalLaunchButton.setAttribute("aria-pressed", "true");
        if (!motionReduced()) playTerminalAudio();
        if (motionReduced()) {
          if (terminalAnnouncer) terminalAnnouncer.textContent = "Departure sequence engaged. Opening the airliner archive.";
          armTerminalFlightWatchdog();
          const flash = document.createElement("div");
          flash.className = "jet-flash";
          flash.setAttribute("aria-hidden", "true");
          document.body.appendChild(flash);
          let done = false;
          const go = function () { if (done) return; done = true; flash.remove(); finishTerminalFlight(); };
          flash.addEventListener("animationend", go);
          window.setTimeout(go, 420);
          return;
        }
        warmTerminalModel();
        if (terminalModelState === "ready" || terminalModelState === "failed") { beginTerminalFlight(); return; }
        if (terminalStatus) terminalStatus.textContent = "Spooling up · loading the 777…";
        whenTerminalModelReady(function () { if (terminalIsFlying) beginTerminalFlight(); });
      });

      /* Index numerals: split into single digits so each one can arrive on its own beat.
         The original text stays available to assistive tech as a visually hidden label. */
      Array.from(document.querySelectorAll(".project-number, .journey-number")).forEach(function (el) {
        const text = el.textContent.trim();
        if (!text || el.querySelector(".digit")) return;
        const label = document.createElement("span");
        label.className = "sr-only";
        label.textContent = text;
        el.textContent = "";
        el.appendChild(label);
        Array.from(text).forEach(function (character, index) {
          const digit = document.createElement("span");
          digit.className = "digit";
          digit.setAttribute("aria-hidden", "true");
          digit.style.setProperty("--d", String(index));
          digit.textContent = character;
          el.appendChild(digit);
        });
      });

      /* Stagger: every .reveal gets its index inside its group, so lists enter in sequence
         and single elements still arrive on their own. */
      const revealNodes = Array.from(document.querySelectorAll(".reveal"));
      const revealGroups = new Map();
      revealNodes.forEach(function (node) {
        const parent = node.parentElement;
        if (!parent) return;
        const list = revealGroups.get(parent) || [];
        list.push(node);
        revealGroups.set(parent, list);
      });
      revealGroups.forEach(function (list) {
        list.forEach(function (node, index) { node.style.setProperty("--ri", String(Math.min(index, 6))); });
      });
      if ("IntersectionObserver" in window && !motionReduced()) {
        const revealObserver = new IntersectionObserver(function (entries, observer) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.12 });
        revealNodes.forEach(function (node) { revealObserver.observe(node); });
      } else revealNodes.forEach(function (node) { node.classList.add("is-visible"); });

      measureJourney();
      requestFrame();
    }());
