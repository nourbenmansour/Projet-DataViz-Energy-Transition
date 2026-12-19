# Même planète, deux trajectoires

Les énergies propres remplacent-elles le fossile, ou s'y ajoutent-elles ? Un récit animé en D3, à l'échelle du monde puis de l'Union européenne.

Projet de Data Visualisation, M2, Université Lyon 1, 2026-2027.
Groupe 14 : Mohamed Nour Ben Salah, Nour Ben Mansour, Wissal Oueslati.

## Voir la page

```
python -m http.server 8000
```

Puis ouvrir http://localhost:8000. Ouvrir `index.html` par un double-clic ne suffit pas : le navigateur bloque le chargement des données.

## Organisation

| Scène | Code | Données |
|---|---|---|
| Carte de l'électricité bas-carbone | `js/carte.js` | `data/carte.json`, `data/frontieres-*.json` |
| Qui remplace qui ? | `js/cascade.js` | `data/cascade.json` |
| Plus riche, donc plus polluant ? | `js/bulles.js` | `data/bulles.json` |
| L'envers du décor | `js/importations.js` | `data/importations.json` |
| Et votre pays ? | `js/fiche.js` | `data/fiches.json` |

`main.js` relie le défilement aux scènes. Les textes sont dans `index.html`.

## Refaire les données

Les données brutes ne sont pas dans le dépôt. Il faut Python et pandas.

```
python scripts/telecharger_donnees.py
python scripts/preparer_cascade.py
python scripts/preparer_carte.py
python scripts/preparer_bulles.py
python scripts/preparer_fin.py
```

`preparer_carte.py` passe avant les deux derniers, qui reprennent ses noms de pays. Les sources peuvent être mises à jour : après un nouveau téléchargement, vérifier les chiffres cités dans `index.html` avec ceux qu'affichent les scripts.

## Sources

- Énergie et CO₂ : [Our World in Data](https://ourworldindata.org/energy), d'après l'Energy Institute, Ember et le Global Carbon Project
- PIB par habitant : [Banque mondiale](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD)
- Frontières : [Natural Earth](https://www.naturalearthdata.com/), par world-atlas
