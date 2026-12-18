    /* Keyboard access for the archive photo cards. */
    (function () {
      "use strict";
      document.querySelectorAll(".photo-card").forEach(function (card) {
        card.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            card.click();
          }
        });
      });
    }());
