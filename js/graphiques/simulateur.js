// Simulateur : deux taux de croissance constants, et le fossile fournit ce qui manque.
import { nombre, signe, twh } from "./graphiques-these.js";

export const HORIZON = 2050;
export const CRISE = [2028, 2032];
const REPERE = 2015;

// Taux annuel moyen, en %, de 2015 à la dernière année connue. Arrondi au dixième, comme les réglages.
export function tendance({ debut, fin }, { fossile, propre }) {
  const total = fossile.map((f, i) => f + propre[i]);
  const taux = (s) => Math.round(1000 * ((s.at(-1) / s[REPERE - debut]) ** (1 / (fin - REPERE)) - 1)) / 10;
  return { demande: taux(total), propre: taux(propre) };
}

export function projeter({ fin }, { fossile, propre }, { demande, propre: vitesse, crise = 0 }) {
  let [d, p] = [fossile.at(-1) + propre.at(-1), propre.at(-1)];
  const annees = [{ annee: fin, fossile: fossile.at(-1), propre: p }];
  for (let annee = fin + 1; annee <= HORIZON; annee += 1) {
    const perdu = annee >= CRISE[0] && annee <= CRISE[1] ? 1 - crise / 100 : 1;
    d *= 1 + demande / 100;
    p *= 1 + (vitesse * perdu) / 100;
    // Le bas-carbone ne peut pas dépasser la demande : le fossile s'arrête à zéro.
    annees.push({ annee, fossile: Math.max(0, d - p), propre: Math.min(p, d) });
  }
  return annees;
}

// Vitesse du bas-carbone à partir de laquelle le fossile baisse tout de suite.
export const seuil = ({ fossile, propre }, demande) => (demande * (fossile.at(-1) + propre.at(-1))) / propre.at(-1);

export function creerSimulateur(donnees) {
  const { debut, fin, bilans } = donnees;
  const etat = { perimetre: "energie", lieu: "MONDE", demande: 0, propre: 0, crise: 0 };
  const toile = d3.select("#simu-toile");
  const svg = toile.append("svg").attr("role", "img");
  const grille = svg.append("g").attr("class", "grille");
  const annees = svg.append("g").attr("class", "grille");
  const bande = svg.append("rect").attr("class", "bande-crise");
  const present = svg.append("line").attr("class", "repere-annee");
  const lignes = ["fossile", "propre"].map((cle) => {
    const g = svg.append("g").attr("class", `ligne-simu ${cle}`);
    return { cle, passe: g.append("path"), futur: g.append("path").attr("class", "futur"), point: g.append("circle").attr("r", 4.5),
      nom: g.append("text").attr("class", "nom-couche"), valeur: g.append("text").attr("class", "nom-couche valeur-ligne") };
  });
  const cible = svg.append("rect").attr("fill", "transparent");
  const bulle = toile.append("div").attr("class", "bulle");
  svg.on("pointerleave", () => bulle.style("opacity", 0));
  const bilan = () => bilans[etat.perimetre][etat.lieu];
  const pct = (v, d = 1) => `${signe(v, d)}\u00a0%`;

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const b = bilan();
    const futur = projeter(donnees, b, etat);
    const passe = b.fossile.map((f, i) => ({ annee: debut + i, fossile: f, propre: b.propre[i] }));
    const petit = width < 480;
    const [gauche, droite, bas, haut] = [58, petit ? 86 : 118, 22, 14];
    const x = d3.scaleLinear([debut, HORIZON], [gauche, width - droite]);
    const y = d3.scaleLinear([0, d3.max([...passe, ...futur], (d) => Math.max(d.fossile, d.propre))], [height - bas, haut]).nice();
    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `Fossile et bas-carbone de ${debut} à ${HORIZON}. En ${HORIZON} : fossile ${twh(futur.at(-1).fossile)}, bas-carbone ${twh(futur.at(-1).propre)}.`);
    const t = grille.selectAll("g").data(y.ticks(5), (d) => d).join((e) => {
      const g = e.append("g");
      g.append("line");
      g.append("text").attr("text-anchor", "end").attr("dy", ".35em");
      return g;
    }).attr("transform", (d) => `translate(0,${y(d)})`);
    t.select("line").attr("x1", gauche).attr("x2", width - droite);
    t.select("text").attr("x", gauche - 6).text((d) => nombre(d));
    annees.selectAll("text").data(petit ? [2000, 2025, 2050] : [2000, 2010, 2025, 2040, 2050]).join("text").attr("x", (d) => x(d)).attr("y", height - 5).attr("text-anchor", "middle").text((d) => d);
    bande.attr("opacity", etat.crise ? 1 : 0).attr("x", x(CRISE[0] - 0.5)).attr("width", x(CRISE[1] + 0.5) - x(CRISE[0] - 0.5)).attr("y", haut).attr("height", height - bas - haut);
    present.attr("x1", x(fin)).attr("x2", x(fin)).attr("y1", haut).attr("y2", height - bas);
    const der = futur.at(-1);
    // Chaque étiquette reste dans le cadre, au-dessus des années. Trop proches, elles s'écartent.
    const [mini, maxi] = [16, height - bas - 20];
    const cadrer = (v) => Math.max(mini, Math.min(maxi, v));
    const [enHaut, enBas] = der.fossile >= der.propre ? ["fossile", "propre"] : ["propre", "fossile"];
    const places = { [enHaut]: cadrer(y(der[enHaut])), [enBas]: cadrer(y(der[enBas])) };
    const manque = Math.max(0, 34 - (places[enBas] - places[enHaut]));
    places[enBas] = Math.min(maxi, places[enBas] + manque / 2);
    places[enHaut] = Math.max(mini, places[enBas] - Math.max(34, places[enBas] - places[enHaut]));
    places[enBas] = Math.max(places[enBas], places[enHaut] + 34);
    for (const l of lignes) {
      const trait = d3.line((d) => x(d.annee), (d) => y(d[l.cle]));
      l.passe.attr("d", trait(passe));
      l.futur.attr("d", trait(futur));
      l.point.attr("cx", x(HORIZON)).attr("cy", y(der[l.cle]));
      l.nom.attr("x", width - droite + 10).attr("y", places[l.cle]).text(l.cle === "fossile" ? "Fossile" : "Bas-carbone");
      l.valeur.attr("x", width - droite + 10).attr("y", places[l.cle] + 15).text(petit ? nombre(der[l.cle]) : twh(der[l.cle]));
    }
    cible.attr("x", gauche).attr("width", Math.max(0, width - gauche - droite)).attr("height", height).on("pointermove pointerdown", (e) => {
      const [px, py] = d3.pointer(e, svg.node());
      const an = Math.round(x.invert(px));
      const d = [...passe, ...futur].find((q) => q.annee === an);
      if (!d) return;
      bulle.html("").append("strong").text(`${an}${an > fin ? " (simulé)" : ""}`);
      bulle.append("div").text(`Fossile : ${twh(d.fossile)}`);
      bulle.append("div").text(`Bas-carbone : ${twh(d.propre)}`);
      const n = bulle.node();
      bulle.style("left", `${Math.max(0, Math.min(width - n.offsetWidth, x(an) - n.offsetWidth / 2))}px`).style("top", `${Math.max(0, py - n.offsetHeight - 14)}px`).style("opacity", 1);
    });
  }

  function conclure() {
    const b = bilan();
    const futur = projeter(donnees, b, etat);
    const pic = futur.reduce((m, d) => (d.fossile > m.fossile ? d : m));
    const zero = futur.find((d) => d.fossile === 0);
    const ecart = 100 * (futur.at(-1).fossile / b.fossile.at(-1) - 1);
    const quand = pic.annee === HORIZON ? `Le fossile monte encore en ${HORIZON}`
      : pic.annee === fin ? `Le fossile baisse dès ${fin + 1}` : `Le fossile passe son pic en ${pic.annee}`;
    d3.select("#simu-resultat").text(zero ? `${quand} et disparaît en ${zero.annee}.` : `${quand} : ${pct(ecart, 0)} ${pic.annee === HORIZON ? "" : `en ${HORIZON} `}par rapport à ${fin}.`);
    const s = seuil(b, etat.demande);
    const phrases = [s > 0 && etat.propre >= s ? `Le bas-carbone dépasse les ${nombre(s, 1)}\u00a0% par an à partir desquels le fossile recule.`
      : s > 0 ? `Pour qu'il baisse tout de suite, le bas-carbone devrait croître d'au moins ${nombre(s, 1)}\u00a0% par an.`
      : "Avec une demande qui ne monte plus, toute croissance du bas-carbone fait reculer le fossile."];
    if (etat.crise) {
      const sans = projeter(donnees, b, { ...etat, crise: 0 });
      const plus = d3.sum(futur, (d) => d.fossile) - d3.sum(sans, (d) => d.fossile);
      phrases.push(`La crise fait brûler ${twh(plus)} de fossile en plus d'ici ${HORIZON}, soit ${nombre(12 * plus / b.fossile.at(-1))} mois de la consommation de ${fin}.`);
    }
    d3.select("#simu-detail").text(phrases.join(" "));
  }

  const REGLAGES = { demande: (v) => pct(v), propre: (v) => pct(v), crise: (v) => `${nombre(v)}\u00a0%` };
  function afficher(nouvel = {}) {
    Object.assign(etat, nouvel);
    for (const [cle, format] of Object.entries(REGLAGES)) {
      d3.select(`#simu-${cle}`).property("value", etat[cle]);
      d3.select(`#simu-${cle}-texte`).text(format(etat[cle]));
    }
    d3.selectAll("[data-simu]").attr("aria-pressed", function () { return String(this.dataset.simu === etat.perimetre); });
    d3.selectAll("[data-simu-lieu]").attr("aria-pressed", function () { return String(this.dataset.simuLieu === etat.lieu); });
    d3.selectAll("[data-scenario]").attr("aria-pressed", function () { return String(this.dataset.scenario === etat.scenario); });
    bulle.style("opacity", 0);
    conclure();
    dessiner();
  }

  function scenario(nom) {
    const t = tendance(donnees, bilan());
    const base = { ...t, crise: 0 };
    const change = { tendance: {}, stable: { demande: 0 }, double: { propre: Math.min(15, 2 * t.propre) }, crise: { crise: 50 } }[nom];
    afficher({ ...base, ...change, scenario: nom });
  }

  for (const cle of Object.keys(REGLAGES)) d3.select(`#simu-${cle}`).on("input", function () { afficher({ [cle]: Number(this.value), scenario: null }); });
  d3.selectAll("[data-scenario]").on("click", function () { scenario(this.dataset.scenario); });
  // Changer de périmètre change la tendance : on repart du même scénario, sur la nouvelle base.
  d3.selectAll("[data-simu]").on("click", function () { etat.perimetre = this.dataset.simu; scenario(etat.scenario ?? "tendance"); });
  d3.selectAll("[data-simu-lieu]").on("click", function () { etat.lieu = this.dataset.simuLieu; scenario(etat.scenario ?? "tendance"); });
  new ResizeObserver(() => { bulle.style("opacity", 0); dessiner(); }).observe(toile.node());
  scenario("tendance");
  return { afficher, scenario, etat };
}
