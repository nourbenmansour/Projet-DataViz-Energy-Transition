// Scène 5 : CO₂ par habitant émis sur place, puis CO₂ lié à la consommation.
// Les points glissent d'une mesure à l'autre ; le trait garde la distance visible.

const LIEUX = { monde: "Les 20 plus gros émetteurs", ue: "Union européenne" };
const MAXIMUM = 28; // même axe aux deux échelles

const tonnes = (v) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0t`;

export function creerImportations(donnees) {
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", mesure: "sol", accent: null };

  const toile = d3.select("#importations-toile");
  const svg = toile.append("svg").attr("role", "group");
  const gGrille = svg.append("g").attr("class", "grille");
  const axeTitre = svg.append("text").attr("class", "axe-titre").attr("text-anchor", "end");
  const gLignes = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");

  // Un écart de moins de 0,05 t ne se voit pas une fois arrondi.
  const role = (l) => (l.conso - l.sol > 0.05 ? "importateur" : l.sol - l.conso > 0.05 ? "exportateur" : "equilibre");

  function dessiner({ duree = 900, decalage = 0 } = {}) {
    if (mouvementReduit.matches) duree = decalage = 0;
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 4, droite: 48, bas: 36, gauche: petit ? 98 : 124 };
    const lignes = donnees[etat.region];
    const pas = (height - marge.haut - marge.bas) / (lignes.length + 0.5);
    const y = (i) => marge.haut + (i + (lignes[i].reference ? 0.5 : 0) + 0.5) * pas;
    const x = d3.scaleLinear([0, MAXIMUM], [marge.gauche, width - marge.droite]);
    const rayon = Math.min(6, pas * 0.36);
    const conso = etat.mesure === "conso";

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `CO₂ par habitant, ${LIEUX[etat.region]}, ${donnees.annee}`);
    const g = gGrille.selectAll("g").data(petit ? [0, 10, 20] : [0, 5, 10, 15, 20, 25], (d) => d).join((e) => {
      const n = e.append("g").classed("zero", (d) => d === 0);
      n.append("line");
      n.append("text").attr("text-anchor", "middle").text((d) => d);
      return n;
    }).attr("transform", (d) => `translate(${x(d)},0)`);
    g.select("line").attr("y1", marge.haut).attr("y2", height - marge.bas + 2);
    g.select("text").attr("y", height - marge.bas + 15);
    axeTitre.attr("x", width - marge.droite).attr("y", height - 4)
      .text(`Tonnes de CO₂ par habitant, ${donnees.annee}`);

    const rangs = gLignes.selectAll("g.rang").data(lignes, (l) => `${etat.region}-${l.iso}`).join((entree) => {
      const n = entree.append("g").attr("role", "img").attr("opacity", 0);
      n.append("rect").attr("class", "cible").attr("fill", "transparent");
      n.append("text").attr("class", "nom").attr("dy", ".35em");
      n.append("line").attr("class", "ecart").attr("x1", (l) => x(l.sol)).attr("x2", (l) => x(l.sol));
      n.append("circle").attr("class", "depart").attr("cx", (l) => x(l.sol));
      n.append("circle").attr("class", "arrivee").attr("cx", (l) => x(l.sol));
      n.append("text").attr("class", "valeur").attr("dy", ".35em").attr("text-anchor", "end");
      n.transition("apparition").duration(mouvementReduit.matches ? 0 : 400).attr("opacity", 1);
      return n;
    }, (maj) => maj, (sortie) => sortie.remove())
      .attr("class", (l) => `rang ${l.reference ? "reference" : ""} ${conso ? role(l) : ""}`)
      .classed("attenue", (l) => Boolean(etat.accent) && !etat.accent.includes(l.iso))
      .attr("transform", (_, i) => `translate(0,${y(i)})`)
      .attr("tabindex", 0)
      .attr("aria-label", (l) => `${l.nom} : ${tonnes(l.sol)} émises sur place, ${tonnes(l.conso)} avec les échanges`)
      .on("pointerenter focus", (_, l) => montrerBulle(l, y(lignes.indexOf(l)), x, pas, width))
      .on("pointerleave blur", () => bulle.style("opacity", 0));

    rangs.select(".cible").attr("y", -pas / 2).attr("width", width).attr("height", pas);
    rangs.select(".nom").text((l) => l.nom).style("font-size", `${Math.min(petit ? 12 : 14, pas * 0.86)}px`);
    rangs.select(".valeur").attr("x", width).text((l) => tonnes(l[etat.mesure]))
      .style("font-size", `${Math.min(petit ? 12 : 13, pas * 0.86)}px`);
    rangs.select(".depart").attr("r", rayon * 0.8).attr("cx", (l) => x(l.sol));
    rangs.select(".arrivee").attr("r", rayon);
    rangs.select(".ecart").attr("x1", (l) => x(l.sol));
    const glisser = (sel) => sel.transition("glisse").duration(duree).ease(d3.easeCubicInOut)
      .delay((_, i) => i * decalage);
    glisser(rangs.select(".arrivee")).attr("cx", (l) => x(l[etat.mesure]));
    glisser(rangs.select(".ecart")).attr("x2", (l) => x(l[etat.mesure]));

    d3.select("#importations-lieu").text(LIEUX[etat.region]);
    d3.select("#importations-mesure").text(conso
      ? "CO₂ émis sur place, plus les importations, moins les exportations" : "CO₂ émis sur place");
    d3.select("#importations-legende").style("visibility", conso ? null : "hidden");
    d3.selectAll("#importations [data-region]").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    d3.selectAll("#importations [data-mesure]").attr("aria-pressed", function () {
      return String(this.dataset.mesure === etat.mesure);
    });
  }

  function montrerBulle(l, yRang, x, pas, width) {
    bulle.html("");
    bulle.append("strong").text(l.nom);
    bulle.append("span").text(`${tonnes(l.sol)} émises sur place, ${tonnes(l.conso)} avec les échanges`);
    const b = bulle.node();
    const dessus = yRang - pas / 2 - b.offsetHeight - 4;
    bulle.style("left", `${Math.max(0, Math.min(width - b.offsetWidth, x((l.sol + l.conso) / 2) - b.offsetWidth / 2))}px`)
      .style("top", `${dessus < 0 ? yRang + pas / 2 + 4 : dessus}px`).style("opacity", 1);
  }

  function afficher(nouvelEtat) {
    bulle.style("opacity", 0);
    Object.assign(etat, { accent: null }, nouvelEtat);
    dessiner({ decalage: 25 });
  }

  function ecrireTableau() {
    const table = d3.select("#importations-tableau");
    table.append("caption").text(`Tonnes de CO₂ par habitant, ${donnees.annee}`);
    table.append("thead").append("tr").selectAll("th").data(["Pays", "Émis sur place", "Avec les échanges", "Écart"])
      .join("th").attr("scope", "col").text((d) => d);
    const uniques = new Map([...donnees.monde, ...donnees.ue].map((l) => [l.iso, l]));
    table.append("tbody").selectAll("tr")
      .data([...uniques.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))).join("tr").each(function (l) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(l.nom);
        tr.append("td").text(tonnes(l.sol));
        tr.append("td").text(tonnes(l.conso));
        tr.append("td").text((l.conso >= l.sol ? "+" : "−") + tonnes(Math.abs(l.conso - l.sol)));
      });
  }

  d3.selectAll("#importations [data-region]").on("click", function () { afficher({ region: this.dataset.region }); });
  d3.selectAll("#importations [data-mesure]").on("click", function () { afficher({ mesure: this.dataset.mesure }); });
  ecrireTableau();
  new ResizeObserver(() => dessiner({ duree: 0 })).observe(toile.node());

  return { afficher };
}
