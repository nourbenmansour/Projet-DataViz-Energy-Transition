// Scène 4 : PIB et CO₂ par habitant, une bulle par pays, 2000-2024.
// Tout le dessin dépend de deux nombres : le temps (année, avec décimales)
// et le zoom (0 = monde, 1 = Europe). Chaque image est redessinée à partir d'eux.

const LIEUX = { monde: "Monde", ue: "Europe" };
const PIB_MIN = { monde: 450, ue: 9000 };
const PIB_MAX = 160000;
const CO2_MAX = 35;
const ANNEES_PAR_SECONDE = 5.5;

const fr = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const dollars = (v) => `${fr(v)}\u00a0$`;
const tonnes = (v) => `${fr(v, 1)}\u00a0t`;

export function creerBulles(donnees) {
  const { annees } = donnees;
  const debut = annees[0];
  const fin = annees.at(-1);
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  // Les plus peuplés d'abord, pour que les petites bulles restent visibles dessus.
  const pays = Object.entries(donnees.pays).map(([iso, p]) => ({ iso, ...p }))
    .sort((a, b) => b.pop.at(-1) - a.pop.at(-1));
  const parIso = new Map(pays.map((p) => [p.iso, p]));
  const etat = { region: "monde", temps: debut, zoom: 0, pays: null, accent: [] };
  let horloge = null;
  let survol = null;

  const toile = d3.select("#bulles-toile");
  const svg = toile.append("svg").attr("role", "img");
  const decoupe = svg.append("clipPath").attr("id", "bulles-cadre").append("rect");
  const gAxes = svg.append("g").attr("class", "grille");
  const titreX = svg.append("text").attr("class", "axe-titre").attr("text-anchor", "end");
  const titreY = svg.append("text").attr("class", "axe-titre");
  const gCadre = svg.append("g").attr("clip-path", "url(#bulles-cadre)");
  const cercles = gCadre.append("g").selectAll("circle").data(pays).join("circle")
    .attr("class", (p) => `bulle-pays ${p.ue ? "ue" : ""}`);
  const gTraces = gCadre.append("g");
  const gNoms = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#bulles-lecture");
  const curseur = d3.select("#bulles-annee");
  const liste = d3.select("#bulles-pays");

  function valeurA(serie, temps) {
    const i = Math.floor(temps) - debut;
    const a = serie[i];
    const b = serie[i + 1] ?? a;
    return a === null ? null : a + (b - a) * (temps - Math.floor(temps));
  }

  function suivis() {
    return [...new Set([...etat.accent, etat.pays])].filter(Boolean).map((iso) => parIso.get(iso));
  }

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 26, droite: 8, bas: 44, gauche: 30 };
    const { temps, zoom } = etat;
    const annee = Math.floor(temps);
    const pibMin = PIB_MIN.monde * (PIB_MIN.ue / PIB_MIN.monde) ** zoom;
    const x = d3.scaleLog([pibMin, PIB_MAX], [marge.gauche, width - marge.droite]);
    const y = d3.scaleLinear([0, CO2_MAX], [height - marge.bas, marge.haut]);
    const r = d3.scaleSqrt([0, 1400], [0, (petit ? 24 : 40) * (1 + zoom)]);

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `PIB et CO₂ par habitant, ${LIEUX[etat.region]}, ${annee}. Les chiffres sont dans le tableau.`);
    decoupe.attr("x", marge.gauche).attr("y", marge.haut)
      .attr("width", width - marge.gauche - marge.droite).attr("height", height - marge.haut - marge.bas);

    const pasX = petit
      ? (zoom < 0.5 ? [1000, 10000, 100000] : [20000, 50000, 100000])
      : (zoom < 0.5 ? [1000, 3000, 10000, 30000, 100000] : [10000, 20000, 50000, 100000]);
    const gx = gAxes.selectAll("g.x").data(pasX, (d) => d).join((e) => {
      const g = e.append("g").attr("class", "x");
      g.append("line");
      g.append("text").attr("text-anchor", "middle").text(dollars);
      return g;
    }).attr("transform", (d) => `translate(${x(d)},0)`)
      .attr("opacity", (d) => (x(d) < marge.gauche ? 0 : 1));
    gx.select("line").attr("y1", marge.haut).attr("y2", height - marge.bas);
    gx.select("text").attr("y", height - marge.bas + 16);
    const gy = gAxes.selectAll("g.y").data([0, 10, 20, 30]).join((e) => {
      const g = e.append("g").attr("class", "y");
      g.append("line");
      g.append("text").attr("text-anchor", "end").attr("dy", ".35em").text((d) => d);
      return g;
    }).classed("zero", (d) => d === 0).attr("transform", (d) => `translate(0,${y(d)})`);
    gy.select("line").attr("x1", marge.gauche).attr("x2", width - marge.droite);
    gy.select("text").attr("x", marge.gauche - 6);
    titreX.attr("x", width - marge.droite).attr("y", height - 6).text("PIB par habitant (échelle logarithmique)");
    titreY.attr("x", 0).attr("y", 12).text("Tonnes de CO₂ par habitant");

    for (const p of pays) {
      const [pib, co2, pop] = [p.pib, p.co2, p.pop].map((s) => valeurA(s, temps));
      p.visible = pib !== null && co2 !== null && (p.europe || zoom < 0.5);
      p.opacite = pib === null || co2 === null ? 0 : p.europe ? 1 : 1 - zoom;
      if (pib !== null && co2 !== null) Object.assign(p, { x: x(pib), y: y(co2), r: Math.max(2.5, r(pop)) });
    }
    const choisis = suivis();
    cercles.attr("cx", (p) => p.x ?? 0).attr("cy", (p) => p.y ?? 0).attr("r", (p) => p.r ?? 0)
      .attr("opacity", (p) => p.opacite)
      .classed("suivi", (p) => choisis.includes(p));

    const ligne = d3.line().defined((d) => d !== null).x((d) => x(d[0])).y((d) => y(d[1]));
    gTraces.selectAll("path").data(choisis, (p) => p.iso).join("path").attr("class", "trace")
      .attr("opacity", (p) => p.opacite)
      .attr("d", (p) => {
        const points = d3.range(debut, annee + 1).map((a) => {
          const i = a - debut;
          return p.pib[i] === null || p.co2[i] === null ? null : [p.pib[i], p.co2[i]];
        });
        const actuel = [valeurA(p.pib, temps), valeurA(p.co2, temps)];
        return ligne(actuel.includes(null) ? points : [...points, actuel]);
      });
    placerNoms(choisis.filter((p) => p.visible), width, marge);

    d3.select("#bulles-lieu").text(`${LIEUX[etat.region]}, ${annee}`);
    curseur.property("value", annee);
    d3.select("#bulles-annee-texte").text(annee);
  }

  // Noms à côté des bulles suivies, décalés vers le bas s'ils se chevauchent.
  function placerNoms(choisis, width, marge) {
    const places = [];
    for (const p of [...choisis].sort((a, b) => a.y - b.y)) {
      const largeur = p.nom.length * 8 + 4;
      const aDroite = p.x + p.r + 6 + largeur < width;
      const x0 = aDroite ? p.x + p.r + 6 : p.x - p.r - 6 - largeur;
      let y0 = Math.max(p.y, marge.haut + 8);
      for (const q of places) {
        if (x0 < q.x0 + q.largeur && q.x0 < x0 + largeur && Math.abs(y0 - q.y0) < 17) y0 = q.y0 + 17;
      }
      places.push({ p, x0, y0, largeur, aDroite });
    }
    gNoms.selectAll("text").data(places, (d) => d.p.iso).join("text").attr("class", "nom-pays")
      .attr("text-anchor", (d) => (d.aDroite ? "start" : "end"))
      .attr("x", (d) => (d.aDroite ? d.x0 : d.x0 + d.largeur)).attr("y", (d) => d.y0).attr("dy", ".35em")
      .text((d) => d.p.nom);
  }

  // Textes et boutons qui ne changent pas à chaque image.
  function actualiser() {
    d3.selectAll("#bulles .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    liste.property("value", etat.pays ?? "");
    d3.select("#bulles-phrase").text(etat.pays ? resumer(parIso.get(etat.pays))
      : "Choisissez un pays pour voir son parcours.");
  }

  function resumer(p) {
    const ok = annees.map((_, i) => i).filter((i) => p.pib[i] !== null && p.co2[i] !== null);
    const [a, b] = [ok[0], ok.at(-1)];
    return `De ${annees[a]} à ${annees[b]}, le PIB par habitant passe de ${dollars(p.pib[a])} à ${dollars(p.pib[b])}, `
      + `et le CO₂ de ${tonnes(p.co2[a])} à ${tonnes(p.co2[b])}.`;
  }

  function trouver(evenement) {
    const [mx, my] = d3.pointer(evenement, toile.node());
    const distance = (p) => Math.hypot(p.x - mx, p.y - my) - p.r;
    const proches = pays.filter((p) => p.visible && distance(p) < 12);
    // Sous le pointeur, la plus petite bulle est prioritaire.
    return d3.least(proches, (p) => Math.max(0, distance(p)) * 100 + p.r) ?? null;
  }

  function montrerBulle(p) {
    survol = p;
    svg.style("cursor", p ? "pointer" : null);
    cercles.classed("survol", (d) => d === p);
    if (!p) return bulle.style("opacity", 0);
    bulle.html("");
    bulle.append("strong").text(p.nom);
    bulle.append("span").text(`${dollars(valeurA(p.pib, etat.temps))} et ${tonnes(valeurA(p.co2, etat.temps))} de CO₂ par habitant`);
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

  function zoomer() {
    const cible = etat.region === "ue" ? 1 : 0;
    gCadre.interrupt();
    if (mouvementReduit.matches || etat.zoom === cible) {
      etat.zoom = cible;
      return;
    }
    const depart = etat.zoom;
    gCadre.transition().duration(1400).ease(d3.easeCubicInOut).tween("zoom", () => (t) => {
      etat.zoom = depart + (cible - depart) * t;
      dessiner();
    });
  }

  function afficher({ lire: lancer = false, annee, ...nouvelEtat }) {
    arreter();
    montrerBulle(null);
    Object.assign(etat, { pays: null }, nouvelEtat);
    etat.accent ??= [];
    if (annee) etat.temps = annee;
    zoomer();
    actualiser();
    if (lancer) lire();
    else dessiner();
  }

  function choisir(iso) {
    const region = iso && !parIso.get(iso).europe ? "monde" : etat.region;
    afficher({ region, pays: iso || null, accent: [], annee: Math.floor(etat.temps) });
  }

  function ecrireTableau() {
    const table = d3.select("#bulles-tableau");
    table.append("caption").text("Valeurs par habitant : PIB en dollars, CO₂ en tonnes");
    table.append("thead").append("tr").selectAll("th")
      .data(["Pays", `PIB ${debut}`, `PIB ${fin}`, `CO₂ ${debut}`, `CO₂ ${fin}`]).join("th")
      .attr("scope", "col").text((d) => d);
    table.append("tbody").selectAll("tr").data([...pays].sort((a, b) => a.nom.localeCompare(b.nom, "fr")))
      .join("tr").each(function (p) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(p.nom);
        for (const v of [p.pib[0], p.pib.at(-1)]) tr.append("td").text(v === null ? "–" : fr(v));
        for (const v of [p.co2[0], p.co2.at(-1)]) tr.append("td").text(v === null ? "–" : fr(v, 1));
      });
  }

  liste.selectAll("option")
    .data([["", "Choisir un pays"], ...pays.map((p) => [p.iso, p.nom]).sort((a, b) => a[1].localeCompare(b[1], "fr"))])
    .join("option").attr("value", (d) => d[0]).text((d) => d[1]);
  liste.on("change", function () { choisir(this.value); });
  svg.on("pointermove", (e) => montrerBulle(trouver(e)))
    .on("pointerleave", () => montrerBulle(null))
    .on("click", (e) => {
      const p = survol ?? trouver(e);
      if (p) choisir(p.iso);
    });
  bouton.on("click", () => (horloge ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    montrerBulle(null);
    etat.temps = Number(this.value);
    dessiner();
  });
  d3.selectAll("#bulles .bascule button").on("click", function () {
    const { region } = this.dataset;
    if (region !== etat.region) afficher({ region, annee: Math.floor(etat.temps) });
  });
  ecrireTableau();
  actualiser();
  new ResizeObserver(dessiner).observe(toile.node());

  return { afficher };
}
