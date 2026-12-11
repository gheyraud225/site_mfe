/* MFE Neuchâtel — scripts du site (aucune dépendance).
   Tout le contenu reste accessible sans JavaScript : ce fichier n'ajoute que
   le menu mobile, la recherche des communiqués, la copie et les animations. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.documentElement.classList.add("js");

  /* Annonces pour les lecteurs d'écran -------------------------------------- */
  const liveRegion = document.createElement("div");
  liveRegion.className = "sr-only";
  liveRegion.setAttribute("aria-live", "polite");
  document.body.appendChild(liveRegion);
  const announce = (msg) => {
    liveRegion.textContent = "";
    window.setTimeout(() => { liveRegion.textContent = msg; }, 50);
  };

  /* Année du pied de page ---------------------------------------------------- */
  $$("[data-year]").forEach((el) => { el.textContent = String(new Date().getFullYear()); });

  /* En-tête : ombre au défilement -------------------------------------------- */
  const header = $("[data-header]");
  if (header) {
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* Menu mobile -------------------------------------------------------------- */
  const toggle = $("[data-nav-toggle]");
  const nav = $("[data-nav]");
  if (toggle && nav) {
    const setOpen = (open) => {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
      toggle.querySelector(".nav-toggle__label").textContent = open ? "Fermer" : "Menu";
    };
    toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener("click", (e) => {
      if (nav.classList.contains("is-open") && !e.target.closest("[data-header]")) setOpen(false);
    });
    window.matchMedia("(min-width: 1021px)").addEventListener("change", (mq) => { if (mq.matches) setOpen(false); });
  }

  /* Copie dans le presse-papiers ---------------------------------------------- */
  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  };
  const flash = (btn, label) => {
    const use = btn.querySelector("use");
    const icon = use && use.getAttribute("href");
    const span = btn.querySelector("span");
    const text = span && span.textContent;
    btn.classList.add("is-done");
    if (use) use.setAttribute("href", "#i-check");
    if (span) span.textContent = label;
    announce(label);
    window.setTimeout(() => {
      btn.classList.remove("is-done");
      if (use) use.setAttribute("href", icon);
      if (span) span.textContent = text;
    }, 2000);
  };
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy], [data-copy-link]");
    if (!btn) return;
    if (btn.hasAttribute("data-copy")) {
      if (await copyText(btn.dataset.copy)) flash(btn, "Adresse copiée");
    } else {
      const url = location.origin + location.pathname + btn.dataset.copyLink;
      if (await copyText(url)) flash(btn, "Lien copié");
    }
  });

  /* Apparition au défilement (seulement sous la ligne de flottaison) ----------- */
  if (!reduceMotion && "IntersectionObserver" in window) {
    const targets = $$(
      ".section__head, .org-card, .pillar, .timeline__item, .news-card, .cta, .contact-card, .hotline, .link-card, .members-card"
    ).filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        io.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    targets.forEach((el) => {
      const siblings = el.parentElement ? Array.from(el.parentElement.children) : [];
      const index = Math.max(0, siblings.indexOf(el));
      el.style.setProperty("--reveal-delay", `${Math.min(index, 4) * 80}ms`);
      el.setAttribute("data-reveal", "");
      io.observe(el);
    });
  }

  /* Communiqués : recherche, filtres et navigation par année ----------------- */
  const results = $("[data-press-results]");
  if (!results) return;

  const toolbar = $("[data-press-toolbar]");
  const search = $("[data-press-search]");
  const chips = $$("[data-press-chips] .chip");
  const countEl = $("[data-press-count]");
  const empty = $("[data-press-empty]");
  const items = $$(".press-item", results);
  const groups = $$("[data-year-group]", results);
  const yearLinks = $$("[data-year-link]");
  const total = items.length;

  const normalise = (s) =>
    s.replace(/[\u2018\u2019]/g, "'").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const params = new URLSearchParams(location.search);
  const state = { theme: params.get("theme") || "", query: params.get("q") || "" };
  if (!chips.some((c) => c.dataset.theme === state.theme)) state.theme = "";

  toolbar.hidden = false;
  search.value = state.query;

  const syncUrl = () => {
    const p = new URLSearchParams();
    if (state.theme) p.set("theme", state.theme);
    if (state.query) p.set("q", state.query);
    const qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? `?${qs}` : "") + location.hash);
  };

  const apply = ({ updateUrl = true } = {}) => {
    const tokens = normalise(state.query).split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach((item) => {
      const okTheme = !state.theme || item.dataset.themes.split(" ").includes(state.theme);
      const hay = item.dataset.search;
      const okQuery = tokens.every((t) => hay.includes(t));
      item.hidden = !(okTheme && okQuery);
      if (!item.hidden) shown += 1;
    });
    groups.forEach((g) => {
      const visible = $$(".press-item", g).some((i) => !i.hidden);
      g.hidden = !visible;
      const year = g.querySelector(".year-group__title").textContent.trim();
      const link = yearLinks.find((a) => a.dataset.yearLink === year);
      if (link) link.parentElement.classList.toggle("is-empty", !visible);
    });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.theme === state.theme)));
    empty.hidden = shown !== 0;
    const filtered = state.theme || tokens.length;
    countEl.textContent = !filtered
      ? `${total} communiqués, du plus récent au plus ancien`
      : `${shown} communiqué${shown > 1 ? "s" : ""} sur ${total}`;
    if (updateUrl) syncUrl();
  };

  let timer;
  search.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { state.query = search.value; apply(); }, 120);
  });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && search.value) { search.value = ""; state.query = ""; apply(); }
  });
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      window.clearTimeout(timer);
      state.query = search.value;
      state.theme = chip.dataset.theme === state.theme ? "" : chip.dataset.theme;
      apply();
      announce(countEl.textContent);
    });
  });
  $("[data-press-reset]").addEventListener("click", () => {
    state.theme = "";
    state.query = "";
    search.value = "";
    apply();
    search.focus();
  });

  apply({ updateUrl: false });

  // Lien direct vers un communiqué (ex. depuis une ancienne adresse du site)
  const highlight = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = id && document.getElementById(id);
    $$(".press-item.is-highlighted").forEach((el) => el.classList.remove("is-highlighted"));
    if (target && target.classList.contains("press-item")) {
      if (target.hidden) { state.theme = ""; state.query = ""; search.value = ""; apply(); }
      target.classList.add("is-highlighted");
      target.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    }
  };
  window.addEventListener("hashchange", highlight);
  if (location.hash) window.requestAnimationFrame(highlight);

  // Année courante dans la navigation latérale
  if ("IntersectionObserver" in window && yearLinks.length) {
    const yio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const year = entry.target.querySelector(".year-group__title").textContent.trim();
        yearLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.yearLink === year));
      });
    }, { rootMargin: "-35% 0px -60% 0px" });
    groups.forEach((g) => yio.observe(g));
  }
})();
