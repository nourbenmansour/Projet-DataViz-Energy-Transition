import { pagePrete } from "../commun/apparition.js";
import { contexte, expliquer } from "../assistant/assistant.js";
import { ecrireAdresse, lireAdresse } from "../commun/adresse.js";
import { creerAccumulation } from "../graphiques/accumulation.js";
import { creerBulles } from "../graphiques/bulles.js";
import { creerCascade } from "../graphiques/cascade.js";
import { creerDependance } from "../graphiques/dependance.js";
import { creerElectricite, creerIntensite } from "../graphiques/electricite.js";
import { creerEnsemble } from "../graphiques/ensemble.js";
import { creerImportations } from "../graphiques/importations.js";
import { INDICATEURS } from "../commun/indicateurs.js";
import { creerMineraux } from "../graphiques/mineraux.js";
import { creerNuage } from "../graphiques/nuage.js";
import { creerPic } from "../graphiques/pic.js";
import { creerTechnologies } from "../graphiques/technologies.js";

// Une vue par thème. Le balisage des graphiques du récit est repris dans recit.html, pour
// n'exister qu'à un seul endroit ; celui des autres est dans le <template> de dashboard.html.
const VUES = {
  energie: { texte: "Le propre remplace-t-il le fossile, ou s'y ajoute-t-il ? Cliquez un pays : il est suivi partout.", panneaux: [
    { id: "cascade", titre: "Variation de chaque énergie" }, { id: "nuage", titre: "Remplacer ou ajouter, pays par pays" },
    { id: "pic", titre: "Consommation fossile, en % du record de chaque pays", large: true },
    { id: "accumulation", titre: "Deux siècles d'énergie dans le monde", large: true }] },
  electricite: { texte: "C'est là que le bas-carbone avance le plus vite. Mais les voitures, le chauffage et l'industrie brûlent encore surtout du fossile.", panneaux: [
    { id: "electricite", titre: "D'où vient l'électricité" }, { id: "intensite", titre: "CO₂ émis par kWh d'électricité" }] },
  co2: { texte: "Le lien avec la richesse, puis le CO₂ caché dans les produits échangés.", panneaux: [
    { id: "bulles", titre: "Richesse et CO₂ par habitant" }, { id: "importations", titre: "CO₂ émis sur place ou avec les échanges" }] },
  dependances: { texte: "Le fossile s'achète à l'étranger. Les panneaux solaires et les batteries aussi.", panneaux: [
    { id: "dependance", titre: "Origine de l'énergie consommée" }, { id: "techno", titre: "Commerce des panneaux et des batteries" },
    { id: "mineraux", titre: "Qui raffine les minéraux de l'énergie", large: true }] },
};
const LIMITES = {
  nuage: "les 30 plus gros consommateurs et les pays de l'UE",
  pic: "les 11 plus gros consommateurs de chaque échelle",
  importations: "les 20 plus gros émetteurs et les pays de l'UE",
  dependance: "les 20 plus gros consommateurs de fossile et les pays de l'UE",
  bulles: "les pays de plus d'un million d'habitants",
  electricite: "les pays suivis par Ember",
};

const html = new DOMParser().parseFromString(await (await fetch("recit.html")).text(), "text/html");
const modeles = document.getElementById("modeles").content;
for (const [cle, { texte, panneaux }] of Object.entries(VUES)) {
  const vue = document.getElementById(`vue-${cle}`);
  vue.innerHTML = `<p class="vue-texte">${texte}</p>`;
  const grille = document.createElement("div");
  grille.className = "tdb-grille";
  for (const { id, titre, large } of panneaux) {
    const source = html.getElementById(id) ?? modeles.getElementById(id);
    const panneau = document.createElement("section");
    panneau.className = `panneau-tdb${large ? " large" : ""}`;
    panneau.id = id;
    panneau.setAttribute("aria-label", titre);
    panneau.innerHTML = `<div class="panneau-tete"><h2>${titre}</h2><button type="button" class="expliquer" aria-label="Expliquer : ${titre}">Expliquer</button></div><p class="tdb-absent" hidden></p><p class="tdb-absent tdb-avant" hidden></p>`;
    panneau.append(source.querySelector("figure.graphique"), source.querySelector("details.tableau"));
    panneau.querySelector(".expliquer").addEventListener("click", () => expliquer(id, titre));
    grille.append(panneau);
  }
  vue.append(grille);
}

const FICHIERS = ["cascade", "nuage", "pic", "bulles", "importations", "dependance", "technologies", "accumulation", "electricite", "mineraux", "carte", "fiches", "flux"];
const d = Object.fromEntries(await Promise.all(FICHIERS.map(async (f) => [f, await d3.json(`data/${f}.json`)])));
const cascade = creerCascade(d.cascade);
const nuage = creerNuage(d.nuage);
const pic = creerPic(d.pic);
const bulles = creerBulles(d.bulles);
const importations = creerImportations(d.importations);
const dependance = creerDependance(d.dependance);
const techno = creerTechnologies(d.technologies);
const accumulation = creerAccumulation(d.accumulation);
const electricite = creerElectricite(d.electricite);
const intensite = creerIntensite(d.electricite);
creerMineraux(d.mineraux);

// Tout ce qu'on sait de chaque pays, réuni pour la vue d'ensemble.
const pays = new Map(Object.entries(d.fiches.fiches).map(([iso, f]) => [iso, {
  ...f, classe: true, ue: Boolean(d.carte.pays[iso]?.ue), intensite: d.electricite.pays[iso]?.intensite, pop: d.bulles.pays[iso]?.pop.at(-1),
}]));

const presents = (lignes) => new Set(lignes.map((l) => l.iso));
const DANS = {
  ...Object.fromEntries(["nuage", "pic", "importations", "dependance"].map((k) => [k, { monde: presents(d[k].monde), ue: presents(d[k].ue) }])),
  ...Object.fromEntries(["bulles", "electricite"].map((k) => { const s = new Set(Object.keys(d[k].pays)); return [k, { monde: s, ue: s }]; })),
};

const etat = { vue: "ensemble", region: "monde", annee: 2024, pays: "", indicateur: "fossile" };
const nomPays = (iso) => pays.get(iso)?.nom ?? iso;
const estPays = (iso) => pays.has(iso) && !["MONDE", "UE27"].includes(iso);

const liste = d3.select("#tdb-pays");
liste.selectAll("option.pays").data([...pays].filter(([iso]) => estPays(iso)).sort((a, b) => a[1].nom.localeCompare(b[1].nom, "fr")))
  .join("option").attr("class", "pays").attr("value", ([iso]) => iso).text(([, p]) => p.nom);

function absent(id) {
  const { pays: iso, region } = etat;
  const manque = iso && DANS[id] && !DANS[id][region].has(iso);
  d3.select(`#${id} .tdb-absent`).attr("hidden", manque ? null : true)
    .text(manque ? `${nomPays(iso)} n'apparaît pas ici : ce graphique montre ${LIMITES[id]}.` : "");
  return !manque;
}
const avertir = (id, visible, texte) => d3.select(`#${id} .tdb-avant`).attr("hidden", visible ? null : true).text(texte);

function dessinerVue() {
  const { vue, region, annee, pays: iso } = etat;
  const accent = (id) => (absent(id) && iso ? [iso, region === "ue" ? "UE27" : "MONDE"] : []);
  if (vue === "ensemble") ensemble.afficher(etat);
  if (vue === "energie") {
    // La cascade et le nuage mesurent l'évolution depuis 2015 : avant, ils restent sur 2015.
    const depuis2015 = Math.max(2015, annee);
    cascade.afficher({ region, annee: depuis2015, visibles: 9, accent: null });
    nuage.afficher({ region, annee: depuis2015, accent: accent("nuage") });
    for (const id of ["cascade", "nuage"]) avertir(id, annee < 2015, `Ce graphique mesure l'évolution depuis 2015 : il reste sur 2015 pour ${annee}.`);
    pic.afficher({ region, annee, accent: accent("pic") });
    accumulation.afficher({ annee });
    avertir("accumulation", region === "ue", "Cette longue série n'existe que pour le monde : le filtre UE à 27 ne la change pas.");
  }
  if (vue === "electricite") {
    absent("electricite");
    electricite.afficher({ region, annee, pays: iso });
    intensite.afficher({ region, annee, pays: iso });
  }
  if (vue === "co2") {
    bulles.afficher({ region, annee, pays: iso && absent("bulles") ? iso : null, accent: [] });
    const a = accent("importations");
    importations.afficher({ region, accent: a.length ? a : null });
  }
  if (vue === "dependances") {
    dependance.afficher({ region, annee, accent: accent("dependance") });
    // Le commerce n'est connu que de 2022 à 2024.
    techno.afficher({ region, annee: Math.max(2022, annee), accent: ["CHN"] });
    avertir("techno", annee < 2022, `Ces données commencent en 2022 : le graphique reste sur 2022 pour ${annee}.`);
  }
}

function appliquer() {
  const { vue, region, annee, pays: iso, indicateur } = etat;
  Object.assign(contexte, { region, annee, pays: iso || null, indicateur });
  d3.selectAll("[data-vue]").attr("aria-selected", function () { return String(this.dataset.vue === vue); })
    .attr("tabindex", function () { return this.dataset.vue === vue ? 0 : -1; });
  d3.selectAll(".tdb-vue").attr("hidden", function () { return this.id === `vue-${vue}` ? null : true; });
  d3.selectAll("[data-tdb-region]").attr("aria-pressed", function () { return String(this.dataset.tdbRegion === region); });
  d3.select("#tdb-annee").property("value", annee);
  d3.select("#tdb-annee-texte").text(annee);
  liste.property("value", iso);
  d3.select("#tdb-suivi").attr("hidden", iso ? null : true);
  d3.select("#tdb-fiche").attr("href", `pays.html#${iso}`);
  ecrireAdresse({ vue, region, annee, pays: iso, indicateur });
  dessinerVue();
}

// Un seul point d'entrée pour tout changement, d'où qu'il vienne.
function changer(nouvel) {
  Object.assign(etat, nouvel);
  if (nouvel.pays && etat.region === "ue" && !pays.get(etat.pays).ue) etat.region = "monde";
  if (nouvel.region === "ue" && etat.pays && !pays.get(etat.pays).ue) etat.pays = "";
  appliquer();
}
const ensemble = creerEnsemble({ pays, flux: d.flux, changer });

// Cliquer un pays dans n'importe quel graphique le suit partout. Les marques portent leur code pays.
function paysClique(cible, limite) {
  for (let n = cible; n && n !== limite; n = n.parentNode) {
    const iso = n.__data__?.iso;
    if (iso) return estPays(iso) ? iso : null;
  }
  return null;
}
for (const cle of Object.keys(VUES)) {
  const vue = document.getElementById(`vue-${cle}`);
  vue.addEventListener("click", (e) => {
    if (e.target.closest("button, a, select, summary, input")) return;
    const iso = paysClique(e.target, vue);
    if (iso) changer({ pays: iso === etat.pays ? "" : iso });
  });
  vue.addEventListener("keydown", (e) => {
    const iso = e.key === "Enter" && paysClique(e.target, vue);
    if (iso) changer({ pays: iso === etat.pays ? "" : iso });
  });
  vue.addEventListener("pointerover", (e) => { if (e.target.style) e.target.style.cursor = paysClique(e.target, vue) ? "pointer" : ""; });
}

// Lecture : toutes les années défilent, sur la vue affichée.
const boutonLire = d3.select("#tdb-lire");
let minuterie = null;
function arreter() {
  clearInterval(minuterie);
  minuterie = null;
  boutonLire.text("Lire");
}
boutonLire.on("click", () => {
  if (minuterie) return arreter();
  changer({ annee: etat.annee >= 2024 ? (etat.vue === "ensemble" ? INDICATEURS.find((i) => i.cle === etat.indicateur).debut : 2000) : etat.annee });
  boutonLire.text("Pause");
  minuterie = setInterval(() => {
    changer({ annee: etat.annee + 1 });
    if (etat.annee >= 2024) arreter();
  }, 900);
});

d3.selectAll("[data-tdb-region]").on("click", function () { changer({ region: this.dataset.tdbRegion }); });
d3.select("#tdb-annee").on("input", function () { arreter(); changer({ annee: Number(this.value) }); });
liste.on("change", function () { changer({ pays: this.value }); });
d3.select("#tdb-oublier").on("click", () => changer({ pays: "" }));
addEventListener("keydown", (e) => { if (e.key === "Escape" && etat.pays && !e.defaultPrevented) changer({ pays: "" }); });
const onglets = [...document.querySelectorAll("[data-vue]")];
onglets.forEach((o, i) => {
  o.addEventListener("click", () => { arreter(); changer({ vue: o.dataset.vue }); scrollTo(0, 0); });
  o.addEventListener("keydown", (e) => {
    const cible = onglets[{ ArrowRight: i + 1, ArrowLeft: i - 1 }[e.key]];
    if (cible) { cible.focus(); cible.click(); }
  });
});

function depuisAdresse() {
  // Un lien court comme dashboard.html#accumulation ouvre la vue qui contient ce graphique.
  const court = location.hash.slice(1);
  const vueDe = Object.entries(VUES).find(([, v]) => v.panneaux.some((p) => p.id === court))?.[0];
  if (vueDe) {
    changer({ vue: vueDe });
    return document.getElementById(court).scrollIntoView();
  }
  const a = lireAdresse();
  const nouvel = { pays: estPays(a.pays) ? a.pays : "" };
  if (a.vue === "ensemble" || VUES[a.vue]) nouvel.vue = a.vue;
  if (["monde", "ue"].includes(a.region)) nouvel.region = a.region;
  if (Number(a.annee) >= 2000 && Number(a.annee) <= 2024) nouvel.annee = Number(a.annee);
  if (INDICATEURS.some((i) => i.cle === a.indicateur)) nouvel.indicateur = a.indicateur;
  changer(nouvel);
}
addEventListener("hashchange", depuisAdresse);
depuisAdresse();
pagePrete();
