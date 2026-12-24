// Scène 1 : part bas-carbone de l'électricité, pays par pays, 2000-2024.
// Une seule projection sert aux deux échelles : on la fait tourner et grossir
// pour passer du monde à l'Europe, qui reste ainsi peu déformée.

const SEUILS = [20, 40, 60, 80];
const COULEURS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)"];
const VUES = {
  monde: { rotation: [-11, 0], cadre: [[-150, 0], [177, 0], [20, 78], [20, -55]] },
  ue: { rotation: [-13, -53], cadre: [[-10, 36], [33, 35], [-10, 58], [32, 69], [13, 70.5]] },
};
const REFERENCES = { monde: "Monde", ue: "UE à 27" };
const LIEUX = { monde: "Monde", ue: "Europe" };

const fr = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 });

export function creerCarte(donnees, topo50, topo110) {
  const { annees, pays, references, sans_donnees: sansDonnees } = donnees;
  const debut = annees[0];
  const fin = annees.at(-1);
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", annee: debut, pays: null, accent: null };
  let vue = null; // rotation, échelle et translation affichées
  let zoomEnCours = false;
  let minuterie = null;

  const couleur = d3.scaleThreshold(SEUILS, COULEURS);
  const nomDe = (iso) => pays[iso]?.nom ?? sansDonnees[iso] ?? iso;
  const valeur = (iso) => pays[iso]?.v[etat.annee - debut] ?? null;
  const estUE = (g) => Boolean(pays[g.id]?.ue);

  const formes = topojson.feature(topo50, topo50.objects.pays).features;
  const formeDe = new Map(formes.map((f) => [f.id, f]));
  // Contours simplifiés, utilisés seulement pendant le zoom pour rester fluide.
  const simples = new Map(topojson.feature(topo110, topo110.objects.pays).features.map((f) => [f.id, f]));
  const contourUE = topojson.mesh(topo50, topo50.objects.pays,
    (a, b) => (a === b ? estUE(a) : estUE(a) !== estUE(b)));

  const projection = d3.geoNaturalEarth1().precision(0.4);
  const chemin = d3.geoPath(projection);

  const toile = d3.select("#carte-toile");
  const svg = toile.append("svg").attr("role", "img");
  const motif = svg.append("defs").append("pattern").attr("id", "hachures")
    .attr("width", 5).attr("height", 5).attr("patternUnits", "userSpaceOnUse")
    .attr("patternTransform", "rotate(45)");
  motif.append("rect").attr("width", 5).attr("height", 5).attr("fill", "#fff");
  motif.append("line").attr("y2", 5).attr("stroke", "#a3adaa").attr("stroke-width", 2);

  const gCarte = svg.append("g");
  const tracesPays = gCarte.append("g").selectAll("path").data(formes, (f) => f.id).join("path")
    .attr("class", "pays")
    .on("pointermove", montrerBulle)
    .on("pointerleave", () => bulle.style("opacity", 0))
    .on("click", (_, f) => { if (pays[f.id]) choisir(f.id); });
  const gContours = gCarte.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#carte-lecture");
  const curseur = d3.select("#carte-annee");
  const liste = d3.select("#carte-pays");

  function cadrer(region) {
    const { width, height } = toile.node().getBoundingClientRect();
    const { rotation, cadre } = VUES[region];
    const p = d3.geoNaturalEarth1().rotate(rotation)
      .fitExtent([[4, 4], [width - 4, height - 4]], { type: "MultiPoint", coordinates: cadre });
    return { rotation, echelle: p.scale(), translation: p.translate() };
  }

  function appliquer(v) {
    vue = v;
    projection.rotate(v.rotation).scale(v.echelle).translate(v.translation);
  }

  function tracerDetail() {
    zoomEnCours = false;
    tracesPays.attr("d", chemin);
    tracerContours();
  }

  function tracerContours() {
    if (zoomEnCours) return; // ils reviendront à la fin du zoom
    const traces = [];
    if (etat.region === "ue") traces.push({ classe: "ue", forme: contourUE });
    for (const iso of etat.accent ?? []) traces.push({ classe: "accent", forme: formeDe.get(iso) });
    if (etat.pays) traces.push({ classe: "choisi", forme: formeDe.get(etat.pays) });
    gContours.selectAll("path").data(traces).join("path")
      .attr("class", (t) => `contour ${t.classe}`).attr("d", (t) => chemin(t.forme));
  }

  function allerVers(region) {
    const cible = cadrer(region);
    gCarte.interrupt();
    if (mouvementReduit.matches) {
      appliquer(cible);
      tracerDetail();
      return;
    }
    zoomEnCours = true;
    gContours.selectAll("path").remove();
    const depart = vue;
    const rotation = d3.interpolateArray(depart.rotation, cible.rotation);
    const translation = d3.interpolateArray(depart.translation, cible.translation);
    gCarte.transition().duration(1500).ease(d3.easeCubicInOut)
      .tween("zoom", () => (t) => {
        appliquer({
          rotation: [...rotation(t)],
          translation: [...translation(t)],
          echelle: depart.echelle * (cible.echelle / depart.echelle) ** t,
        });
        if (t < 1) tracesPays.attr("d", (f) => (simples.has(f.id) ? chemin(simples.get(f.id)) : null));
      })
      .on("end", tracerDetail);
  }

  function colorer() {
    tracesPays.attr("fill", (f) => {
      const v = valeur(f.id);
      return v === null ? "url(#hachures)" : couleur(v);
    });
    d3.select("#carte-lieu").text(`${LIEUX[etat.region]}, ${etat.annee}`);
    svg.attr("aria-label", `Carte : part bas-carbone de l'électricité, ${LIEUX[etat.region]}, ${etat.annee}. `
      + "Les chiffres sont dans le tableau sous la carte.");
    curseur.property("value", etat.annee);
    d3.select("#carte-annee-texte").text(etat.annee);
    d3.selectAll("#carte .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    d3.select(".cle-ue").style("visibility", etat.region === "ue" ? null : "hidden");
    dessinerCourbe();
  }

  function montrerBulle(evenement, f) {
    const v = valeur(f.id);
    bulle.html("");
    bulle.append("strong").text(nomDe(f.id));
    bulle.append("span").text(v === null
      ? `Pas de donnée en ${etat.annee}` : `${fr(v)} % bas-carbone en ${etat.annee}`);
    const [x, y] = d3.pointer(evenement, toile.node());
    const b = bulle.node();
    const largeur = toile.node().clientWidth;
    const dessus = y - b.offsetHeight - 14;
    bulle.style("left", `${Math.max(0, Math.min(largeur - b.offsetWidth, x - b.offsetWidth / 2))}px`)
      .style("top", `${dessus < 0 ? y + 18 : dessus}px`)
      .style("opacity", 1);
  }

  function dessinerCourbe() {
    const ref = references[etat.region];
    const nomRef = REFERENCES[etat.region];
    const serie = etat.pays ? pays[etat.pays].v : null;

    const sujet = serie ?? ref;
    const premiere = sujet.findIndex((v) => v !== null);
    const derniere = sujet.findLastIndex((v) => v !== null);
    d3.select("#carte-phrase").text(
      `${etat.pays ? nomDe(etat.pays) : nomRef} : ${fr(sujet[premiere])}\u00a0% en ${annees[premiere]}, `
      + `${fr(sujet[derniere])}\u00a0% en ${annees[derniere]}.`);
    liste.property("value", etat.pays ?? "");

    const conteneur = d3.select("#carte-courbe");
    const { width, height } = conteneur.node().getBoundingClientRect();
    if (!width) return;
    const marge = { haut: 10, droite: 62, bas: 18, gauche: 42 };
    const x = d3.scaleLinear([debut, fin], [marge.gauche, width - marge.droite]);
    const y = d3.scaleLinear([0, 100], [height - marge.bas, marge.haut]);
    const ligne = d3.line().defined((v) => v !== null).x((_, i) => x(annees[i])).y((v) => y(v));

    const s = conteneur.selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img").attr("aria-label", `Évolution de ${debut} à ${fin}`);
    s.html("");
    for (const g of [0, 50, 100]) {
      s.append("line").attr("x1", marge.gauche).attr("x2", width - marge.droite).attr("y1", y(g)).attr("y2", y(g));
      s.append("text").attr("x", marge.gauche - 6).attr("y", y(g)).attr("dy", ".35em")
        .attr("text-anchor", "end").text(`${g} %`);
    }
    s.append("text").attr("x", x(debut)).attr("y", height - 3).text(debut);
    s.append("text").attr("x", x(fin)).attr("y", height - 3).attr("text-anchor", "end").text(fin);
    s.append("line").attr("class", "repere").attr("x1", x(etat.annee)).attr("x2", x(etat.annee))
      .attr("y1", marge.haut).attr("y2", height - marge.bas);
    s.append("path").attr("class", "ref").attr("d", ligne(ref));
    if (serie) s.append("path").attr("class", "suivi").attr("d", ligne(serie));

    // Étiquettes en bout de courbe, écartées si elles se touchent.
    let yRef = y(ref.at(-1));
    if (serie) {
      const yPays = y(serie[derniere]);
      if (Math.abs(yPays - yRef) < 14) yRef = yPays + (yRef >= yPays ? 14 : -14);
      s.append("text").attr("class", "suivi-nom").attr("x", width - marge.droite + 6).attr("y", yPays)
        .attr("dy", ".35em").text(`${fr(serie[derniere])} %`);
    }
    s.append("text").attr("x", width - marge.droite + 6).attr("y", yRef).attr("dy", ".35em").text(nomRef);
  }

  function arreter() {
    clearInterval(minuterie);
    minuterie = null;
    bouton.text(`Lire depuis ${debut}`);
  }

  function lire() {
    etat.annee = mouvementReduit.matches ? fin : debut;
    colorer();
    if (etat.annee === fin) return;
    bouton.text("Pause");
    minuterie = setInterval(() => {
      etat.annee += 1;
      colorer();
      if (etat.annee >= fin) arreter();
    }, 280);
  }

  function afficher({ lire: lancer = false, ...nouvelEtat }) {
    arreter();
    bulle.style("opacity", 0);
    const ancienne = etat.region;
    Object.assign(etat, { pays: null, accent: null }, nouvelEtat);
    if (etat.region !== ancienne) {
      allerVers(etat.region);
      ecrireTableau();
    } else {
      tracerContours();
    }
    if (lancer) lire();
    else colorer();
  }

  function choisir(iso) {
    // Un pays hors du cadre européen fait revenir à la carte du monde.
    const region = iso && etat.region === "ue" && !dansCadre(iso) ? "monde" : etat.region;
    afficher({ region, annee: etat.annee, pays: iso || null });
  }

  function dansCadre(iso) {
    const { width, height } = toile.node().getBoundingClientRect();
    const [x, y] = chemin.centroid(formeDe.get(iso));
    return x >= 0 && x <= width && y >= 0 && y <= height;
  }

  function ecrireTableau() {
    const monde = etat.region === "monde";
    const lignes = Object.values(pays).filter((p) => monde || p.ue)
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const colonnes = [debut, 2012, fin];
    const table = d3.select("#carte-tableau").html("");
    table.append("caption").text(`Part bas-carbone de l'électricité, ${monde ? "monde" : "Union européenne"}`);
    table.append("thead").append("tr").selectAll("th").data(["Pays", ...colonnes]).join("th")
      .attr("scope", "col").text((d) => d);
    table.append("tbody").selectAll("tr").data(lignes).join("tr").each(function (p) {
      const tr = d3.select(this);
      tr.append("th").attr("scope", "row").text(p.nom);
      for (const an of colonnes) {
        const v = p.v[an - debut];
        tr.append("td").text(v === null ? "–" : `${fr(v)} %`);
      }
    });
  }

  function ecrireLegende() {
    const legende = d3.select("#carte-legende");
    const echelle = legende.append("div").attr("class", "echelle");
    echelle.selectAll("i").data(COULEURS).join("i").style("background", (c) => c);
    echelle.selectAll("span").data(SEUILS).join("span").text((s) => `${s} %`);
    const cle = legende.append("div").attr("class", "cle");
    cle.append("svg").append("rect").attr("width", 18).attr("height", 12)
      .attr("fill", "url(#hachures)").attr("stroke", "#a3adaa");
    cle.append("span").text("Pas de donnée");
    const cleUE = legende.append("div").attr("class", "cle cle-ue");
    cleUE.append("svg").append("rect").attr("x", 1).attr("y", 1).attr("width", 16).attr("height", 10)
      .attr("fill", "none").attr("stroke", "var(--encre)").attr("stroke-width", 1.2);
    cleUE.append("span").text("Contour de l'UE à 27");
  }

  liste.selectAll("option")
    .data([["", "Choisir un pays"], ...Object.entries(pays).map(([iso, p]) => [iso, p.nom])
      .sort((a, b) => a[1].localeCompare(b[1], "fr"))])
    .join("option").attr("value", (d) => d[0]).text((d) => d[1]);
  liste.on("change", function () { choisir(this.value); });
  bouton.on("click", () => (minuterie ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    etat.annee = Number(this.value);
    colorer();
  });
  d3.selectAll("#carte .bascule button").on("click", function () {
    const { region } = this.dataset;
    if (region !== etat.region) afficher({ region, annee: etat.annee });
  });
  ecrireLegende();
  ecrireTableau();
  new ResizeObserver(() => {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    gCarte.interrupt();
    appliquer(cadrer(etat.region));
    tracerDetail();
    colorer();
  }).observe(toile.node());

  // La vue doit exister avant le premier appel venant du défilement.
  appliquer(cadrer(etat.region));
  return { afficher };
}
