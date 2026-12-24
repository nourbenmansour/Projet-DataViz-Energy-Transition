import { pagePrete } from "../commun/apparition.js";
import { contexte } from "../assistant/assistant.js";
import { creerAccumulation } from "../graphiques/accumulation.js";
import { creerAchats, creerBarres, creerPrix, creerTest, nombre, twh } from "../graphiques/graphiques-these.js";
import { creerSimulateur, seuil, tendance } from "../graphiques/simulateur.js";

// Page Thèse : un argument en six écrans. Les chiffres du texte sont calculés dans data/these.json.
const [d, accumulation, tableauDeBord] = await Promise.all([
  d3.json("data/these.json"), d3.json("data/accumulation.json"), fetch("dashboard.html").then((r) => r.text())]);
const { debut, fin, bilans } = d;
const pct = (v) => `${nombre(v)}\u00a0%`;
const entre = (b, a, z) => {
  const [fossile, propre] = [b.fossile[z - debut] - b.fossile[a - debut], b.propre[z - debut] - b.propre[a - debut]];
  return { fossile, propre, demande: fossile + propre };
};

// 1. La théorie : le graphique long d'Analyses, repris tel quel.
const modele = new DOMParser().parseFromString(tableauDeBord, "text/html").getElementById("modeles").content.getElementById("accumulation");
document.getElementById("place-accumulation").append(modele);
creerAccumulation(accumulation);
{
  const total = (i) => d3.sum(Object.values(accumulation.series), (s) => s.at(i));
  const i1900 = accumulation.annees.indexOf(1900);
  document.getElementById("retenir-theorie").textContent =
    `Nos données lui donnent raison : le monde consomme ${nombre(total(-1) / total(i1900))} fois plus d'énergie qu'en 1900, et le charbon, le pétrole et le gaz sont tous à leur record.`;
}

// 2. La chaîne
creerBarres({ id: "etapes-toile", etiquette: "Part de la Chine", lignes: d.chaine, valeur: (l) => l.part, format: pct, max: 100,
  classe: (l) => (l.fossile ? "fossile" : "chine"), groupe: (l) => ({ Raffiner: "Raffiner les minéraux", Vendre: "Vendre les équipements", Produire: "Produire l'électricité" }[l.etape]), gauche: 156 });
creerBarres({ id: "materiaux-toile", etiquette: "Minéraux par mégawatt", lignes: d.materiaux, valeur: (l) => l.kg, format: (v) => `${nombre(v)}\u00a0kg`,
  max: d3.max(d.materiaux, (l) => l.kg), classe: (l) => l.groupe, gauche: 112 });

// 3. L'effet
{
  const [avant, apres] = [d.solaire.find((s) => s.annee === 2010), d.solaire.at(-1)];
  const fois = nombre(avant.prix / apres.prix);
  document.getElementById("effet-titre").textContent = `Cette chaîne a rendu les panneaux ${fois} fois moins chers`;
  document.getElementById("effet-texte").textContent =
    `De 2010 à ${fin}, le prix du watt passe de ${nombre(avant.prix, 2)} à ${nombre(apres.prix, 2)} dollar. L'électricité solaire est multipliée par ${nombre(apres.twh / avant.twh)}. Les grandes usines chinoises y sont pour beaucoup.`;
  creerPrix(d.solaire);
  creerAchats(d.achats);
}

// 4. Le test
const NOMS = { MONDE: "Dans le monde", UE27: "Dans l'Union européenne", CHN: "En Chine", IND: "En Inde", USA: "Aux États-Unis" };
const test = creerTest(d);
// Le fossile avait déjà reculé certaines années : on les cite, avec la demande de l'époque.
function precedents(b, court) {
  const reculs = d3.range(debut + 1, fin).map((a) => ({ a, ...entre(b, a - 1, a) })).filter((v) => v.fossile < 0);
  const annees = reculs.map((v) => v.a);
  return `Le fossile avait déjà reculé en ${annees.slice(0, -1).join(", ")} et ${annees.at(-1)}, puis il était reparti.`
    + (reculs.every((v) => v.demande < court.demande / 2) ? " Mais la demande montait alors deux fois moins, ou baissait." : "");
}
function ecrireTest() {
  const { perimetre, lieu } = test.etat;
  const b = bilans[perimetre][lieu];
  const [long, court] = [entre(b, 2015, 2024), entre(b, 2024, fin)];
  const quoi = perimetre === "electricite" ? "d'électricité" : "d'énergie";
  const phrase = (v, periode) => {
    if (v.demande <= 0) return `${periode}, la demande ${quoi} baisse de ${twh(-v.demande)} et le bas-carbone ${v.propre >= 0 ? "gagne" : "perd"} ${twh(Math.abs(v.propre))}.`;
    if (v.propre <= 0) return `${periode}, la demande ${quoi} monte et le bas-carbone recule.`;
    return v.propre >= v.demande ? `${periode}, le bas-carbone couvre toute la demande ${quoi} en plus.`
      : `${periode}, le bas-carbone couvre ${pct(100 * v.propre / v.demande)} de la demande ${quoi} en plus.`;
  };
  const resultat = (v) => `Le fossile ${v.fossile < 0 ? "recule" : "augmente"} de ${twh(Math.abs(v.fossile))}.`;
  document.getElementById("test-retenir").textContent = `${NOMS[lieu]}, ${phrase(long, "de 2015 à 2024")} ${phrase(court, `En ${fin}`)} ${resultat(court)}`;
  document.getElementById("test-suite").textContent = {
    "electricite-MONDE": precedents(b, court),
    "energie-MONDE": "Transports, chauffage et industrie brûlent encore surtout du fossile. C'est là que l'addition continue.",
    "electricite-UE27": "Depuis 2015, l'éolien et le solaire ont pris l'essentiel de la place perdue par le charbon et le gaz. Mais en 2025, le bas-carbone n'a presque pas progressé.",
    "energie-UE27": `La baisse du fossile vient à ${pct(100 * long.demande / long.fossile)} d'une consommation plus faible, et non du remplacement.`,
    "electricite-CHN": "Le pays qui fabrique les panneaux est aussi celui qui en installe le plus.",
  }[`${perimetre}-${lieu}`] ?? "";
  d3.selectAll("[data-test]").attr("aria-pressed", function () { return String(this.dataset.test === perimetre); });
}
d3.selectAll("[data-test]").on("click", function () { test.afficher({ perimetre: this.dataset.test }); ecrireTest(); });
d3.select("#test-lieu").on("change", function () { test.afficher({ lieu: this.value }); ecrireTest(); });
test.afficher();
ecrireTest();

// 5. La suite
creerSimulateur(d);

// 6. Notre réponse
{
  const [E, N] = [bilans.electricite, bilans.energie];
  const [monde, elec, ue, ueElec] = [entre(N.MONDE, 2015, fin), entre(E.MONDE, 2024, fin), entre(N.UE27, 2015, 2024), entre(E.UE27, 2015, 2024)];
  const verdicts = [
    { question: "Les énergies s'ajoutent-elles ?", verdict: "Oui, encore", classe: "fossile",
      preuve: `Depuis 2015, le bas-carbone n'a couvert que ${pct(100 * monde.propre / monde.demande)} de l'énergie en plus dans le monde. Le fossile a fourni le reste.` },
    { question: "Les énergies propres dépendent-elles du fossile ?", verdict: "Oui, pour être fabriquées", classe: "fossile",
      preuve: "Le charbon alimente les usines de panneaux. Mais un panneau rembourse son CO₂ en moins d'un an." },
    { question: "Le bas-carbone peut-il faire reculer le fossile ?", verdict: "Oui, dans l'électricité", classe: "propre",
      preuve: `En ${fin}, il ajoute ${twh(elec.propre)} et la demande ${twh(elec.demande)}. L'électricité fossile baisse de ${twh(-elec.fossile)}.` },
    { question: "L'Europe montre-t-elle l'exemple ?", verdict: "En partie", classe: "neutre",
      preuve: `Depuis 2015, son électricité fossile perd ${twh(-ueElec.fossile)}. Mais sur toute l'énergie, ${pct(100 * ue.demande / ue.fossile)} de la baisse vient d'une consommation plus faible.` },
  ];
  const carte = d3.select("#verdicts").selectAll("article").data(verdicts).join("article").attr("class", (v) => `verdict ${v.classe}`);
  carte.append("h3").text((v) => v.question);
  carte.append("p").attr("class", "verdict-mot").text((v) => v.verdict);
  carte.append("p").text((v) => v.preuve);
  const t = tendance(d, N.MONDE);
  d3.select("#conditions").selectAll("li").data([
    `Aller plus vite, ou consommer moins. À la vitesse actuelle de la demande, le bas-carbone devrait croître de ${pct(seuil(N.MONDE, t.demande))} par an. Il fait ${nombre(t.propre, 1)}\u00a0%.`,
    "Faire passer les voitures, le chauffage et l'industrie à l'électricité, là où le remplacement marche déjà.",
    "Fabriquer dans plus de pays. Une crise des livraisons n'éteint pas les panneaux posés, mais elle retarde la baisse du fossile.",
  ]).join("li").text((x) => x);
  const r21 = entre(E.MONDE, 2020, 2021);
  d3.select("#doute").text(`Si l'électricité fossile repart à la hausse. C'est déjà arrivé : elle a baissé en 2019 et en 2020, puis a pris ${twh(r21.fossile)} en 2021. Il faudra plusieurs années de baisse pour parler de remplacement.`);
}

// Un écran à la fois : onglets, boutons, flèches du clavier et adresse (these.html#test).
const onglets = [...document.querySelectorAll('[role="tab"]')];
const vues = onglets.map((o) => document.getElementById(o.getAttribute("aria-controls")));
let place = 0;
function aller(i, { focus = false, adresse = true } = {}) {
  place = Math.max(0, Math.min(vues.length - 1, i));
  onglets.forEach((o, k) => { o.setAttribute("aria-selected", String(k === place)); o.tabIndex = k === place ? 0 : -1; });
  vues.forEach((v, k) => { v.hidden = k !== place; });
  document.getElementById("these-place").textContent = `${place + 1} sur ${vues.length}`;
  document.getElementById("these-avant").disabled = place === 0;
  document.getElementById("these-apres").disabled = place === vues.length - 1;
  contexte.etape = vues[place].id;
  if (adresse) history.replaceState(null, "", `#${vues[place].id}`);
  onglets[place].scrollIntoView({ block: "nearest", inline: "center" });
  if (focus) onglets[place].focus();
  else scrollTo(0, 0);
}
onglets.forEach((o, i) => {
  o.addEventListener("click", () => aller(i));
  o.addEventListener("keydown", (e) => {
    const cible = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: vues.length - 1 }[e.key];
    if (cible === undefined) return;
    e.preventDefault();
    aller(cible, { focus: true });
  });
});
document.getElementById("these-avant").addEventListener("click", () => aller(place - 1));
document.getElementById("these-apres").addEventListener("click", () => aller(place + 1));
const depuisAdresse = () => Math.max(0, vues.findIndex((v) => `#${v.id}` === location.hash));
addEventListener("hashchange", () => aller(depuisAdresse(), { adresse: false }));
aller(depuisAdresse(), { adresse: false });
pagePrete();
