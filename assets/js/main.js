/* PINYOL · interaccions i animacions */
(() => {
  const doc = document.documentElement;
  doc.classList.add("js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---- Transició entre pàgines (cortina) ---- */
  const curtain = document.createElement("div");
  curtain.className = "curtain";
  curtain.innerHTML = '<svg aria-hidden="true"><use href="assets/img/sprite.svg#seed"></use></svg>';
  document.body.appendChild(curtain);
  const reveal = () => requestAnimationFrame(() => curtain.classList.add("is-out"));
  if (reduce) curtain.remove(); else reveal();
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
    setTimeout(() => (location.href = a.href), 480);
  });

  /* ---- Capçalera i barra de progrés ---- */
  const header = $(".site-header");
  const bar = $(".progress");
  const parallax = $$("[data-parallax]");
  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    header && header.classList.toggle("is-scrolled", y > 20);
    if (bar) bar.style.transform = `scaleX(${y / Math.max(1, doc.scrollHeight - innerHeight)})`;
    if (!reduce) parallax.forEach((el) => {
      const speed = parseFloat(el.dataset.parallax) || 0.1;
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - innerHeight / 2) * speed;
      el.style.translate = `0 ${offset.toFixed(1)}px`;
    });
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
  $$(".nav-links a").forEach((a) => a.addEventListener("click", () => document.body.classList.remove("menu-open")));

  /* ---- Títols paraula a paraula ---- */
  $$("[data-split]").forEach((el) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const w = document.createElement("span");
            w.className = "w";
            w.innerHTML = `<span style="--i:${i++}">${part}</span>`;
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
    el.classList.add("split");
  });

  /* ---- Aparicions en fer scroll ---- */
  $$("[data-stagger]").forEach((group) => {
    const step = parseFloat(group.dataset.stagger) || 0.1;
    [...group.children].forEach((c, i) => {
      if (!c.hasAttribute("data-reveal")) c.setAttribute("data-reveal", "");
      c.style.setProperty("--d", `${(i * step).toFixed(2)}s`);
    });
  });
  const targets = $$("[data-reveal], [data-split], [data-count]");
  if ("IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add("is-visible");
        // En un carrusel, les targetes amagades a la dreta també han d'aparèixer
        if (en.target.parentElement?.matches(".card-row")) [...en.target.parentElement.children].forEach((c) => { c.classList.add("is-visible"); io.unobserve(c); });
        if (en.target.hasAttribute("data-count")) countUp(en.target);
        io.unobserve(en.target);
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    targets.forEach((t) => io.observe(t));
  } else {
    targets.forEach((t) => { t.classList.add("is-visible"); if (t.hasAttribute("data-count")) t.textContent = t.dataset.count + (t.dataset.suffix || ""); });
  }
  function countUp(el) {
    const end = parseFloat(el.dataset.count); const suffix = el.dataset.suffix || ""; const t0 = performance.now(); const dur = 1600;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur); const eased = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(end * eased) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---- Carrusel de targetes ---- */
  $$("[data-carousel]").forEach((wrap) => {
    const row = $(".card-row", wrap);
    const go = (dir) => row.scrollBy({ left: dir * (row.firstElementChild.offsetWidth + 28), behavior: "smooth" });
    $(".prev", wrap)?.addEventListener("click", () => go(-1));
    $(".next", wrap)?.addEventListener("click", () => go(1));
  });

  /* ---- Preferits ---- */
  $$(".fav").forEach((b) => b.addEventListener("click", (e) => {
    e.preventDefault();
    const on = b.classList.toggle("is-on");
    b.setAttribute("aria-pressed", on);
  }));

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
      cards.forEach((c, i) => {
        const ok = (cat === "tots" || c.dataset.cat === cat) && (!q || c.textContent.toLowerCase().includes(q));
        const wasHidden = c.classList.contains("is-hidden");
        c.classList.toggle("is-hidden", !ok);
        if (ok) {
          shown++;
          c.classList.remove("is-entering");
          c.style.animationDelay = `${(shown - 1) * 0.06}s`;
          void c.offsetWidth;
          c.classList.add("is-entering");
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
    const note = $(".form-note", f.parentElement) || $(".form-note", f);
    const input = $("input[type=email]", f);
    if (!input.value || !input.checkValidity()) { input.focus(); if (note) note.textContent = "Escriu un correu vàlid, si us plau."; return; }
    if (note) note.textContent = "Gràcies! T'has subscrit correctament ✦";
    f.reset();
  }));

  /* ---- Formulari de contacte ---- */
  const cform = $("#contact-form");
  if (cform) {
    cform.addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = true;
      $$("[required]", cform).forEach((inp) => {
        const field = inp.closest(".field");
        const bad = !inp.checkValidity();
        if (field) { field.classList.remove("invalid"); if (bad) { void field.offsetWidth; field.classList.add("invalid"); } }
        if (bad) ok = false;
      });
      if (!ok) { $(".invalid input, .invalid textarea, [required]:invalid", cform)?.focus(); return; }
      // TODO: connecta aquí el servei d'enviament (p. ex. Formspree) quan vulguis rebre els missatges.
      cform.closest(".form-card").classList.add("is-sent");
      window.scrollTo({ top: cform.closest(".form-card").offsetTop - 120, behavior: "smooth" });
    });
    $$("input, textarea", cform).forEach((i) => i.addEventListener("input", () => i.closest(".field")?.classList.remove("invalid")));
    $("[data-reset]")?.addEventListener("click", () => { cform.reset(); cform.closest(".form-card").classList.remove("is-sent"); });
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

  /* ---- Inclinació suau de les targetes amb el ratolí ---- */
  if (!reduce && matchMedia("(hover: hover)").matches) {
    $$("[data-tilt]").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-8px)`;
      });
      el.addEventListener("mouseleave", () => (el.style.transform = ""));
    });
  }

  /* ---- Any actual al peu ---- */
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
})();
