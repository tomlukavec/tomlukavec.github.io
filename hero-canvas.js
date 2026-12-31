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
  // the page the reader is on, for the brand menu: the page itself, or on
  // the home page the blog or the contact once scrolled to them
  var brandSql = document.querySelector(".brand-sql");
  var basePage = brandSql ? brandSql.getAttribute("data-page") || "home" : "";
  var currentPage = basePage;
  var writingSection = document.body.classList.contains("page-home")
    ? document.getElementById("writing")
    : null;
  var contactSection = document.getElementById("contact");
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle("is-scrolled", y > 16);
    if (brandSql) {
      var target = basePage;
      var nearBottom =
        y > 0 &&
        y + window.innerHeight >= document.documentElement.scrollHeight - 40;
      var inContact =
        contactSection &&
        (nearBottom ||
          contactSection.getBoundingClientRect().top <=
            window.innerHeight * 0.65);
      if (inContact) {
        target = "contact";
      } else if (writingSection) {
        var rect = writingSection.getBoundingClientRect();
        if (rect.top <= 160 && rect.bottom > 120) target = "blog";
      }
      currentPage = target;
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

  // 2b. The brand query runs on hover. The table site has an array column
  //     pages, each page with an array of subpages (articles, sections of
  //     About, contact channels), and UNNEST(pages) drops the pages out of
  //     it into result rows, each row keeping its own array, the same
  //     pattern as FROM events, UNNEST(event_params) in GA4. As in the
  //     BigQuery console, an array shows its values under each other within
  //     its one row. The pages and every value link to their pages. With a
  //     mouse on a wide screen it runs on hover; on phones and tablets a tap
  //     on the logo runs it and the row home leads home.
  (function () {
    var brand = document.querySelector(".site-nav .brand");
    var src = brand && brand.querySelector(".u-src");
    if (!src || !window.matchMedia) return;
    var canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
    var wide = window.matchMedia("(min-width: 900px)");
    var linkHref = {};
    document.querySelectorAll(".nav-links .nav-link").forEach(function (a) {
      linkHref[a.textContent.trim().toLowerCase()] = a.getAttribute("href");
    });
    var mail = document.querySelector("a.js-mail");
    var mailHref = mail && /^mailto:/.test(mail.getAttribute("href")) ? mail.getAttribute("href") : "";
    var pages = [
      ["home", brand.getAttribute("href") || "/", []],
      ["blog", linkHref.blog || "/#writing", [
        ["instagram-bigquery-elt", "/instagram-bigquery-elt/"],
        ["students-abroad", "/students-abroad/"],
        ["hello-world", "/hello_world/"]
      ]],
      ["projects", linkHref.projects || "/portfolio/", [
        ["custom-license-plates", "/spz-na-prani/"]
      ]],
      ["about", linkHref.about || "/about/", [
        ["experience", "/about/#experience"],
        ["tech-stack", "/about/#tech-stack"],
        ["education", "/about/#education"]
      ]],
      ["contact", "#contact", [
        ["linkedin", "https://www.linkedin.com/in/tomlukavec"],
        ["github", "https://github.com/tomlukavec"]
      ].concat(mailHref ? [["email", mailHref]] : [], [
        ["instagram", "https://www.instagram.com/tom.lukavec"]
      ])]
    ];

    var wrap = document.createElement("div");
    wrap.className = "brand-wrap";
    brand.parentNode.insertBefore(wrap, brand);
    wrap.appendChild(brand);

    // the article you are reading glows among the items
    var path = location.pathname;
    function link(cls, href, text) {
      var ext = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "";
      return '<a class="' + cls + '" tabindex="-1" href="' + href + '"' + ext + ">" + text + "</a>";
    }
    var panel = document.createElement("div");
    panel.className = "unnest-result";
    panel.setAttribute("aria-hidden", "true");
    var html = '<span class="ur-bg"></span><div class="ur-head"><span>Row</span><span>page</span><span>items</span></div>';
    pages.forEach(function (p, i) {
      var items = p[2].map(function (it) {
        return link("ua-s" + (it[1] === path ? " is-current" : ""), it[1], it[0]);
      }).join("");
      html += '<div class="ur-row"><span class="ur-n">' + (i + 1) + "</span>" +
        link("ur-p", p[1], '<span class="ur-pv">' + p[0] + "</span>") +
        '<span class="ur-items">' + items + "</span></div>";
    });
    html += '<div class="ur-foot">' + pages.length + " rows \u00b7 0 B processed</div>";
    panel.innerHTML = html;
    wrap.appendChild(panel);

    var rows = Array.prototype.slice.call(panel.querySelectorAll(".ur-row"));
    var vals = rows.map(function (r) { return r.querySelector(".ur-pv"); });
    var n = vals.length;
    var hideTimer = 0, glowTimer = 0;

    // translate() from where a page sits in its row to the word pages in the query
    function offset(v) {
      var cur = getComputedStyle(v).transform;
      v.style.transition = "none";
      v.style.transform = "none";
      var t = v.getBoundingClientRect();
      var s = src.getBoundingClientRect();
      v.style.transform = cur === "none" ? "" : cur;
      return "translate(" + (s.left - t.left).toFixed(1) + "px," + (s.top - t.top).toFixed(1) + "px)";
    }

    function current() {
      var known = pages.some(function (p) { return p[0] === currentPage; });
      return known ? currentPage : basePage;
    }

    function open() {
      clearTimeout(hideTimer);
      if (wrap.classList.contains("is-unnested")) return;
      var fresh = !wrap.classList.contains("is-open");
      var cur = current();
      rows.forEach(function (r, i) { r.classList.toggle("is-current", pages[i][0] === cur); });
      wrap.classList.add("is-open");
      openY = window.scrollY || window.pageYOffset || 0;
      var starts = vals.map(function (v) { return fresh ? offset(v) : null; });
      starts.forEach(function (s, i) {
        if (!s) return;
        vals[i].style.transform = s;
        vals[i].style.opacity = "0";
      });
      void panel.offsetWidth;
      wrap.classList.add("is-unnested");
      if (!reduceMotion) {
        clearTimeout(glowTimer);
        wrap.classList.add("is-running");
        glowTimer = setTimeout(function () { wrap.classList.remove("is-running"); }, 800);
      }
      vals.forEach(function (v, i) {
        var d = i * 70 + "ms";
        v.style.transition = reduceMotion
          ? "none"
          : "transform 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) " + d + ", opacity 0.2s ease " + d;
        v.style.transform = "";
        v.style.opacity = "";
      });
    }

    function close() {
      if (!wrap.classList.contains("is-unnested")) return;
      clearTimeout(glowTimer);
      wrap.classList.remove("is-unnested", "is-running");
      var ends = vals.map(offset);
      void panel.offsetWidth;
      vals.forEach(function (v, i) {
        v.style.transition = reduceMotion
          ? "none"
          : "transform 0.36s cubic-bezier(0.4, 0, 0.2, 1) " + (n - 1 - i) * 45 + "ms, opacity 0.2s ease 0.16s";
        v.style.transform = ends[i];
        v.style.opacity = "0";
      });
      hideTimer = setTimeout(function () {
        wrap.classList.remove("is-open");
        vals.forEach(function (v) {
          v.style.transition = "none";
          v.style.transform = "";
          v.style.opacity = "";
        });
      }, reduceMotion ? 200 : 360 + n * 45 + 40);
    }

    panel.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a")) close();
    });

    // hover with a mouse on a wide screen, a tap everywhere else
    function hoverMode() {
      return canHover.matches && wide.matches;
    }
    var tapMode = !hoverMode();
    wrap.classList.toggle("is-tap", tapMode);
    var openTimer = 0, closeTimer = 0, openY = 0, lastPointer = "";
    wrap.addEventListener("pointerenter", function (e) {
      if (tapMode || e.pointerType === "touch") return;
      clearTimeout(closeTimer);
      openTimer = setTimeout(open, 90);
    });
    wrap.addEventListener("pointerleave", function (e) {
      if (tapMode || e.pointerType === "touch") return;
      clearTimeout(openTimer);
      closeTimer = setTimeout(close, 180);
    });
    brand.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType; });
    brand.addEventListener("click", function (e) {
      // Enter on the link (detail 0) still goes home
      if (!e.detail || !(tapMode || lastPointer === "touch")) return;
      e.preventDefault();
      if (wrap.classList.contains("is-unnested")) close();
      else open();
    });
    // a tap anywhere else, Escape or scrolling on closes it
    document.addEventListener("pointerdown", function (e) {
      if (wrap.classList.contains("is-unnested") && !wrap.contains(e.target)) close();
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
    window.addEventListener("scroll", function () {
      var y = window.scrollY || window.pageYOffset || 0;
      if (tapMode && Math.abs(y - openY) > 80) close();
    }, { passive: true });
    // phones fire resize when the address bar slides: close only when the mode changes
    window.addEventListener("resize", function () {
      var t = !hoverMode();
      if (t === tapMode) return;
      tapMode = t;
      wrap.classList.toggle("is-tap", tapMode);
      close();
    });
  })();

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
