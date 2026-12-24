// Les graphiques de la page Thèse. Chaque fonction crée le sien et se redessine à la bonne taille.

const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const twh = (v) => `${nombre(v)}\u00a0TWh`;
export const signe = (v, d = 0) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nombre(Math.abs(v), d)}`;
export { nombre };

function preparer(id, etiquette) {
  const toile = d3.select(`#${id}`);
  const svg = toile.append("svg").attr("role", "img").attr("aria-label", etiquette);
  const bulle = toile.append("div").attr("class", "bulle");
  const cacher = () => bulle.style("opacity", 0);
  svg.on("pointerleave", cacher);
  return {
    toile, svg, cacher,
    observer(dessiner) {
      const f = () => {
        const { width, height } = toile.node().getBoundingClientRect();
        if (width && height) { svg.attr("viewBox", `0 0 ${width} ${height}`); dessiner(width, height); }
      };
      new ResizeObserver(() => { cacher(); f(); }).observe(toile.node());
      return f;
    },
    montrer(lignes, x, y) {
      bulle.html("");
      lignes.forEach((l, i) => bulle.append(i ? "div" : "strong").text(l));
      const b = bulle.node();
      const { width } = toile.node().getBoundingClientRect();
      bulle.style("left", `${Math.max(0, Math.min(width - b.offsetWidth, x - b.offsetWidth / 2))}px`)
        .style("top", `${y - b.offsetHeight - 12 < 0 ? y + 16 : y - b.offsetHeight - 12}px`).style("opacity", 1);
    },
  };
}

function axeY(g, y, x1, x2, format, n = 5) {
  const t = g.selectAll("g").data(y.ticks(n), (d) => d).join((e) => {
    const p = e.append("g");
    p.append("line");
    p.append("text").attr("text-anchor", "end").attr("dy", ".35em");
    return p;
  }).attr("transform", (d) => `translate(0,${y(d)})`);
  t.select("line").attr("x1", x1).attr("x2", x2);
  t.select("text").attr("x", x1 - 6).text(format);
}

// Barres horizontales simples : une valeur par ligne, écrite au bout.
export function creerBarres({ id, etiquette, lignes, valeur, format, max, classe, groupe, gauche = 138 }) {
  const c = preparer(id, `${etiquette} : ${lignes.map((l) => `${l.nom} ${format(valeur(l))}`).join(", ")}.`);
  const rangs = c.svg.selectAll("g").data(lignes).join("g");
  rangs.append("text").attr("class", "groupe-barres");
  rangs.append("text").attr("class", "nom").attr("dy", ".35em").text((l) => l.nom);
  rangs.append("rect").attr("class", (l) => `barre-these ${classe(l)}`).attr("rx", 3);
  rangs.append("text").attr("class", "valeur").attr("dy", ".35em").text((l) => format(valeur(l)));
  c.observer((width, height) => {
    // Une ligne de titre s'ajoute au-dessus de chaque groupe.
    const titres = lignes.map((l, i) => Boolean(groupe) && groupe(l) !== (i ? groupe(lignes[i - 1]) : null));
    const pas = height / (lignes.length + 0.75 * d3.sum(titres, Number));
    const x = d3.scaleLinear([0, max], [0, width - gauche - 66]);
    const h = Math.min(20, pas * 0.6);
    let avant = 0;
    rangs.attr("transform", (_, i) => {
      if (titres[i]) avant += 0.75;
      return `translate(0,${(i + avant + 0.5) * pas})`;
    });
    rangs.select(".groupe-barres").attr("y", -pas * 0.72).text((l, i) => (titres[i] ? groupe(l) : ""));
    rangs.select("rect").attr("x", gauche).attr("y", -h / 2).attr("height", h).attr("width", (l) => x(valeur(l)));
    rangs.select(".valeur").attr("x", (l) => gauche + x(valeur(l)) + 8);
  });
}

// Prix en haut, production en bas : deux échelles, donc deux cadres, sur les mêmes années.
export function creerPrix(donnees) {
  const c = preparer("prix-toile", `Prix des panneaux et électricité solaire, de ${donnees[0].annee} à ${donnees.at(-1).annee}.`);
  const cadres = [
    { cle: "prix", titre: "Prix du watt, en dollars", format: (v) => `${nombre(v, 2)}\u00a0$`, axe: (v) => nombre(v), classe: "prix" },
    { cle: "twh", titre: "Électricité solaire, en TWh", format: twh, axe: (v) => nombre(v), classe: "solaire" },
  ].map((k) => ({ ...k, g: c.svg.append("g").attr("class", `cadre-${k.classe}`) }));
  for (const k of cadres) {
    k.grille = k.g.append("g").attr("class", "grille");
    k.g.append("text").attr("class", "titre-panneau").text(k.titre);
    k.g.append("path");
    k.g.selectAll("circle").data([0, 1]).join("circle").attr("r", 4);
    k.g.selectAll(".fin").data([0, 1]).join("text").attr("class", "valeur fin");
  }
  const annees = c.svg.append("g").attr("class", "grille");
  const viseur = c.svg.append("line").attr("class", "repere-survol").attr("opacity", 0);
  const bouts = [donnees.find((d) => d.annee === 2010), donnees.at(-1)];
  c.svg.on("pointerleave.viseur", () => viseur.attr("opacity", 0));
  c.observer((width, height) => {
    const [gauche, droite, bas] = [44, 58, 22];
    const h = (height - bas) / 2;
    const x = d3.scaleLinear(d3.extent(donnees, (d) => d.annee), [gauche, width - droite]);
    cadres.forEach((k, i) => {
      const y = d3.scaleLinear([0, d3.max(donnees, (d) => d[k.cle])], [h - 10, 34]).nice();
      k.g.attr("transform", `translate(0,${i * h})`);
      axeY(k.grille, y, gauche, width - droite, k.axe, 3);
      k.g.select(".titre-panneau").attr("x", 0).attr("y", 15);
      k.g.select("path").attr("d", d3.line((d) => x(d.annee), (d) => y(d[k.cle]))(donnees));
      k.g.selectAll("circle").attr("cx", (j) => x(bouts[j].annee)).attr("cy", (j) => y(bouts[j][k.cle]));
      k.g.selectAll(".fin").attr("x", (j) => x(bouts[j].annee) + 7).attr("y", (j) => y(bouts[j][k.cle]) - 6).text((j) => k.format(bouts[j][k.cle]).replace("\u00a0TWh", ""));
    });
    annees.selectAll("text").data([2000, 2005, 2010, 2015, 2020, 2025]).join("text").attr("x", (d) => x(d)).attr("y", height - 5)
      .attr("text-anchor", "middle").text((d) => d);
    c.svg.on("pointermove", (e) => {
      const [px, py] = d3.pointer(e, c.svg.node());
      const d = d3.least(donnees, (p) => Math.abs(p.annee - x.invert(px)));
      viseur.attr("x1", x(d.annee)).attr("x2", x(d.annee)).attr("y1", 24).attr("y2", height - bas).attr("opacity", 1);
      c.montrer([d.annee, `Panneau : ${cadres[0].format(d.prix)} par watt`, `Solaire : ${twh(d.twh)}`], x(d.annee), py);
    });
  });
}

const NOMMES = ["PAK", "NLD", "ESP", "IND", "USA", "FRA", "AUS", "BRA", "ZAF", "KHM"];
export function creerAchats(tous) {
  const c = preparer("achats-toile", "Chaque point est un pays : plus il achète de panneaux par habitant, plus son électricité solaire a progressé.");
  const points = tous.filter((p) => p.achats > 5).map((p) => ({ ...p, x: p.achats / p.pop, y: 1000 * p.gain / p.pop })).sort((a, b) => b.pop - a.pop);
  const grille = c.svg.append("g").attr("class", "grille");
  const grilleX = c.svg.append("g").attr("class", "grille");
  const titres = c.svg.append("g").attr("class", "grille");
  const ronds = c.svg.append("g").selectAll("circle").data(points).join("circle").attr("class", (p) => `bulle-pays${p.ue ? " ue" : ""}`);
  const noms = c.svg.append("g").selectAll("text").data(points.filter((p) => NOMMES.includes(p.iso))).join("text").attr("class", "nom-point").text((p) => p.nom);
  c.observer((width, height) => {
    const [gauche, bas] = [46, 38];
    const x = d3.scaleLog([0.09, 1500], [gauche, width - 12]);
    const y = d3.scaleLog([0.09, 1500], [height - bas, 24]);
    const crans = [0.1, 1, 10, 100, 1000];
    const f = (v) => nombre(v, v < 1 ? 1 : 0);
    const gy = grille.selectAll("g").data(crans).join((e) => { const p = e.append("g"); p.append("line"); p.append("text").attr("text-anchor", "end").attr("dy", ".35em"); return p; })
      .attr("transform", (d) => `translate(0,${y(d)})`);
    gy.select("line").attr("x1", gauche).attr("x2", width - 12);
    gy.select("text").attr("x", gauche - 6).text(f);
    grilleX.selectAll("text").data(crans).join("text").attr("x", (d) => x(d)).attr("y", height - bas + 16).attr("text-anchor", "middle").text(f);
    titres.selectAll("text").data([["kWh solaires gagnés par habitant", 0, 11, "start"], ["Dollars de panneaux achetés par habitant", width - 12, height - 5, "end"]]).join("text")
      .attr("x", (d) => d[1]).attr("y", (d) => d[2]).attr("text-anchor", (d) => d[3]).text((d) => d[0]);
    const r = (p) => 3 + Math.sqrt(p.pop) * 0.42;
    ronds.attr("cx", (p) => x(Math.max(0.09, p.x))).attr("cy", (p) => y(Math.max(0.09, p.y))).attr("r", r)
      .on("pointerenter pointermove", (_, p) => c.montrer([p.nom, `${nombre(p.x, p.x < 10 ? 1 : 0)}\u00a0$ de panneaux par habitant`, `${nombre(p.y, p.y < 10 ? 1 : 0)}\u00a0kWh solaires gagnés par habitant`], x(p.x), y(p.y)))
      .on("pointerleave", c.cacher);
    // Un nom à droite du point, à gauche s'il sort du cadre, et rien s'il en touche un autre.
    const boites = [];
    noms.attr("opacity", 1).each(function (p) {
      const n = d3.select(this);
      const large = this.getComputedTextLength();
      const place = [[r(p) + 4, 4, 0], [-r(p) - 4 - large, 4, 0], [-large / 2, -r(p) - 5, 0], [-large / 2, r(p) + 13, 0]].map(([dx, dy]) => ({ x: x(p.x) + dx, y: y(p.y) + dy }))
        .find((q) => q.x > gauche && q.x + large < width && !boites.some((b) => q.x < b.x + b.l && q.x + large > b.x && Math.abs(q.y - b.y) < 14));
      if (!place) return n.attr("opacity", 0);
      boites.push({ ...place, l: large });
      n.attr("x", place.x).attr("y", place.y);
    });
  });
}

// Le test : demande en plus et bas-carbone en plus, année par année.
export function creerTest({ debut, bilans }) {
  const c = preparer("test-toile", "");
  const etat = { perimetre: "electricite", lieu: "MONDE" };
  const grille = c.svg.append("g").attr("class", "grille");
  const zero = c.svg.append("line").attr("class", "sol-test");
  const gAnnees = c.svg.append("g");
  const redessiner = c.observer((width, height) => {
    const lignes = variations(etat.perimetre, etat.lieu);
    const [gauche, bas, haut] = [58, 44, 10];
    const x = d3.scaleBand(lignes.map((l) => l.annee), [gauche, width]).paddingInner(0.28).paddingOuter(0.1);
    const y = d3.scaleLinear([Math.min(0, d3.min(lignes, (l) => Math.min(l.demande, l.propre))), Math.max(0, d3.max(lignes, (l) => Math.max(l.demande, l.propre)))], [height - bas, haut]).nice();
    axeY(grille, y, gauche, width, (d) => signe(d));
    zero.attr("x1", gauche).attr("x2", width).attr("y1", y(0)).attr("y2", y(0));
    const saut = width < 520 ? 5 : width < 900 ? 4 : 2;
    const g = gAnnees.selectAll("g").data(lignes, (l) => l.annee).join((e) => {
      const n = e.append("g");
      n.append("rect").attr("class", "cible-annee").attr("fill", "transparent");
      n.append("rect").attr("class", "barre-demande").attr("rx", 1.5);
      n.append("rect").attr("class", "barre-propre").attr("rx", 1.5);
      n.append("text").attr("class", "sens").attr("text-anchor", "middle");
      n.append("text").attr("class", "an").attr("text-anchor", "middle");
      return n;
    }).attr("transform", (l) => `translate(${x(l.annee)},0)`);
    const l2 = x.bandwidth() / 2;
    const poser = (sel, cle) => sel.attr("y", (l) => y(Math.max(0, l[cle]))).attr("height", (l) => Math.max(1, Math.abs(y(l[cle]) - y(0)))).attr("width", Math.max(1, l2 - 0.5));
    poser(g.select(".barre-demande"), "demande").attr("x", 0);
    poser(g.select(".barre-propre"), "propre").attr("x", l2 + 0.5);
    g.select(".cible-annee").attr("x", -x.step() * 0.14).attr("width", x.step()).attr("height", height);
    g.select(".sens").attr("x", l2).attr("y", height - 24).text((l) => (l.fossile < 0 ? "▼" : "▲"))
      .attr("class", (l) => `sens ${l.fossile < 0 ? "descend" : "monte"}`);
    // La dernière année s'écrit vers la gauche, sinon elle sort du cadre sur téléphone.
    g.select(".an").attr("x", (l) => (l === lignes.at(-1) && x.bandwidth() < 30 ? x.bandwidth() : l2)).attr("text-anchor", (l) => (l === lignes.at(-1) && x.bandwidth() < 30 ? "end" : "middle")).attr("y", height - 6).text((l) => ((lignes.at(-1).annee - l.annee) % saut ? "" : l.annee));
    g.on("pointerenter pointerdown", (_, l) => c.montrer([l.annee, `Demande : ${signe(l.demande)}\u00a0TWh`, `Bas-carbone : ${signe(l.propre)}\u00a0TWh`, `Fossile : ${signe(l.fossile)}\u00a0TWh`],
      x(l.annee) + l2, Math.min(y(Math.max(l.demande, l.propre, 0)), height * 0.6)));
    c.svg.attr("aria-label", `Demande et bas-carbone ajoutés chaque année, de ${lignes[0].annee} à ${lignes.at(-1).annee}. Les chiffres sont dans le tableau.`);
  });

  function variations(perimetre, lieu) {
    const { fossile, propre } = bilans[perimetre][lieu];
    return fossile.slice(1).map((f, i) => {
      const [df, dp] = [f - fossile[i], propre[i + 1] - propre[i]];
      return { annee: debut + i + 1, fossile: df, propre: dp, demande: df + dp };
    });
  }
  function ecrireTableau() {
    const table = d3.select("#test-tableau").html("");
    table.append("caption").text("Variation d'une année sur l'autre, en TWh");
    table.append("thead").append("tr").selectAll("th").data(["Année", "Demande", "Bas-carbone", "Fossile"]).join("th").attr("scope", "col").text((d) => d);
    table.append("tbody").selectAll("tr").data(variations(etat.perimetre, etat.lieu).reverse()).join("tr").each(function (l) {
      const tr = d3.select(this);
      tr.append("th").attr("scope", "row").text(l.annee);
      for (const v of [l.demande, l.propre, l.fossile]) tr.append("td").text(signe(v));
    });
  }
  return {
    etat,
    afficher(nouvel = {}) { Object.assign(etat, nouvel); c.cacher(); ecrireTableau(); redessiner(); },
  };
}
