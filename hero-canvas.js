// Vivid Interactive 3D Galactic & Nebula Field + Scroll Choreography
(function () {
  // 1. Client-side mailto assembly
  document.querySelectorAll("a.js-mail").forEach(function (a) {
    var u = a.getAttribute("data-u");
    var d = a.getAttribute("data-d");
    if (u && d) a.href = "mailto:" + u + "@" + d;
  });

  // 2. Sticky header scroll state
  var nav = document.querySelector(".site-nav");
  function updateNav() {
    if (!nav) return;
    if (window.scrollY > 24) nav.classList.add("is-scrolled");
    else nav.classList.remove("is-scrolled");
  }
  window.addEventListener("scroll", updateNav, { passive: true });
  updateNav();

  // 3. Scroll-reveal choreography
  var revealEls = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window && revealEls.length) {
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
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-visible"); });
  }

  // 4. Vivid 3D Galactic Starfield, Nebulae, Comets & Cursor Vortex
  var canvas = document.getElementById("hero-canvas");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var width = 0, height = 0, dpr = 1, time = 0;
  var pointer = { x: -9999, y: -9999, nx: 0, ny: 0, tnx: 0, tny: 0, speed: 0, active: false };

  var PALETTE = [
    { r: 82, g: 151, b: 252 },   // electric glow blue
    { r: 81, g: 218, b: 167 },   // emerald cyan
    { r: 181, g: 138, b: 251 },  // cosmic violet
    { r: 81, g: 206, b: 250 },   // bright cyan
    { r: 251, g: 120, b: 176 },  // nebula magenta
    { r: 247, g: 247, b: 245 }   // starlight white
  ];

  var galaxies = [];
  var spiralStars = [];
  var deepStars = [];
  var comets = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initCosmos();
  }

  function initCosmos() {
    var baseR = Math.max(width, height);

    // 3 tilted 3D spiral galaxies with distinct cores & rotations
    galaxies = [
      {
        cx: width * 0.22,
        cy: height * 0.34,
        radius: baseR * 0.36,
        tiltY: 0.56,
        rot: -0.32,
        coreCol: PALETTE[0],
        armCol: PALETTE[3],
        depth: 44
      },
      {
        cx: width * 0.78,
        cy: height * 0.62,
        radius: baseR * 0.42,
        tiltY: 0.64,
        rot: 0.28,
        coreCol: PALETTE[2],
        armCol: PALETTE[4],
        depth: 58
      },
      {
        cx: width * 0.54,
        cy: height * 0.2,
        radius: baseR * 0.27,
        tiltY: 0.48,
        rot: 0.55,
        coreCol: PALETTE[1],
        armCol: PALETTE[0],
        depth: 32
      }
    ];

    // Deep background starfield
    deepStars = [];
    var deepCount = Math.min(260, Math.max(140, Math.floor((width * height) / 6500)));
    for (var d = 0; d < deepCount; d++) {
      deepStars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth: 0.1 + Math.random() * 0.4,
        size: 0.5 + Math.random() * 1.4,
        alpha: 0.2 + Math.random() * 0.65,
        twinkle: Math.random() * Math.PI * 2,
        col: PALETTE[Math.random() > 0.35 ? 5 : d % PALETTE.length]
      });
    }

    // Dense spiral arm stars & glowing nebula knots
    spiralStars = [];
    var sCount = Math.min(680, Math.max(360, Math.floor((width * height) / 2200)));
    for (var i = 0; i < sCount; i++) {
      var gIdx = i % galaxies.length;
      var g = galaxies[gIdx];
      var arms = 3;
      var arm = i % arms;
      var distNorm = Math.pow(Math.random(), 0.85);
      var dist = distNorm * g.radius;
      var spread = (Math.random() - 0.5) * (0.35 + distNorm * 0.85);
      var angle = arm * ((Math.PI * 2) / arms) + distNorm * 4.6 + spread;
      var depth = 0.35 + Math.random() * 1.05;
      var isKnot = Math.random() < 0.08;
      var col = distNorm < 0.22 ? PALETTE[5] : Math.random() > 0.45 ? g.coreCol : g.armCol;

      spiralStars.push({
        gIdx: gIdx,
        dist: dist,
        angle: angle,
        angSpeed: (0.0007 + (1 - distNorm) * 0.0022) * (gIdx === 1 ? -1 : 1),
        depth: depth,
        size: isKnot ? 2.8 + Math.random() * 2.4 : 0.7 + Math.random() * 1.9,
        alpha: isKnot ? 0.45 + Math.random() * 0.35 : 0.3 + Math.random() * 0.65,
        isKnot: isKnot,
        twinkle: Math.random() * Math.PI * 2,
        col: col,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0
      });
    }

    // Occasional shooting stars / comets
    comets = [];
    for (var c = 0; c < 3; c++) {
      comets.push(spawnComet(true));
    }
  }

  function spawnComet(initial) {
    var fromLeft = Math.random() > 0.35;
    return {
      x: initial ? Math.random() * width : fromLeft ? -60 : width + 60,
      y: Math.random() * height * 0.7,
      vx: (fromLeft ? 1 : -1) * (4.5 + Math.random() * 4.5),
      vy: 1.2 + Math.random() * 2.4,
      len: 70 + Math.random() * 90,
      col: PALETTE[Math.floor(Math.random() * 4)],
      delay: initial ? Math.random() * 200 : 120 + Math.random() * 260
    };
  }

  function tick() {
    time += 0.016;
    pointer.nx += (pointer.tnx - pointer.nx) * 0.075;
    pointer.ny += (pointer.tny - pointer.ny) * 0.075;
    pointer.speed *= 0.92;

    var hero = document.querySelector(".hero");
    var heroH = hero ? hero.offsetHeight : height;
    var scrollRatio = Math.min(1, Math.max(0, window.scrollY / (heroH * 0.95)));
    canvas.style.opacity = String(Math.max(0, 1 - scrollRatio * 1.15));

    if (scrollRatio >= 0.98) {
      requestAnimationFrame(tick);
      return;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    // 1. Deep twinkling background starfield
    for (var d = 0; d < deepStars.length; d++) {
      var ds = deepStars[d];
      var dx = ds.x + pointer.nx * 18 * ds.depth;
      var dy = ds.y + pointer.ny * 18 * ds.depth;
      var tw = 0.55 + 0.45 * Math.sin(time * 2.1 + ds.twinkle);
      ctx.beginPath();
      ctx.arc(dx, dy, ds.size, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(" + ds.col.r + "," + ds.col.g + "," + ds.col.b + "," + (ds.alpha * tw) + ")";
      ctx.fill();
    }

    // 2. Breathing Galactic Cores & Nebula Halos
    for (var g = 0; g < galaxies.length; g++) {
      var gal = galaxies[g];
      var breathe = 1 + 0.05 * Math.sin(time * 1.1 + g * 2);
      var gx = gal.cx + pointer.nx * gal.depth;
      var gy = gal.cy + pointer.ny * gal.depth;
      var rad = gal.radius * breathe;

      // Outer nebula
      var outer = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
      outer.addColorStop(0, "rgba(247, 247, 245, 0.22)");
      outer.addColorStop(0.14, "rgba(" + gal.coreCol.r + "," + gal.coreCol.g + "," + gal.coreCol.b + ",0.22)");
      outer.addColorStop(0.42, "rgba(" + gal.armCol.r + "," + gal.armCol.g + "," + gal.armCol.b + ",0.09)");
      outer.addColorStop(1, "rgba(18,18,17,0)");
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(gx, gy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Cursor gravity vortex halo
    if (pointer.active) {
      var vortexR = 200 + Math.min(80, pointer.speed * 2);
      var cGrad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, vortexR);
      cGrad.addColorStop(0, "rgba(82, 151, 252, 0.2)");
      cGrad.addColorStop(0.4, "rgba(181, 138, 251, 0.08)");
      cGrad.addColorStop(1, "rgba(18, 18, 17, 0)");
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, vortexR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Tilted 3D Spiral Arm Stars + Cursor Filaments
    var nearPointer = [];
    for (var i = 0; i < spiralStars.length; i++) {
      var s = spiralStars[i];
      var gal = galaxies[s.gIdx];
      s.angle += s.angSpeed;

      // Local 2D spiral -> tilted ellipse -> rotated in screen space
      var lx = Math.cos(s.angle) * s.dist;
      var ly = Math.sin(s.angle) * s.dist * gal.tiltY;
      var cosR = Math.cos(gal.rot);
      var sinR = Math.sin(gal.rot);
      var rx = lx * cosR - ly * sinR;
      var ry = lx * sinR + ly * cosR;

      var baseX = gal.cx + rx + pointer.nx * gal.depth * s.depth;
      var baseY = gal.cy + ry + pointer.ny * gal.depth * s.depth;

      var sx = baseX + s.ox;
      var sy = baseY + s.oy;

      var boost = 0;
      if (pointer.active) {
        var mdx = sx - pointer.x;
        var mdy = sy - pointer.y;
        var distSq = mdx * mdx + mdy * mdy;
        var maxR = 220;
        if (distSq < maxR * maxR && distSq > 1) {
          var dist = Math.sqrt(distSq);
          var falloff = 1 - dist / maxR;
          var force = falloff * (1.8 + Math.min(1.6, pointer.speed * 0.08)) * s.depth;
          // Swirl + outward ripple
          s.vx += (mdx / dist) * force * 0.85 - (mdy / dist) * force * 0.95;
          s.vy += (mdy / dist) * force * 0.85 + (mdx / dist) * force * 0.95;
          boost = falloff * 0.7;
          if (dist < 145 && nearPointer.length < 36 && !s.isKnot) {
            nearPointer.push({ x: sx, y: sy, col: s.col, falloff: falloff });
          }
        }
      }

      // Spring back to galactic orbit
      s.vx += -s.ox * 0.036;
      s.vy += -s.oy * 0.036;
      s.vx *= 0.87;
      s.vy *= 0.87;
      s.ox += s.vx;
      s.oy += s.vy;

      var drawX = baseX + s.ox;
      var drawY = baseY + s.oy;
      var twinkle = 0.65 + 0.35 * Math.sin(time * 2.6 + s.twinkle);
      var alpha = Math.min(1, s.alpha * twinkle + boost);

      // Luminous motion trail
      var vel = Math.abs(s.vx) + Math.abs(s.vy);
      if (vel > 0.3) {
        ctx.beginPath();
        ctx.moveTo(drawX, drawY);
        ctx.lineTo(drawX - s.vx * 3.8, drawY - s.vy * 3.8);
        ctx.strokeStyle = "rgba(" + s.col.r + "," + s.col.g + "," + s.col.b + "," + (alpha * 0.65) + ")";
        ctx.lineWidth = s.size * 0.8;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(drawX, drawY, s.size + boost * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(" + s.col.r + "," + s.col.g + "," + s.col.b + "," + (s.isKnot ? alpha * 0.25 : alpha) + ")";
      ctx.fill();
    }

    // 5. Constellation filaments around cursor
    for (var a = 0; a < nearPointer.length; a++) {
      for (var b = a + 1; b < nearPointer.length; b++) {
        var pa = nearPointer[a], pb = nearPointer[b];
        var fdx = pa.x - pb.x, fdy = pa.y - pb.y;
        if (fdx * fdx + fdy * fdy < 68 * 68) {
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.strokeStyle = "rgba(" + pa.col.r + "," + pa.col.g + "," + pa.col.b + "," + (0.22 * pa.falloff) + ")";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    // 6. Shooting stars / cosmic comets
    for (var c = 0; c < comets.length; c++) {
      var cm = comets[c];
      if (cm.delay > 0) {
        cm.delay -= 1;
        continue;
      }
      cm.x += cm.vx;
      cm.y += cm.vy;
      var norm = Math.sqrt(cm.vx * cm.vx + cm.vy * cm.vy) || 1;
      var tx = cm.x - (cm.vx / norm) * cm.len;
      var ty = cm.y - (cm.vy / norm) * cm.len;

      var cGrad2 = ctx.createLinearGradient(cm.x, cm.y, tx, ty);
      cGrad2.addColorStop(0, "rgba(247, 247, 245, 0.85)");
      cGrad2.addColorStop(0.3, "rgba(" + cm.col.r + "," + cm.col.g + "," + cm.col.b + ",0.45)");
      cGrad2.addColorStop(1, "rgba(18, 18, 17, 0)");

      ctx.beginPath();
      ctx.moveTo(cm.x, cm.y);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = cGrad2;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (cm.x < -150 || cm.x > width + 150 || cm.y > height + 150) {
        comets[c] = spawnComet(false);
      }
    }

    ctx.globalCompositeOperation = "source-over";
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("mousemove", function (e) {
    if (pointer.active) {
      var dx = e.clientX - pointer.x;
      var dy = e.clientY - pointer.y;
      pointer.speed = Math.min(60, Math.sqrt(dx * dx + dy * dy));
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.tnx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointer.tny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    pointer.active = true;
  });
  window.addEventListener("mouseleave", function () {
    pointer.active = false;
    pointer.tnx = 0;
    pointer.tny = 0;
  });

  resize();
  tick();
})();

// Minimalist Vanilla Cookie Consent (Google Consent Mode v2 + GTM)
(function () {
  var KEY = "tl_cookie_consent";
  var banner = null;

  function updateConsent(granted) {
    try {
      localStorage.setItem(KEY, granted ? "granted" : "denied");
    } catch (e) {}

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
    if (banner) return;
    banner = document.createElement("aside");
    banner.className = "cookie-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Cookie consent");
    banner.innerHTML =
      "<p>This site uses analytics cookies (GA4) to measure traffic.</p>" +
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

  // Add "Cookies" settings link to footer so users can reopen anytime
  var footerLinks = document.querySelector(".footer-links");
  if (footerLinks) {
    var link = document.createElement("a");
    link.href = "#";
    link.textContent = "Cookies";
    link.addEventListener("click", function (e) {
      e.preventDefault();
      showBanner();
    });
    footerLinks.appendChild(link);
  }

  var saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (e) {}

  if (!saved) {
    showBanner();
  }
})();
