// Scène 5 : qui a passé son pic fossile ? Une petite courbe par pays,
// en % de son propre record. Le point suit le record au fil des années :
// s'il s'arrête alors que la courbe continue, le pic est passé.

const LIEUX = { monde: "Les plus gros consommateurs", ue: "Les plus gros consommateurs de l'UE" };
const ANNEES_PAR_SECONDE = 9;
const RECENT = 2; // un record dans les deux dernières années : pas encore de pic

const fr = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 });

export function creerPic(donnees) {
  const { debut, fin } = donnees;
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", temps: fin, accent: [] };
  let horloge = null;

  const toile = d3.select("#pic-toile");
  const svg = toile.append("svg").attr("role", "img");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#pic-lecture");
  const curseur = d3.select("#pic-annee");

  // Record et année du record, en ne regardant que jusqu'à l'année montrée.
  // Les courbes commencent en 2000, mais le record peut être plus ancien : c.avant le donne.
  function recordA(c, annee) {
    let meilleur = c.avant ? { ...c.avant } : null;
    c.v.forEach((v, i) => {
      if (v !== null && debut + i <= annee && (meilleur === null || v >= meilleur.v)) meilleur = { annee: debut + i, v };
    });
    return meilleur;
  }

  function statut(c, annee) {
    const r = recordA(c, annee);
    if (!r) return "";
    const actuel = c.v[annee - debut];
    if (annee - r.annee < RECENT || actuel === null) return `Record en ${r.annee}`;
    return `Pic en ${r.annee}, −${fr(100 - (100 * actuel) / r.v)}\u00a0%`;
  }

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const courbes = donnees[etat.region];
    const colonnes = width < 480 ? 3 : 4;
    const lignes = Math.ceil(courbes.length / colonnes);
    const ecart = { x: width < 480 ? 10 : 22, y: 14 };
    const l = (width - ecart.x * (colonnes - 1)) / colonnes;
    const h = (height - ecart.y * (lignes - 1)) / lignes;
    const titre = width < 480 ? 30 : 34;
    const x = d3.scaleLinear([debut, fin], [0, l]);
    const y = d3.scaleLinear([0, 100], [h - 4, titre + 4]);
    const annee = Math.floor(etat.temps);
    const partiel = etat.temps - annee;

    svg.attr("viewBox", `0 0 ${width} ${height}`).attr("aria-label",
      `Consommation fossile en % du record de chaque pays, ${LIEUX[etat.region]}, ${debut} à ${annee}. Les chiffres sont dans le tableau.`);

    const panneaux = svg.selectAll("g.panneau").data(courbes, (c) => `${etat.region}-${c.iso}`).join((e) => {
      const g = e.append("g").attr("class", "panneau").attr("opacity", 0);
      g.append("rect").attr("class", "cible").attr("fill", "transparent");
      g.append("line").attr("class", "plafond");
      g.append("line").attr("class", "sol");
      g.append("text").attr("class", "titre-panneau");
      g.append("text").attr("class", "statut");
      g.append("path").attr("class", "courbe-fossile");
      g.append("line").attr("class", "repere-survol").attr("opacity", 0);
      g.append("circle").attr("class", "record");
      g.transition().duration(mouvementReduit.matches ? 0 : 400).attr("opacity", 1);
      return g;
    }).attr("transform", (_, i) => `translate(${(i % colonnes) * (l + ecart.x)},${Math.floor(i / colonnes) * (h + ecart.y)})`)
      .classed("reference", (c) => c.iso === courbes[0].iso)
      .classed("attenue", (c) => etat.accent.length > 0 && !etat.accent.includes(c.iso));

    panneaux.select(".cible").attr("width", l).attr("height", h);
    panneaux.select(".plafond").attr("x2", l).attr("y1", y(100)).attr("y2", y(100));
    panneaux.select(".sol").attr("x2", l).attr("y1", y(0)).attr("y2", y(0));
    panneaux.select(".titre-panneau").attr("y", 13).text((c) => c.nom);
    panneaux.select(".statut").attr("y", 28).text((c) => statut(c, annee));

    const ligne = d3.line().defined((d) => d[1] !== null).x((d) => x(d[0])).y((d) => y(d[1]));
    panneaux.select(".courbe-fossile").attr("d", (c) => {
      const pts = c.v.slice(0, annee - debut + 1).map((v, i) => [debut + i, v]);
      const suivant = c.v[annee - debut + 1];
      const dernier = c.v[annee - debut];
      if (partiel > 0 && suivant != null && dernier != null) pts.push([annee + partiel, dernier + (suivant - dernier) * partiel]);
      return ligne(pts);
    });
    // L'échelle reste celle du record de toute la série, pour que la courbe ne saute pas.
    panneaux.select(".record").each(function (c) {
      const r = recordA(c, annee);
      const visible = r && r.annee >= debut;
      d3.select(this).attr("opacity", visible ? 1 : 0).attr("r", 4)
        .attr("cx", r ? x(r.annee) : 0).attr("cy", r ? y(r.v) : 0)
        .classed("passe", Boolean(r) && annee - r.annee >= RECENT);
    });

    panneaux.on("pointermove", function (e, c) {
      const [mx] = d3.pointer(e, this);
      const a = Math.round(Math.max(debut, Math.min(annee, x.invert(mx))));
      const v = c.v[a - debut];
      d3.select(this).select(".repere-survol").attr("x1", x(a)).attr("x2", x(a))
        .attr("y1", y(100)).attr("y2", y(0)).attr("opacity", 1);
      bulle.html("");
      bulle.append("strong").text(`${c.nom}, ${a}`);
      bulle.append("span").text(v === null ? "Pas de donnée" : `${fr(v)}\u00a0% de son record (${c.pic})`);
      const [px, py] = d3.pointer(e, toile.node());
      const b = bulle.node();
      bulle.style("left", `${Math.max(0, Math.min(width - b.offsetWidth, px - b.offsetWidth / 2))}px`)
        .style("top", `${Math.max(0, py - b.offsetHeight - 14)}px`).style("opacity", 1);
    }).on("pointerleave", function () {
      d3.select(this).select(".repere-survol").attr("opacity", 0);
      bulle.style("opacity", 0);
    });

    d3.select("#pic-lieu").text(`${LIEUX[etat.region]}, ${annee}`);
    curseur.property("value", annee);
    d3.select("#pic-annee-texte").text(annee);
  }

  function arreter() {
    horloge?.stop();
    horloge = null;
    bouton.text(`Lire depuis ${debut}`);
  }

  function lire(depuis = debut) {
    bulle.style("opacity", 0);
    etat.temps = mouvementReduit.matches ? fin : depuis;
    dessiner();
    if (etat.temps === fin) return;
    bouton.text("Pause");
    horloge = d3.timer((ms) => {
      etat.temps = Math.min(fin, depuis + (ms / 1000) * ANNEES_PAR_SECONDE);
      dessiner();
      if (etat.temps >= fin) arreter();
    });
  }

  function afficher({ lire: lancer = false, depuis, annee, ...nouvelEtat }) {
    arreter();
    bulle.style("opacity", 0);
    Object.assign(etat, nouvelEtat);
    etat.accent ??= [];
    if (annee) etat.temps = annee;
    d3.selectAll("#pic .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    if (lancer) lire(depuis);
    else dessiner();
  }

  function ecrireTableau() {
    const table = d3.select("#pic-tableau");
    table.append("caption").text(`Consommation fossile : année du record et niveau en ${fin}`);
    table.append("thead").append("tr").selectAll("th").data(["Pays", "Année du record", `${fin}, en % du record`])
      .join("th").attr("scope", "col").text((d) => d);
    const uniques = new Map([...donnees.monde, ...donnees.ue].map((c) => [c.iso, c]));
    table.append("tbody").selectAll("tr").data([...uniques.values()]).join("tr")
      .classed("total", (c) => c.iso === "MONDE" || c.iso === "UE27").each(function (c) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(c.nom);
        tr.append("td").text(c.pic);
        tr.append("td").text(`${fr(c.v.at(-1))}\u00a0%`);
      });
  }

  bouton.on("click", () => (horloge ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    etat.temps = Number(this.value);
    dessiner();
  });
  d3.selectAll("#pic .bascule button").on("click", function () {
    afficher({ region: this.dataset.region, accent: [] });
  });
  ecrireTableau();
  new ResizeObserver(dessiner).observe(toile.node());

  return { afficher };
}
