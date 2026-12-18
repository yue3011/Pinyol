/* PINYOL · interaccions i animacions */
(() => {
  const doc = document.documentElement;
  doc.classList.add("js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---- Transició entre pàgines (cortina negra) ---- */
  const curtain = document.createElement("div");
  curtain.className = "curtain";
  document.body.appendChild(curtain);
  if (reduce) curtain.remove(); else requestAnimationFrame(() => curtain.classList.add("is-out"));
  window.addEventListener("pageshow", (e) => { if (e.persisted) { curtain.classList.remove("is-in", "from-bottom"); curtain.classList.add("is-out"); } });

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || reduce || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank") return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname === location.pathname || a.hasAttribute("download")) return;
    e.preventDefault();
    curtain.classList.remove("is-out");
    curtain.classList.add("from-bottom");
    void curtain.offsetWidth;
    curtain.classList.remove("from-bottom");
    curtain.classList.add("is-in");
    setTimeout(() => (location.href = a.href), 520);
  });

  /* ---- Capçalera, barra de progrés ---- */
  const header = $(".site-header");
  const bar = $(".progress");
  let lastY = window.scrollY, ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    if (header) {
      header.classList.toggle("is-scrolled", y > 10);
      header.classList.toggle("is-hidden", y > 300 && y > lastY && !document.body.classList.contains("menu-open"));
    }
    lastY = y;
    if (bar) bar.style.transform = `scaleX(${y / Math.max(1, doc.scrollHeight - innerHeight)})`;
    ticking = false;
  };
  window.addEventListener("scroll", () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
  onScroll();

  /* ---- Menú mòbil ---- */
  const toggle = $(".menu-toggle");
  toggle && toggle.addEventListener("click", () => {
    const open = document.body.classList.toggle("menu-open");
    toggle.setAttribute("aria-expanded", open);
  });

  /* ---- Títols paraula a paraula / lletra a lletra ---- */
  const splitText = (el, byLetter) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          const parts = byLetter ? [...n.textContent] : n.textContent.split(/(\s+)/);
          parts.forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const w = document.createElement("span");
            if (byLetter) { w.style.setProperty("--i", i++); w.textContent = part; }
            else { w.className = "w"; w.innerHTML = `<span style="--i:${i++}">${part}</span>`; }
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
  };
  $$("[data-split]").forEach((el) => { splitText(el, false); el.classList.add("split-words"); });
  $$("[data-letters]").forEach((el) => splitText(el, true));

  /* ---- Aparicions en fer scroll ---- */
  $$("[data-stagger]").forEach((group) => {
    const step = parseFloat(group.dataset.stagger) || 0.1;
    [...group.children].forEach((c, i) => {
      if (!c.hasAttribute("data-reveal")) c.setAttribute("data-reveal", "");
      c.style.setProperty("--d", `${(i * step).toFixed(2)}s`);
    });
  });
  const targets = $$("[data-reveal], [data-reveal-img], [data-split], [data-count], [data-letters]");
  if ("IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const t = en.target;
        t.classList.add("is-visible");
        if (t.hasAttribute("data-count")) countUp(t);
        io.unobserve(t);
        // En un carrusel, les targetes amagades a la dreta també han d'aparèixer
        if (t.parentElement?.matches(".card-row")) [...t.parentElement.children].forEach((c) => { c.classList.add("is-visible"); io.unobserve(c); });
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    targets.forEach((t) => io.observe(t));
  } else {
    targets.forEach((t) => { t.classList.add("is-visible"); if (t.hasAttribute("data-count")) t.textContent = t.dataset.count + (t.dataset.suffix || ""); });
  }
  function countUp(el) {
    const end = parseFloat(el.dataset.count), suffix = el.dataset.suffix || "", t0 = performance.now(), dur = 1800;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 4))) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---- Carrusel ---- */
  $$("[data-carousel]").forEach((wrap) => {
    const row = $(".card-row", wrap);
    const go = (dir) => row.scrollBy({ left: dir * (row.firstElementChild.offsetWidth + 24), behavior: "smooth" });
    $(".prev", wrap)?.addEventListener("click", () => go(-1));
    $(".next", wrap)?.addEventListener("click", () => go(1));
  });

  /* ---- Filtres de kits ---- */
  const grid = $("[data-filter-grid]");
  if (grid) {
    const cards = $$(".kit-card", grid);
    const chips = $$(".chip");
    const search = $("#kit-search");
    const empty = $(".empty");
    let cat = "tots";
    const apply = () => {
      const q = (search?.value || "").trim().toLowerCase();
      let shown = 0;
      cards.forEach((c) => {
        const ok = (cat === "tots" || c.dataset.cat === cat) && (!q || c.textContent.toLowerCase().includes(q));
        c.classList.toggle("is-hidden", !ok);
        if (ok) {
          c.classList.remove("is-entering");
          c.style.animationDelay = `${shown++ * 0.06}s`;
          void c.offsetWidth;
          c.classList.add("is-entering", "is-visible");
        }
      });
      empty?.classList.toggle("show", shown === 0);
    };
    chips.forEach((chip) => chip.addEventListener("click", () => {
      chips.forEach((c) => c.classList.toggle("is-active", c === chip));
      cat = chip.dataset.filter;
      apply();
    }));
    search?.addEventListener("input", apply);
  }

  /* ---- Butlletí ---- */
  $$("[data-newsletter]").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const note = f.parentElement.querySelector(".form-note");
    const input = $("input[type=email]", f);
    if (!input.value || !input.checkValidity()) { input.focus(); if (note) note.textContent = "Escriu un correu vàlid, si us plau."; return; }
    if (note) note.textContent = "Gràcies! T'has subscrit correctament.";
    f.reset();
  }));

  /* ---- Formulari de contacte ---- */
  const cform = $("#contact-form");
  if (cform) {
    const wrap = cform.closest(".form-wrap");
    cform.addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = true;
      $$("[required]", cform).forEach((inp) => {
        const field = inp.closest(".field");
        const bad = !inp.checkValidity();
        if (field) { field.classList.remove("invalid"); if (bad) { void field.offsetWidth; field.classList.add("invalid"); } }
        if (bad) ok = false;
      });
      if (!ok) { $("[required]:invalid", cform)?.focus(); return; }
      // TODO: connecteu aquí un servei d'enviament (p. ex. Formspree) per rebre els missatges.
      wrap.classList.add("is-sent");
      window.scrollTo({ top: wrap.getBoundingClientRect().top + scrollY - 140, behavior: "smooth" });
    });
    $$("input, textarea", cform).forEach((i) => i.addEventListener("input", () => i.closest(".field")?.classList.remove("invalid")));
    $("[data-reset]")?.addEventListener("click", () => { cform.reset(); wrap.classList.remove("is-sent"); });
  }

  /* ---- Preguntes freqüents ---- */
  $$(".faq-item").forEach((item) => {
    const q = $(".faq-q", item);
    q.addEventListener("click", () => {
      const open = !item.classList.contains("is-open");
      $$(".faq-item.is-open").forEach((o) => { o.classList.remove("is-open"); $(".faq-q", o).setAttribute("aria-expanded", "false"); });
      item.classList.toggle("is-open", open);
      q.setAttribute("aria-expanded", open);
    });
  });

  /* ---- Cursor seguidor (només amb ratolí) ---- */
  if (!reduce && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const cur = document.createElement("div");
    cur.className = "cursor";
    document.body.appendChild(cur);
    let x = 0, y = 0, cx = 0, cy = 0;
    addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; cur.classList.add("is-active"); });
    document.addEventListener("mouseleave", () => cur.classList.remove("is-active"));
    document.addEventListener("mouseover", (e) => cur.classList.toggle("is-hover", !!e.target.closest("a, button, .kit-card, label") && !e.target.closest(".pill-nav")));
    const loop = () => { cx += (x - cx) * 0.18; cy += (y - cy) * 0.18; cur.style.transform = `translate(${cx}px, ${cy}px)`; requestAnimationFrame(loop); };
    loop();
  }

  /* ---- Menú en pastilla: el fons blanc llisca d'un apartat a l'altre ---- */
  $$(".pill-nav").forEach((nav) => {
    const pill = document.createElement("span");
    pill.className = "nav-pill";
    pill.setAttribute("aria-hidden", "true");
    nav.prepend(pill);
    const links = $$("a", nav);
    const home = $("a[aria-current]", nav); // apartat actual: el fons hi torna quan surts
    let locked = null;
    const moveTo = (a) => {
      // Si encara no es veia, apareix directament al seu lloc (sense lliscar des de l'esquerra)
      if (!nav.classList.contains("has-pill")) { pill.style.transition = "opacity .3s"; requestAnimationFrame(() => requestAnimationFrame(() => (pill.style.transition = ""))); }
      nav.classList.add("has-pill");
      pill.style.width = a.offsetWidth + "px";
      pill.style.transform = `translateX(${a.offsetLeft}px)`;
      links.forEach((l) => l.classList.toggle("is-on", l === a));
    };
    links.forEach((a) => {
      a.addEventListener("mouseenter", () => { if (!locked) moveTo(a); });
      a.addEventListener("focus", () => moveTo(a));
      a.addEventListener("click", () => { locked = a; moveTo(a); });
    });
    nav.addEventListener("mouseleave", () => {
      if (locked) return;
      if (home) return moveTo(home);
      nav.classList.remove("has-pill");
      links.forEach((l) => l.classList.remove("is-on"));
    });
    addEventListener("pageshow", () => { locked = null; if (home) moveTo(home); });
    if (home) { moveTo(home); document.fonts?.ready.then(() => moveTo(home)); addEventListener("resize", () => moveTo(locked || home)); }
  });

  /* ---- Portada: obre els forats de la capa clara en carregar ---- */
  const landing = $(".landing");
  if (landing) requestAnimationFrame(() => requestAnimationFrame(() => landing.classList.add("is-ready")));

  /* ---- Any actual ---- */
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
})();
