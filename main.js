import { creerBulles } from "./js/bulles.js?v=4";
import { creerCarte } from "./js/carte.js?v=4";
import { creerCascade } from "./js/cascade.js?v=4";
import { creerImportations } from "./js/importations.js?v=4";
import { creerNuage } from "./js/nuage.js?v=4";
import { creerPic } from "./js/pic.js?v=4";
import { creerDependance } from "./js/dependance.js?v=4";
import { creerTechnologies } from "./js/technologies.js?v=4";

// Toujours redemander les fichiers au serveur : une copie ancienne en cache
// mélangerait des données et du code de versions différentes.
const FRAIS = { cache: "no-cache" };

const BAS_CARBONE = ["nucleaire", "hydraulique", "eolien", "solaire", "autres"];

// Chaque étape du texte décrit l'état complet de son graphique :
// on peut donc défiler vers le bas comme vers le haut.
const ETAPES = {
  "carte-1": { region: "monde", annee: 2000, accent: ["BRA", "FRA", "CHN", "IND"] },
  "carte-2": { region: "monde", lire: true },
  "carte-3": { region: "monde", annee: 2024, pays: "CHN", accent: ["USA", "IND", "JPN"] },
  "carte-4": { region: "ue", annee: 2000, accent: ["POL"] },
  "carte-5": { region: "ue", lire: true },
  "carte-6": { region: "ue", annee: 2024, pays: "DNK", accent: ["EST", "PRT", "LUX"] },

  "cascade-1": { region: "monde", annee: 2024, visibles: 3 },
  "cascade-2": { region: "monde", annee: 2024, visibles: 8, accent: BAS_CARBONE },
  "cascade-3": { region: "monde", annee: 2024, visibles: 9 },
  "cascade-4": { region: "ue", annee: 2024, visibles: 9, accent: ["charbon", "petrole", "gaz"] },
  "cascade-5": { region: "ue", annee: 2024, visibles: 9, accent: ["nucleaire", "eolien", "solaire"] },
  "cascade-6": { region: "ue", annee: 2024, visibles: 9 },

  "nuage-1": { region: "monde", annee: 2015 },
  "nuage-2": { region: "monde", lire: true, accent: ["CHN", "IND", "IDN", "VNM"] },
  "nuage-3": { region: "monde", annee: 2024, accent: ["GBR", "JPN", "DEU", "BRA"] },
  "nuage-4": { region: "monde", annee: 2024, accent: ["USA"] },
  "nuage-5": { region: "ue", lire: true, accent: ["EST", "DNK", "PRT", "HRV"] },
  "nuage-6": { region: "ue", annee: 2024, accent: ["DEU", "FRA"] },

  "pic-1": { region: "monde", annee: 2000, accent: ["RUS"] },
  "pic-2": { region: "monde", lire: true, depuis: 2000, accent: ["USA", "JPN", "BRA", "CAN", "KOR"] },
  "pic-3": { region: "monde", annee: 2024, accent: ["MONDE", "CHN", "IND", "IRN", "SAU", "IDN"] },
  "pic-4": { region: "ue", lire: true, accent: ["UE27", "DEU", "FRA"] },
  "pic-5": { region: "ue", annee: 2024, accent: ["ESP", "BEL", "NLD"] },

  "bulles-1": { region: "monde", annee: 2000, accent: ["USA", "CHN", "IND"] },
  "bulles-2": { region: "monde", lire: true, accent: ["CHN", "IND"] },
  "bulles-3": { region: "monde", annee: 2024, accent: ["USA", "CHN", "FRA"] },
  "bulles-4": { region: "ue", annee: 2000, accent: ["EST", "LUX"] },
  "bulles-5": { region: "ue", lire: true, accent: ["EST", "DEU", "HRV", "LTU"] },
  "bulles-6": { region: "ue", annee: 2024, pays: "FRA", accent: ["DNK", "POL"] },

  "importations-1": { region: "monde", mesure: "sol" },
  "importations-2": { region: "monde", mesure: "conso", accent: ["CHN", "USA"] },
  "importations-3": { region: "monde", mesure: "conso", accent: ["CHN", "IND", "RUS", "GBR", "MONDE"] },
  "importations-4": { region: "ue", mesure: "sol", accent: ["FRA", "SWE", "UE27"] },
  "importations-5": { region: "ue", mesure: "conso" },
  "importations-6": { region: "ue", mesure: "conso", accent: ["UE27"] },

  "dependance-1": { region: "monde", annee: 2024, accent: ["JPN", "KOR", "UE27", "SAU", "RUS", "AUS"] },
  "dependance-2": { region: "monde", lire: true, accent: ["USA", "GBR"] },
  "dependance-3": { region: "monde", annee: 2024, accent: ["CHN", "IND"] },
  "dependance-4": { region: "ue", annee: 2024, accent: [] },
  "dependance-5": { region: "ue", lire: true, accent: ["NLD", "POL", "DNK", "UE27"] },
  "dependance-6": { region: "ue", annee: 2024, accent: ["FIN", "PRT", "SWE", "FRA", "LUX", "LVA", "IRL"] },

  "techno-1": { region: "monde", produit: "solaire", annee: 2024, accent: ["CHN"] },
  "techno-2": { region: "monde", produit: "batteries", annee: 2024, accent: ["CHN"] },
  "techno-3": { region: "ue", produit: "solaire", annee: 2024, accent: ["CHN", "NLD"] },
  "techno-4": { region: "ue", produit: "batteries", annee: 2024, accent: ["CHN", "DEU"] },
  "techno-5": { region: "ue", produit: "batteries", annee: 2024, accent: [] },
};

const [carte, cascade, nuage, pic, bulles, importations, dependance, techno] = await Promise.all([
  Promise.all(["carte", "frontieres-50m", "frontieres-110m"].map((f) => d3.json(`data/${f}.json`, FRAIS)))
    .then((fichiers) => creerCarte(...fichiers)),
  d3.json("data/cascade.json", FRAIS).then(creerCascade),
  d3.json("data/nuage.json", FRAIS).then(creerNuage),
  d3.json("data/pic.json", FRAIS).then(creerPic),
  d3.json("data/bulles.json", FRAIS).then(creerBulles),
  d3.json("data/importations.json", FRAIS).then(creerImportations),
  d3.json("data/dependance.json", FRAIS).then(creerDependance),
  d3.json("data/technologies.json", FRAIS).then(creerTechnologies),
]);
const SCENES = { carte, cascade, nuage, pic, bulles, importations, dependance, techno };

const etapes = document.querySelectorAll(".etape");
const etroit = matchMedia("(max-width: 860px)");
let observateur;

function observer() {
  observateur?.disconnect();
  // Ligne de déclenchement : milieu de l'écran, ou sous le graphique sur mobile.
  const marge = etroit.matches ? "-82% 0px -17% 0px" : "-50% 0px -49% 0px";
  observateur = new IntersectionObserver((entrees) => {
    const entree = entrees.find((e) => e.isIntersecting);
    if (!entree) return;
    const { id } = entree.target;
    etapes.forEach((e) => e.classList.toggle("active", e === entree.target));
    SCENES[id.split("-")[0]].afficher({ accent: null, ...ETAPES[id] });
  }, { rootMargin: marge });
  etapes.forEach((e) => observateur.observe(e));
}
etroit.addEventListener("change", observer);
observer();
