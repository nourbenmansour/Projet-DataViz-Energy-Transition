// Scène 4 : remplacer ou ajouter, pays par pays, 2015-2024.
// Chaque bulle part de zéro en 2015. Les deux axes ont la même base :
// toute l'énergie consommée par le pays en 2015.

const LIEUX = { monde: "Les 30 plus gros consommateurs", ue: "Union européenne" };
const X = [-15, 16]; // la France descend à −14 en 2022
const Y = [-30, 75]; // même cadre aux deux échelles
const ENERGIE_MAX = 45000; // TWh, la Chine
const RAYON_REFERENCE = 8; // Monde et UE : un anneau, pas une bulle à leur échelle
const ANNEES_PAR_SECONDE = 2;

const fr = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const signe = (v) => `${v > 0.05 ? "+" : v < -0.05 ? "−" : ""}${fr(Math.abs(v), 1)}\u00a0%`;

export function creerNuage(donnees) {
  const { debut, fin, stable } = donnees;
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", temps: fin, accent: [] };
  let horloge = null;
  let survol = null;
  let points = [];

  const toile = d3.select("#nuage-toile");
  const svg = toile.append("svg").attr("role", "img");
  const gZones = svg.append("g");
  const gAxes = svg.append("g").attr("class", "grille");
  const titreX = svg.append("text").attr("class", "axe-titre").attr("text-anchor", "end");
  const titreY = svg.append("text").attr("class", "axe-titre");
  const gBulles = svg.append("g");
  const gNoms = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#nuage-lecture");
  const curseur = d3.select("#nuage-annee");

  const sens = (v) => (v > stable ? "ajout" : v < -stable ? "remplacement" : "stable");

  function valeurA(serie, temps) {
    const i = Math.min(serie.length - 1, Math.floor(temps) - debut);
    const b = serie[i + 1] ?? serie[i];
    return serie[i] + (b - serie[i]) * (temps - Math.floor(temps));
  }

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 22, droite: 10, bas: 40, gauche: 34 };
    const x = d3.scaleLinear(X, [marge.gauche, width - marge.droite]);
    const y = d3.scaleLinear(Y, [height - marge.bas, marge.haut]);
    const r = d3.scaleSqrt([0, ENERGIE_MAX], [0, petit ? 22 : 34]);
    const annee = Math.floor(etat.temps);

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `Variation du fossile et du bas-carbone depuis ${debut}, ${LIEUX[etat.region]}, ${annee}. Les chiffres sont dans le tableau.`);

    // Zones : au-dessus, le fossile augmente ; en dessous, il recule.
    const zones = [
      { cle: "ajout", y0: Y[1], y1: stable, texte: "Ajout : le fossile augmente" },
      { cle: "stable", y0: stable, y1: -stable, texte: "" },
      { cle: "remplacement", y0: -stable, y1: Y[0], texte: "Remplacement : le fossile recule" },
    ];
    const z = gZones.selectAll("g").data(zones).join((e) => {
      const g = e.append("g").attr("class", (d) => `zone ${d.cle}`);
      g.append("rect");
      g.append("text");
      return g;
    });
    z.select("rect").attr("x", marge.gauche).attr("width", width - marge.gauche - marge.droite)
      .attr("y", (d) => y(d.y0)).attr("height", (d) => y(d.y1) - y(d.y0));
    z.select("text").attr("x", marge.gauche + 6)
      .attr("y", (d) => (d.cle === "ajout" ? y(d.y0) + 16 : y(d.y1) - 8)).text((d) => d.texte);

    const gx = gAxes.selectAll("g.x").data(petit ? [-10, 0, 10] : [-15, -10, -5, 0, 5, 10, 15], (d) => d).join((e) => {
      const g = e.append("g").attr("class", "x");
      g.append("line");
      g.append("text").attr("text-anchor", "middle").text((d) => (d > 0 ? `+${d}` : fr(d)));
      return g;
    }).classed("zero", (d) => d === 0).attr("transform", (d) => `translate(${x(d)},0)`);
    gx.select("line").attr("y1", marge.haut).attr("y2", height - marge.bas);
    gx.select("text").attr("y", height - marge.bas + 16);
    const gy = gAxes.selectAll("g.y").data([-25, 0, 25, 50, 75], (d) => d).join((e) => {
      const g = e.append("g").attr("class", "y");
      g.append("line");
      g.append("text").attr("text-anchor", "end").attr("dy", ".35em").text((d) => (d > 0 ? `+${d}` : fr(d)));
      return g;
    }).classed("zero", (d) => d === 0).attr("transform", (d) => `translate(0,${y(d)})`);
    gy.select("line").attr("x1", marge.gauche).attr("x2", width - marge.droite);
    gy.select("text").attr("x", marge.gauche - 6);
    titreX.attr("x", width - marge.droite).attr("y", height - 6)
      .text(petit ? "Bas-carbone, variation en %" : "Bas-carbone : variation depuis 2015, en % de l'énergie de 2015");
    titreY.attr("x", 0).attr("y", 12)
      .text(petit ? "Fossile, variation en %" : "Fossile : variation depuis 2015, en % de l'énergie de 2015");

    points = donnees[etat.region].map((p) => {
      const f = valeurA(p.fossile, etat.temps);
      const b = valeurA(p.propre, etat.temps);
      const rayon = p.reference ? RAYON_REFERENCE : Math.max(3, r(p.energie));
      return { ...p, f, b, x: x(b), y: y(f), r: rayon, sens: sens(f) };
    }).sort((a, b) => b.r - a.r); // les grosses bulles dessous
    const suivis = points.filter((p) => p.reference || etat.accent.includes(p.iso));

    gBulles.selectAll("circle").data(points, (p) => `${etat.region}-${p.iso}`).join(
      (e) => e.append("circle").attr("opacity", 0)
        .call((c) => c.transition().duration(mouvementReduit.matches ? 0 : 500).attr("opacity", 1)),
    ).attr("class", (p) => `point ${p.sens} ${p.reference ? "reference" : ""}`)
      .classed("attenue", (p) => etat.accent.length > 0 && !p.reference && !etat.accent.includes(p.iso))
      .classed("survol", (p) => p.iso === survol?.iso)
      .attr("cx", (p) => p.x).attr("cy", (p) => p.y).attr("r", (p) => p.r).order();

    // Les noms des zones sont des obstacles pour les noms de pays.
    const obstacles = z.select("text").nodes().filter((t) => t.textContent).map((t) => {
      const b = t.getBBox();
      return { x0: b.x, y0: b.y + b.height / 2, largeur: b.width };
    });
    placerNoms(suivis, width, height, marge, obstacles);

    d3.select("#nuage-lieu").text(`${LIEUX[etat.region]}, 2015 → ${annee}`);
    curseur.property("value", annee);
    d3.select("#nuage-annee-texte").text(annee);
    if (survol) montrerBulle(points.find((p) => p.iso === survol.iso));
  }

  // Noms à côté des bulles suivies. S'ils se chevauchent, on essaie
  // un peu plus bas, puis un peu plus haut, sans sortir du cadre.
  function placerNoms(suivis, width, height, marge, obstacles) {
    const places = [...obstacles];
    const [yMin, yMax] = [marge.haut + 8, height - marge.bas - 10];
    for (const p of [...suivis].sort((a, b) => a.y - b.y)) {
      const largeur = p.nom.length * 8 + 4;
      const aDroite = p.x + p.r + 6 + largeur < width - marge.droite;
      const x0 = aDroite ? p.x + p.r + 6 : p.x - p.r - 6 - largeur;
      const libre = (y0) => places.every((q) =>
        !(x0 < q.x0 + q.largeur && q.x0 < x0 + largeur && Math.abs(y0 - q.y0) < 17));
      const essais = [0, 1, -1, 2, -2, 3, -3].map((k) => Math.min(yMax, Math.max(yMin, p.y + k * 17)));
      const y0 = essais.find(libre) ?? essais[0];
      places.push({ p, x0, y0, largeur, aDroite });
    }
    gNoms.selectAll("text").data(places.filter((d) => d.p), (d) => d.p.iso).join("text")
      .attr("class", (d) => `nom-pays ${d.p.reference ? "reference" : ""}`)
      .attr("text-anchor", (d) => (d.aDroite ? "start" : "end"))
      .attr("x", (d) => (d.aDroite ? d.x0 : d.x0 + d.largeur)).attr("y", (d) => d.y0).attr("dy", ".35em")
      .text((d) => d.p.nom);
  }

  function trouver(evenement) {
    const [mx, my] = d3.pointer(evenement, toile.node());
    const distance = (p) => Math.hypot(p.x - mx, p.y - my) - p.r;
    const proches = points.filter((p) => distance(p) < 10);
    return d3.least(proches, (p) => Math.max(0, distance(p)) * 100 + p.r) ?? null;
  }

  function montrerBulle(p) {
    survol = p;
    gBulles.selectAll("circle").classed("survol", (d) => d.iso === p?.iso);
    if (!p) return bulle.style("opacity", 0);
    bulle.html("");
    bulle.append("strong").text(p.nom);
    bulle.append("span").text(`Fossile : ${signe(p.f)}`);
    bulle.append("br");
    bulle.append("span").text(`Bas-carbone : ${signe(p.b)}`);
    const b = bulle.node();
    const dessus = p.y - p.r - b.offsetHeight - 8;
    bulle.style("left", `${Math.max(0, Math.min(toile.node().clientWidth - b.offsetWidth, p.x - b.offsetWidth / 2))}px`)
      .style("top", `${dessus < 0 ? p.y + p.r + 8 : dessus}px`).style("opacity", 1);
  }

  function arreter() {
    horloge?.stop();
    horloge = null;
    bouton.text(`Lire depuis ${debut}`);
  }

  function lire() {
    montrerBulle(null);
    etat.temps = mouvementReduit.matches ? fin : debut;
    dessiner();
    if (etat.temps === fin) return;
    bouton.text("Pause");
    horloge = d3.timer((ms) => {
      etat.temps = Math.min(fin, debut + (ms / 1000) * ANNEES_PAR_SECONDE);
      dessiner();
      if (etat.temps >= fin) arreter();
    });
  }

  function afficher({ lire: lancer = false, annee, ...nouvelEtat }) {
    arreter();
    montrerBulle(null);
    Object.assign(etat, nouvelEtat);
    etat.accent ??= [];
    if (annee) etat.temps = annee;
    d3.selectAll("#nuage .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    if (lancer) lire();
    else dessiner();
  }

  function ecrireTableau() {
    const table = d3.select("#nuage-tableau");
    table.append("caption").text(`Variation de ${debut} à ${fin}, en % de toute l'énergie consommée en ${debut}`);
    table.append("thead").append("tr").selectAll("th").data(["Pays", "Fossile", "Bas-carbone", "Lecture"])
      .join("th").attr("scope", "col").text((d) => d);
    const LECTURE = { ajout: "Ajout", remplacement: "Remplacement", stable: "Stable" };
    const uniques = new Map([...donnees.monde, ...donnees.ue].map((p) => [p.iso, p]));
    const lignes = [...uniques.values()].sort((a, b) =>
      (b.reference ? 1 : 0) - (a.reference ? 1 : 0) || a.nom.localeCompare(b.nom, "fr"));
    table.append("tbody").selectAll("tr").data(lignes).join("tr")
      .classed("total", (p) => Boolean(p.reference)).each(function (p) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(p.nom);
        tr.append("td").text(signe(p.fossile.at(-1)));
        tr.append("td").text(signe(p.propre.at(-1)));
        tr.append("td").text(LECTURE[sens(p.fossile.at(-1))]);
      });
  }

  svg.on("pointermove", (e) => montrerBulle(trouver(e))).on("pointerleave", () => montrerBulle(null));
  bouton.on("click", () => (horloge ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    etat.temps = Number(this.value);
    dessiner();
  });
  d3.selectAll("#nuage .bascule button").on("click", function () {
    afficher({ region: this.dataset.region, accent: [] });
  });
  ecrireTableau();
  new ResizeObserver(dessiner).observe(toile.node());

  return { afficher };
}
