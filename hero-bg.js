// Background field: data flowing the way an analytics engineer moves it.
// On the left raw events blink in at random, each coloured by its event type.
// At the quality gate a few fail the tests (duplicates, broken rows), turn
// red and drop out; the rest line up in staging lanes, one type per lane. On
// the right neighbouring lanes are joined into a few marts, where GROUP BY
// turns many small rows into fewer, larger ones that trace slow trend lines.
// The cursor (or a finger) bends the flow like a lens.
// GPU particles with soft trails (WebGL2); without WebGL the CSS gradient of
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
  // background, neutral raw events, then the logo ramp cyan -> blue -> violet -> magenta
  var P = {
    bg: hex("#0a0a0c"),
    raw: hex("#8a90a0"),
    bad: hex("#ff6b4a"),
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

  // ---------------------------------------------------------------- shaders
  var FULLSCREEN_VS =
    "#version 300 es\n" +
    "out vec2 vUv;\n" +
    "void main(){\n" +
    "  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));\n" +
    "  vUv = p;\n" +
    "  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n" +
    "}\n";

  // fades the previous frame a little: that is what leaves the trails
  var FADE_FS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform sampler2D uPrev;\n" +
    "uniform float uFade;\n" +
    "in vec2 vUv;\n" +
    "out vec4 o;\n" +
    "void main(){\n" +
    "  vec4 c = texture(uPrev, vUv);\n" +
    "  o = max(c * uFade - vec4(0.0012), vec4(0.0));\n" +
    "}\n";

  // every particle is one event; its path is computed from its seed and the time
  var PARTICLE_VS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "in vec4 aSeed;\n" +
    "uniform float uTime;\n" +
    "uniform vec2 uRes;\n" +
    "uniform vec2 uMouse;\n" +
    "uniform float uMouseStr;\n" +
    "uniform float uScale;\n" +
    "uniform float uScroll;\n" +
    "uniform float uLanes;\n" +
    "uniform float uBundles;\n" +
    "uniform float uPass;\n" +
    "uniform vec3 uRaw;\n" +
    "uniform vec3 uBad;\n" +
    "uniform vec3 uC1;\n" +
    "uniform vec3 uC2;\n" +
    "uniform vec3 uC3;\n" +
    "uniform vec3 uC4;\n" +
    "out vec4 vColor;\n" +
    "const float TAU = 6.28318530718;\n" +
    "void main(){\n" +
    "  float s0 = aSeed.x, s1 = aSeed.y, s2 = aSeed.z, s3 = aSeed.w;\n" +
    // two more independent dice per event: does it fail a test, does it
    // survive the aggregation
    "  float h1 = fract(sin(dot(aSeed, vec4(12.9898, 78.233, 37.719, 4.581))) * 43758.5453);\n" +
    "  float h2 = fract(sin(dot(aSeed, vec4(39.346, 11.135, 83.155, 27.927))) * 24634.6345);\n" +
    "  float t = uTime;\n" +
    "  float speed = mix(0.034, 0.056, s2);\n" +
    "  float p = fract(s0 + t * speed);\n" +
    "  float x = (p - 0.10 * sin(TAU * p)) * 1.12 - 0.06;\n" +
    // raw: scattered, a little jittery
    "  float yRaw = s3\n" +
    "    + 0.030 * sin(TAU * (x * 1.6 + s1 * 3.0) + t * 0.35)\n" +
    "    + 0.014 * sin(TAU * (x * 4.1 + s2 * 5.0) - t * 0.55)\n" +
    "    + 0.004 * sin(t * 2.7 + s0 * 61.0);\n" +
    // staging: tidy parallel lanes, the event type decides the lane
    "  float lane = floor(s1 * uLanes);\n" +
    "  float type = mod(lane, 4.0);\n" +
    "  float yLane = 0.09 + (lane + 0.5) / uLanes * 0.82 + (s3 - 0.5) * 0.007;\n" +
    // marts: neighbouring lanes (one of each type) join into a few marts that
    // trace calm trend lines, slowly rising like a good KPI; inside a mart
    // each type keeps its own thin strand
    "  float b = floor(lane / uLanes * uBundles);\n" +
    "  float base = 0.22 + b / max(uBundles - 1.0, 1.0) * 0.56;\n" +
    "  float yMart = base\n" +
    "    - 0.05 * (x - 0.64)\n" +
    "    + 0.026 * sin(TAU * (x * 0.62 + b * 0.37) + t * 0.07 + b * 1.7)\n" +
    "    + 0.007 * sin(TAU * (x * 2.1 + b * 0.61) - t * 0.12)\n" +
    "    + (type - 1.5) * 0.0034\n" +
    "    + (s3 - 0.5) * 0.0022;\n" +
    // scrolling moves the transformation to the left, like a pipeline running ahead
    "  float sh = uScroll * 0.10;\n" +
    "  float a1 = smoothstep(0.06 - sh, 0.31 - sh, x);\n" +
    "  float a2 = smoothstep(0.64 - sh, 0.90 - sh, x);\n" +
    "  float y = mix(mix(yRaw, yLane, a1), yMart, a2);\n" +
    // the quality gate: about 6 % of events fail a test and fall out
    "  float xv = 0.17 + 0.11 * s2 - sh;\n" +
    "  float bad = step(h1, 0.06);\n" +
    "  float past = max(0.0, x - xv);\n" +
    "  y += bad * (past * 0.6 + past * past * 6.0);\n" +
    "  vec2 P = vec2(x, y) * uRes;\n" +
    // the cursor is a lens that pushes the flow aside
    "  vec2 d = P - uMouse;\n" +
    "  float dist = length(d);\n" +
    "  float R = 150.0;\n" +
    "  float lens = uMouseStr * max(0.0, 1.0 - dist / R);\n" +
    "  P += (dist > 0.001 ? d / dist : vec2(0.0)) * lens * lens * 70.0;\n" +
    // the colour is the event type: muted while raw, clean in staging, and
    // still visible in the marts, where the joined types run side by side as
    // strands of one cable
    "  vec3 cType = type < 0.5 ? uC1 : type < 1.5 ? uC2 : type < 2.5 ? uC3 : uC4;\n" +
    "  vec3 col = mix(mix(uRaw, cType, 0.55), cType, a1);\n" +
    "  col = mix(col, vec3(1.0), a2 * 0.1);\n" +
    "  float blink = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(t * (0.9 + 2.6 * s2) + s0 * 53.0), 6.0);\n" +
    "  float alpha = mix(0.95 * blink, 0.24, a1);\n" +
    // GROUP BY: in the marts a bit under half of the rows remain, a little larger
    "  float keep = step(h2, 0.45);\n" +
    "  alpha = mix(alpha, 0.27 * keep, a2);\n" +
    // a white flash where an event passes a test, a red one where it fails
    "  float gate = exp(-pow((x - xv) * 70.0, 2.0));\n" +
    "  float flash = gate * step(0.86, h2) * (1.0 - bad);\n" +
    "  col = mix(col, vec3(1.0), flash * 0.8);\n" +
    "  col = mix(col, uBad, bad * smoothstep(xv - 0.012, xv, x));\n" +
    "  alpha *= 1.0 - bad * smoothstep(0.0, 0.075, past);\n" +
    "  alpha += flash * 0.55 + bad * gate * 0.8 + lens * 0.35;\n" +
    "  col = mix(col, vec3(1.0), lens * 0.45);\n" +
    "  alpha *= smoothstep(-0.06, 0.02, x) * (1.0 - smoothstep(0.98, 1.06, x));\n" +
    // pass 0 draws the ordered flow into the trail buffer, pass 1 the raw
    // events as crisp blinking dots without trails
    "  float org = smoothstep(0.0, 0.55, a1);\n" +
    "  alpha *= uPass < 0.5 ? org : (1.0 - org) * 1.15;\n" +
    "  float size = mix(1.1, 2.3, s2 * s2 * s2) * (uPass < 0.5 ? 1.0 : 2.4);\n" +
    "  size *= 1.0 + 0.35 * keep * a2 + 0.6 * bad * gate;\n" +
    "  gl_PointSize = size * uScale;\n" +
    "  gl_Position = vec4(P.x / uRes.x * 2.0 - 1.0, 1.0 - P.y / uRes.y * 2.0, 0.0, 1.0);\n" +
    "  vColor = vec4(col, alpha);\n" +
    "}\n";

  var PARTICLE_FS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "in vec4 vColor;\n" +
    "out vec4 o;\n" +
    "void main(){\n" +
    "  vec2 d = gl_PointCoord - 0.5;\n" +
    "  float a = exp(-dot(d, d) * 14.0);\n" +
    "  o = vec4(vColor.rgb * vColor.a * a, 0.0);\n" +
    "}\n";

  // trails to the screen: a hint of chromatic split, soft tone mapping, the
  // dimmed patch behind the hero text and a little film grain
  var COMPOSITE_FS =
    "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform sampler2D uTex;\n" +
    "uniform vec2 uTexel;\n" +
    "uniform float uTime;\n" +
    "uniform vec3 uMask;\n" +
    "uniform vec2 uMaskR;\n" +
    "uniform vec3 uBg;\n" +
    "in vec2 vUv;\n" +
    "out vec4 o;\n" +
    "void main(){\n" +
    "  float off = 1.1;\n" +
    "  vec3 c;\n" +
    "  c.r = texture(uTex, vUv + vec2(uTexel.x * off, 0.0)).r;\n" +
    "  c.g = texture(uTex, vUv).g;\n" +
    "  c.b = texture(uTex, vUv - vec2(uTexel.x * off, 0.0)).b;\n" +
    "  c = 1.0 - exp(-c * 1.6);\n" +
    "  vec2 q = (vec2(vUv.x, 1.0 - vUv.y) - uMask.xy) / uMaskR;\n" +
    "  c *= 1.0 - uMask.z * exp(-dot(q, q));\n" +
    "  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);\n" +
    "  c += (g - 0.5) * 0.018;\n" +
    "  o = vec4(uBg + c, 1.0);\n" +
    "}\n";

  // ------------------------------------------------------------------ setup
  var canvas = field.querySelector("canvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "field-canvas";
    field.insertBefore(canvas, field.firstChild);
  }
  var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "low-power" });
  if (!gl) return;

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {};
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p: p, u: u };
  }

  var progFade, progParticles, progComposite;
  try {
    progFade = program(FULLSCREEN_VS, FADE_FS);
    progParticles = program(PARTICLE_VS, PARTICLE_FS);
    progComposite = program(FULLSCREEN_VS, COMPOSITE_FS);
  } catch (err) {
    if (window.console) console.warn("hero-bg:", err);
    return;
  }

  // captions under the home hero (desktop only, hidden by CSS on phones),
  // only once the flow they describe is running
  var cap = document.querySelector(".flow-captions");
  if (cap) {
    cap.innerHTML = "";
    [["raw_events", 0.08, mix3(P.raw, [0.8, 0.8, 0.8], 0.3)], ["staging", 0.5, ramp(0.44)], ["marts", 0.92, ramp(0.96)]].forEach(function (c) {
      var s = document.createElement("span");
      s.textContent = c[0];
      s.style.left = (c[1] * 100) + "%";
      s.style.color = css(c[2], 0.85);
      if (c[1] < 0.12) s.className = "is-start";
      if (c[1] > 0.88) s.className = "is-end";
      cap.appendChild(s);
    });
  }

  var COUNT = mobile ? 11000 : 28000;
  var LANES = mobile ? 16 : 15;
  var BUNDLES = mobile ? 3 : 4;
  var seeds = new Float32Array(COUNT * 4);
  for (var i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  var vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(progParticles.p, "aSeed");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  var emptyVao = gl.createVertexArray();
  var floatTargets = !!gl.getExtension("EXT_color_buffer_float");

  var env = { W: 0, H: 0, BW: 0, BH: 0, scale: 1, time: 4, scroll: 0, mx: -1e5, my: -1e5, mstr: 0 };

  // The flow dims softly behind the hero text so it stays readable: centre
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

  // two trail buffers, drawn into in turn
  var targets = [], cur = 0, lastScroll = 0;
  function makeTarget(w, h) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (floatTargets) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex: tex, fb: fb };
  }

  function fullscreen() {
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function particles(pass) {
    var u = progParticles.u;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(progParticles.p);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform2f(u.uRes, env.W, env.H);
    gl.uniform2f(u.uMouse, env.mx, env.my);
    gl.uniform1f(u.uMouseStr, env.mstr);
    gl.uniform1f(u.uScale, env.scale);
    gl.uniform1f(u.uScroll, pass ? lastScroll : env.scroll);
    gl.uniform1f(u.uLanes, LANES);
    gl.uniform1f(u.uBundles, BUNDLES);
    gl.uniform1f(u.uPass, pass);
    gl.uniform3fv(u.uRaw, P.raw);
    gl.uniform3fv(u.uBad, P.bad);
    gl.uniform3fv(u.uC1, P.c1);
    gl.uniform3fv(u.uC2, P.c2);
    gl.uniform3fv(u.uC3, P.c3);
    gl.uniform3fv(u.uC4, P.c4);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.POINTS, 0, COUNT);
    gl.disable(gl.BLEND);
  }

  function step(dt) {
    var src = targets[cur], dst = targets[1 - cur];
    gl.viewport(0, 0, env.BW, env.BH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.disable(gl.BLEND);
    gl.useProgram(progFade.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(progFade.u.uPrev, 0);
    gl.uniform1f(progFade.u.uFade, Math.pow(0.905, dt * 60));
    fullscreen();
    particles(0);
    cur = 1 - cur;
    lastScroll = env.scroll;
  }

  function present() {
    var u = progComposite.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, env.BW, env.BH);
    gl.useProgram(progComposite.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets[cur].tex);
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uTexel, 1 / env.BW, 1 / env.BH);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform3fv(u.uBg, P.bg);
    var sy = (window.scrollY || window.pageYOffset || 0) / env.H;
    gl.uniform3f(u.uMask, mask[0], mask[1] - sy, mask[2]);
    gl.uniform2f(u.uMaskR, mask[3], mask[4]);
    fullscreen();
    particles(1);
  }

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
    // on phones nobody hovers: after a few idle seconds the lens wanders on its own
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
  // run the flow ahead for a moment so the trails are already there
  function warm(n) {
    for (var w = 0; w < n; w++) { env.time += 1 / 60; step(1 / 60); }
  }

  function resize(force) {
    var w = window.innerWidth;
    var h = Math.max(window.innerHeight, field.clientHeight || 0);
    if (!force && w === env.W && Math.abs(h - env.H) < 120) return; // ignore the address bar sliding away
    env.W = w;
    env.H = h;
    // the trails are soft: 1.5x is sharp enough on retina and saves pixels
    env.scale = Math.min(window.devicePixelRatio || 1, 1.5);
    env.BW = Math.max(1, Math.round(w * env.scale));
    env.BH = Math.max(1, Math.round(h * env.scale));
    canvas.width = env.BW;
    canvas.height = env.BH;
    targets.forEach(function (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
    targets = [makeTarget(env.BW, env.BH), makeTarget(env.BW, env.BH)];
    if (!force) warm(20);
  }

  function tick(dt) {
    env.time += dt;
    env.scroll = Math.min(1, (window.scrollY || window.pageYOffset || 0) / Math.max(1, window.innerHeight));
    updatePointer(dt);
    step(dt);
    present();
  }

  // 60 fps in the hero (30 on phones); once the hero is scrolled away the
  // flow only peeks out between the cards, so 30 fps is plenty
  var last = 0;
  var heroGap = mobile ? 30 : 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    var away = (window.scrollY || window.pageYOffset || 0) > window.innerHeight * 0.9;
    var gap = away ? 30 : heroGap;
    if (last && now - last < gap) return;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    tick(dt);
  }

  resize(true);
  measureMask();
  warm(50);
  tick(1 / 60);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureMask(); if (reduceMotion) present(); });
  window.addEventListener("resize", function () {
    resize(false);
    measureMask();
    if (reduceMotion) present();
  });
  if (reduceMotion) window.addEventListener("scroll", present, { passive: true });
  requestAnimationFrame(function () { field.classList.add("is-ready"); });
  if (!reduceMotion) requestAnimationFrame(frame);
})();
