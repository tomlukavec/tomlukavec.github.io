// Background field: a live streamgraph of traffic by channel, the kind of
// chart an analytics engineer builds every week. History flows in from the
// left, a dashed "now" line marks the present and a dotted forecast fades out
// to the right. The cursor (or a finger) reads the chart like a tooltip.
// One full-screen fragment shader (WebGL2); without WebGL the CSS gradient of
// .field stays as a static background.
(function () {
  "use strict";

  var field = document.querySelector(".field");
  if (!field) return;

  function mm(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  var reduceMotion = mm("(prefers-reduced-motion: reduce)");
  var mobile = mm("(max-width: 760px)") || mm("(pointer: coarse)");

  function hex(h) {
    return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255];
  }
  // background, neutral grid, then the logo ramp cyan -> blue -> violet -> magenta
  var P = {
    bg: hex("#0a0a0c"),
    raw: hex("#8a90a0"),
    c1: hex("#3ee6ff"),
    c2: hex("#62b8f2"),
    c3: hex("#b27be0"),
    c4: hex("#ff3fa4")
  };
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function ramp(t) {
    t = Math.max(0, Math.min(1, t));
    if (t < 1 / 3) return mix3(P.c1, P.c2, t * 3);
    if (t < 2 / 3) return mix3(P.c2, P.c3, t * 3 - 1);
    return mix3(P.c3, P.c4, t * 3 - 2);
  }
  function css(c, a) {
    return "rgba(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + "," + a + ")";
  }

  var VS =
    "#version 300 es\n" +
    "out vec2 vUv;\n" +
    "void main(){\n" +
    "  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n" +
    "  vUv = p;\n" +
    "  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n" +
    "}\n";

  var FS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform vec2 uRes;\n" +          // css px
    "uniform float uScale;\n" +       // device px per css px
    "uniform float uTime;\n" +
    "uniform vec2 uMouse;\n" +        // css px
    "uniform float uMouseStr;\n" +
    "uniform float uMobile;\n" +
    "uniform vec3 uBg;\n" +
    "uniform vec3 uRaw;\n" +
    "uniform vec3 uC1;\n" +
    "uniform vec3 uC2;\n" +
    "uniform vec3 uC3;\n" +
    "uniform vec3 uC4;\n" +
    "uniform vec3 uMask;\n" +         // centre x, y (share of the screen), strength
    "uniform vec2 uMaskR;\n" +        // radius x, y
    "in vec2 vUv;\n" +
    "out vec4 o;\n" +
    "vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));" +
    " return -1.0 + 2.0 * fract(sin(p) * 43758.5453123); }\n" +
    "float gnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);\n" +
    "  return mix(mix(dot(hash2(i), f), dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),\n" +
    "             mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash2(i + vec2(1.0)), f - vec2(1.0)), u.x), u.y); }\n" +
    "vec3 ramp(float t){ t = clamp(t, 0.0, 1.0);\n" +
    "  return t < 0.3333 ? mix(uC1, uC2, t * 3.0) : t < 0.6667 ? mix(uC2, uC3, t * 3.0 - 1.0) : mix(uC3, uC4, t * 3.0 - 2.0); }\n" +
    // the thickness of one channel at a point in time
    "float layerW(float fi, float u, float t){\n" +
    "  float n = clamp(0.5 + 0.8 * gnoise(vec2(u * 1.6 + fi * 3.1, fi * 7.3 + t * 0.02)), 0.0, 1.0);\n" +
    "  float n2 = clamp(0.5 + 0.8 * gnoise(vec2(u * 4.4 - fi * 1.7, fi * 2.1 - t * 0.035)), 0.0, 1.0);\n" +
    "  return 0.22 + 1.5 * n * n + 0.35 * n2;\n" +
    "}\n" +
    "void main(){\n" +
    "  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;\n" +
    "  float t = uTime;\n" +
    "  float x = px.x / uRes.x;\n" +
    "  float y = px.y / uRes.y;\n" +
    "  float mob = uMobile;\n" +
    "  float nowX = mob > 0.5 ? 1.05 : 0.84;\n" +
    "  float aspect = uRes.x / uRes.y;\n" +
    "  float u = (x - nowX) * aspect * 0.6 + t * 0.022;\n" +
    "  float H = mob > 0.5 ? 0.085 : 0.105;\n" +
    "  float yc = (mob > 0.5 ? 0.68 : 0.57) + 0.03 * sin(u * 2.1 + 0.7);\n" +
    "  float w[5];\n" +
    "  float total = 0.0;\n" +
    "  for (int i = 0; i < 5; i++){ w[i] = layerW(float(i), u, t) * H; total += w[i]; }\n" +
    "  float b = yc - total * 0.5;\n" +
    "  float future = smoothstep(nowX - 0.001, nowX + 0.001, x);\n" +
    "  float fw = max(fwidth(y), 1e-6);\n" +                 // y units per device px
    "  float dashX = step(0.45, fract(px.x / 7.0));\n" +
    "  float nearMouse = uMouseStr * (1.0 - step(5.0, abs(px.x - uMouse.x)));\n" +
    "  float nearNow = 1.0 - step(5.0, abs(px.x - nowX * uRes.x));\n" +
    "  vec3 c = vec3(0.0);\n" +
    "  for (int i = 0; i <= 5; i++){\n" +
    "    float fi = float(min(i, 4));\n" +
    "    vec3 lc = ramp(fi / 4.0);\n" +
    "    float d = abs(y - b) / fw;\n" +
    "    float line = 1.0 - smoothstep(0.75 * uScale - 0.55, 0.75 * uScale + 0.55, d);\n" +
    "    c += lc * line * mix(0.7, 0.34 * dashX, future);\n" +
    "    c += lc * exp(-d / (9.0 * uScale)) * 0.07 * (1.0 - future);\n" +
    // tooltip and "now" markers sit on the layer boundaries
    "    float dy = (y - b) * uRes.y;\n" +
    "    float dxm = px.x - uMouse.x;\n" +
    "    float dxn = px.x - nowX * uRes.x;\n" +
    "    float dm = sqrt(dxm * dxm + dy * dy);\n" +
    "    float dn = sqrt(dxn * dxn + dy * dy);\n" +
    "    c += mix(lc, vec3(1.0), 0.35) * nearMouse * (1.0 - smoothstep(2.4, 3.4, dm)) * 0.9;\n" +
    "    c += lc * nearNow * (1.0 - smoothstep(2.0, 3.0, dn)) * (0.65 + 0.35 * sin(t * 3.0 + fi));\n" +
    "    if (i < 5){\n" +
    "      float inside = step(b, y) * step(y, b + w[i]);\n" +
    "      float rel = clamp((y - b) / max(w[i], 1e-5), 0.0, 1.0);\n" +
    "      c += lc * inside * (0.06 + 0.11 * pow(1.0 - rel, 1.5)) * (1.0 - 0.75 * future);\n" +
    "      b += w[i];\n" +
    "    }\n" +
    "  }\n" +
    // history fades in from the left, the forecast fades out to the right
    "  c *= smoothstep(0.0, 0.2, x) * (1.0 - 0.7 * smoothstep(nowX, 1.0, x));\n" +
    // dashed "now" line and the cursor's vertical guide
    "  float dashY = step(0.5, fract(px.y / 6.0));\n" +
    "  float nl = 1.0 - smoothstep(0.5, 1.5, abs(px.x - nowX * uRes.x) * uScale);\n" +
    "  c += mix(uC1, vec3(1.0), 0.4) * nl * dashY * 0.28;\n" +
    "  float ml = 1.0 - smoothstep(0.5, 1.5, abs(px.x - uMouse.x) * uScale);\n" +
    "  c += vec3(1.0) * ml * uMouseStr * 0.16;\n" +
    // faint chart gridlines
    "  float gy = abs(fract(y * 8.0 + 0.5) - 0.5) / (8.0 * fw);\n" +
    "  c += uRaw * (1.0 - smoothstep(0.4, 1.2, gy)) * 0.045 * dashX;\n" +
    // keep the hero text readable, soft tone mapping and a little film grain
    "  vec2 q = (vec2(vUv.x, 1.0 - vUv.y) - uMask.xy) / uMaskR;\n" +
    "  c *= 1.0 - uMask.z * exp(-dot(q, q));\n" +
    "  c = 1.0 - exp(-c * 1.5);\n" +
    "  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);\n" +
    "  o = vec4(uBg + c + (g - 0.5) * 0.016, 1.0);\n" +
    "}\n";

  var canvas = field.querySelector("canvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "field-canvas";
    field.insertBefore(canvas, field.firstChild);
  }
  var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "low-power" });
  if (!gl) return;

  var prog, u = {};
  try {
    var compile = function (type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    ["uRes", "uScale", "uTime", "uMouse", "uMouseStr", "uMobile", "uBg", "uRaw", "uC1", "uC2", "uC3", "uC4", "uMask", "uMaskR"].forEach(function (n) {
      u[n] = gl.getUniformLocation(prog, n);
    });
  } catch (err) {
    if (window.console) console.warn("hero-bg:", err);
    return;
  }
  // legend under the home hero (desktop only, hidden by CSS on phones),
  // only once the chart it describes is running
  var cap = document.querySelector(".flow-captions");
  if (cap) {
    var CHANNELS = ["organic", "paid", "social", "direct", "referral"];
    var grp = document.createElement("span");
    grp.className = "flow-legend";
    CHANNELS.forEach(function (name, i) {
      var it = document.createElement("i");
      it.textContent = name;
      it.style.color = css(ramp(i / (CHANNELS.length - 1)), 1);
      grp.appendChild(it);
    });
    var now = document.createElement("span");
    now.className = "flow-now";
    now.textContent = "now";
    now.style.color = css(ramp(0.86), 1);
    cap.innerHTML = "";
    cap.appendChild(grp);
    cap.appendChild(now);
  }

  var vao = gl.createVertexArray();
  gl.useProgram(prog);
  gl.uniform3fv(u.uBg, P.bg);
  gl.uniform3fv(u.uRaw, P.raw);
  gl.uniform3fv(u.uC1, P.c1);
  gl.uniform3fv(u.uC2, P.c2);
  gl.uniform3fv(u.uC3, P.c3);
  gl.uniform3fv(u.uC4, P.c4);
  gl.uniform1f(u.uMobile, mobile ? 1 : 0);

  // The chart dims softly behind the hero text so it stays readable: centre
  // (share of the screen, in page coordinates, so it scrolls away with the
  // text), strength and radii. The home hero is tuned by hand; on subpages the
  // dimmed patch is measured around the heading.
  var home = document.body.classList.contains("page-home");
  var mask = home
    ? (mobile ? [0.5, 0.47, 0.32, 0.5, 0.36] : [0.5, 0.45, 0.62, 0.22, 0.33])
    : [0.5, 0.2, 0, 0.3, 0.15];
  function measureMask() {
    if (home) return;
    var hero = document.querySelector(".hero .hero-inner");
    if (!hero || !env.W) return;
    var r = document.createRange(), sy = window.scrollY || window.pageYOffset || 0;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    hero.querySelectorAll("h1, p, a").forEach(function (el) {
      r.selectNodeContents(el);
      var b = r.getBoundingClientRect();
      if (!b.width || !b.height) return;
      x0 = Math.min(x0, b.left); x1 = Math.max(x1, b.right);
      y0 = Math.min(y0, b.top + sy); y1 = Math.max(y1, b.bottom + sy);
    });
    if (x1 < x0) return;
    mask = [
      (x0 + x1) / 2 / env.W, (y0 + y1) / 2 / env.H, mobile ? 0.42 : 0.55,
      Math.max(0.12, (x1 - x0) / 2 / env.W * 1.3), Math.max(0.08, (y1 - y0) / 2 / env.H * 1.3)
    ];
  }

  var env = { W: 0, H: 0, BW: 0, BH: 0, scale: 1, time: 4, mx: -1e5, my: -1e5, mstr: 0 };

  // ------------------------------------------------------------------ input
  var ptr = { x: -1e5, y: -1e5, active: false, kind: "", last: -1e9 };
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.active = true;
    ptr.kind = "mouse";
    ptr.last = env.time;
    if (env.mx < -1e4) { env.mx = ptr.x; env.my = ptr.y; }
  }, { passive: true });
  document.documentElement.addEventListener("mouseleave", function () { ptr.active = false; });
  window.addEventListener("blur", function () { ptr.active = false; });
  // a finger acts like the cursor while it touches the screen, even mid-scroll
  function touch(e) {
    var t = e.touches && e.touches[0];
    if (!t) return;
    ptr.x = t.clientX;
    ptr.y = t.clientY;
    ptr.active = true;
    ptr.kind = "touch";
    ptr.last = env.time;
    if (e.type === "touchstart" || env.mx < -1e4) { env.mx = ptr.x; env.my = ptr.y; }
  }
  window.addEventListener("touchstart", touch, { passive: true });
  window.addEventListener("touchmove", touch, { passive: true });
  window.addEventListener("touchend", function () { ptr.active = false; }, { passive: true });

  function updatePointer(dt) {
    var tx = ptr.x, ty = ptr.y, on = ptr.active ? 1 : 0;
    var idle = env.time - ptr.last;
    if (ptr.kind === "touch" && !ptr.active && idle < 1.4) on = 1; // linger after lifting the finger
    // on phones nobody hovers: after a few idle seconds the tooltip wanders on its own
    if (mobile && !ptr.active && idle > 4) {
      var a = env.time * 0.11;
      tx = env.W * (0.5 + 0.36 * Math.sin(a * 1.3 + 1.0));
      ty = env.H * (0.5 + 0.36 * Math.sin(a * 0.9));
      on = 0.55 * Math.min(1, (idle - 4) / 2);
      if (env.mx < -1e4) { env.mx = tx; env.my = ty; }
    }
    var k = 1 - Math.pow(0.001, dt);
    if (tx > -1e4) {
      env.mx += (tx - env.mx) * Math.min(1, k * 1.8);
      env.my += (ty - env.my) * Math.min(1, k * 1.8);
    }
    env.mstr += (on - env.mstr) * Math.min(1, k * 0.9);
  }

  // ------------------------------------------------------------------ frame
  function resize(force) {
    var w = window.innerWidth;
    var h = Math.max(window.innerHeight, field.clientHeight || 0);
    if (!force && w === env.W && Math.abs(h - env.H) < 120) return; // ignore the address bar sliding away
    env.W = w;
    env.H = h;
    // the chart is soft and slow: 1.5x is sharp enough on retina and saves pixels
    env.scale = Math.min(window.devicePixelRatio || 1, 1.5);
    env.BW = Math.max(1, Math.round(w * env.scale));
    env.BH = Math.max(1, Math.round(h * env.scale));
    canvas.width = env.BW;
    canvas.height = env.BH;
  }

  function draw() {
    gl.viewport(0, 0, env.BW, env.BH);
    gl.useProgram(prog);
    gl.uniform2f(u.uRes, env.W, env.H);
    gl.uniform1f(u.uScale, env.scale);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform2f(u.uMouse, env.mx, env.my);
    gl.uniform1f(u.uMouseStr, env.mstr);
    var sy = (window.scrollY || window.pageYOffset || 0) / env.H;
    gl.uniform3f(u.uMask, mask[0], mask[1] - sy, mask[2]);
    gl.uniform2f(u.uMaskR, mask[3], mask[4]);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(dt) {
    env.time += dt;
    updatePointer(dt);
    draw();
  }

  // 60 fps in the hero (30 on phones); once the hero is scrolled away the
  // chart only peeks out between the cards, so 20 fps is plenty
  var last = 0;
  var heroGap = mobile ? 30 : 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    var away = (window.scrollY || window.pageYOffset || 0) > window.innerHeight * 0.9;
    var gap = away ? 47 : heroGap;
    if (last && now - last < gap) return;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    tick(dt);
  }

  resize(true);
  measureMask();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureMask(); if (reduceMotion) draw(); });
  window.addEventListener("resize", function () {
    resize(false);
    measureMask();
    if (reduceMotion) draw();
  });
  if (reduceMotion) window.addEventListener("scroll", draw, { passive: true });
  tick(1 / 60);
  requestAnimationFrame(function () { field.classList.add("is-ready"); });
  if (!reduceMotion) requestAnimationFrame(frame);
})();
