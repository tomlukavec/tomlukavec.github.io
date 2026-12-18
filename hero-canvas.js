// Site interactions: mailto assembly, sticky header, reading progress,
// scroll reveal, contact jump and the animated particle field in the background.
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

  // 2. Sticky header state + reading progress on articles
  var nav = document.querySelector(".site-nav");
  var progress = document.querySelector(".read-progress");
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle("is-scrolled", y > 16);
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

  // 5. Particle field: two slowly turning, twisted bands of data points,
  //    nebula glow, bright stars, shooting stars and a cheap bloom pass.
  var field = document.querySelector(".field");
  var canvas = field && field.querySelector("canvas");
  var ctx = canvas && canvas.getContext("2d");
  if (!ctx) return;

  var W = 0, H = 0, DPR = 1;
  var time = 0, last = 0;
  var pointer = { x: -9999, y: -9999, nx: 0, ny: 0, tnx: 0, tny: 0, active: false };
  var TAU = Math.PI * 2;

  // cyan, green, blue, violet, pink: the palette of the whole site
  var PALETTE = [
    [62, 230, 255],
    [81, 218, 167],
    [82, 151, 252],
    [181, 138, 251],
    [255, 92, 176]
  ];
  var COLOR_BUCKETS = 40;
  var ALPHA_LEVELS = 6;
  var colorOf = [];
  for (var b = 0; b < COLOR_BUCKETS; b++) {
    var t = (b / COLOR_BUCKETS) * PALETTE.length;
    var i0 = Math.floor(t) % PALETTE.length;
    var i1 = (i0 + 1) % PALETTE.length;
    var f = t - Math.floor(t);
    f = f * f * (3 - 2 * f);
    var c0 = PALETTE[i0], c1 = PALETTE[i1];
    colorOf.push(
      "rgb(" +
        Math.round(c0[0] + (c1[0] - c0[0]) * f) + "," +
        Math.round(c0[1] + (c1[1] - c0[1]) * f) + "," +
        Math.round(c0[2] + (c1[2] - c0[2]) * f) + ")"
    );
  }
  // one rect list per (colour, alpha) pair, so a frame needs ~240 fills, not 10 000
  var batches = [];
  for (var k = 0; k < COLOR_BUCKETS * ALPHA_LEVELS; k++) batches.push([]);

  // band geometry, relative to the main radius R
  var BANDS = [
    { r: 1, w: 0.44, twist: 1.5, tx: 1.06, tz: -0.42, spin: 0.05, share: 0.72, alpha: 1, hue: 0 },
    { r: 1.6, w: 0.11, twist: 0.5, tx: 1.34, tz: 0.38, spin: -0.032, share: 0.28, alpha: 0.7, hue: 0.45 }
  ];

  var particles = [];
  var dust = [];
  var orbs = [];
  var meteors = [];
  var nextMeteor = 3;

  // Bloom: the frame is shrunk to a small canvas and drawn back blurred
  var bloomH = document.createElement("canvas");
  var bctxH = bloomH.getContext("2d");
  var bloomA = document.createElement("canvas");
  var bloomB = document.createElement("canvas");
  var bctxA = bloomA.getContext("2d");
  var bctxB = bloomB.getContext("2d");

  // Floating labels and the "agent" note only on pages that ask for them
  var withLabels = field.hasAttribute("data-labels");
  var labelLayer = field.querySelector(".field-labels");
  var note = field.querySelector(".agent-note");
  var noteText = note && note.querySelector(".agent-text");
  var NODE_NAMES = [
    ["GA4", "var(--role-da)"],
    ["sGTM", "var(--role-ae)"],
    ["BigQuery", "var(--glow)"],
    ["dbt", "var(--neon-magenta)"],
    ["Airflow", "var(--role-de)"],
    ["Mage.ai", "var(--role-da)"],
    ["Docker", "var(--glow)"],
    ["n8n", "var(--neon-magenta)"],
    ["Looker Studio", "var(--role-ae)"]
  ];
  var NODES = NODE_NAMES.map(function (n, i) {
    return { name: n[0], role: n[1], u: 0.35 + (i / NODE_NAMES.length) * TAU };
  });
  var NOTE_NODE = 3;
  if (withLabels && labelLayer) {
    NODES.forEach(function (n) {
      var el = document.createElement("span");
      el.className = "field-label";
      el.textContent = n.name;
      el.style.setProperty("--role", n.role);
      labelLayer.appendChild(el);
      n.el = el;
    });
  }

  function gauss() {
    return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  }

  function seed() {
    var area = W * H;
    var count = Math.round(Math.min(11000, Math.max(3200, area / 125)));
    particles = [];
    for (var i = 0; i < count; i++) {
      var band = Math.random() < BANDS[0].share ? 0 : 1;
      // most points hug the two edges of the band, the rest fill the sheet
      var edge = Math.random() < 0.58;
      var v = edge
        ? (Math.random() < 0.5 ? -1 : 1) * (1 - Math.pow(Math.random(), 2.2) * 0.4)
        : Math.random() * 2 - 1;
      var big = Math.random() < 0.035;
      particles.push({
        band: band,
        u: Math.random() * TAU,
        v: v,
        n: gauss(),
        n2: gauss(),
        sp: (0.0004 + Math.random() * 0.0012) * (Math.random() < 0.15 ? -1 : 1),
        size: big ? 2.1 + Math.random() * 1.6 : 0.8 + Math.random() * 1.25,
        a: 0.5 + Math.random() * 0.5,
        tw: Math.random() * TAU,
        ox: 0, oy: 0, vx: 0, vy: 0
      });
    }
    dust = [];
    var dustCount = Math.round(Math.min(420, Math.max(160, area / 4200)));
    for (var d = 0; d < dustCount; d++) {
      dust.push({
        x: Math.random(),
        y: Math.random(),
        depth: 0.2 + Math.random() * 0.8,
        size: 0.6 + Math.random() * 1.2,
        a: 0.18 + Math.random() * 0.55,
        tw: Math.random() * TAU,
        c: Math.random() < 0.8 ? -1 : Math.floor(Math.random() * PALETTE.length)
      });
    }
    orbs = [];
    for (var o = 0; o < 7; o++) {
      orbs.push({
        x: Math.random(),
        y: 0.16 + Math.random() * 0.8,
        r: 10 + Math.random() * 18,
        c: PALETTE[o % PALETTE.length],
        ph: Math.random() * TAU,
        depth: 0.4 + Math.random() * 0.6
      });
    }
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var newW = window.innerWidth;
    var newH = Math.max(window.innerHeight, field.clientHeight || 0);
    var reseed = !particles.length || Math.abs(newW * newH - W * H) > W * H * 0.35;
    W = newW;
    H = newH;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    bloomH.width = Math.max(1, Math.round(W / 2));
    bloomH.height = Math.max(1, Math.round(H / 2));
    bloomA.width = Math.max(1, Math.round(W / 4));
    bloomA.height = Math.max(1, Math.round(H / 4));
    bloomB.width = Math.max(1, Math.round(W / 8));
    bloomB.height = Math.max(1, Math.round(H / 8));
    if (reseed) seed();
    if (reduceMotion) draw(true);
  }

  var heroText = document.querySelector(".hero-inner");

  function draw(staticFrame) {
    var y = window.scrollY || window.pageYOffset;
    var vh = window.innerHeight || H;
    var scrollT = Math.min(1, Math.max(0, y / (vh * 0.9)));
    var dim = 1 - scrollT * 0.45;
    var labelReveal = 1 - Math.min(1, y / (vh * 0.45));

    pointer.nx += (pointer.tnx - pointer.nx) * 0.05;
    pointer.ny += (pointer.tny - pointer.ny) * 0.05;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    var wide = W > 900;
    var cx = W * (wide ? 0.6 : 0.55) + pointer.nx * 18;
    var cy = H * 0.52 + pointer.ny * 12;
    var R = wide ? Math.max(W * 0.31, H * 0.47) : Math.max(W * 0.66, H * 0.32);

    // Nebula clouds drifting slowly around the bands
    var clouds = [
      [0.08, -0.18, 0.95, PALETTE[2], 0.16],
      [-0.55, 0.32, 0.8, PALETTE[3], 0.12],
      [0.62, 0.42, 0.75, PALETTE[4], 0.11],
      [-0.2, -0.62, 0.7, PALETTE[0], 0.09]
    ];
    for (var ci = 0; ci < clouds.length; ci++) {
      var cl = clouds[ci];
      var drift = staticFrame ? 0 : Math.sin(time * 0.12 + ci * 1.7) * 0.06;
      var gx0 = cx + (cl[0] + drift) * R;
      var gy0 = cy + (cl[1] - drift) * R;
      var gr = cl[2] * R;
      var cg = ctx.createRadialGradient(gx0, gy0, 0, gx0, gy0, gr);
      cg.addColorStop(0, "rgba(" + cl[3][0] + "," + cl[3][1] + "," + cl[3][2] + "," + cl[4] + ")");
      cg.addColorStop(1, "rgba(18,18,17,0)");
      ctx.globalAlpha = dim;
      ctx.fillStyle = cg;
      ctx.fillRect(gx0 - gr, gy0 - gr, gr * 2, gr * 2);
    }

    // Background dust
    for (var d = 0; d < dust.length; d++) {
      var s = dust[d];
      var tw = staticFrame ? 1 : 0.5 + 0.5 * Math.sin(time * 1.6 + s.tw);
      ctx.globalAlpha = s.a * tw * dim;
      ctx.fillStyle = s.c < 0 ? "#f7f7f5" : colorOf[s.c * (COLOR_BUCKETS / PALETTE.length)];
      ctx.fillRect(s.x * W + pointer.nx * 14 * s.depth, s.y * H + pointer.ny * 14 * s.depth, s.size, s.size);
    }

    // Per-band rotation matrices
    var geo = BANDS.map(function (bd) {
      var spin = time * bd.spin;
      var tx = bd.tx + pointer.ny * 0.1;
      var tz = bd.tz + pointer.nx * 0.08;
      return {
        R: R * bd.r, BW: R * bd.w, twist: bd.twist,
        cs: Math.cos(spin), ss: Math.sin(spin),
        cxr: Math.cos(tx), sxr: Math.sin(tx),
        czr: Math.cos(tz), szr: Math.sin(tz),
        F: R * 3.4, alpha: bd.alpha, hue: bd.hue
      };
    });
    var breathe = Math.sin(time * 0.35) * 0.25;

    function project(g, u, v, n, n2, out) {
      var phi = g.twist * u + breathe;
      var off = v * g.BW;
      var rr = g.R + off * Math.cos(phi) + n * g.R * 0.022;
      var x = rr * Math.cos(u);
      var z = rr * Math.sin(u);
      var yy = off * Math.sin(phi) + n2 * g.R * 0.022;
      var x1 = x * g.cs - z * g.ss;
      var z1 = x * g.ss + z * g.cs;
      var y2 = yy * g.cxr - z1 * g.sxr;
      var z2 = yy * g.sxr + z1 * g.cxr;
      var x3 = x1 * g.czr - y2 * g.szr;
      var y3 = x1 * g.szr + y2 * g.czr;
      var kk = g.F / (g.F + z2);
      out.x = cx + x3 * kk;
      out.y = cy + y3 * kk;
      out.k = kk;
      out.z = z2 / g.R;
    }

    for (var bi = 0; bi < batches.length; bi++) batches[bi].length = 0;

    var pt = { x: 0, y: 0, k: 1, z: 0 };
    var REP = 140, REP2 = REP * REP;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var g = geo[p.band];
      if (!staticFrame) p.u += p.sp;
      if (p.u > TAU) p.u -= TAU;
      else if (p.u < 0) p.u += TAU;
      project(g, p.u, p.v, p.n, p.n2, pt);

      // Pointer repulsion with a spring back to the band
      if (!staticFrame) {
        if (pointer.active) {
          var mx = pt.x + p.ox - pointer.x;
          var my = pt.y + p.oy - pointer.y;
          var d2 = mx * mx + my * my;
          if (d2 < REP2 && d2 > 1) {
            var dist = Math.sqrt(d2);
            var force = (1 - dist / REP) * 2.2;
            p.vx += (mx / dist) * force - (my / dist) * force * 0.5;
            p.vy += (my / dist) * force + (mx / dist) * force * 0.5;
          }
        }
        if (p.ox !== 0 || p.oy !== 0 || p.vx !== 0 || p.vy !== 0) {
          p.vx = (p.vx - p.ox * 0.045) * 0.86;
          p.vy = (p.vy - p.oy * 0.045) * 0.86;
          p.ox += p.vx;
          p.oy += p.vy;
          if (Math.abs(p.ox) < 0.05 && Math.abs(p.vx) < 0.05) { p.ox = 0; p.vx = 0; }
          if (Math.abs(p.oy) < 0.05 && Math.abs(p.vy) < 0.05) { p.oy = 0; p.vy = 0; }
        }
      }

      var px = pt.x + p.ox;
      var py = pt.y + p.oy;
      if (px < -6 || px > W + 6 || py < -6 || py > H + 6) continue;

      var front = Math.min(1, Math.max(0, 0.62 - pt.z * 0.5));
      var twk = staticFrame ? 1 : 0.72 + 0.28 * Math.sin(time * 2.2 + p.tw);
      var a = p.a * (0.3 + 0.9 * front) * twk * g.alpha;
      var al = Math.min(ALPHA_LEVELS - 1, Math.floor(a * ALPHA_LEVELS));
      if (al < 0) continue;
      var hueT = p.u / TAU + g.hue;
      var cb = Math.floor((hueT - Math.floor(hueT)) * COLOR_BUCKETS) % COLOR_BUCKETS;
      var sz = p.size * pt.k * (0.85 + front * 0.3);
      batches[cb * ALPHA_LEVELS + al].push(px - sz / 2, py - sz / 2, sz);
    }

    for (var c = 0; c < COLOR_BUCKETS; c++) {
      for (var l = 0; l < ALPHA_LEVELS; l++) {
        var list = batches[c * ALPHA_LEVELS + l];
        if (!list.length) continue;
        ctx.globalAlpha = Math.min(1, ((l + 1) / ALPHA_LEVELS) * dim);
        ctx.fillStyle = colorOf[c];
        ctx.beginPath();
        for (var q = 0; q < list.length; q += 3) ctx.rect(list[q], list[q + 1], list[q + 2], list[q + 2]);
        ctx.fill();
      }
    }

    // Bright pulsing stars
    for (var oi = 0; oi < orbs.length; oi++) {
      var ob = orbs[oi];
      var pulse = staticFrame ? 1 : 0.75 + 0.25 * Math.sin(time * 0.9 + ob.ph);
      var ox = ob.x * W + pointer.nx * 30 * ob.depth;
      var oy = ob.y * H + pointer.ny * 30 * ob.depth;
      var orr = ob.r * pulse;
      var og = ctx.createRadialGradient(ox, oy, 0, ox, oy, orr);
      og.addColorStop(0, "rgba(247,247,245,0.85)");
      og.addColorStop(0.18, "rgba(" + ob.c[0] + "," + ob.c[1] + "," + ob.c[2] + ",0.45)");
      og.addColorStop(1, "rgba(18,18,17,0)");
      ctx.globalAlpha = dim * 0.9;
      ctx.fillStyle = og;
      ctx.fillRect(ox - orr, oy - orr, orr * 2, orr * 2);
    }

    // Shooting stars
    if (!staticFrame) {
      nextMeteor -= 0.016;
      if (nextMeteor <= 0) {
        var fromLeft = Math.random() < 0.6;
        meteors.push({
          x: fromLeft ? Math.random() * W * 0.6 : W * (0.4 + Math.random() * 0.6),
          y: -20,
          vx: (fromLeft ? 1 : -1) * (7 + Math.random() * 5),
          vy: 3.5 + Math.random() * 3,
          len: 90 + Math.random() * 110,
          c: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          life: 1
        });
        nextMeteor = 4 + Math.random() * 6;
      }
      for (var mi = meteors.length - 1; mi >= 0; mi--) {
        var m = meteors[mi];
        m.x += m.vx;
        m.y += m.vy;
        var norm = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
        var tx2 = m.x - (m.vx / norm) * m.len;
        var ty2 = m.y - (m.vy / norm) * m.len;
        var mg = ctx.createLinearGradient(m.x, m.y, tx2, ty2);
        mg.addColorStop(0, "rgba(247,247,245,0.95)");
        mg.addColorStop(0.25, "rgba(" + m.c[0] + "," + m.c[1] + "," + m.c[2] + ",0.55)");
        mg.addColorStop(1, "rgba(18,18,17,0)");
        ctx.globalAlpha = dim;
        ctx.strokeStyle = mg;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tx2, ty2);
        ctx.stroke();
        if (m.y > H + 200 || m.x < -300 || m.x > W + 300) meteors.splice(mi, 1);
      }
    }

    // Glowing nodes + their labels (main band only)
    if (withLabels) {
      var hr = heroText ? heroText.getBoundingClientRect() : null;
      for (var j = 0; j < NODES.length; j++) {
        var node = NODES[j];
        project(geo[0], node.u + (staticFrame ? 0 : time * 0.012), 0, 0, 0, pt);
        var vis = Math.min(1, Math.max(0, 0.75 - pt.z * 0.9));
        var gx = pt.x, gy = pt.y;
        var glowR = 18 * pt.k;
        var ng = ctx.createRadialGradient(gx, gy, 0, gx, gy, glowR);
        ng.addColorStop(0, "rgba(247,247,245,0.95)");
        ng.addColorStop(0.25, "rgba(82,151,252,0.5)");
        ng.addColorStop(1, "rgba(18,18,17,0)");
        ctx.globalAlpha = vis * dim;
        ctx.fillStyle = ng;
        ctx.fillRect(gx - glowR, gy - glowR, glowR * 2, glowR * 2);

        if (node.el) {
          var lx = gx + 16, ly = gy;
          var hidden = 0;
          if (!node.w) node.w = node.el.offsetWidth || 90;
          if (lx + node.w > W - 12 || ly < 80 || ly > H - 24) hidden = 1;
          if (hr) {
            var pad = 28;
            if (lx + node.w > hr.left + hr.width * 0.12 - pad && lx < hr.right - hr.width * 0.12 + pad &&
                ly > hr.top - pad && ly < hr.bottom + pad) hidden = 1;
          }
          var op = vis * labelReveal * (1 - hidden);
          node.el.style.opacity = op.toFixed(3);
          node.el.style.transform = "translate(" + lx.toFixed(1) + "px," + ly.toFixed(1) + "px) translateY(-50%)";
          node.screen = { x: lx, y: ly, op: op };
        }
      }
      if (note && NODES[NOTE_NODE].screen && W > 900) {
        var sn = NODES[NOTE_NODE].screen;
        note.style.opacity = (sn.op > 0.2 ? Math.min(1, sn.op * 1.2) : 0).toFixed(3);
        note.style.transform = "translate(" + (sn.x - 6).toFixed(1) + "px," + (sn.y + 22).toFixed(1) + "px)";
      } else if (note) {
        note.style.opacity = "0";
      }
    }

    // Bloom pass: shrink the frame twice and add it back blurred
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    bctxH.globalCompositeOperation = "copy";
    bctxH.imageSmoothingQuality = "high";
    bctxH.drawImage(canvas, 0, 0, bloomH.width, bloomH.height);
    bctxA.globalCompositeOperation = "copy";
    bctxA.imageSmoothingQuality = "high";
    bctxA.drawImage(bloomH, 0, 0, bloomA.width, bloomA.height);
    bctxB.globalCompositeOperation = "copy";
    bctxB.drawImage(bloomA, 0, 0, bloomB.width, bloomB.height);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(bloomA, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.7;
    ctx.drawImage(bloomB, 0, 0, canvas.width, canvas.height);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) {
      last = now;
      return;
    }
    var dt = last ? Math.min(50, now - last) / 16.67 : 1;
    last = now;
    time += 0.016 * dt;
    draw(false);
  }

  // Typed messages in the agent note
  var MESSAGES = [
    "dbt build --select marts",
    "validating GA4 events",
    "docker compose up -d",
    "n8n: workflow triggered",
    "stitching sessions to users",
    "sGTM: 0 dropped hits"
  ];
  function typeLoop() {
    if (!noteText) return;
    if (reduceMotion) {
      noteText.textContent = MESSAGES[0];
      return;
    }
    var mi = 0, ci = 0, deleting = false;
    function step() {
      var msg = MESSAGES[mi];
      if (!deleting) {
        ci++;
        noteText.textContent = msg.slice(0, ci);
        if (ci >= msg.length) {
          deleting = true;
          return setTimeout(step, 2200);
        }
        return setTimeout(step, 55 + Math.random() * 45);
      }
      ci--;
      noteText.textContent = msg.slice(0, ci);
      if (ci <= 0) {
        deleting = false;
        mi = (mi + 1) % MESSAGES.length;
        return setTimeout(step, 450);
      }
      setTimeout(step, 22);
    }
    setTimeout(step, 1400);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.tnx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointer.tny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    pointer.active = true;
  });
  document.addEventListener("pointerleave", function () {
    pointer.active = false;
    pointer.tnx = 0;
    pointer.tny = 0;
  });

  resize();
  requestAnimationFrame(function () {
    field.classList.add("is-ready");
  });
  if (reduceMotion) {
    draw(true);
    window.addEventListener("scroll", function () { draw(true); }, { passive: true });
  } else {
    requestAnimationFrame(frame);
  }
  typeLoop();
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
    banner = document.createElement("aside");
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
