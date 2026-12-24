// Carte plein écran de l'accueil. Comme dans carte.js, une seule projection tourne
// et grossit pour passer du monde à l'Europe ; le zoom à la souris s'ajoute par-dessus.

import { creerRoutes } from "./routes.js";

const VUES = {
  monde: { rotation: [-11, 0], cadre: [[-150, 0], [177, 0], [20, 78], [20, -55]] },
  ue: { rotation: [-13, -53], cadre: [[-10, 36], [33, 35], [-10, 58], [32, 69], [13, 70.5]] },
};
const ETROIT = 900; // en dessous, la carte n'a plus de panneaux posés dessus

export function creerMonde({ conteneur, topo50, topo110, estUE, nom, valeur, choisir, fermer }) {
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const boite = d3.select(conteneur);
  const svg = boite.append("svg").attr("role", "img");
  const motif = svg.append("defs").append("pattern").attr("id", "vide").attr("width", 5).attr("height", 5)
    .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(45)");
  motif.append("rect").attr("width", 5).attr("height", 5).attr("class", "vide-fond");
  motif.append("line").attr("y2", 5).attr("class", "vide-trait");
  const g = svg.append("g");
  const gPays = g.append("g");
  const gContours = g.append("g");
  const gFlux = g.append("g").attr("class", "les-flux");
  const gNoms = g.append("g").attr("class", "etiquettes");
  const bulle = boite.append("div").attr("class", "bulle");

  const formes = topojson.feature(topo50, topo50.objects.pays).features;
  const formeDe = new Map(formes.map((f) => [f.id, f]));
  const simples = new Map(topojson.feature(topo110, topo110.objects.pays).features.map((f) => [f.id, f]));
  const contourUE = topojson.mesh(topo50, topo50.objects.pays,
    (a, b) => (a === b ? estUE(a.id) : estUE(a.id) !== estUE(b.id)));
  const projection = d3.geoNaturalEarth1().precision(0.4);
  const chemin = d3.geoPath(projection);

  const coucheFlux = creerRoutes({ g: gFlux, formeDe, projection, chemin, fermer });

  let etat = null;
  let vue = null;
  let enMouvement = false;
  let echelle = 1; // zoom à la souris

  const traces = gPays.selectAll("path").data(formes, (f) => f.id).join("path").attr("class", "pays")
    .on("pointermove", montrerBulle)
    .on("pointerleave", () => bulle.style("opacity", 0))
    .on("click", (_, f) => choisir(f.id));

  const zoom = d3.zoom().scaleExtent([1, 8]).on("zoom", ({ transform }) => {
    g.attr("transform", transform);
    if (transform.k !== echelle) {
      echelle = transform.k;
      ecrireValeurs();
      tracerFlux();
    }
  });
  // La molette sans touche fait défiler la page sur petit écran, où la carte n'est pas plein écran.
  zoom.filter((e) => !e.button && (e.type !== "wheel" || innerWidth > ETROIT) && (e.type !== "touchstart" || e.touches.length > 1 || echelle > 1));
  svg.call(zoom).on("dblclick.zoom", null);

  const couleur = (indicateur, v) => (v === null ? "url(#vide)" : d3.scaleThreshold(indicateur.seuils, indicateur.couleurs)(v));

  function cadrer(region) {
    const { width, height } = boite.node().getBoundingClientRect();
    const large = innerWidth > ETROIT;
    // Sur grand écran, la carte évite le volet de droite, l'en-tête et la frise.
    const bords = large ? [[region === "ue" ? 330 : 24, region === "ue" ? 128 : 176], [width - 372, height - 130]] : [[6, 6], [width - 6, height - 6]];
    const { rotation, cadre } = VUES[region];
    const p = d3.geoNaturalEarth1().rotate(rotation).fitExtent(bords, { type: "MultiPoint", coordinates: cadre });
    return { rotation, echelle: p.scale(), translation: p.translate() };
  }

  function appliquer(v) {
    vue = v;
    places.clear();
    projection.rotate(v.rotation).scale(v.echelle).translate(v.translation);
  }

  function tracer() {
    enMouvement = false;
    traces.attr("d", chemin);
    contourTrace = null;
    tracerContours();
    ecrireValeurs();
    tracerFlux();
  }

  function tracerFlux() {
    if (enMouvement) return;
    coucheFlux.dessiner(etat.vue, echelle, (evenement, cible) => {
      if (!evenement) return bulle.style("opacity", 0);
      placerBulle(evenement, ...etat.vue.dire(cible));
    });
  }

  let contourTrace = null; // le contour de l'Union est long à tracer : une fois par cadrage suffit
  function tracerContours() {
    const cle = `${etat.region}|${etat.pays}`;
    if (enMouvement || cle === contourTrace) return;
    contourTrace = cle;
    const liste = [];
    if (etat.region === "ue") liste.push({ classe: "ue", forme: contourUE });
    if (etat.pays) liste.push({ classe: "choisi", forme: formeDe.get(etat.pays) });
    gContours.selectAll("path").data(liste.filter((c) => c.forme)).join("path")
      .attr("class", (c) => `contour ${c.classe}`).attr("d", (c) => chemin(c.forme));
  }

  // À l'échelle européenne, la valeur s'écrit sur chaque pays où elle tient.
  const etiquette = (iso) => (etat.indicateur.etiquette ? etat.indicateur.etiquette(iso) : estUE(iso) && valeur(iso) !== null ? etat.indicateur.format(valeur(iso)) : null);
  // La place d'un pays ne dépend que de la projection : on ne la recalcule pas à chaque date.
  const places = new Map();
  function placeDe(f) {
    if (!places.has(f.id)) {
      const polygones = f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c }));
      const p = polygones[d3.maxIndex(polygones, (x) => chemin.area(x))]; // le territoire principal
      const [[x0, y0], [x1, y1]] = chemin.bounds(p);
      const [x, y] = chemin.centroid(p);
      places.set(f.id, { x, y, l: x1 - x0, h: y1 - y0, aire: chemin.area(p) });
    }
    return places.get(f.id);
  }
  function ecrireValeurs() {
    const posees = [];
    const liste = enMouvement || etat.region !== "ue" ? [] : formes.filter((f) => etiquette(f.id) !== null)
      .map((f) => {
        const p = placeDe(f);
        return { ...p, iso: f.id, l: p.l * echelle, h: p.h * echelle, texte: etiquette(f.id) };
      })
      .sort((a, b) => b.aire - a.aire)
      .filter((e) => {
        const demi = e.texte.length * 3.6 + 2;
        if (e.l < demi * 1.7 || e.h < 13) return false;
        const boiteTexte = [e.x * echelle - demi, e.y * echelle - 8, e.x * echelle + demi, e.y * echelle + 8];
        if (posees.some((b) => boiteTexte[0] < b[2] && boiteTexte[2] > b[0] && boiteTexte[1] < b[3] && boiteTexte[3] > b[1])) return false;
        posees.push(boiteTexte);
        return true;
      });
    gNoms.selectAll("text").data(liste, (e) => e.iso).join("text").attr("x", (e) => e.x).attr("y", (e) => e.y)
      .attr("dy", ".35em").style("font-size", `${12.5 / echelle}px`).style("stroke-width", `${3 / echelle}px`).text((e) => e.texte);
  }

  function allerVers(region) {
    const cible = cadrer(region);
    g.interrupt();
    svg.call(zoom.transform, d3.zoomIdentity);
    if (mouvementReduit.matches) {
      appliquer(cible);
      tracer();
      return;
    }
    enMouvement = true;
    contourTrace = null;
    gContours.selectAll("path").remove();
    gNoms.selectAll("text").remove();
    coucheFlux.cacher();
    const depart = vue;
    const rotation = d3.interpolateArray(depart.rotation, cible.rotation);
    const translation = d3.interpolateArray(depart.translation, cible.translation);
    g.transition().duration(1200).ease(d3.easeCubicInOut).tween("vue", () => (t) => {
      appliquer({ rotation: [...rotation(t)], translation: [...translation(t)], echelle: depart.echelle * (cible.echelle / depart.echelle) ** t });
      if (t < 1) traces.attr("d", (f) => (simples.has(f.id) ? chemin(simples.get(f.id)) : null));
    }).on("end", tracer);
  }

  function montrerBulle(evenement, f) {
    const v = valeur(f.id);
    placerBulle(evenement, nom(f.id), v === null ? `Pas de donnée ${etat.quand}` : etat.indicateur.bulle?.(f.id) ?? `${etat.indicateur.format(v)} ${etat.quand}`);
  }

  function placerBulle(evenement, titre, texte) {
    bulle.html("");
    bulle.append("strong").text(titre);
    bulle.append("span").text(texte);
    const [x, y] = d3.pointer(evenement, boite.node());
    const b = bulle.node();
    const dessus = y - b.offsetHeight - 14;
    bulle.style("left", `${Math.max(4, Math.min(boite.node().clientWidth - b.offsetWidth - 4, x - b.offsetWidth / 2))}px`)
      .style("top", `${dessus < 4 ? y + 18 : dessus}px`).style("opacity", 1);
  }

  function afficher(nouvel) {
    const ancienne = etat?.region;
    etat = { ...nouvel };
    boite.classed("europe", etat.region === "ue"); // plus haute sur téléphone
    traces.attr("fill", (f) => couleur(etat.indicateur, valeur(f.id)))
      .classed("hors", (f) => etat.region === "ue" && !estUE(f.id) && !(etat.vue && valeur(f.id) !== null));
    svg.attr("aria-label", `Carte : ${etat.indicateur.titre}, ${etat.quand}. Les valeurs extrêmes sont dans le volet, celles d'un pays s'obtiennent par la recherche.`);
    if (!vue) {
      redimensionner();
    } else if (ancienne !== etat.region) {
      allerVers(etat.region);
    } else {
      tracerContours();
      ecrireValeurs();
      tracerFlux();
    }
  }

  function redimensionner() {
    const { width, height } = boite.node().getBoundingClientRect();
    if (!width || !height || !etat) return;
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    zoom.extent([[0, 0], [width, height]]).translateExtent([[0, 0], [width, height]]);
    g.interrupt();
    appliquer(cadrer(etat.region));
    tracer();
  }
  new ResizeObserver(redimensionner).observe(boite.node());

  function zoomer(sens) {
    const cible = mouvementReduit.matches ? svg : svg.transition().duration(300);
    if (sens === "tout") cible.call(zoom.transform, d3.zoomIdentity);
    else cible.call(zoom.scaleBy, sens === "plus" ? 1.6 : 1 / 1.6);
  }

  return { afficher, zoomer, couleur };
}
