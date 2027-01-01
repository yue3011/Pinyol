/* PINYOL · fons líquid de la portada.
   Cada forma de la marca té el seu color i el seu contorn exacte (cercles units per arcs del mateix radi).
   Suren a poc a poc i, quan dues es troben, es fonen: contorn i color. */
(() => {
  const canvas = document.querySelector(".landing-canvas");
  const center = document.querySelector(".landing-center");
  const gl = canvas && canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return; // sense WebGL queda el fons llis de CSS

  const S = 2 * Math.SQRT2, Q = Math.SQRT2; // distància entre cercles units, en radis
  // wide / tall: posició [x, y] i costat del logo on viu cada forma
  const FORMS = [
    { color: "--clay",  pts: [[0, 0], [S, 0], [S + 2, 2]],                  wide: [.30, .11, "top"],    tall: [.24, .09, "top"] },
    { color: "--mauve", pts: [[0, 0], [2, 2], [2 + S, 2], [4 + S, 0]],      wide: [.63, .12, "top"],    tall: [.56, .27, "top"] },
    { color: "--taupe", pts: [[0, 0], [Q, -Q], [S, 0]], closed: true,       wide: [.90, .25, "right"],  tall: [.84, .10, "top"] },
    { color: "--rose",  pts: [[0, 0], [2, 0], [2, 2], [0, 2]], closed: true, wide: [.90, .68, "right"], tall: [.80, .72, "bottom"] },
    { color: "--olive", pts: [[0, 0], [S, 0], [2 * S, 0]],                  wide: [.64, .90, "bottom"], tall: [.66, .90, "bottom"] },
    { color: "--sand",  pts: [[0, 0], [S, 0]],                              wide: [.34, .89, "bottom"], tall: [.32, .73, "bottom"] },
    { color: "--wine",  pts: [[0, 0], [0, S], [S, S]],                      wide: [.10, .50, "left"],   tall: [.14, .90, "bottom"] },
  ];
  const N = FORMS.length;
  FORMS.forEach((f) => {
    const mid = (k) => (Math.min(...f.pts.map((p) => p[k])) + Math.max(...f.pts.map((p) => p[k]))) / 2;
    const mx = mid(0), my = mid(1);
    f.pts = f.pts.map((p) => [p[0] - mx, p[1] - my]);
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
    let s = `float s${n}(vec2 p){float d=${P.map((c) => `length(p-${v(c)})`).reduce((a, b) => `min(${a},${b})`)}-1.;`;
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
    uniform vec2 res; uniform float r; uniform vec4 t[${N}]; uniform vec3 col[${N}]; uniform vec3 bg, dot; uniform vec3 mouse;
    float side(vec2 p, vec2 a, vec2 b){ vec2 e = b - a, q = p - a; return e.y * q.x - e.x * q.y; } // > 0: fora
    bool tri(vec2 p, vec2 a, vec2 b, vec2 c){ float x = side(p, a, b), y = side(p, b, c), z = side(p, c, a); return (x >= 0. && y >= 0. && z >= 0.) || (x <= 0. && y <= 0. && z <= 0.); }
    float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * h * k / 6.; }
    ${FORMS.map(shapeFn).join("\n")}
    vec2 loc(vec2 p, vec4 t){ vec2 q = (p - t.xy) / r; return vec2(q.x * t.z + q.y * t.w, q.y * t.z - q.x * t.w); }
    void main(){
      vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
      float d = 1e4, w = 0., e, m; vec3 c = vec3(0.);
      ${FORMS.map((_, i) => `e = s${i}(loc(p, t[${i}])); m = exp(-1.5 * clamp(e, -4., 40.)); c += col[${i}] * m; w += m; d = smin(d, e, 2.2);`).join("\n      ")}
      if (mouse.z > 0.) { e = length(p - mouse.xy) / r - mouse.z; m = exp(-1.5 * clamp(e, -4., 40.)); c += dot * m; w += m; d = smin(d, e, 2.2); }
      gl_FragColor = vec4(mix(c / max(w, 1e-36), bg, smoothstep(-.75, .75, d / AA)), 1.);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ["res", "r", "t", "col", "bg", "dot", "mouse"].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  const css = getComputedStyle(document.documentElement);
  const rgb = (name) => { const h = css.getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
  gl.uniform3fv(U.col, FORMS.flatMap((f) => rgb(f.color))); gl.uniform3fv(U.bg, rgb("--beige")); gl.uniform3fv(U.dot, rgb("--sand"));

  let W, H, dpr, R, key, box, quality = 1;
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4e6 / (W * H))) * quality;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    key = H > W ? "tall" : "wide";
    R = key === "tall" ? Math.min(W * .074, H * .038) : Math.min(W * .036, H * .06);
    const b = center.getBoundingClientRect(), g = R * 1.5; // marge lliure al voltant del logo
    box = { left: b.left - g, right: b.right + g, top: b.top - g, bottom: b.bottom + g };
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.r, R * dpr);
  };

  const soft = (x) => { const k = R * .5; return k * Math.log(1 + Math.exp(Math.min(x / k, 50))); }; // empeny sense cops
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, r: 0, on: 0 };
  const data = new Float32Array(N * 4);
  const draw = (t, dt = 0) => {
    FORMS.forEach((f, i) => {
      const [hx, hy, edge] = f[key], a = Math.sin(t * .13 + i * 1.9) * .32, ca = Math.cos(a), sa = Math.sin(a);
      const along = (Math.sin(t * .21 + i * 2.4) + Math.sin(t * .137 + i * 4.1) * .6) * R * 1.35, across = Math.sin(t * .17 + i * 1.3) * R * .7;
      const vertical = edge === "left" || edge === "right";
      let x = hx * W + (vertical ? across : along), y = hy * H + (vertical ? along : across);
      const xs = f.pts.map((p) => p[0] * ca - p[1] * sa), ys = f.pts.map((p) => p[0] * sa + p[1] * ca);
      if (edge === "top") y -= soft(y + Math.max(...ys) * R - box.top);
      if (edge === "bottom") y += soft(box.bottom - y - Math.min(...ys) * R);
      if (edge === "left") x -= soft(x + Math.max(...xs) * R - box.left);
      if (edge === "right") x += soft(box.right - x - Math.min(...xs) * R);
      data.set([x * dpr, y * dpr, ca, sa], i * 4);
    });
    const ease = 1 - Math.exp(-4 * dt), grow = 1 - Math.exp(-3 * dt);
    mouse.x += (mouse.tx - mouse.x) * ease; mouse.y += (mouse.ty - mouse.y) * ease; mouse.r += (mouse.on - mouse.r) * grow;
    gl.uniform4fv(U.t, data);
    gl.uniform3f(U.mouse, mouse.x * dpr, mouse.y * dpr, mouse.r > .03 ? mouse.r * .9 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const refresh = () => { resize(); if (still) draw(0); };
  refresh();
  new ResizeObserver(refresh).observe(canvas);
  new ResizeObserver(refresh).observe(center);
  if (still) return;
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX; mouse.ty = e.clientY; if (!mouse.on) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = 1; } });
    document.addEventListener("mouseleave", () => (mouse.on = 0));
  }
  const test = new URLSearchParams(location.search).get("t"); // ?t=12 congela l'animació en un instant
  if (test !== null) { draw(+test); return; }
  // El temps avança a passos petits: cap salt en tornar a la pestanya. Si l'equip va just, baixa la resolució.
  let t = 0, last = 0, frames = 0, slow = 0;
  const loop = (ms) => {
    const dt = Math.min((ms - last) / 1000, .05); last = ms; t += dt;
    slow += dt; if (++frames === 45) { if (slow / 45 > .022 && quality > .5) { quality *= .8; resize(); } frames = slow = 0; }
    draw(t, dt); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();
