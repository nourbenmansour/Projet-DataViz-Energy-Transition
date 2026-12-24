# Même planète, deux trajectoires

Les énergies propres remplacent-elles le fossile, ou s'y ajoutent-elles ? Un tableau de bord interactif en D3, à l'échelle du monde et de l'Union européenne.

Projet de Data Visualisation, M2, Université Lyon 1, 2026-2027.
Groupe 14 : Mohamed Nour Ben Salah, Nour Ben Mansour, Wissal Oueslati.

Page en ligne : https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/

[![Quatre scènes de la page : la carte de l'électricité bas-carbone, la cascade des sources d'énergie, la part du fossile importé, et le flux des panneaux solaires](img/apercu.png)](https://nourbenmansour.github.io/Projet-DataViz-Energy-Transition/)

## Le projet

L'éolien et le solaire battent des records chaque année. Mais une énergie propre ne fait baisser les émissions que si elle prend la place du charbon, du pétrole ou du gaz. Si elle s'y ajoute, le fossile continue de monter.

Le site répond à cette question en cinq pages :

- **Carte** (`index.html`) : six indicateurs par pays, ou les échanges d'énergie entre pays et leurs routes maritimes (pétrole, gaz, charbon, panneaux, batteries, électricité), avec une frise par année, mois, semaine ou jour selon les données ;
- **Thèse** (`these.html`) : notre point de vue en six écrans, de la théorie de Fressoz à un simulateur jusqu'en 2050 ;
- **Analyses** (`dashboard.html`) : une vue d'ensemble et onze graphiques en cinq onglets. Cliquer un pays le fait suivre partout ;
- **Pays** (`pays.html`) : la fiche complète d'un pays ;
- **À propos** (`apropos.html`) : l'équipe, les données et la méthode.

Un récit à faire défiler (`recit.html`) raconte aussi la réponse étape par étape. Les graphiques montrent :

- la carte de l'électricité bas-carbone, de 2000 à 2024 ;
- ce que chaque source a ajouté depuis 2015, et si le fossile a reculé ;
- pays par pays : qui remplace, qui ajoute, qui a passé son pic de fossile ;
- deux siècles d'énergie, en volumes puis en parts, d'après l'idée de Jean-Baptiste Fressoz (*Sans transition*, Seuil, 2024) ;
- d'où vient l'électricité, et le CO₂ émis par kWh ;
- le lien entre richesse et CO₂, et le CO₂ caché dans les objets importés ;
- d'où vient l'énergie consommée, et d'où viennent les panneaux solaires, les batteries et les minéraux raffinés ;
- une fiche pour regarder n'importe quel pays.

Réponse courte : dans le monde, le bas-carbone s'ajoute ; dans l'Union européenne, le fossile recule surtout parce que la consommation baisse. Dans l'électricité, le remplacement a commencé.

Le site est statique : du HTML, du CSS et du JavaScript avec [D3](https://d3js.org/), sans étape de construction. D3 et topojson-client sont copiés dans `lib/`.


## Organisation

```
*.html           les six pages, à la racine pour garder leurs adresses
css/             style.css (base) et tableau.css (tableau de bord, thèmes clair et sombre)
js/pages/        un fichier par page
js/graphiques/   un fichier par graphique
js/commun/       menu, thème, adresse, indicateurs, échanges, dates, frise, mode soutenance, chargement, entrée des graphiques
js/assistant/    le panneau de discussion et ses réponses
data/            données prêtes à l'emploi, produites par scripts/
scripts/         préparation des données, en Python
lib/             D3 et topojson-client
docs/            le rapport
img/             l'aperçu de ce README
```

Les fichiers personnels vont dans `perso/`, que git ignore.

| Scène | Code | Données |
|---|---|---|
| Carte de l'électricité bas-carbone | `js/graphiques/carte.js` | `data/carte.json`, `data/frontieres-*.json` |
| Qui remplace qui ? | `js/graphiques/cascade.js` | `data/cascade.json` |
| Pays par pays : remplacer ou ajouter ? | `js/graphiques/nuage.js` | `data/nuage.json` |
| Qui a passé son pic ? | `js/graphiques/pic.js` | `data/pic.json` |
| Plus riche, donc plus polluant ? | `js/graphiques/bulles.js` | `data/bulles.json` |
| L'envers du décor | `js/graphiques/importations.js` | `data/importations.json` |
| D'où vient l'énergie ? | `js/graphiques/dependance.js` | `data/dependance.json` |
| La nouvelle dépendance | `js/graphiques/technologies.js` | `data/technologies.json` |
| Deux siècles d'énergie | `js/graphiques/accumulation.js`, `js/graphiques/empilement.js` | `data/accumulation.json` |
| D'où vient l'électricité | `js/graphiques/electricite.js`, `js/graphiques/empilement.js` | `data/electricite.json` |
| Qui raffine les minéraux | `js/graphiques/mineraux.js` | `data/mineraux.json` |
| Échanges et routes (accueil) | `js/pages/volet-echanges.js`, `js/commun/echanges.js`, `js/graphiques/routes.js` | `data/echanges.json`, `data/routes.json`, `data/flux.json`, `data/electricite-jour.json` |
| Frise par année, mois, semaine ou jour | `js/commun/frise.js`, `js/commun/temps.js` | `data/electricite-mois.json`, `data/co2-jour.json` |
| Vue d'ensemble | `js/graphiques/ensemble.js` | `data/fiches.json`, `data/electricite.json`, `data/flux.json` |
| Thèse | `js/pages/these.js`, `js/graphiques/graphiques-these.js`, `js/graphiques/simulateur.js` | `data/these.json` |
| Et votre pays ? | `js/graphiques/fiche.js` | `data/fiches.json` |

`js/pages/accueil.js` pilote la carte d'accueil (`js/graphiques/monde.js`, `js/commun/indicateurs.js`), `js/pages/dashboard.js` les analyses et `js/pages/recit.js` le récit. Les textes du récit et le balisage des graphiques sont dans `recit.html`.

`js/commun/adresse.js` écrit la vue affichée dans l'adresse, pour la partager. `js/commun/soutenance.js` ajoute le mode soutenance (`index.html?soutenance`).

`js/assistant/assistant.js` affiche l'assistant. Pour l'instant, `js/assistant/assistant-mock.js` répond avec des règles et des chiffres calculés dans `data/`, sans modèle d'IA.

## Refaire les données

Les données brutes ne sont pas dans le dépôt. Il faut Python et pandas, plus `certifi` et `searoute` pour les échanges et les routes (`pip install pandas certifi searoute`).

```
python scripts/telecharger_donnees.py
python scripts/preparer_cascade.py
python scripts/preparer_carte.py
python scripts/preparer_bulles.py
python scripts/preparer_fin.py
python scripts/preparer_pays.py
python scripts/preparer_dependance.py
python scripts/preparer_technologies.py
python scripts/preparer_accumulation.py
python scripts/preparer_electricite.py
python scripts/preparer_mineraux.py
python scripts/preparer_these.py
python scripts/preparer_flux.py
python scripts/telecharger_fossiles.py
python scripts/telecharger_echanges.py
python scripts/preparer_echanges.py
python scripts/preparer_routes.py
python scripts/preparer_quotidien.py
```

L'ordre compte : `preparer_carte.py` fournit les noms de pays, `preparer_cascade.py` et `preparer_fin.py` servent aux derniers scripts, et `preparer_routes.py` a besoin de `echanges.json` et de `flux.json`. Les sources peuvent être mises à jour : après un nouveau téléchargement, vérifier les chiffres cités dans `recit.html` avec ceux qu'affichent les scripts.


## Usage d'IA

Un assistant d'IA générative a aidé à améliorer deux aspects de la page :

- **la structure** : l'ordre des scènes, le découpage du récit en étapes et la façon d'enchaîner le monde et l'Union européenne ;
- **les animations** : les transitions entre les états de chaque graphique, le passage d'une année à l'autre et le changement d'échelle.

La question, le choix des données et les chiffres cités sont ceux du groupe, qui a relu et vérifié le résultat.

## Sources

- Énergie et CO₂ : [Our World in Data](https://ourworldindata.org/energy), d'après l'Energy Institute, Ember et le Global Carbon Project
- Énergie mondiale depuis 1800 : [Our World in Data](https://ourworldindata.org/grapher/global-energy-substitution), d'après Smil (2017) et l'Energy Institute (2026)
- Électricité par source et CO₂ par kWh : [Ember](https://ember-energy.org/data/yearly-electricity-data/), CC BY 4.0
- Raffinage des minéraux : [Agence internationale de l'énergie](https://www.iea.org/data-and-statistics/charts/share-of-top-refining-country-for-20-energy-related-minerals) (2025), CC BY 4.0. Le jeu de données complet demande un compte gratuit : les parts ont été lues sur ce graphique public, à un point près, et notées dans `scripts/sources/`
- Prix des panneaux : [Our World in Data](https://ourworldindata.org/grapher/solar-pv-prices), d'après l'IRENA
- Minéraux par mégawatt et fabrication des panneaux : AIE, [2021](https://www.iea.org/data-and-statistics/charts/minerals-used-in-clean-energy-technologies-compared-to-other-power-generation-sources) et [2022](https://www.iea.org/reports/solar-pv-global-supply-chains/executive-summary)
- PIB par habitant : [Banque mondiale](https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.KD)
- Commerce des panneaux solaires et des batteries : [Atlas of Economic Complexity](https://atlas.hks.harvard.edu/) (Harvard Growth Lab), API publique ; `preparer_technologies.py` garde les réponses dans `data/raw/atlas/`
- Pétrole, gaz et charbon entre pays : même atlas (2000-2024) ; livraisons mensuelles à l'Union : [Eurostat](https://ec.europa.eu/eurostat/databrowser/view/nrg_ti_gasm/default/table)
- Électricité entre pays d'Europe, par jour : [Energy-Charts](https://www.energy-charts.info/) (Fraunhofer ISE), CC BY 4.0
- Électricité par mois et exportations chinoises de panneaux : [Ember](https://ember-energy.org/data/), CC BY 4.0 ; exportations chinoises de batteries : [UN Comtrade](https://comtradeplus.un.org/)
- CO₂ par jour : [Carbon Monitor](https://carbonmonitor.org/)
- Routes maritimes : calculées avec [searoute](https://github.com/genthalili/searoute-py) (Apache 2.0) entre des ports placés à la main dans `scripts/sources/ports.json`
- Frontières : [Natural Earth](https://www.naturalearthdata.com/), par world-atlas
