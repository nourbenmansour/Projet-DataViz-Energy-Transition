# Même planète, deux trajectoires

Les énergies propres remplacent-elles le fossile, ou s'y ajoutent-elles ? Un récit animé en D3, à l'échelle du monde puis de l'Union européenne.

Projet de Data Visualisation, M2, Université Lyon 1, 2026-2027.
Groupe 14 : Mohamed Nour Ben Salah, Nour Ben Mansour, Wissal Oueslati.

Page en ligne : https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/

[![Quatre scènes de la page : la carte de l'électricité bas-carbone, la cascade des sources d'énergie, la part du fossile importé, et le flux des panneaux solaires](img/apercu.png)](https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/)

## Le projet

L'éolien et le solaire battent des records chaque année. Mais une énergie propre ne fait baisser les émissions que si elle prend la place du charbon, du pétrole ou du gaz. Si elle s'y ajoute, le fossile continue de monter.

La page répond à cette question en une suite de scènes qu'on fait défiler. Chaque scène montre le monde, puis l'Union européenne, sur les mêmes axes, pour comparer les deux trajectoires :

- la carte de l'électricité bas-carbone, de 2000 à 2024 ;
- ce que chaque source a ajouté depuis 2015, et si le fossile a reculé ;
- pays par pays : qui remplace, qui ajoute, qui a passé son pic de fossile ;
- le lien entre richesse et CO₂, et le CO₂ caché dans les objets importés ;
- d'où vient l'énergie consommée, et d'où viennent les panneaux solaires et les batteries ;
- une fiche pour regarder n'importe quel pays.

Réponse courte : dans le monde, le bas-carbone s'ajoute ; dans l'Union européenne, il commence à remplacer.

Le site est statique : du HTML, du CSS et du JavaScript avec [D3](https://d3js.org/), sans étape de construction. D3 et topojson-client sont copiés dans `lib/`.


## Organisation

| Scène | Code | Données |
|---|---|---|
| Carte de l'électricité bas-carbone | `js/carte.js` | `data/carte.json`, `data/frontieres-*.json` |
| Qui remplace qui ? | `js/cascade.js` | `data/cascade.json` |
| Pays par pays : remplacer ou ajouter ? | `js/nuage.js` | `data/nuage.json` |
| Qui a passé son pic ? | `js/pic.js` | `data/pic.json` |
| Plus riche, donc plus polluant ? | `js/bulles.js` | `data/bulles.json` |
| L'envers du décor | `js/importations.js` | `data/importations.json` |
| D'où vient l'énergie ? | `js/dependance.js` | `data/dependance.json` |
| La nouvelle dépendance | `js/technologies.js` | `data/technologies.json` |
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
python scripts/preparer_pays.py
python scripts/preparer_dependance.py
python scripts/preparer_technologies.py
```

`preparer_carte.py` passe avant les cinq derniers, qui reprennent ses noms de pays. Les sources peuvent être mises à jour : après un nouveau téléchargement, vérifier les chiffres cités dans `index.html` avec ceux qu'affichent les scripts.


## Usage d'IA

Un assistant d'IA générative a aidé à améliorer deux aspects de la page :

- **la structure** : l'ordre des scènes, le découpage du récit en étapes et la façon d'enchaîner le monde et l'Union européenne ;
- **les animations** : les transitions entre les états de chaque graphique, le passage d'une année à l'autre et le changement d'échelle.

La question, le choix des données et les chiffres cités sont ceux du groupe, qui a relu et vérifié le résultat.

## Sources

- Énergie et CO₂ : [Our World in Data](https://ourworldindata.org/energy), d'après l'Energy Institute, Ember et le Global Carbon Project
- PIB par habitant : [Banque mondiale](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD)
- Commerce des panneaux solaires et des batteries : [Atlas of Economic Complexity](https://atlas.hks.harvard.edu/) (Harvard Growth Lab), API publique ; `preparer_technologies.py` garde les réponses dans `data/raw/atlas/`
- Frontières : [Natural Earth](https://www.naturalearthdata.com/), par world-atlas
