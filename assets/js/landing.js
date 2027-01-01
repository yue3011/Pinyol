/* PINYOL · fons líquid de la portada.
   Cada grup són 4 cercles que es reorganitzen per dibuixar les formes de la marca i es fonen entre ells. */
(() => {
  const canvas = document.querySelector(".landing-canvas");
  const center = document.querySelector(".landing-center");
  const gl = canvas && canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return; // sense WebGL queda el fons llis de CSS

  const S = 2 * Math.SQRT2, Q = Math.SQRT2; // distància entre cercles units, en radis
  const SHAPES = [
    [[0, 0]],
    [[0, 0], [S, 0]],
    [[0, 0], [0, S], [S, S]],
    [[0, 0], [2, 2], [2 + S, 2], [4 + S, 0]],
    [[0, 0], [Q, -Q], [S, 0]],
    [[0, 0], [S, 0], [S + 2, 2]],
    [[0, 0], [2, 0], [2, 2], [0, 2]],
    [[0, 0], [S, 0], [2 * S, 0]],
  ].map((pts) => {
    const mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
    const mx = mid(0), my = mid(1);
    // els cercles que una forma no fa servir s'amaguen dins de l'últim (radi negatiu)
    return [0, 1, 2, 3].map((i) => { const p = pts[Math.min(i, pts.length - 1)]; return [p[0] - mx, p[1] - my, i < pts.length ? 1 : -1]; });
  });

  const css = getComputedStyle(document.documentElement);
  const rgb = (name) => { const h = css.getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
  const COLORS = ["--rose", "--beige", "--clay", "--olive", "--mauve", "--taupe", "--rose", "--clay"].map(rgb);
  const WIDE = [[.09, .2], [.36, .07], [.67, .09], [.93, .24], [.92, .74], [.66, .93], [.35, .92], [.08, .76]];
  const TALL = [[.14, .06], [.84, .11], [.36, .24], [.92, .31], [.1, .72], [.78, .76], [.3, .9], [.88, .96]];
  const N = COLORS.length;

  const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const fs = `precision highp float;
    uniform vec2 res; uniform float r; uniform vec3 c[${N * 4}]; uniform vec3 col[${N}]; uniform vec3 bg; uniform vec3 mouse; uniform vec4 safe;
    float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
    void main(){
      vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
      float k = 1.9 * r, d = 1e5, w = 0.; vec3 tint = vec3(0.);
      for (int g = 0; g < ${N}; g++) {
        float e = 1e5;
        for (int i = 0; i < 4; i++) { vec3 q = c[g * 4 + i]; e = smin(e, length(p - q.xy) - q.z, k); }
        float m = exp(-2.4 * max(e, -2. * r) / r); tint += col[g] * m; w += m;
        d = smin(d, e, k);
      }
      if (mouse.z > 0.) d = smin(d, length(p - mouse.xy) - mouse.z, k);
      vec2 b = abs(p - safe.xy) - safe.zw;                       // deixa lliure el logo
      float box = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - r * .6;
      d = -smin(-d, box, r);
      gl_FragColor = vec4(mix(tint / max(w, 1e-20), bg, smoothstep(-.8, .8, d)), 1.);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  const u = (n) => gl.getUniformLocation(prog, n);
  const U = { res: u("res"), r: u("r"), c: u("c"), col: u("col"), bg: u("bg"), mouse: u("mouse"), safe: u("safe") };
  gl.uniform3fv(U.col, COLORS.flat()); gl.uniform3fv(U.bg, rgb("--wine"));

  let W, H, dpr, R, spots;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const tall = H > W;
    spots = tall ? TALL : WIDE;
    R = tall ? Math.min(W * .088, H * .048) : Math.min(W * .041, H * .07);
    const b = center.getBoundingClientRect(), o = canvas.getBoundingClientRect();
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform1f(U.r, R * dpr);
    gl.uniform4f(U.safe, (b.left - o.left + b.width / 2) * dpr, (b.top - o.top + b.height / 2) * dpr, b.width / 2 * dpr, b.height / 2 * dpr);
  };

  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, r: 0, on: 0 };
  const PERIOD = 5.5, data = new Float32Array(N * 12);
  const draw = (t) => {
    for (let g = 0; g < N; g++) {
      const time = t / PERIOD + g * .37, step = Math.floor(time), f = time - step;
      const from = SHAPES[(step * 3 + g) % 8], to = SHAPES[(step * 3 + 3 + g) % 8]; // recorre les 8 formes
      const a = Math.sin(t * .11 + g * 2.1) * .5, ca = Math.cos(a), sa = Math.sin(a);
      const ox = spots[g][0] * W + Math.sin(t * .23 + g * 1.7) * R * 1.3, oy = spots[g][1] * H + Math.cos(t * .19 + g * 2.3) * R * 1.1;
      for (let i = 0; i < 4; i++) {
        const q = (f - .35 - i * .06) / .45, e = ease(q), A = from[i], B = to[i];
        const er = ease(B[2] > A[2] ? q * 2 : q * 2 - 1); // creix abans de sortir i s'encongeix després d'arribar
        const x = (A[0] + (B[0] - A[0]) * e) * R, y = (A[1] + (B[1] - A[1]) * e) * R;
        data.set([(ox + x * ca - y * sa) * dpr, (oy + x * sa + y * ca) * dpr, (A[2] + (B[2] - A[2]) * er) * R * dpr], (g * 4 + i) * 3);
      }
    }
    mouse.x += (mouse.tx - mouse.x) * .1; mouse.y += (mouse.ty - mouse.y) * .1; mouse.r += (mouse.on - mouse.r) * .08;
    gl.uniform3fv(U.c, data);
    gl.uniform3f(U.mouse, mouse.x * dpr, mouse.y * dpr, mouse.r > .02 ? mouse.r * R * .8 * dpr : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  resize();
  new ResizeObserver(() => { resize(); if (still) draw(2); }).observe(canvas);
  document.fonts?.ready.then(() => { resize(); if (still) draw(2); });
  if (still) { draw(2); return; }
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (e) => { mouse.tx = e.clientX; mouse.ty = e.clientY; if (!mouse.on) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = 1; } });
    document.addEventListener("mouseleave", () => (mouse.on = 0));
  }
  const loop = (ms) => { draw(ms / 1000 + 2); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
})();
