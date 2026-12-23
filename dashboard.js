import { creerBulles } from "./js/bulles.js";
import { creerCarte } from "./js/carte.js";
import { creerCascade } from "./js/cascade.js";
import { creerImportations } from "./js/importations.js";
import { creerNuage } from "./js/nuage.js";
import { creerPic } from "./js/pic.js";
import { creerDependance } from "./js/dependance.js";

// Les graphiques sont ceux du récit : on reprend leur balisage dans index.html,
// pour qu'il n'existe qu'à un seul endroit.
const PANNEAUX = [
  { id: "carte", titre: "Électricité bas-carbone" },
  { id: "cascade", titre: "Qui remplace qui ? (depuis 2015)" },
  { id: "nuage", titre: "Pays par pays : remplacer ou ajouter" },
  { id: "pic", titre: "Qui a passé son pic de fossile ?" },
  { id: "bulles", titre: "Richesse et CO₂ par habitant" },
  { id: "importations", titre: "CO₂ émis sur place et avec les échanges" },
  { id: "dependance", titre: "D'où vient l'énergie ?" },
];
const LIMITES = {
  nuage: "les 30 plus gros consommateurs et les pays de l'UE",
  pic: "les 11 plus gros consommateurs de chaque échelle",
  importations: "les 20 plus gros émetteurs et les pays de l'UE",
  dependance: "les 20 plus gros consommateurs de fossile et les pays de l'UE",
  bulles: "les pays de plus d'un million d'habitants",
};
const BAS_CARBONE = ["nucleaire", "hydraulique", "eolien", "solaire", "autres"];
const FOSSILES = ["charbon", "petrole", "gaz"];

const html = new DOMParser().parseFromString(await (await fetch("index.html")).text(), "text/html");
const grille = document.getElementById("tdb-grille");
grille.replaceChildren();
for (const { id, titre } of PANNEAUX) {
  const source = html.getElementById(id);
  const panneau = document.createElement("section");
  panneau.className = "panneau-tdb";
  panneau.id = id;
  panneau.setAttribute("aria-label", titre);
  panneau.innerHTML = `<h2>${titre}</h2><p class="tdb-absent" hidden></p><p class="tdb-absent tdb-avant" hidden></p>`;
  panneau.append(source.querySelector("figure.graphique"), source.querySelector("details.tableau"));
  grille.append(panneau);
}

const [carte, cascade, nuage, pic, bulles, importations, dependance, d] = await Promise.all([
  Promise.all(["carte", "frontieres-50m", "frontieres-110m"].map((f) => d3.json(`data/${f}.json`)))
    .then((fichiers) => creerCarte(...fichiers)),
  d3.json("data/cascade.json").then(creerCascade),
  d3.json("data/nuage.json").then(creerNuage),
  d3.json("data/pic.json").then(creerPic),
  d3.json("data/bulles.json").then(creerBulles),
  d3.json("data/importations.json").then(creerImportations),
  d3.json("data/dependance.json").then(creerDependance),
  // Les mêmes fichiers, relus pour les chiffres clés et pour savoir quel pays figure où.
  Promise.all(["cascade", "carte", "nuage", "pic", "importations", "dependance", "fiches", "bulles"]
    .map((f) => d3.json(`data/${f}.json`))),
]);
const [dCascade, dCarte, dNuage, dPic, dImport, dDep, dFiches, dBulles] = d;

const presents = (lignes) => new Set(lignes.map((l) => l.iso));
const DANS = {
  nuage: { monde: presents(dNuage.monde), ue: presents(dNuage.ue) },
  pic: { monde: presents(dPic.monde), ue: presents(dPic.ue) },
  importations: { monde: presents(dImport.monde), ue: presents(dImport.ue) },
  dependance: { monde: presents(dDep.monde), ue: presents(dDep.ue) },
  bulles: { monde: new Set(Object.keys(dBulles.pays)), ue: new Set(Object.keys(dBulles.pays)) },
};

const etat = { region: "monde", annee: 2024, pays: "" };
const fr = d3.formatLocale({ decimal: ",", thousands: "\u202f", grouping: [3], currency: ["", ""], minus: "\u2212" });
const signe = (v) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${fr.format(".0f")(Math.abs(v))}\u00a0%`;
const nomPays = (iso) => dFiches.fiches[iso]?.nom ?? iso;

// Liste des pays : ceux qui ont une fiche, par ordre alphabétique.
const liste = d3.select("#tdb-pays");
liste.selectAll("option.pays")
  .data(Object.entries(dFiches.fiches).filter(([iso]) => !["MONDE", "UE27"].includes(iso))
    .sort((a, b) => a[1].nom.localeCompare(b[1].nom, "fr")))
  .join("option").attr("class", "pays").attr("value", ([iso]) => iso).text(([, f]) => f.nom);

function chiffres() {
  const { region, annee } = etat;
  const serie = dCascade.regions[region];
  const somme = (an, cles) => d3.sum(cles, (k) => serie[an][k]);
  const variation = (cles) => 100 * (somme(annee, cles) / somme(2015, cles) - 1);
  const ref = dFiches.fiches[region === "ue" ? "UE27" : "MONDE"];
  const i = dFiches.annees.indexOf(annee);
  const part = 100 * ref.fossile[i] / (ref.fossile[i] + ref.propre[i]);
  const elec = dCarte.references[region][dCarte.annees.indexOf(annee)];
  const tuiles = [
    { cle: "fossile", titre: "Fossile brûlé depuis 2015", valeur: annee <= 2015 ? "—" : signe(variation(FOSSILES)) },
    { cle: "propre", titre: "Bas-carbone depuis 2015", valeur: annee <= 2015 ? "—" : signe(variation(BAS_CARBONE)) },
    { cle: "fossile", titre: "Part du fossile dans l'énergie", valeur: `${fr.format(".0f")(part)}\u00a0%` },
    { cle: "propre", titre: "Électricité bas-carbone", valeur: `${fr.format(".0f")(elec)}\u00a0%` },
  ];
  d3.select("#tdb-chiffres-titre").text(`${region === "ue" ? "Union européenne" : "Monde"}, ${annee}`);
  d3.select("#tdb-tuiles").selectAll("div").data(tuiles).join((e) => {
    const t = e.append("div").attr("class", "tuile");
    t.append("p").attr("class", "tuile-titre");
    t.append("p").attr("class", "tuile-valeur");
    return t;
  }).call((t) => {
    t.select(".tuile-titre").html((x) => `<i class="c-${x.cle}"></i>${x.titre}`);
    t.select(".tuile-valeur").text((x) => x.valeur);
  });
}

function absent(id, iso, region) {
  const p = d3.select(`#${id} .tdb-absent`);
  const manque = iso && DANS[id] && !DANS[id][region].has(iso);
  p.attr("hidden", manque ? null : true)
    .text(manque ? `${nomPays(iso)} n'apparaît pas ici : ce graphique montre ${LIMITES[id]}.` : "");
  return !manque;
}

function appliquer() {
  const { region, annee, pays } = etat;
  const reference = region === "ue" ? "UE27" : "MONDE";
  const accent = (id) => {
    const visible = absent(id, pays, region);
    return pays && visible ? [pays, reference] : [];
  };
  carte.afficher({ region, annee, pays: pays || null });
  // La cascade et le nuage mesurent l'évolution depuis 2015 : avant, ils restent sur 2015.
  const depuis2015 = Math.max(2015, annee);
  cascade.afficher({ region, annee: depuis2015, visibles: 9, accent: null });
  nuage.afficher({ region, annee: depuis2015, accent: accent("nuage") });
  for (const id of ["cascade", "nuage"]) {
    d3.select(`#${id} .tdb-avant`).attr("hidden", annee < 2015 ? null : true)
      .text(`Ce graphique mesure l'évolution depuis 2015 : il reste sur 2015 pour ${annee}.`);
  }
  pic.afficher({ region, annee, accent: accent("pic") });
  bulles.afficher({ region, annee, pays: pays && absent("bulles", pays, region) ? pays : null, accent: [] });
  const a = accent("importations");
  importations.afficher({ region, accent: a.length ? a : null });
  dependance.afficher({ region, annee, accent: accent("dependance") });
  d3.select("#tdb-fiche").attr("hidden", pays ? null : true).attr("href", `pays.html#${pays}`)
    .text(pays ? `Voir la fiche : ${nomPays(pays)}` : "");
  d3.selectAll("[data-tdb-region]").attr("aria-pressed", function () { return String(this.dataset.tdbRegion === region); });
  d3.select("#tdb-annee-texte").text(annee);
  chiffres();
}

d3.selectAll("[data-tdb-region]").on("click", function () { etat.region = this.dataset.tdbRegion; appliquer(); });
d3.select("#tdb-annee").on("input", function () { etat.annee = +this.value; appliquer(); });
liste.on("change", function () { etat.pays = this.value; appliquer(); });
appliquer();
