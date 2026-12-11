# Site de MFE Neuchâtel

Nouveau site de **Médecins de famille et de l’enfance Neuchâtel** (www.medecinsdefamillene.ch), qui remplace l’ancien WordPress/Divi.

Le site est **statique** : du HTML, une feuille CSS et un petit fichier JavaScript, sans framework, sans base de données, sans cookies ni traceurs. On peut l’héberger n’importe où (l’hébergement Apache actuel, GitHub Pages, Netlify…).

## Contenu

| Page | Fichier | Contenu |
| --- | --- | --- |
| Accueil | `index.html` | présentation de MFE Neuchâtel, de MFNe et de la SNP, missions, citations « Nos convictions », historique, derniers communiqués |
| Communiqués de presse | `communiques-de-presse/index.html` | les 24 communiqués depuis 2012, avec résumés, recherche, filtres par thème et PDF |
| Contacts | `contacts/index.html` | MFNe (secrétariat), SNP (Dr Hirter), numéros utiles, espace membres |
| Liens utiles | `liens-utiles/index.html` | sociétés cantonales et associations suisses |
| Erreur 404 | `404.html` | page « introuvable » |

Les adresses des pages sont **les mêmes que sur l’ancien site** (`/contacts/`, `/communiques-de-presse/`, `/liens-utiles/`). Les anciennes adresses des communiqués et des PDF WordPress sont redirigées (301) par `.htaccess` vers leur nouvel emplacement, pour ne casser aucun lien existant.

L’espace membres reste l’ancien blog protégé, à l’adresse `https://www.medecinsdefamillene.ch/blog/` : le nouveau site ne fait qu’y renvoyer.

```
├── index.html, 404.html, contacts/, communiques-de-presse/, liens-utiles/
├── assets/
│   ├── css/style.css        styles (variables de couleurs en tête de fichier)
│   ├── js/main.js           barre d’onglets et feuilles mobiles, recherche/filtres, partage, « Lire la suite »
│   ├── fonts/               Jost, Source Sans 3 et Source Serif 4 (auto-hébergées, licence OFL)
│   └── img/                 logo, icônes, image de partage
├── documents/               PDF des communiqués
├── tools/
│   ├── build.py             générateur (Python 3, sans dépendance)
│   ├── communiques.json     données des communiqués
│   └── partials/            en-tête et pied de page communs
├── .htaccess                redirections, cache, en-têtes (Apache)
├── sitemap.xml, robots.txt, site.webmanifest, favicon.ico
```

## Prévisualiser

```bash
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000.

## Sur téléphone

En dessous de **760 px** de large (point de bascule unique, défini en tête de `style.css` et dans `main.js`) :

- une **barre d’onglets** fixe en bas (Accueil, Presse, Contacts, Urgences, Plus) remplace le menu. « Urgences » et « Plus » ouvrent des **feuilles** (`<dialog>` natifs, définis dans `tools/partials/footer.html`). Sans JavaScript, ces deux onglets restent de simples liens ;
- l’en-tête n’est plus fixé et le bandeau « Urgence 144 » est masqué (le 144 est dans la feuille Urgences) ;
- les textes longs marqués `data-more` sont repliés derrière un bouton « Lire la suite » (`data-more="first"` : seul le premier paragraphe reste visible ; `data-more="clamp"` : trois lignes) ;
- sur la page des communiqués, une barre collante montre les années et un bouton « Filtrer » qui ouvre la recherche et les thèmes dans une feuille.

Entre 761 et 1020 px, le menu déroulant de l’en-tête est conservé.

## Modifier le site

Les pages HTML sont la source : on les modifie directement. Seules les zones entre marqueurs `<!-- build:… -->` et `<!-- /build:… -->` sont **générées** et seront écrasées au prochain build :

- l’en-tête et le pied de page → modifier `tools/partials/header.html` et `footer.html` ;
- la liste des communiqués, les 3 derniers sur l’accueil et les compteurs → modifier `tools/communiques.json`.

Après toute modification de ces fichiers :

```bash
python3 tools/build.py
```

Le script régénère aussi `sitemap.xml` et les redirections de `.htaccess`. `python3 tools/build.py --check` signale (code de sortie 1) les fichiers qui ne sont pas à jour, par exemple en intégration continue.

### Ajouter un communiqué

1. Copier le PDF dans `documents/`.
2. Ajouter une entrée **en tête** de la liste dans `tools/communiques.json` :

   ```json
   {
     "slug": "titre-court-en-minuscules",
     "date": "2027-01-15",
     "titre": "Titre du communiqué",
     "resume": "Une ou deux phrases qui résument le communiqué.",
     "themes": ["sante"],
     "avec": ["SNM"],
     "documents": [
       { "titre": "Communiqué de presse", "fichier": "nom-du-fichier.pdf" }
     ]
   }
   ```

   Thèmes possibles : `covid`, `garde`, `sante`, `votations`, `prevention`, `association` (voir `themes` en haut du fichier). Champs facultatifs : `avec` (partenaires), `contacts`, `texte` (liste de paragraphes affichés dans « Lire le communiqué complet »), `citation` (voir ci-dessous).
3. Lancer `python3 tools/build.py`, vérifier, puis publier.

Le script vérifie que les champs obligatoires sont remplis, que les thèmes existent et que les PDF sont présents.

### Ajouter une citation

Les citations de la section « Nos convictions » (accueil) viennent des communiqués eux-mêmes : une citation est un champ `citation` de l’entrée du communiqué dont elle est tirée. Elle apparaît alors à la fois sur l’accueil et, mise en exergue, dans le communiqué.

```json
"citation": {
  "texte": "La phrase exacte, sans guillemets.",
  "auteur": "Qui parle (par ex. « MFNe et la SNP »)",
  "source": "Communiqué de presse",
  "rang": 1
}
```

`rang` fixe l’ordre sur l’accueil (la première est affichée en grand). Les guillemets et les espaces fines sont ajoutés automatiquement. **Reprendre le texte mot pour mot depuis le PDF.**

## Mettre en ligne

Copier tout le contenu du dépôt (sauf `tools/`, `README.md` et `.git/`) à la racine de l’hébergement. Attention si l’ancien WordPress est supprimé : **ne pas supprimer le dossier `/blog/`** de l’espace membres s’il se trouve sur le même hébergement.

Le `.htaccess` est volontairement prudent, car il s’applique aussi à `/blog/` : pas de Content-Security-Policy ni de redirection HTTPS (déjà gérée par l’hébergeur).

## À vérifier avant la mise en ligne

- **Numéros utiles** (page Contacts) : le 0848 134 134 (services de garde) et le 032 713 38 48 (hotline pédiatrique) viennent du communiqué cantonal de mars 2019. Ils doivent être confirmés.
- **Date de fondation de l’ANMO** : 1953 sur l’ancienne page d’accueil, 1956 dans le communiqué de 2012 (« Changement de nom ANMO – MFNe »). Le site reprend 1953.
- **Communiqué du 24 avril 2014** (« OUI aux soins médicaux de base ») : sur l’ancien site, son PDF était en fait celui des résultats du 18 mai 2014. Le document original manque ; il est signalé comme indisponible.
- Liens externes repris de l’ancien site : `snped.ch` (en http) et `sgaim.ch/de/home` (version allemande).
