/* PINYOL · fons de formes (portada)
   Rajoles de punts arrodonits, unides a l'atzar. En passar el ratolí,
   els punts propers es fonen entre ells (efecte "mesh"). */
(() => {
  const canvas = document.querySelector("[data-blobs]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const host = canvas.parentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const INK = "10, 10, 10";
  const ALPHA = 0.075;          // opacitat del fons (baixa perquè el text es llegeixi)
  const TILE = 3;               // punts per costat de cada rajola
  const HOVER_R = 170;          // radi d'influència del ratolí (px)

  let W = 0, H = 0, dpr = 1, cell = 0, r = 0;
  let dots = [], links = [];
  const mouse = { x: -9999, y: -9999, active: false };
  const ghost = { x: 0, y: 0, t: Math.random() * 100 };
  const rand = (a, b) => a + Math.random() * (b - a);

  function build() {
    const rect = host.getBoundingClientRect();
    W = rect.width; H = rect.height; dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    cell = Math.max(26, Math.min(46, W / 34));
    r = cell * 0.42;
    dots = []; links = [];
    const step = TILE + 1;                       // rajola + 1 cel·la de separació
    const cols = Math.ceil(W / cell / step) + 1, rows = Math.ceil(H / cell / step) + 1;
    const offX = (W - (cols * step - 1) * cell) / 2, offY = (H - (rows * step - 1) * cell) / 2;
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
      if (Math.random() < 0.18) continue;        // forats perquè no sigui una graella perfecta
      const grid = [];
      const pLink = rand(0.2, 0.6);              // cada rajola té el seu "caràcter"
      for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
        const d = {
          x: offX + (tx * step + i) * cell + cell / 2,
          y: offY + (ty * step + j) * cell + cell / 2,
          base: Math.random() < 0.82 ? 1 : 0, v: 0, target: 0,
        };
        d.v = d.base; grid[j * TILE + i] = d; dots.push(d);
      }
      for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
        const a = grid[j * TILE + i];
        const add = (b) => {
          const base = a.base && b.base && Math.random() < pLink ? 1 : 0;
          links.push({ a, b, base, v: base });
        };
        if (i < TILE - 1) add(grid[j * TILE + i + 1]);
        if (j < TILE - 1) add(grid[(j + 1) * TILE + i]);
      }
    }
  }

  // Pont entre dos punts: t=0 res, t=1 càpsula sencera (amb "cintura" que s'eixampla)
  function bridge(a, b, t) {
    if (t <= 0.01) return;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const waist = r * t;
    const k = 2 * waist - r;                    // punt de control perquè la corba passi per la cintura
    ctx.beginPath();
    ctx.moveTo(a.x + nx * r, a.y + ny * r);
    ctx.quadraticCurveTo(mx + nx * k, my + ny * k, b.x + nx * r, b.y + ny * r);
    ctx.lineTo(b.x - nx * r, b.y - ny * r);
    ctx.quadraticCurveTo(mx - nx * k, my - ny * k, a.x - nx * r, a.y - ny * r);
    ctx.closePath();
    ctx.fill();
  }

  function frame(time) {
    // Sense ratolí (mòbil o fora de la portada), un "cursor fantasma" passeja a poc a poc
    ghost.t += 0.0035;
    ghost.x = W * (0.5 + 0.38 * Math.sin(ghost.t * 1.3));
    ghost.y = H * (0.5 + 0.34 * Math.sin(ghost.t * 0.9 + 1.7));
    const px = mouse.active ? mouse.x : ghost.x, py = mouse.active ? mouse.y : ghost.y;

    const near = (x, y) => {
      const d = Math.hypot(x - px, y - py);
      return d < HOVER_R ? 1 - d / HOVER_R : 0;
    };
    for (const d of dots) {
      d.target = Math.max(d.base, near(d.x, d.y) > 0.05 ? 1 : 0);
      d.v += (d.target - d.v) * 0.12;
    }
    for (const l of links) {
      const n = near((l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2);
      const t = Math.max(l.base, Math.min(1, n * 1.6)) * Math.min(l.a.v, l.b.v);
      l.v += (t - l.v) * 0.1;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = `rgba(${INK}, 1)`;
    // Es dibuixa tot opac i es fa transparent d'un cop (així les unions no fan ombres més fosques)
    for (const d of dots) if (d.v > 0.02) { ctx.beginPath(); ctx.arc(d.x, d.y, r * d.v, 0, Math.PI * 2); ctx.fill(); }
    for (const l of links) bridge(l.a, l.b, l.v);
    if (!reduce) requestAnimationFrame(frame);
  }

  canvas.style.opacity = ALPHA;
  host.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top; mouse.active = true;
  });
  host.addEventListener("pointerleave", () => { mouse.active = false; });
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { build(); if (reduce) frame(); }, 150); });
  build();
  if (reduce) frame(); else requestAnimationFrame(frame);
})();
