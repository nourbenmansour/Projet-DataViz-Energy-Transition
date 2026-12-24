// Les échanges d'énergie dessinés sur la carte.
// En mer, les flux suivent de vraies routes de navigation et se partagent les mêmes couloirs :
// l'épaisseur d'un couloir est la somme de tout ce qui y passe. Sur terre (gazoducs, lignes
// électriques), un arc relie simplement les deux pays.
import { DETROITS } from "../commun/echanges.js";

// Trop petits pour la carte, mais importants dans ce commerce.
const LIEUX = { HKG: [114.2, 22.3], SGP: [103.8, 1.35] };
const MAX_ARCS = 60;
const MAX_POINTS = 14; // flux animés : au-delà, la carte saccade

export function creerRoutes({ g, formeDe, projection, chemin, fermer }) {
  const [gFond, gAccent, gPoints, gArcs, gZones, gDetroits] = ["couloirs", "couloirs accent", "points-flux", "arcs", "zones", "detroits"]
    .map((c) => g.append("g").attr("class", c));
  g.attr("aria-hidden", "true"); // le volet donne les mêmes chiffres en texte

  const centres = new Map();
  function centre(iso) {
    if (!centres.has(iso)) {
      const f = formeDe.get(iso);
      const polygones = f?.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c })) : f ? [f.geometry] : [];
      // Le territoire principal : sans cela, le centre de la France tombe dans l'Atlantique.
      centres.set(iso, LIEUX[iso] ?? (polygones.length ? d3.geoCentroid(polygones[d3.maxIndex(polygones, d3.geoArea)]) : null));
    }
    return centres.get(iso);
  }
  // Le centre de la Russie est en Sibérie : vers l'Europe, l'arc part de la région de Moscou.
  const bout = (iso, autre) => (iso === "RUS" && centre(autre)[0] < 45 ? [40, 56] : centre(iso));
  function arc(f) {
    const [a, b] = [projection(bout(f.de, f.vers)), projection(bout(f.vers, f.de))];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    // Deux courbures : l'aller et le retour entre deux pays ne se superposent pas.
    const courbure = dx > 0 ? 0.13 : -0.25;
    return `M${a}Q${(a[0] + b[0]) / 2 + dy * courbure},${(a[1] + b[1]) / 2 - dx * courbure} ${b}`;
  }

  // Additionne les flux sur chaque tronçon du réseau, puis recolle les tronçons qui portent la même chose.
  function couloirs(traces, noeuds, accent) {
    const lieu = (n) => (typeof n === "string" ? centre(n) : [noeuds[2 * n], noeuds[2 * n + 1]]);
    const troncons = new Map();
    const suite = (f) => (f.iso && centre(f.iso) ? [...f.noeuds, f.iso] : f.noeuds);
    const enMer = traces.filter((f) => f.noeuds);
    for (const f of enMer) {
      const s = suite(f);
      for (let k = 1; k < s.length; k += 1) {
        const id = `${s[k - 1]}>${s[k]}`;
        let t = troncons.get(id);
        if (!t) troncons.set(id, t = { v: 0, x: 0, flux: [], vu: false });
        t.v += f.v;
        if (f.de === accent) t.x += f.v;
        t.flux.push(f);
      }
    }
    const lignes = [];
    for (const f of enMer) {
      const s = suite(f);
      let ligne = null;
      for (let k = 1; k < s.length; k += 1) {
        const t = troncons.get(`${s[k - 1]}>${s[k]}`);
        if (t.vu) { ligne = null; continue; }
        t.vu = true;
        if (ligne && ligne.flux.length === t.flux.length && Math.abs(ligne.v - t.v) < 1e-9) ligne.points.push(lieu(s[k]));
        else lignes.push(ligne = { v: t.v, x: t.x, flux: t.flux, points: [lieu(s[k - 1]), lieu(s[k])] });
      }
    }
    return { lignes, enMer: enMer.map((f) => ({ ...f, points: suite(f).map(lieu) })) };
  }

  const ligneGeo = (l) => chemin({ type: "LineString", coordinates: l.points });
  let repere = { cle: null, v: 1 };

  return {
    cacher: () => [gFond, gAccent, gPoints, gArcs, gZones, gDetroits].forEach((n) => n.selectAll("*").remove()),
    // Le flux le plus chargé de la période de pointe fixe l'échelle : les épaisseurs restent comparables dans le temps.
    dessiner(vue, echelle, bulle) {
      if (!vue) return this.cacher();
      const noeuds = vue.routes?.noeuds;
      if (repere.cle !== vue.cleRepere) {
        const pointe = vue.pointe();
        const mer = pointe.some((f) => f.noeuds) ? d3.max(couloirs(pointe, noeuds, null).lignes, (l) => l.v) : 0;
        repere = { cle: vue.cleRepere, v: Math.max(mer, d3.max(pointe, (f) => (f.noeuds ? 0 : f.v)) ?? 0) || 1 };
      }
      const largeur = (v) => Math.max(1, Math.min(18, 13 * (v / repere.v) ** 0.7));
      const classe = (f) => (f.de === vue.accent ? "accent" : "autre");

      const { lignes, enMer } = couloirs(vue.traces, noeuds, vue.accent);
      lignes.sort((a, b) => a.v - b.v);
      const poser = (parent, donnees, v) => parent.selectAll("path").data(donnees).join("path")
        .attr("d", ligneGeo).style("stroke-width", (l) => `${largeur(v(l))}px`);
      poser(gFond, lignes.filter((l) => l.v - l.x > 1e-9), (l) => l.v);
      poser(gAccent, lignes.filter((l) => l.x > 0), (l) => l.x);
      // Une zone large et invisible : un couloir fin se survole aussi bien qu'un gros.
      gZones.selectAll("path").data(lignes).join("path").attr("d", ligneGeo).style("stroke-width", (l) => `${Math.max(10, largeur(l.v))}px`)
        .on("pointermove", (e, l) => {
          gFond.selectAll("path").classed("vise", (x) => x === l);
          bulle(e, { couloir: l });
        }).on("pointerleave", () => { gFond.selectAll("path").classed("vise", false); bulle(null); });
      gPoints.selectAll("path").data(enMer.slice(0, MAX_POINTS)).join("path").attr("d", ligneGeo);

      const arcs = vue.traces.filter((f) => !f.noeuds && !f.bloque && centre(f.de) && centre(f.vers)).slice(0, MAX_ARCS);
      const n = gArcs.selectAll("g.flux").data(arcs, (f) => `${f.de}-${f.vers}`).join((e) => {
        const x = e.append("g");
        x.append("path").attr("class", "flux-fond");
        x.append("path").attr("class", "flux-trait");
        x.append("circle").attr("class", "flux-arrivee");
        return x;
      }).attr("class", (f) => `flux ${classe(f)}`);
      n.selectAll("path").data((f) => [f, f]).attr("d", arc).style("stroke-width", (f) => `${largeur(f.v)}px`);
      n.select("circle").attr("cx", (f) => projection(bout(f.vers, f.de))[0]).attr("cy", (f) => projection(bout(f.vers, f.de))[1])
        .attr("r", (f) => (2 + largeur(f.v) / 2.4) / echelle);
      n.on("pointermove", (e, f) => bulle(e, { flux: f })).on("pointerleave", () => bulle(null));

      // Les détroits : la surface du cercle suit ce qui y passe.
      const rayon = d3.scaleSqrt([0, 0.5], [4, 13]).clamp(true);
      const portes = DETROITS.map((d) => ({ ...d, ...vue.passages.find((p) => p.cle === d.cle), ferme: d.cle === vue.ferme }))
        .filter((d) => d.v > 0 || d.ferme);
      const p = gDetroits.selectAll("g").data(portes, (d) => d.cle).join((e) => {
        const x = e.append("g");
        x.append("circle").attr("class", "cible");
        x.append("circle").attr("class", "porte");
        x.append("path");
        x.append("text");
        return x;
      }).attr("class", (d) => (d.ferme ? "ferme" : null))
        .attr("transform", (d) => `translate(${projection(d.lieu)}) scale(${1 / echelle})`)
        .on("click", (_, d) => fermer(d.cle))
        .on("pointermove", (e, d) => bulle(e, { detroit: d })).on("pointerleave", () => bulle(null));
      p.select(".cible").attr("r", 20);
      p.select(".porte").attr("r", (d) => rayon(d.part ?? 0));
      p.select("path").attr("d", (d) => (d.ferme ? "M-4,-4L4,4M4,-4L-4,4" : null));
      p.select("text").attr("x", (d) => (d.cle === "ormuz" ? rayon(d.part ?? 0) + 5 : -rayon(d.part ?? 0) - 5)).attr("dy", ".35em")
        .attr("text-anchor", (d) => (d.cle === "ormuz" ? "start" : "end")).text((d) => d.nom);
    },
  };
}
