/* PINYOL · recorregut amb scroll de la pàgina d'inici.
   Les formes de la marca (contorn exacte: cercles units per arcs del mateix radi) són les protagonistes:
   viatgen d'una escena a l'altra amb el scroll i, quan es troben, es fonen.
   Temps de les escenes: data-in / data-out a index.html i SCENES aquí sota (1 unitat = UNIT pantalles). */
(() => {
  const root = document.documentElement;
  const story = document.querySelector("[data-story]"), canvas = document.querySelector(".stage-canvas");
  if (!story || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return; // sense WebGL les escenes queden una sota l'altra

  const S = 2 * Math.SQRT2, Q = Math.SQRT2; // distància entre cercles units, en radis
  // wide / tall: posició [x, y] i costat del text on viu cada forma quan envolta un text
  const FORMS = [
    { color: "--clay",  pts: [[0, 0], [S, 0], [S + 2, 2]],                  wide: [.30, .11, "top"],    tall: [.24, .09, "top"] },
    { color: "--mauve", pts: [[0, 0], [2, 2], [2 + S, 2], [4 + S, 0]],      wide: [.63, .12, "top"],    tall: [.56, .27, "top"] },
    { color: "--taupe", pts: [[0, 0], [Q, -Q], [S, 0]], closed: true,       wide: [.90, .25, "right"],  tall: [.84, .10, "top"] },
    { color: "--rose",  pts: [[0, 0], [2, 0], [2, 2], [0, 2]], closed: true, wide: [.90, .68, "right"], tall: [.80, .72, "bottom"] },
    { color: "--olive", pts: [[0, 0], [S, 0], [2 * S, 0]],                  wide: [.64, .90, "bottom"], tall: [.66, .90, "bottom"] },
    { color: "--sand",  pts: [[0, 0], [S, 0]],                              wide: [.34, .89, "bottom"], tall: [.32, .73, "bottom"] },
    { color: "--wine",  pts: [[0, 0], [0, S], [S, S]],                      wide: [.10, .50, "left"],   tall: [.14, .90, "bottom"] },
    { color: "--wine",  pts: [[0, 0]],                                      wide: [.49, 1.0, "bottom"], tall: [.50, 1.0, "bottom"] }, // la pilota
  ];
  const N = FORMS.length, BALL = N - 1, BRIDGES = 24;
  FORMS.forEach((f) => {
    const lo = (k) => Math.min(...f.pts.map((p) => p[k])), hi = (k) => Math.max(...f.pts.map((p) => p[k]));
    const mx = (lo(0) + hi(0)) / 2, my = (lo(1) + hi(1)) / 2;
    f.w = hi(0) - lo(0) + 2; f.h = hi(1) - lo(1) + 2;
    f.pts = f.pts.map((p) => [p[0] - mx, p[1] - my]);
    f.ext = Math.max(...f.pts.map((p) => Math.hypot(...p))) + 1;
  });

  /* Distància exacta a cada forma, en radis. Entre dos cercles units, el coll el dibuixen
     dos arcs còncaus de radi 1 amb centre a F. */
  const v = (p) => `vec2(${p[0].toFixed(5)},${p[1].toFixed(5)})`;
  const shapeFn = (f, n) => {
    const P = f.pts, edges = P.slice(1).map((b, i) => [P[i], b]);
    if (f.closed) edges.push([P[P.length - 1], P[0]]);
    const fillet = ([a, b], side) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], D = Math.hypot(dx, dy), h = Math.sqrt(4 - D * D / 4) * side;
      return [(a[0] + b[0]) / 2 + dy / D * h, (a[1] + b[1]) / 2 - dx / D * h];
    };
    let s = `float s${n}(vec2 p){float far=length(p)-${(f.ext + 1).toFixed(3)};if(far>6.)return far;float d=${P.map((c) => `length(p-${v(c)})`).reduce((a, b) => `min(${a},${b})`)}-1.;`;
    if (f.closed) {
      s += "float m=-9.,o=-9.;";
      edges.forEach((e) => { const F = fillet(e, 1); s += `o=max(o,side(p,${v(e[0])},${v(e[1])}));m=max(m,1.-length(p-${v(F)}));if(tri(p,${v(e[0])},${v(e[1])},${v(F)}))d=min(d,1.-length(p-${v(F)}));`; });
      s += "if(o<0.)d=min(d,m);";
    } else edges.forEach((e) => {
      const F = fillet(e, 1), G = fillet(e, -1);
      s += `if(tri(p,${v(e[0])},${v(e[1])},${v(F)})||tri(p,${v(e[0])},${v(e[1])},${v(G)}))d=min(d,1.-min(length(p-${v(F)}),length(p-${v(G)})));`;
    });
    return s + "return d;}";
  };

  const fs = `${gl.getExtension("OES_standard_derivatives") ? "#extension GL_OES_standard_derivatives : enable\n#define AA clamp(length(vec2(dFdx(d), dFdy(d))), .2 / r, 1.5 / r)" : "#define AA (1. / r)"}
    precision highp float;
    uniform vec2 res; uniform float r; uniform vec4 t[${N}]; uniform vec3 col[${N}]; uniform vec3 bg, ball; uniform vec3 mouse; uniform float k, soft, over;
    uniform vec4 ba[${BRIDGES}], bb[${BRIDGES}]; uniform float bn; // colls: (x, y, radi, arc) i (x, y, radi, mig gruix)
    float side(vec2 p, vec2 a, vec2 b){ vec2 e = b - a, q = p - a; return e.y * q.x - e.x * q.y; } // > 0: fora
    bool tri(vec2 p, vec2 a, vec2 b, vec2 c){ float x = side(p, a, b), y = side(p, b, c), z = side(p, c, a); return (x >= 0. && y >= 0. && z >= 0.) || (x <= 0. && y <= 0. && z <= 0.); }
    float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * h * k / 6.; }
    ${FORMS.map(shapeFn).join("\n")}
    float wt(float e){ return exp(-clamp(e * 3.3 / soft, -30., 60.)); }
    vec2 loc(vec2 p, vec4 t){ vec2 q = (p - t.xy) / r; return vec2(q.x * t.z + q.y * t.w, q.y * t.z - q.x * t.w); }
    void main(){
      vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
      float d = 1e4, w = 0., e, m; vec3 c = vec3(0.);
      ${FORMS.map((_, i) => `e = s${i}(loc(p, t[${i}])) / length(t[${i}].zw); m = wt(e); c += col[${i}] * m; w += m; d = smin(d, e, k);`).join("\n      ")}
      float top = 0.; if (mouse.z > 0.) { e = length(p - mouse.xy) / r - mouse.z; if (over > .5) top = 1. - smoothstep(-.75, .75, e * r); else { m = wt(e); c += ball * m; w += m; d = smin(d, e, k); } }
      c /= max(w, 1e-36);
      for (int i = 0; i < ${BRIDGES}; i++) {
        if (float(i) >= bn) break;
        vec4 A = ba[i], B = bb[i]; vec2 x = B.xy - A.xy, q = p - A.xy; float D = length(x); x /= D;
        q = vec2(dot(q, x), abs(x.x * q.y - x.y * q.x));
        float m0 = min(A.z, B.z); if (q.x < 0. || q.x > D || q.y > m0 * 1.5) continue;
        float ff = D / 2. + (A.z - B.z) * (A.z + B.z + 2. * A.w) / (2. * D); vec2 F = vec2(ff, A.w + B.w);
        if (tri(q, vec2(0.), vec2(D, 0.), F)) d = min(d, (A.w - length(q - F)) / r);
      }
      gl_FragColor = vec4(mix(c, bg, smoothstep(-.75, .75, d / AA)), 1.);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, ball, top);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ["res", "r", "t", "col", "bg", "ball", "mouse", "k", "ba", "bb", "bn", "soft", "over"].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  const css = getComputedStyle(root);
  const rgb = (name) => { const h = css.getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const mix = (a, b, u) => a + (b - a) * u;

  const header = document.querySelector(".site-header");

  /* ---- Textos ---- */
  const layers = [...story.querySelectorAll(".scene")].map((el) => ({
    el, box: null, from: +el.dataset.in, to: +el.dataset.out, inner: el.querySelector(".scene-in"),
    lines: [...el.querySelectorAll(".ln")].map((l) => ({ l, x: parseFloat(l.style.getPropertyValue("--x")) || 0, n: l.querySelector("[data-n]") })),
  }));
  const layer = (t) => layers.find((l) => l.from <= t && l.to >= t);
  const LAND = layers[0], PATI = layer(1), QUOTE = layer(6), END = layers[layers.length - 1];
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, r: 0, on: 0 };
  const slots = []; story.querySelectorAll("[data-slot]").forEach((s) => (slots[+s.dataset.slot] = s));
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, root.lang === "en" ? "," : ".");

  /* ---- Mides ---- */
  const UNIT = 1.05, END_AT = 17.3; // pantalles de scroll per unitat de temps i final del recorregut
  story.style.setProperty("--n", (END_AT * UNIT + 1).toFixed(2));
  root.classList.add("is-story");
  let W, H, HC, dpr, R, key, courtR, quality = 1;
  const resize = () => {
    W = canvas.clientWidth; HC = canvas.clientHeight; H = canvas.parentElement.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (W * HC))) * quality;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(HC * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    key = H > W ? "tall" : "wide";
    R = key === "tall" ? Math.min(W * .074, H * .038) : Math.min(W * .036, H * .06);
    layers.forEach((l) => { const g = R * 1.5, i = l.inner; l.box = { left: i.offsetLeft - g, right: i.offsetLeft + i.offsetWidth + g, top: i.offsetTop - g, bottom: i.offsetTop + i.offsetHeight + g }; });
    // Radi de la pilota perquè ocupi exactament el 70 % de la pantalla
    const cover = (r) => { let a = 0; for (let j = 0; j < 200; j++) { const y = (j + .5) / 200 * H / 2; a += y < r ? Math.min(W / 2, Math.sqrt(r * r - y * y)) : 0; } return a / 200 / (W / 2); };
    let lo = 0, hi = W + H; for (let j = 0; j < 30; j++) { const m = (lo + hi) / 2; if (cover(m) < .7) lo = m; else hi = m; } courtR = lo;
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.r, R * dpr);
  };

  /* ---- Posicions de les formes a cada escena: { x, y, a (gir), s (mida) } ---- */
  const soft = (x) => { const q = R * .5; return q * Math.log(1 + Math.exp(Math.min(x / q, 50))); }; // empeny sense cops
  const FLIP = { top: "bottom", bottom: "top", left: "right", right: "left" };
  // Límits d'una forma girada, en radis, comptant-hi els cercles sencers
  const bounds = (i, a) => { const c = Math.cos(a), n = Math.sin(a), xs = FORMS[i].pts.map((p) => p[0] * c - p[1] * n), ys = FORMS[i].pts.map((p) => p[0] * n + p[1] * c); return { x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, y0: Math.min(...ys) - 1, y1: Math.max(...ys) + 1 }; };
  const whole = (i, q, u = 1) => { // la torna a dins de la pantalla, sencera
    const b = bounds(i, q.a), k = q.s * R, m = R * .25;
    return { ...q, x: mix(q.x, clamp(q.x, m - b.x0 * k, W - m - b.x1 * k), u), y: mix(q.y, clamp(q.y, m - b.y0 * k, H - m - b.y1 * k), u) };
  };
  const around = (l, flip, ball = 1) => (i, t) => {
    let [hx, hy, edge] = FORMS[i][key]; const box = l.box;
    if (flip) { hx = 1 - hx; hy = 1 - hy; edge = FLIP[edge]; }
    const a = Math.sin(t * .13 + i * 1.9) * .32 + (flip ? .5 : 0), along = (Math.sin(t * .21 + i * 2.4) + Math.sin(t * .137 + i * 4.1) * .6) * R * 1.35, across = Math.sin(t * .17 + i * 1.3);
    const vert = edge === "left" || edge === "right", b = bounds(i, a), m = R * .35;
    // L'espai entre el text i la vora: la forma s'hi encongeix si cal i hi cap sempre sencera
    const [g0, g1] = edge === "top" ? [0, box.top + R] : edge === "bottom" ? [box.bottom - R, H] : edge === "left" ? [0, box.left + R] : [box.right - R, W];
    const lo = vert ? b.x0 : b.y0, hi = vert ? b.x1 : b.y1, ext = (hi - lo) * R, s = Math.max(.25, Math.min(i === BALL ? ball : 1, (g1 - g0 - 2 * m) / ext));
    const slack = Math.max(0, (g1 - g0 - 2 * m - ext * s) / 2);
    const inside = (v, n, x, size) => Math.min(size - m - x * s * R, Math.max(m - n * s * R, v));
    let x, y;
    if (key === "wide") { // de costat a costat de la vora, i centrada a l'espai lliure
      const c = (g0 + g1) / 2 - (lo + hi) / 2 * s * R + across * Math.min(slack, R * .7);
      x = vert ? c : hx * W + along; y = vert ? hy * H + along : c;
    } else {
      x = hx * W + (vert ? across * R * .7 : along); y = hy * H + (vert ? along : across * R * .7);
      if (edge === "top") y -= soft(y + b.y1 * s * R - box.top);
      if (edge === "bottom") y += soft(box.bottom - y - b.y0 * s * R);
    }
    return { x: inside(x, b.x0, b.x1, W), y: inside(y, b.y0, b.y1, H), a, s };
  };
  const away = (i) => { const g = i / N * 6.283 + .5, d = Math.hypot(W, H) / 2 + R * 6; return { x: W / 2 + Math.cos(g) * d, y: H / 2 + Math.sin(g) * d, a: g, s: 1 }; };
  /* ---- Portada: les formes cauen i s'apilen com joguines ----
     Cada forma és un grup rígid de cercles. A cada pas: gravetat, xocs entre cercles, i es recompon la forma. */
  const pile = (() => {
    const START = [[.72, 3], [.27, 1], [.46, 4], [.9, 2], [.66, 0], [.9, 5], [.14, 2.4], [.76, 7]]; // x i ordre de caiguda
    const count = FORMS.reduce((n, f) => n + f.pts.length, 0);
    let r, bodies = [], all = [], acc = 0, held = null; // held: la forma que tens agafada
    const mass = (b) => b.c.length * (held && held.c.b === b ? 6 : 1);
    const step = () => {
      const g = r * .011;
      for (const c of all) {
        const vx = (c.x - c.px) * .996, vy = (c.y - c.py) * .996;
        c.px = c.x; c.py = c.y; c.x += vx; c.y += vy + g;
        if (mouse.r > .05 && !held) { // el cursor les aparta a poc a poc: una força que creix en acostar-s'hi, mai un cop
          const dx = c.x - mouse.x, dy = c.y - mouse.y, d = Math.hypot(dx, dy) || 1, o = 1 - d / (r * 1.25 + R * 1.5);
          if (o > 0) { const h = g * 9 * o * o * (3 - 2 * o) * mouse.r / d, e = .05 * o; c.x += dx * h - vx * e; c.y += dy * h - vy * e; }
        }
      }
      if (held) { // la mà va cap al ratolí, sense salts
        const dx = held.tx - held.x, dy = held.ty - held.y, d = Math.hypot(dx, dy) || 1, h = Math.min(1, r * .3 / d) * .5;
        held.x += dx * h; held.y += dy * h;
      }
      for (let n = 0; n < 8; n++) {
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
          const a = all[i], b = all[j]; if (a.b === b.b) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, o = 2 * r - d;
          if (o <= 0) continue;
          const ma = 1 / mass(a.b), mb = 1 / mass(b.b), h = o / d / (ma + mb) * .8;
          a.x -= dx * h * ma; a.y -= dy * h * ma; b.x += dx * h * mb; b.y += dy * h * mb;
        }
        for (const c of all) {
          c.x = clamp(c.x, r, W - r);
          if (c.y > H - r) { c.y = H - r; c.x += (c.px - c.x) * .12; }
        }
        if (held) { // estira el cercle agafat; la resta de la forma el segueix i penja
          const c = held.c, k = Math.cos(c.b.a), z = Math.sin(c.b.a);
          const ex = held.x - (held.ox * k - held.oy * z) - c.x, ey = held.y - (held.ox * z + held.oy * k) - c.y;
          for (const q of c.b.c) { q.x += ex * .4; q.y += ey * .4; }
          c.x += ex * .5; c.y += ey * .5;
        }
        for (const b of bodies) {
          let x = 0, y = 0, p = 0, q = 0; const m = b.c.length;
          for (const c of b.c) { x += c.x / m; y += c.y / m; }
          for (const c of b.c) { p += c.qx * (c.x - x) + c.qy * (c.y - y); q += c.qx * (c.y - y) - c.qy * (c.x - x); }
          if (m > 1) b.a = Math.atan2(q, p);
          const k = Math.cos(b.a), z = Math.sin(b.a);
          for (const c of b.c) { c.x = x + (c.qx * k - c.qy * z) * r; c.y = y + (c.qx * z + c.qy * k) * r; }
          b.x = x - (b.ox * k - b.oy * z) * r; b.y = y - (b.ox * z + b.oy * k) * r;
        }
      }
      for (const c of all) { // repòs: sense tremolors
        const dx = c.x - c.px, dy = c.y - c.py, v = Math.hypot(dx, dy), top = r * .24;
        if (v < r * .006) { c.px = c.x; c.py = c.y; } else if (v > top) { c.px = c.x - dx / v * top; c.py = c.y - dy / v * top; }
      }
    };
    return {
      reset(settled) {
        r = Math.min(Math.sqrt((key === "wide" ? .2 : .23) * W * H / (count * Math.PI)), W * .104);
        bodies = FORMS.map((f, i) => {
          const m = f.pts.length, ox = f.pts.reduce((n, p) => n + p[0], 0) / m, oy = f.pts.reduce((n, p) => n + p[1], 0) / m;
          const b = { ox, oy, a: (i * 1.7) % 1.2 - .6, x: 0, y: 0 }, k = Math.cos(b.a), z = Math.sin(b.a);
          const X = clamp(START[i][0] * W, r * 4.4, W - r * 4.4), Y = -r * (4 + START[i][1] * 4.5);
          b.c = f.pts.map((p) => { const qx = p[0] - ox, qy = p[1] - oy, x = X + (qx * k - qy * z) * r, y = Y + (qx * z + qy * k) * r; return { b, qx, qy, x, y, px: x, py: y }; });
          b.x = X; b.y = Y; return b;
        });
        all = bodies.flatMap((b, i) => (i === BALL ? [] : b.c)); held = null;
        Object.assign(bodies[BALL].c[0], { x: W * .5, y: -r * 4 }); // la pilota no és a la portada: espera a dalt
        if (settled) for (let i = 0; i < 700; i++) step();
      },
      run(dt) {
        acc = Math.min(acc + dt, .05); while (acc > 1 / 120) { step(); acc -= 1 / 120; }
      },
      near(x, y, reach) { // el cercle que hi ha a sota, o el més proper
        let best = null, min = reach; for (const c of all) { const d = Math.hypot(c.x - x, c.y - y) - r; if (d < min) { min = d; best = c; } } return best;
      },
      grab(x, y, reach) {
        const c = this.near(x, y, reach); if (!c) return false;
        let ox = x - c.x, oy = y - c.y; const d = Math.hypot(ox, oy), h = d > r * .7 ? r * .7 / d : 1, k = Math.cos(c.b.a), z = Math.sin(c.b.a); ox *= h; oy *= h;
        held = { c, x: c.x + ox, y: c.y + oy, tx: x, ty: y, ox: ox * k + oy * z, oy: oy * k - ox * z }; return true;
      },
      drag(x, y) { if (held) { held.tx = clamp(x, 0, W); held.ty = clamp(y, 0, H); } },
      drop() { held = null; },
      get held() { return !!held; },
      pose: (i) => ({ x: bodies[i].x, y: bodies[i].y, a: bodies[i].a, s: r / R }),
    };
  })();
  const free = (l) => (i, t) => {
    if (i !== BALL) return around(l)(i, t);
    const [x, y] = key === "wide" ? [.13, .87] : [.1, .645]; // un cercle blanc, sol
    return { x: x * W + Math.sin(t * .19) * R * .8, y: y * H + Math.sin(t * .24 + 1) * R * .5, a: 0, s: 1 };
  };
  // La pilota ocupa el 70 % i la resta es reparteix els racons
  const court = (i, t) => {
    if (i === BALL) return { x: W / 2, y: H / 2, a: 0, s: courtR / R };
    const c = Math.atan2(H, W), spot = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]][i], off = (i < 3 ? -1 : i > 3 ? 1 : 0) * .15;
    const g = c + off, b = Math.min(W / 2 / Math.cos(g), H / 2 / Math.sin(g)), d = mix(courtR, b, .6) + Math.sin(t * .5 + i * 2) * R * .08;
    return whole(i, { x: W / 2 + Math.cos(g) * d * spot[0], y: H / 2 + Math.sin(g) * d * spot[1], a: i * 1.3 + Math.sin(t * .3 + i) * .2, s: .36 });
  };
  const ring = (i, t, p) => {
    const g = i / N * 6.283 + (p - 6.9) * .6 + t * .05, wide = key === "wide";
    return whole(i, { x: W / 2 + Math.cos(g) * W * (wide ? .37 : .5), y: H / 2 + Math.sin(g) * H * (wide ? .385 : .37), a: g + 1.57, s: wide ? .6 : .5 });
  };
  // A cada kit, una forma gran i una de petita que s'hi acosta i s'hi fon
  const kit = (main, mate, off, at) => (i, t, p) => {
    if (i !== main && i !== mate) return away(i);
    const wide = key === "wide", u = ease((p - at + .6) / .75), f = FORMS[main];
    const s = Math.min((wide ? W * .36 : W * .68) / (f.w * R), (wide ? H * .56 : H * .25) / (f.h * R));
    const x = W * (wide ? .735 : .5), y = H * (wide ? .5 : .27), a = Math.sin(t * .25) * .08 + (p - at) * .18;
    if (i === main) return { x, y, a, s };
    const far = mix(2.1, 1, u), c = Math.cos(a), n = Math.sin(a), ox = off[0] * far * s * R, oy = (off[1] - (1 - u) * 1.2) * far * s * R;
    return whole(i, { x: x + ox * c - oy * n, y: y + ox * n + oy * c, a: a + off[2] + (1 - u) * 1.5, s: s * off[3] }, u);
  };
  const list = (i, t) => {
    if (!slots[i]) return away(i);
    const b = slots[i].getBoundingClientRect(), o = canvas.getBoundingClientRect(), f = FORMS[i];
    return { x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height / 2, a: Math.sin(t * .5 + i) * .07, s: Math.min(b.width / f.w, b.height / f.h * (f.h > 3 ? 1.2 : 1)) / R };
  };

  // Cada escena: interval en què es manté, posicions, fons, colors propis i f: a quina distància s'uneixen
  // dues formes (3.1 = com els cercles de la marca; 2 = només quan es toquen)
  const SCENES = [
    { a: -1, b: .4, pose: pile.pose, f: 2.14, soft: .28 },
    { a: .9, b: 1.7, pose: around(PATI, true, 1.5), orbit: 2, bg: "--bg" },
    { a: 2.35, b: 5, pose: court, bg: "--bg", f: 2.7, soft: .25 },
    { a: 5.6, b: 6.3, pose: free(QUOTE), orbit: 1, col: { 7: "--bg" } },
    { a: 6.9, b: 10.1, pose: ring, orbit: 1, bg: "--bg" },
    { a: 10.65, b: 11.45, pose: kit(1, 5, [0, -.22, 1.57, .5], 11), bg: "--olive", col: { 1: "--clay", 4: "--taupe", 5: "--bg" }, soft: 2 },
    { a: 11.95, b: 12.75, pose: kit(2, 7, [1.62, -.9, 0, .62], 12.3), bg: "--clay", col: { 2: "--olive", 7: "--bg", 0: "--wine" }, soft: 2 },
    { a: 13.25, b: 14.05, pose: kit(3, 4, [2.28, -3.52, -1.1, .5], 13.6), bg: "--sand", col: { 5: "--wine" }, soft: 2 },
    { a: 14.65, b: 15.85, pose: list, bg: "--bg", k: .05, f: 2 },
    { a: 16.45, b: 99, pose: around(END, true, 1.2), bg: "--wine", col: { 6: "--bg", 7: "--beige" } },
  ];
  SCENES.forEach((s) => { s.bg = rgb(s.bg || "--beige"); s.colors = FORMS.map((f, i) => rgb((s.col && s.col[i]) || f.color)); s.k = s.k || .1; s.f = s.f || 3.1; s.soft = s.soft || .9; });

  /* ---- Indicador de fase: [comença, on porta el clic] ---- */
  const PHASES = [[-1, 0], [.7, 1.25], [6.7, 7.2], [10.45, 11.05], [14.4, 15.2], [16.3, 17.2]];
  const steps = story.querySelector(".steps-nav"), stepLinks = steps ? [...steps.querySelectorAll("a")] : [];
  let phase = -1;
  stepLinks.forEach((a, i) => a.addEventListener("click", (e) => { e.preventDefault(); goTo(PHASES[i][1]); }));

  /* ---- Dibuix ---- */
  const T = new Float32Array(N * 4), C = new Float32Array(N * 3);
  const text = (p) => layers.forEach((L) => {
    const near = p > L.from - .1 && p < L.to + .35;
    if (!near && L.off) return;
    L.off = !near;
    L.el.classList.toggle("is-live", p > L.from && p < L.to);
    if (!L.lines.length || L === LAND) { const o = ease((p - .03) / .4); L.inner.style.opacity = 1 - o; L.inner.style.transform = `translate3d(0,${-o * H * .12}px,0) scale(${1 + o * .12})`; return; }
    L.lines.forEach((n, j) => {
      const d = Math.min(j, 7) * .045, i = ease((p - L.from + .1 - d) / .42), o = ease((p - L.to + .1 - d * .5) / .32);
      n.l.style.opacity = i * (1 - o);
      n.l.style.transform = `translate3d(${n.x * (1 - i - o) * W * .035}px,${((1 - i) * .05 - o * .05) * H}px,0)`;
      if (n.n) n.n.textContent = fmt(+n.n.dataset.n * ease((p - L.from + .1) / .42));
    });
  });
  /* ---- Fusió: quan dos cercles de formes diferents s'acosten, els uneix un coll d'arcs còncaus,
     com els de les formes de la marca. Els cercles no es deformen mai. ---- */
  const BA = new Float32Array(BRIDGES * 4), BB = new Float32Array(BRIDGES * 4);
  const SAND = rgb("--sand"), ROSE = rgb("--rose");
  const bridges = (Q, f) => {
    const C0 = [], out = [];
    Q.forEach((q, i) => { const c = Math.cos(q.a) * q.s * R, n = Math.sin(q.a) * q.s * R; FORMS[i].pts.forEach((p) => C0.push({ i, x: q.x + p[0] * c - p[1] * n, y: q.y + p[0] * n + p[1] * c, r: q.s * R })); });
    if (mouse.r > .03) C0.push({ i: -1, x: mouse.x, y: mouse.y, r: mouse.r * .7 * R });
    for (let a = 0; a < C0.length; a++) for (let b = a + 1; b < C0.length; b++) {
      const A = C0[a], B = C0[b]; if (A.i === B.i) continue;
      const fr = f * clamp(2.6 - Math.max(A.r, B.r) / Math.min(A.r, B.r)); if (fr < .01) continue; // amb el cercle gegant no es fonen
      const D = Math.hypot(B.x - A.x, B.y - A.y), lo = Math.min(A.r, B.r), u = (D - A.r - B.r + 2 * lo) / (fr * lo);
      if (u >= 1 || u <= 0 || D < Math.abs(A.r - B.r) + lo * .1) continue;
      const m = lo * Math.sqrt(1 - u * u); if (m > lo * .97) continue;
      // Arc tangent als dos cercles que deixa un coll de gruix 2m
      const g = (A.r - B.r) / D, h = D / 2 + g * (A.r + B.r) / 2, l = 2 * h * g - 2 * (A.r - m), z = h * h + m * m - A.r * A.r;
      let q; if (Math.abs(g) < 1e-3) q = -z / l; else { const e = l * l - 4 * g * g * z; if (e < 0) continue; q = (-l - Math.sqrt(e)) / (2 * g * g); }
      if (q > 0) out.push({ A, B, m, q, w: m / lo });
    }
    out.sort((a, b) => b.w - a.w); out.length = Math.min(out.length, BRIDGES); out.reverse();
    out.forEach((o, n) => { BA.set([o.A.x * dpr, o.A.y * dpr, o.A.r * dpr, o.q * dpr], n * 4); BB.set([o.B.x * dpr, o.B.y * dpr, o.B.r * dpr, o.m * dpr], n * 4); });
    gl.uniform4fv(U.ba, BA); gl.uniform4fv(U.bb, BB); gl.uniform1f(U.bn, out.length);
  };

  const QS = [], hint = story.querySelector(".drag-hint"); let lock = 1; // lock: 1 a la portada, on mana la física
  const follow = (i, q, dt) => {
    const o = QS[i]; if (!o || !dt) return q;
    const h = mix(1 - Math.exp(-7 * dt), 1, lock * lock), dx = (q.x - o.x) * h, dy = (q.y - o.y) * h, d = Math.hypot(dx, dy);
    const top = Math.max(W, H) * .85 * dt, k = lock > .98 || d <= top ? 1 : top / d, turn = ((q.a - o.a + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI;
    return { x: o.x + dx * k, y: o.y + dy * k, a: o.a + turn * h, s: o.s * Math.pow(q.s / o.s, h) };
  };
  const draw = (p, t, dt) => {
    text(p);
    lock = !dt ? 1 : p < .42 ? Math.min(1, lock + dt * 1.1) : Math.max(0, lock - dt * 2.5);
    hint && hint.classList.toggle("is-off", p > .15);
    let j = SCENES.findIndex((s) => p <= s.b); if (j < 0) j = SCENES.length - 1;
    const B = SCENES[j], A = p < B.a ? SCENES[j - 1] : B, u = A === B ? 1 : (p - A.b) / (B.a - A.b), v = ease(u);
    for (let i = 0; i < N; i++) {
      let q = B.pose(i, t, p);
      if (A !== B) {
        const o = A.pose(i, t, p), e = ease(u * 1.3 - .3 * ((i * 3) % N) / N);
        const turn = ((q.a - o.a + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI;
        let x = mix(o.x, q.x, e), y = mix(o.y, q.y, e);
        if (B.orbit) { // volta el centre en lloc de travessar-lo (2: totes giren en el mateix sentit)
          const pol = (z) => { const h = (z.x / W - .5), g = (z.y / H - .5); return [Math.hypot(h, g), Math.atan2(g, h)]; };
          const [r0, g0] = pol(o), [r1, g1] = pol(q);
          let w = ((g1 - g0) % 6.2832 + 6.2832) % 6.2832; if (w > (B.orbit === 2 ? 5.5 : 3.1416)) w -= 6.2832;
          const near = clamp(Math.min(r0, r1) / .12), g = g0 + w * e, d = mix(r0, r1, e); // a prop del centre no hi ha volta
          x = mix(x, (.5 + Math.cos(g) * d) * W, near); y = mix(y, (.5 + Math.sin(g) * d) * H, near);
        }
        q = { x, y, a: o.a + turn * e, s: Math.exp(mix(Math.log(o.s), Math.log(q.s), e)) };
      }
      q = QS[i] = follow(i, q, dt);
      T.set([q.x * dpr, q.y * dpr, Math.cos(q.a) / q.s, Math.sin(q.a) / q.s], i * 4);
      for (let h = 0; h < 3; h++) C[i * 3 + h] = mix(A.colors[i][h], B.colors[i][h], v);
    }
    const bg = B.bg.map((c, h) => mix(A.bg[h], c, v));
    if (steps) {
      const now = PHASES.reduce((n, h, i) => (p >= h[0] ? i : n), 0), lum = bg[0] * .3 + bg[1] * .6 + bg[2] * .1;
      steps.classList.toggle("is-light", lum < .62 || (p > 2.15 && p < 5.3 && courtR > W / 2 - 24));
      header.classList.toggle("is-light", lum < .62 || (p > 2.1 && p < 5.35 && courtR > H / 2 - 40));
      if (now !== phase) { phase = now; stepLinks.forEach((a, i) => (i === now ? a.setAttribute("aria-current", "step") : a.removeAttribute("aria-current"))); }
    }
    story.style.backgroundColor = `rgb(${bg.map((c) => Math.round(c * 255))})`;
    const m = 1 - Math.exp(-4 * dt), g = 1 - Math.exp(-3 * dt);
    mouse.x += (mouse.tx - mouse.x) * m; mouse.y += (mouse.ty - mouse.y) * m; mouse.r += ((pile.held ? 0 : mouse.on) - mouse.r) * (pile.held ? 1 - Math.exp(-14 * dt) : g);
    bridges(QS, mix(A.f, B.f, v));
    gl.uniform4fv(U.t, T); gl.uniform3fv(U.col, C); gl.uniform3fv(U.bg, bg); gl.uniform1f(U.k, mix(A.k, B.k, v));
    if (steps) steps.style.setProperty("--halo", p > 2.15 && p < 5.3 && courtR > W / 2 - 24 ? "var(--wine)" : story.style.backgroundColor);
    gl.uniform1f(U.soft, mix(A.soft, B.soft, v));
    // Sobre el cercle gegant la bola del cursor passa per damunt, sencera, i en rosa perquè el text es llegeixi
    const big = clamp(QS[BALL].s - 1.6); gl.uniform1f(U.over, big > 0 ? 1 : 0); gl.uniform3fv(U.ball, SAND.map((c, h) => mix(c, ROSE[h], big)));
    gl.uniform3f(U.mouse, mouse.x * dpr, mouse.y * dpr, mouse.r > .03 ? mouse.r * .7 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /* ---- Scroll suau ----
     1. Els cops de la roda del ratolí es converteixen en un lliscament continu (a tota la pàgina).
     2. El recorregut segueix el scroll com una molla sense rebot: arrenca i s'atura a poc a poc. */
  const target = () => scrollY / (H * UNIT);
  let glide = null, jump = null; // glide: on ha d'arribar la roda; jump: viatge d'un botó
  const maxY = () => root.scrollHeight - innerHeight;
  const setY = (y) => scrollTo({ top: y, behavior: "instant" });
  const goY = (y) => { glide = null; jump = { from: scrollY, to: y, u: 0, d: 1.7 + Math.abs(y - scrollY) / (H * UNIT) * .14 }; };
  const goTo = (p) => goY(p * H * UNIT);
  // Dins del recorregut, per més de pressa que vagi la roda, s'avança sempre al mateix ritme i com a molt una escena per impuls
  const PACE = .72, LEAD = .95, unit = () => H * UNIT, inStory = () => scrollY < story.offsetHeight - H - 2;
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || document.body.classList.contains("menu-open")) return;
    const box = e.target.closest("textarea, select"); if (box && box.scrollHeight > box.clientHeight + 1) return;
    e.preventDefault(); jump = null;
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    if (!glide) glide = { y: scrollY, to: scrollY, v: 0 };
    glide.to = clamp(glide.to + d, 0, maxY());
    if (inStory()) glide.to = clamp(glide.to, glide.y - LEAD * unit(), glide.y + LEAD * unit());
  }, { passive: false });
  const stop = () => (glide = jump = null); // barra de desplaçament, teclat, tacte o un enllaç: mana el navegador
  addEventListener("pointerdown", stop); addEventListener("keydown", stop); addEventListener("touchstart", stop, { passive: true });
  const slide = (dt) => {
    if (jump) { jump.u += dt / jump.d; setY(mix(jump.from, jump.to, ease(jump.u))); if (jump.u >= 1) jump = null; }
    else if (glide) {
      const top = inStory() ? PACE * unit() : Infinity, want = clamp((glide.to - glide.y) * 5, -top, top);
      glide.v += (want - glide.v) * (1 - Math.exp(-10 * dt)); glide.y += glide.v * dt;
      if (Math.abs(glide.to - glide.y) < .4 && Math.abs(glide.v) < 20) { setY(glide.to); glide = null; } else setY(glide.y);
    }
  };
  let pos = 0, speed = 0, time = 0, last = 0, frames = 0, slow = 0;
  const frozen = new URLSearchParams(location.search).get("t"); // ?t=12 congela el moviment propi (per a captures)
  let size = "";
  const refresh = () => { resize(); if (size !== W + "x" + H) { pile.reset(size || frozen !== null || target() > .5); size = W + "x" + H; } draw(pos, frozen !== null ? +frozen : time, 0); };
  resize(); pos = target(); refresh();
  addEventListener("pinyol:idioma", refresh);

  /* ---- Portada: agafar les formes, moure-les i llançar-les ---- */
  const stage = canvas.parentElement; let grip = null;
  const link = (e) => e.target.closest("a, button");
  const grab = (x, y, reach) => { if (pos > .4 || !pile.grab(x, y, reach)) return false; grip = true; root.classList.add("is-grabbing"); return true; };
  const drag = (x, y) => pile.drag(x, y);
  const drop = () => { if (!grip) return; pile.drop(); grip = null; root.classList.remove("is-grabbing"); };
  stage.addEventListener("mousedown", (e) => { if (e.button === 0 && !link(e) && grab(e.clientX, e.clientY, R * 1.1)) e.preventDefault(); });
  addEventListener("mousemove", (e) => {
    if (grip) { if (e.buttons & 1) drag(e.clientX, e.clientY); else drop(); }
    else stage.classList.toggle("can-grab", pos < .4 && !link(e) && !!pile.near(e.clientX, e.clientY, R * 1.1));
  });
  addEventListener("mouseup", drop); addEventListener("blur", drop);
  // Tacte: lliscar de pressa amunt o avall sobre una forma continua sent scroll; de costat, o esperant un instant, l'agafa
  let touch = null;
  stage.addEventListener("touchstart", (e) => { touch = null; if (e.touches.length === 1 && pos < .4 && !link(e)) { const p = e.touches[0]; if (pile.near(p.clientX, p.clientY, R * .3)) touch = { x: p.clientX, y: p.clientY, t: performance.now() }; } }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    const p = e.touches[0];
    if (!grip && touch) {
      const dx = Math.abs(p.clientX - touch.x), dy = Math.abs(p.clientY - touch.y);
      if (dy > dx && performance.now() - touch.t < 160) { touch = null; return; }
      if (!grab(touch.x, touch.y, R * .5)) { touch = null; return; }
    }
    if (grip) { if (e.cancelable) e.preventDefault(); drag(p.clientX, p.clientY); }
  }, { passive: false });
  stage.addEventListener("touchend", () => { touch = null; drop(); });
  stage.addEventListener("touchcancel", () => { touch = null; drop(); });
  new ResizeObserver(refresh).observe(canvas);
  document.fonts && document.fonts.ready.then(refresh);

  const menu = () => header && header.classList.toggle("is-on", scrollY > H * .6);
  addEventListener("scroll", menu, { passive: true }); menu();
  /* ---- Menú: de rodona a barra en acostar el ratolí a la part de dalt ---- */
  const nav = header.querySelector(".nav"), wideNav = matchMedia("(min-width: 861px)");
  let anims = [], closing = 0;
  const setMenu = (open) => {
    clearTimeout(closing); closing = 0;
    if (header.classList.contains("is-open") === open || !wideNav.matches) return;
    header.classList.toggle("is-open", open); root.classList.toggle("menu-bar", open);
    anims.forEach((a) => { a.playbackRate = open ? 1 : -1; /* se'n va igual que ha vingut, a l'inrevés */ a.play(); });
  };
  const buildMenu = () => {
    anims.forEach((a) => a.cancel()); anims = []; header.classList.remove("is-open");
    if (!wideNav.matches) return;
    const o = { duration: 1300, fill: "both" }, soft = "cubic-bezier(.3, 0, .2, 1)";
    anims = [nav.animate([
      { clipPath: "inset(26px calc(50% - 5px) round 31px)", opacity: 0, easing: soft },
      { opacity: 1, offset: .08 },
      { clipPath: "inset(0px calc(50% - 31px) round 31px)", offset: .27, easing: soft }, // rodona
      { clipPath: "inset(0px calc(0% + 0px) round 31px)", opacity: 1, offset: .76 }, // barra
      { clipPath: "inset(0px calc(0% + 0px) round 31px)", opacity: 1 },
    ], o), ...[...nav.children].map((c) => c.animate([{ opacity: 0 }, { opacity: 0, offset: .76 }, { opacity: 1 }], o))];
    anims.forEach((a) => { a.pause(); a.currentTime = 0; });
  };
  buildMenu(); wideNav.addEventListener("change", buildMenu);
  const later = (ms, mouseOut) => { if (!closing && header.classList.contains("is-open") && (mouseOut || !nav.contains(document.activeElement?.matches(":focus-visible") ? document.activeElement : null))) closing = setTimeout(() => setMenu(false), ms); };
  addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const side = Math.abs(e.clientX - innerWidth / 2) > nav.offsetWidth / 2 + 6 || e.target.closest?.(".profile, .lang"); // als costats hi ha l'idioma i el perfil
    if (pile.held) return; if (e.clientY < 84 && !side) setMenu(true); else later(140, true); });
  addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") setMenu(e.clientY < 90 && !e.target.closest(".profile, .lang")); }); // tauletes
  document.addEventListener("mouseleave", () => later(300, true));
  nav.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) setMenu(true); });
  nav.addEventListener("focusout", () => later(250));

  story.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); goTo(+a.dataset.go); }));
  // Enllaços a una part del recorregut (peu de pàgina, o index.html#motor des d'una altra pàgina)
  const PLACES = { "#inici": 0, "#pati": 1.25, "#pinyol": 7.2, "#kits": 11.05, "#motor": 11.05, "#entorn": 12.35, "#creativitat": 13.65, "#info": "info" };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]'), p = a && PLACES[a.getAttribute("href")];
    if (p === undefined || a === null || e.defaultPrevented) return;
    e.preventDefault(); history.replaceState(null, "", p ? a.getAttribute("href") : location.pathname + location.search); p === "info" ? goY(Math.min(maxY(), document.getElementById("info").getBoundingClientRect().top + scrollY)) : goTo(p);
  });
  const arrive = () => { // el navegador no sap on són les escenes: s'hi va directament
    const p = PLACES[location.hash]; glide = jump = null;
    if (p === undefined) return;
    if (p !== "info") setY(p * H * UNIT); else document.getElementById("info").scrollIntoView({ behavior: "instant" });
    pos = target(); speed = 0;
  };
  // En recarregar es torna a començar per la portada, sense que el navegador vagi movent el scroll
  const visit = performance.getEntriesByType("navigation")[0]?.type;
  if (location.hash && visit !== "back_forward" && visit !== "reload") { arrive(); addEventListener("load", () => requestAnimationFrame(arrive)); }
  if (visit === "reload") {
    history.scrollRestoration = "manual"; if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    const top = () => { setY(0); pos = speed = 0; }; top(); addEventListener("load", top);
    addEventListener("pagehide", () => (history.scrollRestoration = "auto"));
  } else if (visit === "back_forward") addEventListener("load", () => requestAnimationFrame(() => { pos = target(); speed = 0; }));
  addEventListener("hashchange", arrive);
  // Amb el teclat, el focus porta a l'escena de l'enllaç
  layers.forEach((L) => L.el.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible") && !L.el.classList.contains("is-live")) goTo(L === LAND ? 0 : L.from + .45); }));
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX; mouse.ty = e.clientY; if (!mouse.on) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = 1; } });
    document.addEventListener("mouseleave", () => (mouse.on = 0));
  }

  const loop = (ms) => {
    requestAnimationFrame(loop);
    const dt = Math.min((ms - last) / 1000, .05); last = ms;
    if (frozen !== null) { pos = target(); draw(pos, +frozen, 0); return; }
    slide(dt);
    if (scrollY > story.offsetHeight) { pos = target(); speed = 0; return; } // ja no es veu
    time += dt;
    const w = 8, x = pos - target(), q = (speed + w * x) * dt, f = Math.exp(-w * dt); // molla amb esmorteïment crític
    speed = (speed - w * q) * f; let next = target() + (x + q) * f;
    if (!jump) { // dit, teclat o barra: el recorregut tampoc no corre més del compte
      const top = Math.max(1.1, Math.abs(target() - pos) * .9) * dt, go = clamp(next - pos, -top, top);
      if (go !== next - pos) { next = pos + go; speed = go / dt; }
    }
    pos = next;
    // Si l'equip va just, baixa la resolució del dibuix
    slow += dt; if (++frames === 45) { if (slow / 45 > .022 && quality > .5) { quality *= .8; resize(); } frames = slow = 0; }
    if (pos > .5) drop();
    if (pos < .95) pile.run(dt);
    draw(pos, time, dt);
  };
  requestAnimationFrame(loop);
})();
