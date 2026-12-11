/* MFE Neuchâtel — scripts du site (aucune dépendance).
   Tout le contenu reste accessible sans JavaScript : ce fichier ajoute le menu
   de tablette, les feuilles de la barre d'onglets (téléphone), « Lire la suite »,
   le partage, la recherche des communiqués et quelques animations. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = window.matchMedia("(max-width: 760px)");
  const scrollBehavior = reduceMotion ? "auto" : "smooth";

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

  /* Menu déroulant (tablette) ------------------------------------------------- */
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
    const closeMenu = (mq) => { if (mq.matches) setOpen(false); };
    window.matchMedia("(min-width: 1021px)").addEventListener("change", closeMenu);
    phone.addEventListener("change", closeMenu);
  }

  /* Feuilles qui montent du bas (Urgences, Menu, Filtres) --------------------- */
  const sheets = $$("dialog.sheet");
  let opener = null;
  const openSheet = (dialog, trigger) => {
    if (!dialog || dialog.open) return;
    opener = trigger || document.activeElement;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
  };
  const closeSheet = (dialog) => {
    if (!dialog || !dialog.open) return;
    if (typeof dialog.close === "function") dialog.close();
    else { dialog.removeAttribute("open"); dialog.dispatchEvent(new Event("close")); }
  };
  $$("[data-sheet-open]").forEach((btn) => btn.setAttribute("aria-expanded", "false"));
  sheets.forEach((dialog) => {
    // Un toucher sur le fond assombri ferme la feuille
    dialog.addEventListener("click", (e) => { if (e.target === dialog) closeSheet(dialog); });
    dialog.addEventListener("close", () => {
      $$(`[aria-controls="${dialog.id}"]`).forEach((btn) => btn.setAttribute("aria-expanded", "false"));
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
      opener = null;
    });
  });
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-sheet-open]");
    if (trigger) {
      e.preventDefault();
      openSheet(document.getElementById(trigger.dataset.sheetOpen), trigger);
      return;
    }
    const closer = e.target.closest("[data-sheet-close]");
    if (closer) { closeSheet(closer.closest("dialog")); return; }
    const link = e.target.closest("dialog.sheet a[href]");
    if (link) closeSheet(link.closest("dialog")); // la navigation suit son cours
  });
  phone.addEventListener("change", (mq) => { if (!mq.matches) sheets.forEach(closeSheet); });

  /* Onglet de la page courante : retour en haut ------------------------------- */
  $$("[data-tab]").forEach((tab) => {
    tab.addEventListener("click", (e) => {
      if (tab.getAttribute("aria-current") !== "page") return;
      if (new URL(tab.href).pathname !== location.pathname) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: scrollBehavior });
    });
  });

  /* Copie dans le presse-papiers et partage ----------------------------------- */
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
  // Menu de partage du téléphone si disponible, sinon copie du lien
  const nativeShare = typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
  document.addEventListener("click", async (e) => {
    const copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      if (await copyText(copyBtn.dataset.copy)) flash(copyBtn, "Adresse copiée");
      return;
    }
    const shareBtn = e.target.closest("[data-share]");
    if (!shareBtn) return;
    const url = location.origin + location.pathname + shareBtn.dataset.share;
    const heading = shareBtn.closest("article") && shareBtn.closest("article").querySelector("h3");
    if (nativeShare) {
      try {
        await navigator.share({ title: heading ? heading.textContent.trim() : document.title, url });
      } catch { /* partage annulé */ }
      return;
    }
    if (await copyText(url)) flash(shareBtn, "Lien copié");
  });

  /* « Lire la suite » : textes repliés sur téléphone ----------------------------- */
  const moreBlocks = $$("[data-more]");
  const moreButtons = new Map();
  const setMore = (block, expand) => {
    const btn = moreButtons.get(block);
    block.classList.toggle("is-collapsed", !expand);
    if (!btn) return;
    btn.setAttribute("aria-expanded", String(expand));
    btn.querySelector("span").textContent = expand ? "Réduire" : "Lire la suite";
  };
  const setupMore = () => {
    moreBlocks.forEach((block) => {
      let btn = moreButtons.get(block);
      if (!phone.matches) {
        block.classList.remove("is-collapsed");
        if (btn) btn.hidden = true;
        return;
      }
      if (btn && btn.getAttribute("aria-expanded") === "true") { btn.hidden = false; return; }
      // Replier seulement s'il y a vraiment quelque chose à cacher (plus d'une ligne)
      block.classList.remove("is-collapsed");
      const rest = Array.from(block.children).slice(1).reduce((h, el) => h + el.offsetHeight, 0);
      block.classList.add("is-collapsed");
      const first = block.firstElementChild;
      const needed = rest > 48 || (first && first.scrollHeight > first.clientHeight + 2);
      if (!needed) {
        block.classList.remove("is-collapsed");
        if (btn) btn.hidden = true;
        return;
      }
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "more-btn";
        btn.setAttribute("aria-controls", block.id);
        btn.setAttribute("aria-expanded", "false");
        btn.innerHTML = '<span>Lire la suite</span><svg class="icon" aria-hidden="true"><use href="#i-chevron"></use></svg>';
        btn.addEventListener("click", () => setMore(block, btn.getAttribute("aria-expanded") !== "true"));
        block.after(btn);
        moreButtons.set(block, btn);
      }
      btn.hidden = false;
    });
  };
  setupMore();
  phone.addEventListener("change", setupMore);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setupMore);

  /* Apparition au défilement (grand écran, sous la ligne de flottaison) --------- */
  if (!reduceMotion && !phone.matches && "IntersectionObserver" in window) {
    const targets = $$(
      ".section__head, .org, .missions, .quote, .timeline__item, .news-item, .cta, .contact-card, .call-list--page > li, .link-card, .members-card"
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
  const controls = $("[data-press-controls]");
  const sheetBody = $("[data-press-sheet-body]");
  const bar = $("[data-press-bar]");
  const strip = $("[data-year-strip]");
  const badge = $("[data-press-badge]");
  const applyBtn = $("[data-press-apply]");
  const clearBtn = $("[data-press-clear]");
  const search = $("[data-press-search]");
  const chips = $$("[data-press-chips] .chip");
  const countEl = $("[data-press-count]");
  const empty = $("[data-press-empty]");
  const items = $$(".press-item", results);
  const groups = $$("[data-year-group]", results);
  const yearLinks = $$("[data-year-link]");
  const total = items.length;

  const normalise = (s) =>
    s.replace(/[‘’]/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const params = new URLSearchParams(location.search);
  const state = { theme: params.get("theme") || "", query: params.get("q") || "" };
  if (!chips.some((c) => c.dataset.theme === state.theme)) state.theme = "";

  toolbar.hidden = false;
  bar.hidden = false;
  search.value = state.query;

  // Sur téléphone, la recherche et les thèmes passent dans la feuille « Filtrer »
  const placeControls = () => {
    if (phone.matches) {
      if (controls.parentElement !== sheetBody) sheetBody.append(controls);
    } else if (controls.parentElement !== toolbar) {
      toolbar.prepend(controls);
    }
  };
  placeControls();
  phone.addEventListener("change", placeControls);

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
      yearLinks
        .filter((a) => a.dataset.yearLink === g.dataset.yearGroup)
        .forEach((a) => a.parentElement.classList.toggle("is-empty", !visible));
    });
    // L'année mise en évidence doit rester une année affichée
    const current = yearLinks.find((a) => a.classList.contains("is-active"));
    if (current && current.parentElement.classList.contains("is-empty")) {
      const firstShown = groups.find((g) => !g.hidden);
      yearLinks.forEach((a) => a.classList.toggle("is-active", !!firstShown && a.dataset.yearLink === firstShown.dataset.yearGroup));
    }
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.theme === state.theme)));
    empty.hidden = shown !== 0;
    const active = (state.theme ? 1 : 0) + (tokens.length ? 1 : 0);
    countEl.textContent = !active
      ? `${total} communiqués, du plus récent au plus ancien`
      : `${shown} communiqué${shown > 1 ? "s" : ""} sur ${total}`;
    clearBtn.hidden = !active || shown === 0;
    badge.hidden = !active;
    badge.textContent = String(active);
    applyBtn.textContent = shown === 0
      ? "Aucun résultat"
      : `Voir ${shown === total ? "les" : shown} communiqué${shown > 1 ? "s" : ""}`;
    if (updateUrl) syncUrl();
  };

  const reset = () => {
    window.clearTimeout(timer);
    state.theme = "";
    state.query = "";
    search.value = "";
    apply();
  };

  let timer;
  search.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { state.query = search.value; apply(); }, 120);
  });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && search.value) {
      e.preventDefault();
      search.value = "";
      state.query = "";
      apply();
    } else if (e.key === "Enter" && search.closest("dialog")) {
      e.preventDefault();
      window.clearTimeout(timer);
      state.query = search.value;
      apply();
      closeSheet(search.closest("dialog"));
    }
  });
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      window.clearTimeout(timer);
      state.query = search.value;
      state.theme = chip.dataset.theme === state.theme ? "" : chip.dataset.theme;
      apply();
    });
  });
  $("[data-press-reset]").addEventListener("click", () => { reset(); search.focus(); });
  clearBtn.addEventListener("click", () => { reset(); announce(countEl.textContent); });
  // Après « Voir les communiqués », revenir en haut de la liste si on l'avait dépassée
  applyBtn.addEventListener("click", () => {
    window.clearTimeout(timer);
    state.query = search.value;
    apply();
    if (results.getBoundingClientRect().top < 0) results.scrollIntoView({ block: "start", behavior: scrollBehavior });
  });

  apply({ updateUrl: false });

  // Lien direct vers un communiqué (ex. depuis une ancienne adresse du site)
  const highlight = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = id && document.getElementById(id);
    $$(".press-item.is-highlighted").forEach((el) => el.classList.remove("is-highlighted"));
    if (target && target.classList.contains("press-item")) {
      if (target.hidden) reset();
      const block = $("[data-more]", target);
      if (block && moreButtons.has(block)) setMore(block, true);
      target.classList.add("is-highlighted");
      target.scrollIntoView({ block: "start", behavior: scrollBehavior });
    }
  };
  window.addEventListener("hashchange", highlight);
  if (location.hash) window.requestAnimationFrame(highlight);

  // Année visible : mise en évidence dans la colonne et dans la bande d'années
  const revealInStrip = (link) => {
    if (!strip || !link || !phone.matches) return;
    const s = strip.getBoundingClientRect();
    const a = link.getBoundingClientRect();
    if (a.left < s.left + 8 || a.right > s.right - 32) {
      strip.scrollTo({ left: strip.scrollLeft + a.left - s.left - 16, behavior: scrollBehavior });
    }
  };
  if ("IntersectionObserver" in window && yearLinks.length) {
    const yio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const year = entry.target.dataset.yearGroup;
        yearLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.yearLink === year));
        revealInStrip(strip && $(`[data-year-link="${year}"]`, strip));
      });
    }, { rootMargin: "-35% 0px -60% 0px" });
    groups.forEach((g) => yio.observe(g));
    const firstYear = groups.find((g) => !g.hidden);
    if (firstYear) yearLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.yearLink === firstYear.dataset.yearGroup));
  }
})();
