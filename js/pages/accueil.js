import { pagePrete } from "../commun/apparition.js";
import { creerMonde } from "../graphiques/monde.js";
import { contexte } from "../assistant/assistant.js";
import { lireAdresse, ecrireAdresse } from "../commun/adresse.js";
import { DEBUT, FIN, INDICATEURS } from "../commun/indicateurs.js";
import { DETROITS, fichiersDe, produitDe, PRODUITS, regionDe } from "../commun/echanges.js";
import { creerFrise } from "../commun/frise.js";
import { annees, direPeriode, ecrirePeriode, grouperJours, grouperMois, indiceDe, PAS } from "../commun/temps.js";
import * as echanges from "./volet-echanges.js";

// Page d'accueil : une carte, une date, un pays, et soit un indicateur, soit un produit échangé.
// Tout l'affichage découle de cet état ; chaque commande le modifie puis appelle afficher().
const etat = { indicateur: INDICATEURS[0], region: "monde", pas: "annee", date: `${FIN}-12-31`, pays: null, flux: null, ferme: null };
const REFERENCES = { monde: "MONDE", ue: "UE27" };

const donnees = {}; // les fichiers fins ou volumineux ne sont lus que si une vue en a besoin
const charger = (noms) => Promise.all(noms.map(async (n) => { donnees[n] ??= await d3.json(`data/${n}.json`); }));
const [carte, { fiches }, { pays: electricite }, topo50, topo110] = await Promise.all(
  ["carte", "fiches", "electricite", "frontieres-50m", "frontieres-110m"].map((f) => d3.json(`data/${f}.json`)));

// Les fiches couvrent les pays de plus d'un million d'habitants ; la carte de
// l'électricité en a davantage. On réunit les deux.
const pays = new Map(Object.entries(carte.pays).map(([iso, p]) => [iso, { nom: p.nom, ue: p.ue, elec: p.v }]));
for (const [iso, f] of Object.entries(fiches)) pays.set(iso, { ...pays.get(iso), ...f, intensite: electricite[iso]?.intensite, classe: true });
for (const [iso, nom] of Object.entries(carte.sans_donnees)) if (!pays.has(iso)) pays.set(iso, { nom });
const ensembles = new Set(Object.values(REFERENCES));
const estUE = (iso) => Boolean(pays.get(iso)?.ue);
const nom = (iso) => pays.get(iso)?.nom ?? donnees.echanges?.noms[iso] ?? donnees.flux?.noms[iso] ?? iso;

// ---- Ce que la carte montre à cet instant ----
// vue : { periodes, i, cle, region, pas, indicateur, valeur(iso, i), e } ; e n'existe que pour les échanges.
let vue = null;
const produit = () => produitDe(etat.flux);
const region = () => (produit() ? regionDe(produit(), etat.region) : etat.region);
const pasPossibles = () => (produit() ? produit().pas[region()] : ["annee", ...(etat.indicateur.fin?.pas ?? [])]);
const fichiers = () => (produit() ? fichiersDe(produit(), etat.pas) : etat.pas === "annee" ? [] : [etat.indicateur.fin.fichier]);

const series = new Map(); // séries mensuelles, hebdomadaires ou quotidiennes, calculées une fois
function vueFine({ indicateur, pas }) {
  const { fichier, serie, titre, note, seuils, format } = indicateur.fin;
  const d = donnees[fichier];
  const id = `${indicateur.cle}|${pas}`;
  if (!series.has(id)) series.set(id, { periodes: d.periodes ? grouperMois(d.periodes, pas) : grouperJours(d.debut, d.jours, pas), pays: new Map() });
  const { periodes, pays: connus } = series.get(id);
  const valeurs = (iso) => {
    if (!connus.has(iso)) {
      const v = d.pays[iso] ? serie(d.pays[iso]) : null;
      connus.set(iso, v && periodes.map((p) => d3.mean(v.slice(p.de, p.a), (x) => x) ?? null));
    }
    return connus.get(iso);
  };
  return { periodes, valeur: (iso, i) => valeurs(iso)?.[i] ?? null,
    indicateur: { ...indicateur, note: note ?? indicateur.note, titre: titre ?? indicateur.titre, seuils: seuils ?? indicateur.seuils, format: format ?? indicateur.format } };
}
function lireVue() {
  const commun = { region: region(), pas: etat.pas };
  if (produit()) {
    const e = echanges.preparer(donnees, { ...etat, produit: produit(), region: region() }, { nom, estUE });
    return { ...commun, periodes: e.jeu.periodes, i: e.i, cle: e.cle, indicateur: e.indicateur, valeur: e.valeur, e };
  }
  const { indicateur } = etat;
  const v = etat.pas === "annee"
    ? { periodes: annees(indicateur.debut, FIN), indicateur, valeur: (iso, i) => { const p = pays.get(iso); return p ? indicateur.valeur(p, indicateur.debut + i) : null; } }
    : vueFine(etat);
  const i = indiceDe(v.periodes, etat.date);
  return { ...commun, ...v, i, cle: v.periodes[i].cle };
}
const valeur = (iso, i = vue.i) => vue.valeur(iso, i);
const quand = () => ecrirePeriode(vue.cle, vue.pas);
const annee = () => Math.min(FIN, Number(vue.cle.slice(0, 4))); // les petites courbes du volet restent annuelles

const monde = creerMonde({ conteneur: "#monde", topo50, topo110, estUE, nom, valeur: (iso) => valeur(iso), choisir, fermer });

// Les pays comparés dans le volet et la légende : ceux qui ont une fiche.
function valeurs() {
  return [...pays].filter(([iso, p]) => p.classe && !ensembles.has(iso) && (vue.region === "monde" || p.ue))
    .map(([iso, p]) => ({ iso, nom: p.nom, v: valeur(iso) }))
    .filter((p) => p.v !== null).sort((a, b) => a.v - b.v);
}

function choisir(iso) {
  etat.pays = iso === etat.pays ? null : iso;
  // Un indicateur ne montre que l'Union à cette échelle ; les échanges montrent aussi ses fournisseurs.
  if (etat.pays && !produit() && etat.region === "ue" && !estUE(iso)) etat.region = "monde";
  afficher();
}
function fermer(detroit) {
  etat.ferme = etat.ferme === detroit ? null : detroit;
  afficher();
}

function reponse() {
  const f = pays.get(REFERENCES[etat.region]);
  const i = annee() - DEBUT;
  const v = valeur(REFERENCES[etat.region]);
  const ici = etat.region === "ue" ? "Dans l'Union européenne" : "Dans le monde";
  if (etat.indicateur.cle !== "fossile") return vue.indicateur.note;
  if (vue.i === 0) return "2015 est l'année de départ : avancez dans le temps pour voir qui remplace et qui ajoute.";
  const propre = f.propre[i] - f.propre[etat.indicateur.debut - DEBUT];
  if (v < -2) {
    // Le fossile peut reculer parce qu'il est remplacé, ou parce qu'on consomme moins.
    const fossile = f.fossile[i] - f.fossile[etat.indicateur.debut - DEBUT];
    return fossile + propre < fossile / 2
      ? `${ici}, le fossile recule, surtout parce qu'on consomme moins d'énergie. Le remplacement se voit dans l'électricité.`
      : `${ici}, le fossile recule : le remplacement commence.`;
  }
  if (v > 2) return `${ici}, le bas-carbone ${propre > 0 ? "s'ajoute au" : "ne remplace pas le"} fossile${propre > 0 ? " : il ne le remplace pas encore" : ""}.`;
  return `${ici}, le fossile est stable depuis 2015.`;
}

function ecrireListe(parent, titre, lignes) {
  if (!lignes.length) return;
  parent.append("h3").text(titre);
  const li = parent.append("ol").attr("class", "classement").selectAll("li").data(lignes).join("li")
    .append("button").attr("type", "button").on("click", (_, p) => choisir(p.iso));
  li.append("i").style("background", (p) => monde.couleur(vue.indicateur, p.v));
  li.append("span").text((p) => p.nom);
  li.append("b").text((p) => vue.indicateur.format(p.v));
}

function ecrireResume(volet) {
  const { indicateur, i } = vue;
  const depart = indicateur.cle === "fossile" && i === 0;
  const lignes = valeurs();
  const v = valeur(REFERENCES[etat.region]);
  volet.append("p").attr("class", "volet-lieu").text(`${etat.region === "ue" ? "Union européenne" : "Monde"}, ${quand()}`);
  volet.append("p").attr("class", "volet-valeur").text(v === null ? "–" : indicateur.format(v));
  volet.append("p").attr("class", "volet-titre").text(indicateur.titre);
  volet.append("p").attr("class", "volet-reponse").text(reponse());
  if (indicateur.cle === "fossile") volet.append("p").attr("class", "volet-note").text(indicateur.note);

  if (indicateur.classes && !depart) {
    const parts = indicateur.classes.map((c) => ({ ...c, n: lignes.filter((l) => c.test(l.v)).length }));
    volet.append("h3").text(`${lignes.length} pays avec des données`);
    volet.append("div").attr("class", "parts").attr("aria-hidden", "true").selectAll("i").data(parts.filter((p) => p.n))
      .join("i").style("flex-grow", (p) => p.n).style("background", (p) => p.couleur);
    const cles = volet.append("ul").attr("class", "parts-cles").selectAll("li").data(parts).join("li");
    cles.append("i").style("background", (p) => p.couleur);
    cles.append("b").text((p) => p.n);
    cles.append("span").text((p) => ` ${p.nom}`);
  }
  if (!depart) {
    // Une hausse doit être positive : dans l'UE, presque tous les pays sont en baisse.
    const sens = (s) => (indicateur.signe ? lignes.filter((l) => l.v * s > 0) : lignes);
    ecrireListe(volet, indicateur.haut, sens(1).slice(-3).reverse());
    ecrireListe(volet, indicateur.bas, sens(-1).slice(0, 3));
  }
  volet.append("a").attr("class", "volet-lien").attr("href", "dashboard.html").text("Voir toutes les analyses");
}

// Une petite courbe par question, avec un repère sur l'année choisie.
function petiteCourbe(volet, titre, series, format) {
  const utiles = series.filter((s) => s.v?.some((x) => x !== null));
  if (!utiles.length) return;
  const bloc = volet.append("div").attr("class", "mini");
  // La vue peut être en mars 2026 alors que ces séries s'arrêtent en 2024 : on dit l'année lue.
  bloc.append("h3").text(vue.pas === "annee" ? titre : `${titre}, année ${annee()}`);
  const i = annee() - DEBUT;
  const cles = bloc.append("p").attr("class", "mini-cles").selectAll("span").data(utiles).join("span");
  cles.append("i").style("background", (s) => s.couleur);
  cles.append("span").text((s) => `${s.nom} `);
  cles.append("b").text((s) => (s.v[i] === null ? "–" : format(s.v[i])));

  const [l, h] = [300, 64];
  const x = d3.scaleLinear([DEBUT, FIN], [4, l - 4]);
  const y = d3.scaleLinear([0, d3.max(utiles, (s) => d3.max(s.v)) || 1], [h - 2, 6]);
  const svg = bloc.append("svg").attr("viewBox", `0 0 ${l} ${h}`).attr("role", "img")
    .attr("aria-label", `${titre}, de ${DEBUT} à ${FIN}`);
  svg.append("line").attr("class", "mini-sol").attr("x2", l).attr("y1", h - 1).attr("y2", h - 1);
  svg.append("line").attr("class", "mini-repere").attr("x1", x(annee())).attr("x2", x(annee())).attr("y2", h);
  const ligne = d3.line().defined((v) => v !== null).x((_, k) => x(DEBUT + k)).y((v) => y(v));
  for (const s of utiles) {
    svg.append("path").attr("d", ligne(s.v)).style("stroke", s.couleur);
    if (s.v[i] !== null) svg.append("circle").attr("cx", x(annee())).attr("cy", y(s.v[i])).attr("r", 4).style("fill", s.couleur);
  }
}

function ecrirePays(volet) {
  const { indicateur } = vue;
  const p = pays.get(etat.pays);
  const v = valeur(etat.pays);
  const nombre = (x, d = 0) => x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const tete = volet.append("div").attr("class", "volet-tete");
  tete.append("h2").text(p.nom);
  tete.append("button").attr("type", "button").attr("class", "fermer").attr("aria-label", "Fermer la fiche").text("×")
    .on("click", () => choisir(etat.pays));
  volet.append("p").attr("class", "volet-valeur").text(v === null ? "Pas de donnée" : indicateur.format(v)).classed("absente", v === null);
  volet.append("p").attr("class", "volet-titre").text(indicateur.cle === "fossile" ? `Consommation de fossile, de ${indicateur.debut} à ${annee()}` : `${indicateur.titre}, ${quand()}`);

  const lignes = valeurs();
  const rang = lignes.length - lignes.findIndex((l) => l.iso === etat.pays);
  if (lignes.some((l) => l.iso === etat.pays) && !(indicateur.cle === "fossile" && vue.i === 0)) {
    volet.append("p").attr("class", "volet-reponse")
      .text(`${rang === 1 ? "1er" : `${rang}e`} sur ${lignes.length} pays, de la valeur la plus haute à la plus basse.`);
  }
  petiteCourbe(volet, "Énergie consommée", [
    { nom: "Fossile", v: p.fossile, couleur: "var(--fossile)" },
    { nom: "Bas-carbone", v: p.propre, couleur: "var(--bas-carbone)" },
  ], (x) => `${nombre(x)}\u00a0TWh`);
  petiteCourbe(volet, "Électricité bas-carbone", [
    { nom: "Part", v: p.elec, couleur: "var(--bas-carbone)" }], (x) => `${nombre(x)}\u00a0%`);
  petiteCourbe(volet, "CO₂ par habitant", [
    { nom: "Sur place", v: p.sol, couleur: "var(--encre-2)" },
    { nom: "Avec échanges", v: p.conso, couleur: "var(--importe)" },
  ], (x) => `${nombre(x, 1)}\u00a0t`);
  if (p.classe) volet.append("a").attr("class", "volet-lien").attr("href", `pays.html#${etat.pays}`).text("Ouvrir la fiche complète");
}

// Légende : cinq classes, et au-dessus le nombre de pays dans chacune.
function ecrireLegende() {
  const legende = d3.select("#legende-carte").html("");
  if (vue.e) return echanges.ecrireLegende(legende, vue.e);
  const { indicateur } = vue;
  const bac = d3.scaleThreshold(indicateur.seuils, d3.range(5));
  const comptes = d3.rollup(valeurs(), (l) => l.length, (l) => bac(l.v));
  const max = Math.max(1, ...comptes.values());
  legende.append("p").text("Nombre de pays par classe");
  const barres = legende.append("div").attr("class", "legende-barres").attr("aria-hidden", "true").selectAll("div").data(d3.range(5)).join("div");
  barres.append("span").text((i) => comptes.get(i) ?? "");
  barres.append("i").style("height", (i) => `${30 * (comptes.get(i) ?? 0) / max}px`).style("background", (i) => indicateur.couleurs[i]);
  legende.append("div").attr("class", "legende-classes").selectAll("i").data(indicateur.couleurs).join("i").style("background", (c) => c);
  legende.append("div").attr("class", "legende-seuils").selectAll("span").data(indicateur.seuils).join("span").text((s) => indicateur.format(s).replace(",0", ""));
  legende.append("p").attr("class", "legende-note").html("<i></i>Pas de donnée");
}

const frise = creerFrise({
  conteneur: "#frise",
  avancer(i) {
    // Une année choisie compte jusqu'à décembre : en passant au mois, on reste au même endroit.
    etat.date = etat.pas === "annee" ? `${vue.periodes[i].cle.slice(0, 4)}-12-31` : vue.periodes[i].cle;
    afficher();
  },
  changerPas(pas) { etat.pas = pas; afficher(); },
  fini: () => memoriser(),
});

// Les autres vues qui existent à ce pas de temps, proposées quand la vue actuelle ne l'a pas.
function ailleurs(pas) {
  const choix = [
    ...PRODUITS.filter((p) => p.pas.ue.includes(pas)).map((p) => {
      const partout = p.pas.monde.includes(pas);
      return { mode: "echanges", nom: `${p.nom}${partout ? "" : ", UE"}`, choisir: () => { Object.assign(etat, { flux: p.cle, pas, ...(partout ? {} : { region: "ue" }) }); afficher(); } };
    }),
    ...INDICATEURS.filter((i) => i.fin?.pas.includes(pas)).map((i) => ({ mode: "indicateurs", nom: i.onglet, choisir: () => { Object.assign(etat, { indicateur: i, flux: null, pas }); afficher(); } })),
  ];
  const ici = produit() ? "echanges" : "indicateurs";
  return choix.sort((a, b) => (b.mode === ici) - (a.mode === ici)).slice(0, 5);
}

function memoriser() {
  const { indicateur, pas, date, pays: iso, flux, ferme } = etat;
  ecrireAdresse({ indicateur: indicateur.cle, region: etat.region, ...(pas === "annee" ? { annee: vue.cle.slice(0, 4) } : { pas, date: vue.cle }), pays: iso, flux, ferme: flux ? ferme : null });
}

function dessiner() {
  const { pays: iso } = etat;
  vue = lireVue();
  const { e, indicateur } = vue;
  d3.selectAll("#modes button").attr("aria-pressed", function () { return String((this.dataset.mode === "echanges") === Boolean(e)); });
  d3.select("#onglets").attr("hidden", e ? true : null).selectAll("button").attr("aria-pressed", (d) => String(d === etat.indicateur));
  d3.select("#flux").attr("hidden", e ? null : true).selectAll("button").attr("aria-pressed", (d) => String(d.cle === etat.flux));
  // Sur téléphone, la rangée défile : le choix actif doit rester visible.
  const actif = document.querySelector(".onglets:not([hidden]) [aria-pressed=true]");
  if (actif) {
    const rangee = actif.parentElement;
    if (actif.offsetLeft < rangee.scrollLeft || actif.offsetLeft + actif.offsetWidth > rangee.scrollLeft + rangee.clientWidth) rangee.scrollLeft = actif.offsetLeft - 16;
  }
  d3.selectAll(".accueil-choix [data-region]").attr("aria-pressed", function () { return String(this.dataset.region === vue.region); });
  d3.select(".accueil-choix [data-region=monde]").property("disabled", Boolean(e?.produit.europe))
    .attr("title", e?.produit.europe ? "Nos données sur ces échanges ne couvrent que l'Europe" : null);

  const suivi = iso && (e ? e.bilan.has(iso) || e.serie.v.some(Boolean) : vue.periodes.some((_, i) => valeur(iso, i) !== null)) ? iso : REFERENCES[vue.region];
  frise.afficher({
    periodes: vue.periodes, i: vue.i, pas: vue.pas, dispo: pasPossibles(), ailleurs,
    serie: e ? e.serie.v : vue.periodes.map((_, i) => valeur(suivi, i)),
    titre: e ? `${iso ? `${nom(iso)} : ${e.serie.nom.toLowerCase()}` : e.serie.nom}` : `${nom(suivi)} : ${indicateur.titre.toLowerCase().replace("co₂", "CO₂").replace("kwh", "kWh")}`,
    cle: [etat.flux ?? etat.indicateur.cle, vue.region, vue.pas, suivi].join("|"),
  });

  monde.afficher({ region: vue.region, pays: iso, indicateur, vue: e?.vue ?? null, quand: direPeriode(vue.cle, vue.pas) });
  const volet = d3.select("#volet").html("").classed("volet-pays", Boolean(iso));
  if (e) echanges.ecrireVolet(volet, e, { choisir: (i) => choisir(i), fermer }); else if (iso) ecrirePays(volet); else ecrireResume(volet);
  ecrireLegende();
  Object.assign(contexte, { indicateur: etat.indicateur.cle, region: vue.region, annee: annee(), pays: iso, resume: e ? echanges.resumer(e) : vue.pas === "annee" ? null : resumer() });
  // Pendant la lecture, l'adresse attend : les navigateurs limitent le nombre d'écritures.
  if (!frise.enLecture()) memoriser();
}

// La vue à un pas fin, en phrases, pour l'assistant.
function resumer() {
  const { indicateur } = vue;
  const dire = (iso) => (valeur(iso) === null ? null : `${nom(iso)}, ${quand()} : ${indicateur.format(valeur(iso))}.`);
  return { source: etat.indicateur.cle === "co2" ? "Carbon Monitor" : "Ember",
    paragraphes: [`La carte montre « ${indicateur.titre} ». ${indicateur.note}`, dire(REFERENCES[vue.region]), etat.pays && dire(etat.pays)].filter(Boolean) };
}

let demande = 0;
async function afficher() {
  demande += 1;
  const moi = demande;
  // Le pas choisi n'existe pas toujours dans la nouvelle vue : on prend le plus fin qui reste.
  const possibles = pasPossibles();
  if (!possibles.includes(etat.pas)) etat.pas = PAS.map((p) => p.cle).slice(0, PAS.findIndex((p) => p.cle === etat.pas)).findLast((p) => possibles.includes(p));
  const manque = fichiers().filter((f) => !donnees[f]);
  if (manque.length) {
    d3.select("#frise").attr("aria-busy", "true");
    let echec = false;
    try { await charger(manque); } catch { echec = true; }
    d3.select("#frise").attr("aria-busy", null);
    if (moi !== demande) return; // le lecteur a déjà demandé autre chose
    if (echec) {
      Object.assign(etat, { flux: null, pas: "annee" });
      dessiner();
      return void frise.prevenir("Ces données n'ont pas pu être chargées. Vérifiez la connexion, puis réessayez.");
    }
  }
  dessiner();
}

d3.select("#onglets").selectAll("button").data(INDICATEURS).join("button").attr("type", "button")
  .text((d) => d.onglet).on("click", (_, d) => { frise.arreter(); etat.indicateur = d; afficher(); });
let dernierProduit = PRODUITS[0].cle;
d3.select("#flux").selectAll("button").data(PRODUITS).join("button").attr("type", "button")
  .text((d) => d.nom).on("click", (_, d) => { frise.arreter(); etat.flux = dernierProduit = d.cle; afficher(); });
d3.selectAll("#modes button").on("click", function () {
  frise.arreter();
  etat.flux = this.dataset.mode === "echanges" ? dernierProduit : null;
  if (!etat.flux && etat.pays && (!pays.has(etat.pays) || (etat.region === "ue" && !estUE(etat.pays)))) etat.pays = null;
  afficher();
});
d3.selectAll(".accueil-choix [data-region]").on("click", function () {
  frise.arreter();
  etat.region = this.dataset.region;
  if (etat.pays && !produit() && etat.region === "ue" && !estUE(etat.pays)) etat.pays = null;
  afficher();
});
d3.selectAll("[data-zoom]").on("click", function () { monde.zoomer(this.dataset.zoom); });

const parNom = new Map([...pays].filter(([iso]) => !ensembles.has(iso)).map(([iso, p]) => [p.nom.toLocaleLowerCase("fr"), iso]));
d3.select("#recherche-pays").selectAll("option")
  .data([...pays].filter(([iso]) => !ensembles.has(iso)).map(([, p]) => p.nom).sort((a, b) => a.localeCompare(b, "fr")))
  .join("option").attr("value", (d) => d);
d3.select("#recherche").on("input", function () {
  const iso = parNom.get(this.value.trim().toLocaleLowerCase("fr"));
  if (!iso) return;
  if (iso !== etat.pays) choisir(iso);
  this.value = "";
  this.blur();
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && etat.pays) choisir(etat.pays); });

// L'adresse décrit la vue : on la relit au départ, et si un lien la change.
// `annee=2024` suffit pour une année ; un pas plus fin s'écrit `pas=jour&date=2024-03-04`.
function depuisAdresse() {
  const a = lireAdresse();
  etat.indicateur = INDICATEURS.find((i) => i.cle === a.indicateur) ?? etat.indicateur;
  if (REFERENCES[a.region]) etat.region = a.region;
  etat.pas = PAS.some((p) => p.cle === a.pas) ? a.pas : "annee";
  if (/^\d{4}-\d\d-\d\d$/.test(a.date) && !Number.isNaN(Date.parse(a.date))) etat.date = a.date;
  else if (Number(a.annee) >= DEBUT && Number(a.annee) <= 2100) etat.date = `${Number(a.annee)}-12-31`;
  etat.pays = pays.has(a.pays) && !ensembles.has(a.pays) ? a.pays : null;
  etat.flux = produitDe(a.flux)?.cle ?? null;
  if (etat.flux) dernierProduit = etat.flux;
  etat.ferme = DETROITS.some((d) => d.cle === a.ferme) ? a.ferme : null;
  return afficher();
}
addEventListener("hashchange", () => { frise.arreter(); depuisAdresse(); });
await depuisAdresse();
pagePrete();
