// L'électricité, d'après Ember : la production par source, et le CO₂ émis par kWh.
import { creerEmpilement, twh } from "./empilement.js";

const REFERENCES = { monde: "MONDE", ue: "UE27" };
const FOSSILES = ["charbon", "petrole", "gaz"];
const nomLieu = (pays, iso) => (iso === "UE27" ? "Union européenne" : pays[iso].nom);

export function creerElectricite({ debut, pays }) {
  const cles = Object.keys(pays.MONDE.mix);
  const graphique = creerEmpilement({
    id: "electricite", cles, titre: "Électricité produite par source",
    noms: { petrole: "Pétrole et autres fossiles", autres: "Biomasse et autres" },
  });
  const lignesDe = (iso) => pays[iso].mix.charbon
    .map((_, i) => ({ annee: debut + i, ...Object.fromEntries(cles.map((c) => [c, pays[iso].mix[c][i]])) }))
    .filter((l) => l.charbon !== null);

  function constat(lignes, annee) {
    const fin = lignes.findLast((l) => l.annee <= annee);
    const depart = lignes.find((l) => l.annee === (annee > 2015 ? 2015 : lignes[0].annee));
    if (!fin || !depart || fin.annee <= depart.annee) return "Avancez dans le temps pour voir qui remplace et qui ajoute.";
    const ecart = (liste) => d3.sum(liste, (c) => fin[c] - depart[c]);
    const [fossile, propre] = [ecart(FOSSILES), ecart(cles.filter((c) => !FOSSILES.includes(c)))];
    const mot = (v) => `${v >= 0 ? "gagne" : "perd"} ${twh(Math.abs(v))}`;
    return `De ${depart.annee} à ${fin.annee}, le fossile ${mot(fossile)} et le bas-carbone ${mot(propre)}.`;
  }

  return {
    afficher({ region, annee, pays: iso }) {
      const lieu = iso && pays[iso] ? iso : REFERENCES[region];
      const lignes = lignesDe(lieu);
      graphique.afficher({ lignes, annee, lieu: nomLieu(pays, lieu), constat: () => constat(lignes, annee) });
      graphique.ecrireTableau([2000, 2005, 2010, 2015, 2020, lignes.at(-1).annee]);
    },
  };
}

export function creerIntensite({ debut, fin, pays }) {
  const etat = { region: "monde", annee: fin, pays: null };
  const toile = d3.select("#intensite-toile");
  const svg = toile.append("svg").attr("role", "img");
  const gGrille = svg.append("g").attr("class", "grille");
  const gAnnees = svg.append("g").attr("class", "grille");
  const repere = svg.append("line").attr("class", "repere-annee");
  const gLignes = svg.append("g");
  const cible = svg.append("rect").attr("fill", "transparent");
  const bulle = toile.append("div").attr("class", "bulle");
  const g = (v) => (v === null ? "pas de donnée" : `${v.toLocaleString("fr-FR")}\u00a0g`);

  function series() {
    const isos = ["MONDE", "UE27"];
    if (etat.pays && pays[etat.pays]) isos.push(etat.pays);
    return isos.map((iso) => ({ iso, nom: nomLieu(pays, iso), v: pays[iso].intensite,
      classe: { MONDE: "monde", UE27: "ue" }[iso] ?? "suivi" }));
  }

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 20, droite: petit ? 92 : 150, bas: 24, gauche: 40 };
    const s = series();
    const i = etat.annee - debut;
    const x = d3.scaleLinear([debut, fin], [marge.gauche, width - marge.droite]);
    const y = d3.scaleLinear([0, Math.max(600, d3.max(s, (l) => d3.max(l.v)))], [height - marge.bas, marge.haut]).nice();
    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `CO₂ émis par kWh d'électricité en ${etat.annee} : ${s.map((l) => `${l.nom} ${g(l.v[i])}`).join(", ")}.`);
    const traits = gGrille.selectAll("g").data(y.ticks(5), (d) => d).join((e) => {
      const n = e.append("g");
      n.append("line");
      n.append("text").attr("text-anchor", "end").attr("dy", ".35em");
      return n;
    }).attr("transform", (d) => `translate(0,${y(d)})`);
    traits.select("line").attr("x1", marge.gauche).attr("x2", width - marge.droite);
    traits.select("text").attr("x", marge.gauche - 6).text((d) => d.toLocaleString("fr-FR"));
    gAnnees.selectAll("text").data(petit ? [2000, 2010, 2020] : [2000, 2005, 2010, 2015, 2020]).join("text")
      .attr("x", (d) => x(d)).attr("y", height - 6).attr("text-anchor", (d) => (d === debut ? "start" : "middle")).text((d) => d);
    repere.attr("opacity", etat.annee < fin ? 1 : 0).attr("x1", x(etat.annee)).attr("x2", x(etat.annee))
      .attr("y1", marge.haut - 6).attr("y2", height - marge.bas);

    const ligne = d3.line().defined((v) => v !== null).x((_, k) => x(debut + k)).y((v) => y(v));
    // Deux noms ne se touchent jamais : le second est poussé vers le bas.
    const noms = s.map((l) => ({ ...l, dernier: l.v.findLast((v) => v !== null) })).sort((a, b) => b.dernier - a.dernier);
    let bas = -Infinity;
    for (const n of noms) { n.y = Math.max(y(n.dernier), bas + 34); bas = n.y; }
    const trop = Math.max(0, bas + 16 - (height - marge.bas + 4));
    for (const n of noms) n.y -= trop;

    const rangs = gLignes.selectAll("g").data(noms, (l) => l.iso).join((e) => {
      const n = e.append("g");
      n.append("path");
      n.append("circle").attr("r", 4.5);
      n.append("text").attr("class", "nom-couche");
      n.append("text").attr("class", "nom-couche valeur-ligne");
      return n;
    }).attr("class", (l) => `ligne-intensite ${l.classe}`);
    rangs.select("path").attr("d", (l) => ligne(l.v));
    rangs.select("circle").attr("cx", x(etat.annee)).attr("cy", (l) => y(l.v[i] ?? 0)).attr("opacity", (l) => (l.v[i] === null ? 0 : 1));
    rangs.select(".nom-couche").attr("x", width - marge.droite + 8).attr("y", (l) => l.y)
      .text((l) => (petit && l.iso === "UE27" ? "UE à 27" : petit && l.nom.length > 12 ? `${l.nom.slice(0, 11)}…` : l.nom));
    rangs.select(".valeur-ligne").attr("x", width - marge.droite + 8).attr("y", (l) => l.y + 15)
      .text((l) => (l.v[i] === null ? "–" : g(l.v[i])));

    cible.attr("x", marge.gauche).attr("width", Math.max(0, width - marge.gauche - marge.droite)).attr("height", height)
      .on("pointermove pointerdown", (e) => {
        const [px, py] = d3.pointer(e, svg.node());
        const an = Math.max(debut, Math.min(fin, Math.round(x.invert(px))));
        bulle.html("").append("strong").text(an);
        for (const l of noms) bulle.append("div").text(`${l.nom} : ${g(l.v[an - debut])}`);
        const b = bulle.node();
        bulle.style("left", `${Math.max(0, Math.min(width - b.offsetWidth, x(an) - b.offsetWidth / 2))}px`)
          .style("top", `${Math.max(0, py - b.offsetHeight - 14)}px`).style("opacity", 1);
      });
    d3.select("#intensite-lieu").text(`En ${etat.annee}, cycle de vie compris`);
    const m = pays[REFERENCES[etat.region]].intensite;
    d3.select("#intensite .constat").text(etat.annee > debut
      ? `${etat.region === "ue" ? "Dans l'Union européenne" : "Dans le monde"}, un kWh émet ${g(m[i])} de CO₂, contre ${g(m[0])} en ${debut}.` : "");
  }

  function ecrireTableau() {
    const annees = [2000, 2005, 2010, 2015, 2020, fin];
    const table = d3.select("#intensite-tableau").html("");
    table.append("caption").text("Grammes de CO₂ équivalent par kWh d'électricité produite");
    table.append("thead").append("tr").selectAll("th").data(["Pays", ...annees]).join("th").attr("scope", "col").text((d) => d);
    const [reference, reste] = [["MONDE", "UE27"], Object.keys(pays).filter((k) => !["MONDE", "UE27"].includes(k))];
    reste.sort((a, b) => pays[a].nom.localeCompare(pays[b].nom, "fr"));
    table.append("tbody").selectAll("tr").data([...reference, ...reste]).join("tr").classed("total", (k) => reference.includes(k)).each(function (k) {
      const tr = d3.select(this);
      tr.append("th").attr("scope", "row").text(nomLieu(pays, k));
      for (const an of annees) tr.append("td").text(pays[k].intensite[an - debut] ?? "–");
    });
  }

  svg.on("pointerleave", () => bulle.style("opacity", 0));
  ecrireTableau();
  new ResizeObserver(dessiner).observe(toile.node());
  return { afficher(nouvelEtat) { Object.assign(etat, nouvelEtat); dessiner(); } };
}
