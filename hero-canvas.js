// Site interactions: mailto assembly, sticky header, reading progress,
// scroll reveal, contact jump and the language switch on bilingual articles.
// The animated background lives in hero-bg.js.
(function () {
  "use strict";

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Client-side mailto assembly (keeps the address out of the HTML source)
  document.querySelectorAll("a.js-mail").forEach(function (a) {
    var u = a.getAttribute("data-u");
    var d = a.getAttribute("data-d");
    if (u && d) a.href = "mailto:" + u + "@" + d;
  });

  // 1b. Phones: some browsers report a large viewport shorter than the screen,
  //     so the next section would peek in under the home hero. The hero uses
  //     the screen height as its floor (see --screen-h in styles.css).
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
    var setScreenH = function () {
      var a = screen.width, b = screen.height;
      var h = window.innerHeight >= window.innerWidth ? Math.max(a, b) : Math.min(a, b);
      document.documentElement.style.setProperty("--screen-h", h + "px");
    };
    setScreenH();
    window.addEventListener("orientationchange", setScreenH);
    window.addEventListener("resize", setScreenH);
  }

  // 2. Sticky header state + reading progress on articles
  var nav = document.querySelector(".site-nav");
  var progress = document.querySelector(".read-progress");
  var brandStr = document.querySelector(".brand-sql .str");
  var baseBrandStr = brandStr ? brandStr.textContent : "";
  var writingSection = document.body.classList.contains("page-home")
    ? document.getElementById("writing")
    : null;
  var contactSection = document.getElementById("contact");
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle("is-scrolled", y > 16);
    if (brandStr) {
      var target = baseBrandStr;
      var nearBottom =
        y > 0 &&
        y + window.innerHeight >= document.documentElement.scrollHeight - 40;
      var inContact =
        contactSection &&
        (nearBottom ||
          contactSection.getBoundingClientRect().top <=
            window.innerHeight * 0.65);
      if (inContact) {
        target = "'contact'";
      } else if (writingSection) {
        var rect = writingSection.getBoundingClientRect();
        if (rect.top <= 160 && rect.bottom > 120) target = "'blog'";
      }
      if (brandStr.textContent !== target) brandStr.textContent = target;
    }
    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progress.style.transform = "scaleX(" + p.toFixed(4) + ")";
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // 3. "Contact" jumps to the links in the footer and makes them pulse
  var contact = document.getElementById("contact");
  function highlightContact() {
    if (!contact) return;
    contact.classList.remove("is-targeted");
    void contact.offsetWidth;
    contact.classList.add("is-targeted");
    setTimeout(function () {
      contact.classList.remove("is-targeted");
    }, 3600);
  }
  document.querySelectorAll('a[href="#contact"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (!contact) return;
      e.preventDefault();
      contact.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      if (history.replaceState) history.replaceState(null, "", "#contact");
      highlightContact();
    });
  });
  if (location.hash === "#contact") highlightContact();

  // 4. Scroll reveal with a small stagger between siblings
  var revealEls = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
  revealEls.forEach(function (el) {
    var parent = el.parentElement;
    if (!parent) return;
    var sibs = Array.prototype.filter.call(parent.children, function (c) {
      return c.hasAttribute("data-reveal");
    });
    var idx = sibs.indexOf(el);
    if (idx > 0) el.style.setProperty("--stagger", idx * 110 + "ms");
  });
  if ("IntersectionObserver" in window && revealEls.length && !reduceMotion) {
    // only hide content once we know the observer will reveal it again
    document.documentElement.classList.add("reveal-ready");
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach(function (el) {
      io.observe(el);
    });
  } else {
    revealEls.forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  // 4b. Language switch on bilingual articles: English by default, Czech on
  //     request. The choice is remembered and ?lang=cs links straight to Czech.
  var langSwitch = document.querySelector(".lang-switch");
  if (langSwitch) {
    var setLang = function (lang, fromUser) {
      document.querySelectorAll("[data-lang]").forEach(function (el) {
        el.hidden = el.getAttribute("data-lang") !== lang;
      });
      langSwitch.querySelectorAll("[data-set-lang]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-set-lang") === lang));
      });
      document.documentElement.lang = lang;
      var title = langSwitch.getAttribute("data-title-" + lang);
      if (title) document.title = title;
      var desc = document.querySelector('meta[name="description"]');
      var d = langSwitch.getAttribute("data-desc-" + lang);
      if (desc && d) desc.setAttribute("content", d);
      if (fromUser) {
        try { localStorage.setItem("tl_lang", lang); } catch (e) { }
        var url = new URL(window.location.href);
        if (lang === "cs") url.searchParams.set("lang", "cs");
        else url.searchParams.delete("lang");
        history.replaceState(null, "", url.pathname + url.search + url.hash);
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: "article_language", article_language: lang });
      }
    };
    var initial = "en";
    var q = new URLSearchParams(window.location.search).get("lang");
    if (q === "cs" || q === "en") initial = q;
    else {
      try { if (localStorage.getItem("tl_lang") === "cs") initial = "cs"; } catch (e) { }
    }
    if (initial !== "en") setLang(initial, false);
    langSwitch.addEventListener("click", function (e) {
      var b = e.target.closest("[data-set-lang]");
      if (b) setLang(b.getAttribute("data-set-lang"), true);
    });
  }

  // 5. The name on the home page glitches like the caption of an old live
  //    video: on load the letters fall apart into colour copies sliced into
  //    bands and snap back together; after that a colour split flickers for a
  //    frame or two now and then, every time in a different pair of colours,
  //    each line jumping on its own. Off for people who prefer less motion.
  var nameEl = document.querySelector(".hero-name");
  var lines = nameEl ? nameEl.querySelectorAll(".glitch") : [];
  if (lines.length && !reduceMotion) {
    var PAIRS = [
      ["#3dff7a", "#ff3df0"], // green / magenta
      ["#ff3030", "#2ef2ff"], // red / cyan
      ["#ffe24a", "#3f5bff"], // yellow / blue
      ["#3ee6ff", "#ff3fa4"]  // the logo's cyan / magenta
    ];
    var pairAt = 0, onScreen = true, timer = 0;
    var FRAME = 34; // one video frame at 30 fps
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    var sign = function () { return Math.random() < 0.5 ? -1 : 1; };
    var band = function (top, bottom) { return "inset(" + top + "% 0 " + bottom + "% 0)"; };
    var KEYS = ["--g-on", "--g-main", "--g-shift", "--g-a", "--g-b", "--g-ax", "--g-ay", "--g-bx", "--g-by", "--g-aclip", "--g-bclip"];

    var paint = function (el, f) {
      if (!f) {
        KEYS.forEach(function (k) { el.style.removeProperty(k); });
        return;
      }
      el.style.setProperty("--g-on", f.on == null ? 1 : f.on);
      el.style.setProperty("--g-main", f.main == null ? 1 : f.main);
      el.style.setProperty("--g-shift", (f.shift || 0) + "em");
      el.style.setProperty("--g-a", f.a);
      el.style.setProperty("--g-b", f.b);
      el.style.setProperty("--g-ax", f.ax + "em");
      el.style.setProperty("--g-ay", f.ay + "em");
      el.style.setProperty("--g-bx", f.bx + "em");
      el.style.setProperty("--g-by", f.by + "em");
      el.style.setProperty("--g-aclip", f.aclip || "none");
      el.style.setProperty("--g-bclip", f.bclip || "none");
    };
    var clear = function () { for (var i = 0; i < lines.length; i++) paint(lines[i], null); };

    // a split for one line: a thin colour fringe, sometimes a whole ghost copy
    // knocked further off, sliced to a band
    var split = function (pair, scale) {
      var ghost = Math.random() < 0.28;
      var f = {
        a: pair[0], b: pair[1],
        ax: -rnd(0.018, 0.04) * scale, ay: rnd(-0.012, 0.012) * scale,
        bx: rnd(0.018, 0.04) * scale, by: rnd(-0.012, 0.012) * scale,
        shift: Math.random() < 0.35 ? sign() * rnd(0.006, 0.016) * scale : 0
      };
      if (ghost) {
        var top = Math.round(rnd(0, 45));
        if (Math.random() < 0.5) { f.ay = sign() * rnd(0.05, 0.1) * scale; f.aclip = band(top, Math.round(rnd(10, 100 - top - 20))); }
        else { f.by = sign() * rnd(0.05, 0.1) * scale; f.bclip = band(top, Math.round(rnd(10, 100 - top - 20))); }
      }
      return f;
    };

    // play frames: each entry is one frame, an array with one value per line
    var play = function (frames, done) {
      var i = 0;
      var step = function () {
        if (i >= frames.length) { clear(); if (done) done(); return; }
        for (var l = 0; l < lines.length; l++) paint(lines[l], frames[i][l]);
        i++;
        timer = setTimeout(step, FRAME);
      };
      step();
    };

    var intro = function () {
      var p = PAIRS[1], q = PAIRS[0];
      var frames = [
        [{ a: p[0], b: q[0], ax: -0.09, ay: -0.13, bx: 0.07, by: 0.1, main: 0.25, aclip: band(0, 52), bclip: band(38, 0) },
         { a: p[0], b: p[1], ax: 0.08, ay: 0.12, bx: -0.1, by: -0.06, main: 0.2, aclip: band(30, 10), bclip: band(0, 60) }],
        [{ a: p[0], b: q[0], ax: -0.12, ay: 0.06, bx: 0.1, by: -0.05, main: 0.6, shift: 0.03, bclip: band(18, 34) },
         { a: q[0], b: p[1], ax: 0.06, ay: -0.1, bx: -0.07, by: 0.09, main: 0.45, shift: -0.025, aclip: band(52, 0) }],
        [{ a: p[0], b: q[1], ax: 0.05, ay: -0.09, bx: -0.08, by: 0.08, main: 0.4, aclip: band(0, 64), bclip: band(46, 4) },
         { a: p[0], b: q[0], ax: -0.09, ay: 0.05, bx: 0.08, by: -0.07, main: 0.75, shift: 0.02 }],
        [{ a: p[0], b: q[0], ax: -0.05, ay: 0.03, bx: 0.05, by: -0.025, main: 1 },
         { a: p[0], b: q[0], ax: -0.06, ay: -0.03, bx: 0.05, by: 0.03, main: 0.9 }],
        [{ a: p[0], b: p[1], ax: -0.03, ay: 0.015, bx: 0.03, by: -0.01 },
         { a: p[0], b: p[1], ax: -0.03, ay: -0.012, bx: 0.03, by: 0.012 }],
        [{ a: p[0], b: p[1], ax: -0.016, ay: 0, bx: 0.016, by: 0, on: 0.8 },
         { a: p[0], b: p[1], ax: -0.016, ay: 0, bx: 0.016, by: 0, on: 0.8 }],
        [null, null],
        [null, null],
        [{ a: q[0], b: q[1], ax: -0.022, ay: 0, bx: 0.022, by: 0 }, null]
      ];
      play(frames, schedule);
    };

    // a glitch is one or two frames; now and then two come in quick succession
    var glitch = function () {
      var pair = PAIRS[pairAt];
      pairAt = (pairAt + 1) % PAIRS.length;
      var one = [], two = [];
      for (var l = 0; l < lines.length; l++) {
        var hit = lines.length === 1 || Math.random() < 0.8;
        one.push(hit ? split(pair, 1) : null);
        two.push(hit && Math.random() < 0.55 ? split(pair, 0.6) : null);
      }
      var frames = two.some(Boolean) ? [one, two] : [one];
      play(frames, function () {
        if (Math.random() < 0.3) timer = setTimeout(function () { play([[split(PAIRS[pairAt], 0.8), null]], schedule); }, 120);
        else schedule();
      });
    };

    var schedule = function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (!onScreen || document.hidden) return schedule();
        glitch();
      }, rnd(450, 1600));
    };

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
      }).observe(nameEl);
    }
    // start as the name finishes rising in
    setTimeout(intro, 520);
  }
})();

// Minimalist Vanilla Cookie Consent (Google Consent Mode v2 + GTM)
(function () {
  var KEY = "tl_cookie_consent";
  var banner = null;

  function readChoice() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function updateConsent(granted) {
    try {
      localStorage.setItem(KEY, granted ? "granted" : "denied");
    } catch (e) { }

    window.dataLayer = window.dataLayer || [];
    function gtag() {
      window.dataLayer.push(arguments);
    }
    gtag("consent", "update", {
      analytics_storage: granted ? "granted" : "denied"
    });
    window.dataLayer.push({
      event: "cookie_consent_update",
      consent_analytics: granted
    });
  }

  function closeBanner() {
    if (banner && banner.parentNode) {
      banner.parentNode.removeChild(banner);
      banner = null;
    }
  }

  function showBanner() {
    if (banner) {
      // already open: shake it so it is clear where it is
      banner.classList.remove("is-nudged");
      void banner.offsetWidth;
      banner.classList.add("is-nudged");
      return;
    }
    var saved = readChoice();
    var status = saved
      ? '<p class="cookie-status">Current choice: ' + (saved === "granted" ? "allowed" : "declined") + "</p>"
      : "";
    banner = document.createElement("div");
    banner.className = "cookie-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Cookie consent");
    banner.innerHTML =
      "<p>This site uses analytics cookies (GA4) to measure traffic.</p>" +
      status +
      '<div class="cookie-actions">' +
      '<button type="button" class="cookie-btn cookie-btn--decline">Decline</button>' +
      '<button type="button" class="cookie-btn cookie-btn--accept">Accept</button>' +
      "</div>";

    banner.querySelector(".cookie-btn--decline").addEventListener("click", function () {
      updateConsent(false);
      closeBanner();
    });
    banner.querySelector(".cookie-btn--accept").addEventListener("click", function () {
      updateConsent(true);
      closeBanner();
    });

    document.body.appendChild(banner);
  }

  // "Cookie settings" in the footer reopens the banner, so consent can be changed
  document.querySelectorAll(".js-cookie-settings").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      showBanner();
    });
  });

  if (!readChoice()) {
    showBanner();
  }
})();
