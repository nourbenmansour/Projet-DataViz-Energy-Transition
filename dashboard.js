import { creerBulles } from "./js/bulles.js?v=4";
import { creerCarte } from "./js/carte.js?v=4";
import { creerCascade } from "./js/cascade.js?v=4";
import { creerImportations } from "./js/importations.js?v=4";
import { creerNuage } from "./js/nuage.js?v=4";
import { creerPic } from "./js/pic.js?v=4";
import { creerDependance } from "./js/dependance.js?v=4";

// Toujours redemander les fichiers au serveur : une copie ancienne en cache
// mélangerait des données et du code de versions différentes.
const FRAIS = { cache: "no-cache" };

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
  cascade: "les 74 pays dont OWID détaille toutes les sources d'énergie",
  nuage: "les 30 plus gros consommateurs et les pays de l'UE",
  pic: "les 11 plus gros consommateurs de chaque échelle",
  importations: "les 20 plus gros émetteurs et les pays de l'UE",
  dependance: "les 20 plus gros consommateurs de fossile et les pays de l'UE",
  bulles: "les pays de plus d'un million d'habitants",
};

const html = new DOMParser().parseFromString(await (await fetch("index.html", FRAIS)).text(), "text/html");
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
  Promise.all(["carte", "frontieres-50m", "frontieres-110m"].map((f) => d3.json(`data/${f}.json`, FRAIS)))
    .then((fichiers) => creerCarte(...fichiers)),
  d3.json("data/cascade.json", FRAIS).then(creerCascade),
  d3.json("data/nuage.json", FRAIS).then(creerNuage),
  d3.json("data/pic.json", FRAIS).then(creerPic),
  d3.json("data/bulles.json", FRAIS).then(creerBulles),
  d3.json("data/importations.json", FRAIS).then(creerImportations),
  d3.json("data/dependance.json", FRAIS).then(creerDependance),
  // Les mêmes fichiers, relus pour les chiffres clés et pour savoir quel pays figure où.
  Promise.all(["cascade", "nuage", "pic", "importations", "dependance", "fiches", "bulles"]
    .map((f) => d3.json(`data/${f}.json`, FRAIS))),
]);
const [dCascade, dNuage, dPic, dImport, dDep, dFiches, dBulles] = d;

const presents = (lignes) => new Set(lignes.map((l) => l.iso));
const DANS = {
  cascade: { monde: new Set(Object.keys(dCascade.pays ?? {})), ue: new Set(Object.keys(dCascade.pays ?? {})) },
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
  const { region, annee, pays } = etat;
  // Les chiffres suivent le pays choisi ; sinon le monde ou l'UE. Tout vient des fiches.
  const cle = pays || (region === "ue" ? "UE27" : "MONDE");
  const f = dFiches.fiches[cle];
  const i = dFiches.annees.indexOf(annee);
  const i2015 = dFiches.annees.indexOf(2015);
  const ok = (s, k) => s && s[k] !== null && s[k] !== undefined;
  // 99,5 % ne doit pas s'afficher « 100 % ».
  const pct = (v) => `${fr.format(v > 99 && v < 100 ? ".1f" : ".0f")(v)}\u00a0%`;
  const variation = (s) => (annee <= 2015 || !ok(s, i) || !ok(s, i2015) || !s[i2015] ? "—" : signe(100 * (s[i] / s[i2015] - 1)));
  const tuiles = [
    { cle: "fossile", titre: "Fossile brûlé depuis 2015", valeur: variation(f.fossile) },
    { cle: "propre", titre: "Bas-carbone depuis 2015", valeur: variation(f.propre) },
    { cle: "fossile", titre: "Part du fossile dans l'énergie",
      valeur: ok(f.fossile, i) && ok(f.propre, i) ? pct(100 * f.fossile[i] / (f.fossile[i] + f.propre[i])) : "—" },
    { cle: "propre", titre: "Électricité bas-carbone", valeur: ok(f.elec, i) ? pct(f.elec[i]) : "—" },
  ];
  const nom = pays ? f.nom : region === "ue" ? "Union européenne" : "Monde";
  const manque = tuiles.some((t) => t.valeur === "—") && annee > 2015;
  d3.select("#tdb-chiffres-titre").text(`${nom}, ${annee}${manque ? " (— : pas de donnée)" : ""}`);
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
  cascade.afficher({ region, annee: depuis2015, visibles: 9, accent: null,
    pays: pays && absent("cascade", pays, region) ? pays : null });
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
