// Aires empilées, en volumes ou en parts : utilisées pour l'énergie depuis 1800
// et pour l'électricité depuis 2000. L'ordre des couches ne change jamais.

export const COUCHES = [
  { cle: "bois", nom: "Biomasse traditionnelle" },
  { cle: "charbon", nom: "Charbon" },
  { cle: "petrole", nom: "Pétrole" },
  { cle: "gaz", nom: "Gaz" },
  { cle: "nucleaire", nom: "Nucléaire" },
  { cle: "hydraulique", nom: "Hydraulique" },
  { cle: "eolien", nom: "Éolien" },
  { cle: "solaire", nom: "Solaire" },
  { cle: "autres", nom: "Autres bas-carbone" },
];

const nombre = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 });
const pct = (v) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: v > 0 && v < 10 ? 1 : 0 })}\u00a0%`;
export const twh = (v) => `${nombre(v)}\u00a0TWh`;

// cles : les couches utilisées. noms : libellés propres à ce graphique.
export function creerEmpilement({ id, cles, noms = {}, titre }) {
  const couches = COUCHES.filter((c) => cles.includes(c.cle)).map((c) => ({ ...c, nom: noms[c.cle] ?? c.nom }));
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { lignes: [], annee: null, lieu: "", constat: () => "", mode: "volumes" };
  let survol = null;

  const toile = d3.select(`#${id}-toile`);
  const svg = toile.append("svg").attr("role", "img").attr("tabindex", 0);
  const gGrille = svg.append("g").attr("class", "grille");
  const gCouches = svg.append("g");
  const gAnnees = svg.append("g").attr("class", "grille");
  const repere = svg.append("line").attr("class", "repere-annee");
  const viseur = svg.append("line").attr("class", "repere-survol").attr("opacity", 0);
  const gNoms = svg.append("g");
  const cible = svg.append("rect").attr("fill", "transparent");
  const bulle = toile.append("div").attr("class", "bulle");

  const cle = d3.select(`#${id} .bilan`).selectAll("span").data(couches).join("span");
  cle.append("i").attr("class", (c) => `couche-cle ${c.cle}`);
  cle.append("span").text((c) => c.nom);

  const total = (l) => d3.sum(couches, (c) => l[c.cle]);

  function dessiner(anime = false) {
    const { width, height } = toile.node().getBoundingClientRect();
    const { lignes, mode } = etat;
    if (!width || !height || !lignes.length) return;
    const petit = width < 480;
    const marge = { haut: 20, droite: petit ? 8 : 160, bas: 24, gauche: petit ? 48 : 58 };
    const [premiere, derniere] = [lignes[0].annee, lignes.at(-1).annee];
    const x = d3.scaleLinear([premiere, derniere], [marge.gauche, width - marge.droite]);
    const max = mode === "parts" ? 100 : d3.max(lignes, total) || 1;
    const y = d3.scaleLinear([0, max], [height - marge.bas, marge.haut]);
    const piles = d3.stack().keys(couches.map((c) => c.cle))
      .value((l, k) => (mode === "parts" ? 100 * l[k] / (total(l) || 1) : l[k]))(lignes);

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `${titre}, ${etat.lieu}, de ${premiere} à ${derniere}. Les flèches gauche et droite lisent les années ; les chiffres sont aussi dans le tableau.`);
    const graduations = y.ticks(petit ? 4 : 5);
    const g = gGrille.selectAll("g").data(graduations, (d) => d).join((e) => {
      const n = e.append("g");
      n.append("line");
      n.append("text").attr("text-anchor", "end").attr("dy", ".35em");
      return n;
    }).attr("transform", (d) => `translate(0,${y(d)})`);
    g.select("line").attr("x1", marge.gauche).attr("x2", width - marge.droite);
    // L'unité n'est écrite qu'une fois, en haut de l'axe.
    g.select("text").attr("x", marge.gauche - 6).text((d) => (mode === "parts" ? pct(d) : nombre(d)));
    gGrille.selectAll("text.unite").data(mode === "parts" ? [] : ["TWh"]).join("text").attr("class", "unite")
      .attr("x", marge.gauche - 6).attr("y", 11).attr("text-anchor", "end").text((d) => d);

    const aire = d3.area().x((d) => x(d.data.annee)).y0((d) => y(d[0])).y1((d) => y(d[1]));
    const formes = gCouches.selectAll("path").data(piles, (p) => p.key).join("path")
      .attr("class", (p) => `couche ${p.key}`);
    (anime && !mouvementReduit.matches ? formes.transition().duration(500) : formes.interrupt()).attr("d", aire);

    const annees = premiere < 1900 ? [1800, 1850, 1900, 1950, 2000] : d3.range(Math.ceil(premiere / 5) * 5, derniere + 1, 5);
    gAnnees.selectAll("text").data(annees, (d) => d).join("text")
      .attr("x", (d) => x(d)).attr("y", height - 6).text((d) => d)
      .attr("text-anchor", (d) => (d === premiere ? "start" : d === derniere ? "end" : "middle"));

    const visible = etat.annee !== null && etat.annee >= premiere && etat.annee < derniere;
    repere.attr("opacity", visible ? 1 : 0).attr("x1", x(etat.annee ?? premiere)).attr("x2", x(etat.annee ?? premiere))
      .attr("y1", marge.haut - 6).attr("y2", height - marge.bas);

    // Le nom s'écrit à droite si la couche est assez épaisse ; la légende garde les autres.
    const etiquettes = petit ? [] : piles.map((p) => ({ cle: p.key, y: y((p.at(-1)[0] + p.at(-1)[1]) / 2), h: y(p.at(-1)[0]) - y(p.at(-1)[1]) }))
      .filter((p) => p.h >= 13);
    gNoms.selectAll("text").data(etiquettes, (p) => p.cle).join("text").attr("class", "nom-couche")
      .attr("x", width - marge.droite + 8).attr("y", (p) => p.y).attr("dy", ".35em")
      .text((p) => couches.find((c) => c.cle === p.cle).nom);

    cible.attr("x", marge.gauche).attr("y", 0).attr("width", Math.max(0, width - marge.gauche - marge.droite)).attr("height", height);
    cible.on("pointermove pointerdown", (e) => {
      const annee = x.invert(d3.pointer(e, svg.node())[0]);
      viser(d3.leastIndex(lignes, (l) => Math.abs(l.annee - annee)));
    });
    viser = (i) => {
      survol = i;
      const l = lignes[i];
      const t = total(l);
      viseur.attr("x1", x(l.annee)).attr("x2", x(l.annee)).attr("y1", marge.haut - 6).attr("y2", height - marge.bas).attr("opacity", 1);
      bulle.html("");
      bulle.append("strong").text(`${l.annee} : ${twh(t)}`);
      for (const c of [...couches].reverse()) {
        if (!l[c.cle]) continue;
        const d = bulle.append("div");
        d.append("i").attr("class", `couche-cle ${c.cle}`);
        d.append("span").text(`${c.nom} : ${twh(l[c.cle])} (${pct(100 * l[c.cle] / t)})`);
      }
      const large = bulle.node().offsetWidth;
      const px = x(l.annee);
      bulle.style("left", `${Math.max(0, px + 12 + large > width ? px - 12 - large : px + 12)}px`).style("top", "8px").style("opacity", 1);
    };
    d3.select(`#${id}-lieu`).text(`${etat.lieu}, ${premiere} à ${derniere}`);
    d3.select(`#${id} .constat`).text(etat.constat(mode));
    d3.selectAll(`#${id} [data-mode]`).attr("aria-pressed", function () { return String(this.dataset.mode === mode); });
  }

  let viser = () => {};
  function cacher() {
    survol = null;
    viseur.attr("opacity", 0);
    bulle.style("opacity", 0);
  }

  svg.on("pointerleave blur", cacher).on("keydown", (e) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") return cacher();
    if (!pas) return;
    e.preventDefault();
    const fin = etat.lignes.length - 1;
    viser(Math.max(0, Math.min(fin, (survol ?? fin + (pas < 0 ? 1 : 0)) + pas)));
  });
  d3.selectAll(`#${id} [data-mode]`).on("click", function () {
    etat.mode = this.dataset.mode;
    cacher();
    dessiner(true);
  });
  new ResizeObserver(() => { cacher(); dessiner(); }).observe(toile.node());

  function ecrireTableau(annees) {
    const lignes = etat.lignes.filter((l) => annees.includes(l.annee));
    const table = d3.select(`#${id}-tableau`).html("");
    table.append("caption").text(`${titre}, ${etat.lieu}, en TWh`);
    table.append("thead").append("tr").selectAll("th").data(["Énergie", ...lignes.map((l) => l.annee)]).join("th").attr("scope", "col").text((d) => d);
    const corps = table.append("tbody");
    for (const c of [...couches, { cle: null, nom: "Total" }]) {
      const tr = corps.append("tr").classed("total", c.cle === null);
      tr.append("th").attr("scope", "row").text(c.nom);
      for (const l of lignes) tr.append("td").text(nombre(c.cle ? l[c.cle] : total(l)));
    }
  }

  return {
    afficher(nouvelEtat) {
      cacher();
      Object.assign(etat, nouvelEtat);
      dessiner();
    },
    ecrireTableau,
  };
}
