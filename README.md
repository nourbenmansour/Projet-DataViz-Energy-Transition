# Même planète, deux trajectoires

Les énergies propres remplacent-elles le fossile, ou s'y ajoutent-elles ? Un site en D3 qui répond à l'échelle du monde puis de l'Union européenne : un récit animé, un tableau de bord pour explorer, et une fiche par pays.

Projet de Data Visualisation, M2, Université Lyon 1, 2026-2027.
Groupe 14 : Mohamed Nour Ben Salah, Nour Ben Mansour, Wissal Oueslati.

Page en ligne : https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/

[![Quatre scènes de la page : la carte de l'électricité bas-carbone, la cascade des sources d'énergie, la part du fossile importé, et le flux des panneaux solaires](img/apercu.png)](https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/)

## Le projet

L'éolien et le solaire battent des records chaque année. Mais une énergie propre ne fait baisser les émissions que si elle prend la place du charbon, du pétrole ou du gaz. Si elle s'y ajoute, le fossile continue de monter.

Le site répond à cette question en une suite de scènes qu'on fait défiler. Chaque scène montre le monde, puis l'Union européenne, sur les mêmes axes, pour comparer les deux trajectoires :

- la carte de l'électricité bas-carbone ;
- ce que chaque source a ajouté depuis 2015, et si le fossile a reculé ;
- pays par pays : qui remplace, qui ajoute, qui a passé son pic de fossile ;
- le lien entre richesse et CO₂, et le CO₂ caché dans les objets importés ;
- d'où vient l'énergie consommée, et d'où viennent les panneaux solaires et les batteries.

Réponse courte : dans le monde, le bas-carbone s'ajoute ; dans l'Union européenne, il commence à remplacer.

### Quatre pages

Une barre de menu en haut relie les quatre pages :

| Page | Fichier | Rôle |
|---|---|---|
| Comprendre | `index.html` | le récit animé, scène par scène |
| Explorer | `dashboard.html` | un tableau de bord : les mêmes graphiques, filtrés par région, année et pays, avec quatre chiffres clés |
| Votre pays | `pays.html` | la fiche d'un pays, avec un texte qui se calcule à partir de ses données ; `pays.html#FRA` ouvre directement la France |
| À propos | `apropos.html` | l'équipe, les données, la méthode |

Explorer ne répète pas le récit : il reprend les graphiques sans les textes, et ajoute les filtres. Le commerce des panneaux solaires et la fiche pays n'y figurent pas : ils restent dans Comprendre et dans Votre pays.

### Une même échelle de temps

Tous les graphiques couvrent 2000 à 2024, avec trois exceptions dues aux données ou à la question :

- la cascade et le nuage mesurent l'évolution depuis 2015, l'année de l'accord de Paris ;
- le graphique du CO₂ importé montre une seule année, 2024 ;
- le commerce des panneaux et des batteries couvre 2022 à 2024.

Le record de fossile de chaque pays est cherché depuis 1965, même si la courbe commence en 2000 : la Russie, par exemple, a passé le sien en 1989.

### Technique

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
| Fiche du pays | `js/fiche.js` | `data/fiches.json` |

`main.js` relie le défilement aux scènes de Comprendre ; les textes sont dans `index.html`. `dashboard.js` lit `index.html`, en reprend les graphiques et leur passe les filtres d'Explorer. `pays.js` lance la fiche de Votre pays. Le style commun est dans `style.css`.

La cascade a aussi des données par pays (74 pays dont OWID détaille toutes les sources), pour le filtre pays d'Explorer.

Pour lancer le site en local, il faut un petit serveur, car les modules et les données ne se chargent pas depuis un fichier ouvert directement :

```
python -m http.server
```

puis ouvrir http://localhost:8000. Les fichiers CSS et JS sont appelés avec un numéro de version (`?v=4`) : l'augmenter après une modification évite que le navigateur garde l'ancienne version.

## Refaire les données

Les données brutes ne sont pas dans le dépôt. Il faut Python et pandas.

```
python scripts/telecharger_donnees.py
python scripts/preparer_carte.py
python scripts/preparer_cascade.py
python scripts/preparer_bulles.py
python scripts/preparer_fin.py
python scripts/preparer_pays.py
python scripts/preparer_dependance.py
python scripts/preparer_technologies.py
```

`preparer_carte.py` passe en premier : les autres scripts reprennent ses noms de pays. Les sources peuvent être mises à jour : après un nouveau téléchargement, vérifier les chiffres cités dans `index.html` avec ceux qu'affichent les scripts.


## Usage d'IA

Un assistant d'IA générative a aidé à améliorer deux aspects du site :

- **la structure** : l'ordre des scènes, le découpage du récit en étapes et la façon d'enchaîner le monde et l'Union européenne ;
- **les animations** : les transitions entre les états de chaque graphique, le passage d'une année à l'autre et le changement d'échelle.

La question, le choix des données et les chiffres cités sont ceux du groupe, qui a relu et vérifié le résultat.

## Sources

- Énergie et CO₂ : [Our World in Data](https://ourworldindata.org/energy), d'après l'Energy Institute, Ember et le Global Carbon Project
- PIB par habitant : [Banque mondiale](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD)
- Commerce des panneaux solaires et des batteries : [Atlas of Economic Complexity](https://atlas.hks.harvard.edu/) (Harvard Growth Lab), API publique ; `preparer_technologies.py` garde les réponses dans `data/raw/atlas/`
- Frontières : [Natural Earth](https://www.naturalearthdata.com/), par world-atlas
