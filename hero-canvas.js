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
