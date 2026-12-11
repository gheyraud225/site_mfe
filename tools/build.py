#!/usr/bin/env python3
"""Générateur minimal du site MFE Neuchâtel (Python 3, sans dépendance).

Les pages HTML du dépôt sont la source : ce script ne fait que (re)remplir
les zones délimitées par des marqueurs, par exemple

    <!-- build:header -->  ...contenu généré...  <!-- /build:header -->

Il insère l'en-tête et le pied de page communs (tools/partials/), génère la
liste des communiqués à partir de tools/communiques.json, puis met à jour
sitemap.xml et les redirections des anciennes adresses WordPress (.htaccess).

Usage :  python3 tools/build.py          (régénère le site)
         python3 tools/build.py --check  (échoue si quelque chose n'est pas à jour)
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
SITE_URL = "https://www.medecinsdefamillene.ch/"
DOCS_DIR = "documents"

# Pages du site : chemin -> priorité dans le sitemap
PAGES = {
    "index.html": "1.0",
    "communiques-de-presse/index.html": "0.8",
    "contacts/index.html": "0.8",
    "liens-utiles/index.html": "0.6",
}
EXTRA_HTML = ["404.html"]

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre"]

# Anciennes adresses WordPress sans équivalent direct
LEGACY_REDIRECTS = {
    "politique-de-cookies-ue": "",
    "feed": "communiques-de-presse/",
    "comments/feed": "communiques-de-presse/",
    "category/communiques-de-presse": "communiques-de-presse/",
}
# Doublons de PDF supprimés -> fichier conservé
PDF_DUPLICATES = {
    "2020-03-24-CP-Acteurs-neuchatelois-sante-unis-face-au-COVID-19-1.pdf":
        "2020-03-24-CP-Acteurs-neuchatelois-sante-unis-face-au-COVID-19.pdf",
    # Ce fichier était lié par erreur au communiqué du 24.04.2014 : il est
    # identique au communiqué des résultats du 18.05.2014.
    "comm_MFNe_SNP_18.05.14-1.pdf": "comm_MFNe_SNP_18.05.14.pdf",
}

NNBSP = "\u202f"  # espace fine insécable


def typo(texte: str) -> str:
    """Typographie française : espaces fines insécables (: ; ? ! % « ») et milliers."""
    t = re.sub(r"\s+([:;?!%»])", NNBSP + r"\1", texte)
    t = re.sub(r"«\s+", "«" + NNBSP, t)
    t = re.sub(r"(?<=\d) (?=\d{3}\b)", NNBSP, t)
    return t


def esc(texte: str) -> str:
    return html.escape(typo(texte))


# --------------------------------------------------------------------------- utilitaires

def date_fr(iso: str) -> str:
    d = dt.date.fromisoformat(iso)
    jour = "1er" if d.day == 1 else str(d.day)
    return f"{jour}\u00a0{MOIS[d.month - 1]} {d.year}"


def normalise(texte: str) -> str:
    """Minuscules sans accents, pour la recherche côté navigateur."""
    t = unicodedata.normalize("NFD", texte.lower().replace("’", "'"))
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


def taille_fichier(nom: str) -> str:
    n = (ROOT / DOCS_DIR / nom).stat().st_size
    if n >= 1024 * 1024:
        return f"{n / 1024 / 1024:.1f} Mo".replace(".", ",")
    return f"{max(1, round(n / 1024))} Ko"


def icone(nom: str, classe: str = "icon") -> str:
    return f'<svg class="{classe}" aria-hidden="true"><use href="#i-{nom}"></use></svg>'


def remplacer_zone(texte: str, nom: str, contenu: str, chemin: str, html_comment: bool = True) -> str:
    if html_comment:
        debut, fin = f"<!-- build:{nom} -->", f"<!-- /build:{nom} -->"
    else:
        debut, fin = f"# build:{nom}", f"# /build:{nom}"
    motif = re.compile(re.escape(debut) + r".*?" + re.escape(fin), re.S)
    if not motif.search(texte):
        raise SystemExit(f"Marqueur « {debut} » introuvable dans {chemin}")
    return motif.sub(lambda _: f"{debut}{contenu}{fin}", texte, count=1)


def zones_presentes(texte: str) -> list[str]:
    return re.findall(r"<!-- build:([\w-]+) -->", texte)


# --------------------------------------------------------------------------- données

def charger_donnees() -> dict:
    data = json.loads((TOOLS / "communiques.json").read_text(encoding="utf-8"))
    items = data["communiques"]
    slugs = set()
    for c in items:
        for cle in ("slug", "date", "titre", "resume", "themes"):
            if not c.get(cle):
                raise SystemExit(f"Communiqué incomplet (champ « {cle} ») : {c.get('slug')}")
        if c["slug"] in slugs:
            raise SystemExit(f"Slug en double : {c['slug']}")
        slugs.add(c["slug"])
        dt.date.fromisoformat(c["date"])
        for t in c["themes"]:
            if t not in data["themes"]:
                raise SystemExit(f"Thème inconnu « {t} » dans {c['slug']}")
        for doc in c.get("documents", []):
            if not (ROOT / DOCS_DIR / doc["fichier"]).is_file():
                raise SystemExit(f"Document manquant : {DOCS_DIR}/{doc['fichier']} ({c['slug']})")
    items.sort(key=lambda c: c["date"], reverse=True)
    return data


# --------------------------------------------------------------------------- rendu

def rendre_tags(c: dict, themes: dict) -> str:
    li = "".join(f'<li class="tag tag--{t}">{esc(themes[t])}</li>' for t in c["themes"])
    return f'<ul class="tags" aria-label="Thèmes">{li}</ul>'


def rendre_documents(c: dict, root: str) -> str:
    docs = c.get("documents", [])
    if not docs:
        if c.get("texte"):
            return ""
        return '<p class="press-card__nodoc">Le document original n’est plus disponible en ligne.</p>'
    li = []
    for d in docs:
        li.append(
            f'<li><a class="doc-link" href="{root}{DOCS_DIR}/{esc(d["fichier"])}">'
            f'{icone("file")}<span class="doc-link__text">{esc(d["titre"])}'
            f'<span class="doc-link__meta">PDF · {taille_fichier(d["fichier"])}</span></span>'
            f'{icone("download", "icon doc-link__dl")}</a></li>'
        )
    return f'<ul class="doc-list">{"".join(li)}</ul>'


def rendre_communique(c: dict, themes: dict, root: str) -> str:
    recherche = normalise(" ".join([
        c["titre"], c["resume"], " ".join(c.get("avec", [])), c.get("contacts", ""),
        " ".join(themes[t] for t in c["themes"]), " ".join(c.get("texte", [])),
        date_fr(c["date"]),
    ]))
    parts = [
        f'<li class="press-item" id="{esc(c["slug"])}" data-themes="{" ".join(c["themes"])}" '
        f'data-search="{esc(recherche)}">',
        '<article class="press-card">',
        '<div class="press-card__meta">',
        f'<time datetime="{c["date"]}">{date_fr(c["date"])}</time>',
        rendre_tags(c, themes),
        '</div>',
        f'<h3 class="press-card__title">{esc(c["titre"])}</h3>',
        f'<p class="press-card__summary">{esc(c["resume"])}</p>',
    ]
    if c.get("avec"):
        parts.append(f'<p class="press-card__with"><span>Avec</span> {esc(" · ".join(c["avec"]))}</p>')
    if c.get("contacts"):
        parts.append(f'<p class="press-card__with"><span>Contacts</span> {esc(c["contacts"])}</p>')
    if c.get("texte"):
        paras = "".join(f"<p>{esc(p)}</p>" for p in c["texte"])
        parts.append(
            '<details class="press-card__more"><summary>Lire le communiqué complet'
            f'{icone("chevron", "icon press-card__chev")}</summary>'
            f'<div class="press-card__text">{paras}</div></details>'
        )
    parts.append('<div class="press-card__footer">')
    parts.append(rendre_documents(c, root))
    parts.append(
        f'<button class="link-btn" type="button" data-copy-link="#{esc(c["slug"])}">'
        f'{icone("link")}<span>Copier le lien</span></button>'
    )
    parts.append('</div></article></li>')
    return "".join(parts)


def rendre_liste(data: dict, root: str) -> str:
    themes = data["themes"]
    par_annee: dict[str, list] = {}
    for c in data["communiques"]:
        par_annee.setdefault(c["date"][:4], []).append(c)
    blocs = []
    for annee, items in par_annee.items():
        blocs.append(
            f'\n<section class="year-group" data-year-group aria-labelledby="annee-{annee}">'
            f'<h2 class="year-group__title" id="annee-{annee}">{annee}</h2>'
            f'<ol class="press-list" role="list">'
            + "".join(rendre_communique(c, themes, root) for c in items)
            + "</ol></section>"
        )
    return "".join(blocs) + "\n"


def rendre_annees(data: dict) -> str:
    annees = sorted({c["date"][:4] for c in data["communiques"]}, reverse=True)
    li = "".join(f'<li><a href="#annee-{a}" data-year-link="{a}">{a}</a></li>' for a in annees)
    return f'<ul class="year-nav__list" role="list">{li}</ul>'


def rendre_puces(data: dict) -> str:
    compte = {t: 0 for t in data["themes"]}
    for c in data["communiques"]:
        for t in c["themes"]:
            compte[t] += 1
    puces = [f'<button type="button" class="chip" data-theme="" aria-pressed="true">Tous '
             f'<span class="chip__count">{len(data["communiques"])}</span></button>']
    for cle, label in data["themes"].items():
        puces.append(
            f'<button type="button" class="chip chip--{cle}" data-theme="{cle}" aria-pressed="false">'
            f'{esc(label)} <span class="chip__count">{compte[cle]}</span></button>'
        )
    return "".join(puces)


def rendre_derniers(data: dict, root: str, n: int = 3) -> str:
    themes = data["themes"]
    cartes = []
    for c in data["communiques"][:n]:
        cartes.append(
            '<li class="news-card">'
            f'<div class="news-card__meta"><time datetime="{c["date"]}">{date_fr(c["date"])}</time>'
            f'{rendre_tags(c, themes)}</div>'
            f'<h3 class="news-card__title"><a href="{root}communiques-de-presse/#{esc(c["slug"])}">'
            f'{esc(c["titre"])}</a></h3>'
            f'<p class="news-card__summary">{esc(c["resume"])}</p>'
            f'<span class="news-card__more" aria-hidden="true">Lire {icone("arrow")}</span>'
            '</li>'
        )
    return "\n" + "\n".join(cartes) + "\n"


def rendre_partiel(nom: str, root: str, page: str) -> str:
    gabarit = (TOOLS / "partials" / f"{nom}.html").read_text(encoding="utf-8")
    gabarit = gabarit.replace("{{root}}", root)

    def courant(m: re.Match) -> str:
        return 'aria-current="page"' if m.group(1) == page else ""

    gabarit = re.sub(r"\{\{current:(\w+)\}\}", courant, gabarit)
    gabarit = re.sub(r"\s+>", ">", gabarit)  # espace laissé par un {{current}} vide
    return "\n" + gabarit.strip() + "\n"


# --------------------------------------------------------------------------- fichiers annexes

def rendre_sitemap(data: dict) -> str:
    lignes = ['<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for chemin, prio in PAGES.items():
        url = SITE_URL + chemin.removesuffix("index.html")
        lignes.append(f"  <url><loc>{url}</loc><priority>{prio}</priority></url>")
    for c in data["communiques"]:
        for d in c.get("documents", []):
            lignes.append(f"  <url><loc>{SITE_URL}{DOCS_DIR}/{d['fichier']}</loc>"
                          f"<lastmod>{c['date']}</lastmod><priority>0.3</priority></url>")
    lignes.append("</urlset>")
    return "\n".join(lignes) + "\n"


def rendre_redirections(data: dict) -> str:
    regles = ["", "RewriteEngine On"]
    for c in data["communiques"]:
        slug = re.escape(c["slug"])
        regles.append(f"RewriteRule ^{slug}/?$ /communiques-de-presse/#{c['slug']} [R=301,NE,L]")
    for ancien, nouveau in LEGACY_REDIRECTS.items():
        regles.append(f"RewriteRule ^{re.escape(ancien)}/?$ /{nouveau} [R=301,L]")
    for doublon, garde in PDF_DUPLICATES.items():
        regles.append(f"RewriteRule ^wp-content/uploads/2023/08/{re.escape(doublon)}$ "
                      f"/{DOCS_DIR}/{garde} [R=301,L]")
    regles.append(f"RewriteRule ^wp-content/uploads/[0-9]{{4}}/[0-9]{{2}}/(.+\\.pdf)$ /{DOCS_DIR}/$1 [R=301,L]")
    return "\n".join(regles) + "\n"


# --------------------------------------------------------------------------- main

def construire() -> dict[Path, str]:
    data = charger_donnees()
    sorties: dict[Path, str] = {}
    for chemin in list(PAGES) + EXTRA_HTML:
        fichier = ROOT / chemin
        texte = fichier.read_text(encoding="utf-8")
        profondeur = chemin.count("/")
        root = "./" if profondeur == 0 else "../" * profondeur
        if chemin == "404.html":
            root = "/"  # servie à n'importe quelle profondeur : chemins absolus
        m = re.search(r'<body[^>]*data-page="(\w+)"', texte)
        page = m.group(1) if m else ""
        zones = {
            "header": lambda: rendre_partiel("header", root, page),
            "footer": lambda: rendre_partiel("footer", root, page),
            "latest": lambda: rendre_derniers(data, root),
            "press-list": lambda: rendre_liste(data, root),
            "press-years": lambda: rendre_annees(data),
            "press-chips": lambda: rendre_puces(data),
            "count": lambda: str(len(data["communiques"])),
            "first-year": lambda: data["communiques"][-1]["date"][:4],
        }
        for nom in zones_presentes(texte):
            if nom not in zones:
                raise SystemExit(f"Zone inconnue « {nom} » dans {chemin}")
            texte = remplacer_zone(texte, nom, zones[nom](), chemin)
        sorties[fichier] = texte

    sorties[ROOT / "sitemap.xml"] = rendre_sitemap(data)
    ht = ROOT / ".htaccess"
    sorties[ht] = remplacer_zone(ht.read_text(encoding="utf-8"), "redirects",
                                 rendre_redirections(data), ".htaccess", html_comment=False)
    return sorties


def main() -> int:
    verifier = "--check" in sys.argv
    sorties = construire()
    obsoletes = []
    for fichier, contenu in sorties.items():
        actuel = fichier.read_text(encoding="utf-8") if fichier.exists() else None
        if actuel == contenu:
            continue
        obsoletes.append(fichier.relative_to(ROOT))
        if not verifier:
            fichier.write_text(contenu, encoding="utf-8")
    if verifier and obsoletes:
        print("Fichiers à régénérer (python3 tools/build.py) :", *obsoletes, sep="\n  ")
        return 1
    print(("Déjà à jour." if not obsoletes else
           "Mis à jour : " + ", ".join(map(str, obsoletes))) if not verifier else "OK, tout est à jour.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
