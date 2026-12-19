// Scène 6 : la fiche d'un pays, qui reprend les quatre questions du récit.

const REPERE = 2015; // même point de départ que la cascade
const STABLE = 0.02; // moins de 2 % d'écart : on parle de stabilité

const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const FORMATS = {
  pct: (v) => `${nombre(v)}\u00a0%`,
  twh: (v) => `${nombre(v, v < 10 ? 1 : 0)}\u00a0TWh`,
  t: (v) => `${nombre(v, 1)}\u00a0t`,
  usd: (v) => `${nombre(v)}\u00a0$`,
};
const GRAPHIQUES = [
  { titre: "Part bas-carbone de l'électricité", unite: "pct", max: 100,
    series: [{ cle: "elec", nom: "Bas-carbone", couleur: "--bas-carbone" }] },
  { titre: "Énergie totale consommée", unite: "twh",
    series: [{ cle: "fossile", nom: "Fossile", couleur: "--fossile" }, { cle: "propre", nom: "Bas-carbone", couleur: "--bas-carbone" }] },
  { titre: "CO₂ par habitant", unite: "t",
    series: [{ cle: "sol", nom: "Émis sur place", couleur: "--encre-2" }, { cle: "conso", nom: "Avec les échanges", couleur: "--importe" }] },
  { titre: "PIB par habitant", unite: "usd",
    series: [{ cle: "pib", nom: "PIB", couleur: "--encre" }] },
];

export function creerFiche({ annees, fiches }) {
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const liste = d3.select("#fiche-pays");
  const grille = d3.select("#fiche-graphiques");
  let choix = "FRA";

  const cartes = grille.selectAll("figure").data(GRAPHIQUES).join("figure");
  cartes.append("figcaption").text((g) => g.titre);
  cartes.append("p").attr("class", "fiche-legende");
  cartes.append("div").attr("class", "fiche-toile");

  const bornes = (serie) => {
    const ok = d3.range(annees.length).filter((i) => serie[i] !== null);
    return [ok[0], ok.at(-1)];
  };

  function dessiner(animer) {
    const fiche = fiches[choix];
    cartes.each(function (g) {
      const series = g.series.filter((s) => fiche[s.cle]);
      const carte = d3.select(this);
      const legende = carte.select(".fiche-legende").html("");
      const toile = carte.select(".fiche-toile").html("").property("hidden", !series.length);
      if (!series.length) {
        legende.text(`Pas de donnée pour ${fiche.nom}.`);
        return;
      }
      for (const s of series) {
        const [a, b] = bornes(fiche[s.cle]);
        const span = legende.append("span");
        span.append("i").style("background", `var(${s.couleur})`);
        span.append("b").text(`${g.series.length > 1 ? `${s.nom} : ` : ""}`
          + `${FORMATS[g.unite](fiche[s.cle][a])} en ${annees[a]}, ${FORMATS[g.unite](fiche[s.cle][b])} en ${annees[b]}`);
      }
      tracer(toile, g, series, fiche, animer);
    });
    ecrireReponse(fiche);
  }

  function tracer(toile, g, series, fiche, animer) {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width) return;
    const marge = { haut: 10, droite: 8, bas: 20, gauche: 62 };
    const x = d3.scaleLinear(d3.extent(annees), [marge.gauche, width - marge.droite]);
    const y = d3.scaleLinear([0, g.max ?? d3.max(series, (s) => d3.max(fiche[s.cle]))], [height - marge.bas, marge.haut]);
    if (!g.max) y.nice(3);
    const svg = toile.append("svg").attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img").attr("aria-label", `${g.titre}, ${fiche.nom}`);
    const graduations = g.max ? [0, 50, 100] : y.ticks(3);
    const niveaux = svg.append("g").attr("class", "grille").selectAll("g").data(graduations).join("g")
      .classed("zero", (d) => d === 0).attr("transform", (d) => `translate(0,${y(d)})`);
    niveaux.append("line").attr("x1", marge.gauche).attr("x2", width - marge.droite);
    niveaux.append("text").attr("x", marge.gauche - 6).attr("dy", ".35em").attr("text-anchor", "end")
      .text((d) => nombre(d, d % 1 ? 1 : 0));
    const dates = svg.append("g").attr("class", "grille").selectAll("text").data([1990, 2000, 2010, 2024]).join("text");
    dates.attr("x", (d) => x(d)).attr("y", height - 4)
      .attr("text-anchor", (d) => (d === 1990 ? "start" : d === 2024 ? "end" : "middle")).text((d) => d);

    for (const s of series) {
      const serie = fiche[s.cle];
      const ligne = d3.line().defined((v) => v !== null).x((_, i) => x(annees[i])).y((v) => y(v));
      const trace = svg.append("path").attr("class", "fiche-ligne").attr("d", ligne(serie))
        .style("stroke", `var(${s.couleur})`);
      if (animer && !mouvementReduit.matches) {
        const longueur = trace.node().getTotalLength();
        trace.attr("stroke-dasharray", `${longueur} ${longueur}`).attr("stroke-dashoffset", longueur)
          .transition().duration(1400).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0)
          .on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
      }
    }

    // Repère vertical et valeurs de l'année survolée.
    const bulle = toile.append("div").attr("class", "bulle");
    const repere = svg.append("line").attr("class", "repere-survol").attr("y1", marge.haut)
      .attr("y2", height - marge.bas).attr("opacity", 0);
    svg.on("pointermove", (e) => {
      const annee = Math.round(Math.max(annees[0], Math.min(annees.at(-1), x.invert(d3.pointer(e)[0]))));
      const i = annee - annees[0];
      repere.attr("x1", x(annee)).attr("x2", x(annee)).attr("opacity", 1);
      bulle.html("");
      bulle.append("strong").text(annee);
      for (const s of series) {
        const v = fiche[s.cle][i];
        bulle.append("div").text(`${s.nom} : ${v === null ? "pas de donnée" : FORMATS[g.unite](v)}`);
      }
      const l = bulle.node().offsetWidth;
      bulle.style("left", `${x(annee) + 10 + l > width ? x(annee) - 10 - l : x(annee) + 10}px`)
        .style("top", "4px").style("opacity", 1);
    }).on("pointerleave", () => {
      repere.attr("opacity", 0);
      bulle.style("opacity", 0);
    });
  }

  function ecrireReponse(fiche) {
    const phrases = [];
    let titre = "Pas assez de données sur l'énergie totale";
    if (fiche.fossile) {
      const i = REPERE - annees[0];
      const variation = (s) => s.at(-1) / s[i] - 1;
      const sens = (v) => (v > STABLE ? "augmente" : v < -STABLE ? "recule" : "reste stable");
      const detail = (v) => `${v > 0 ? "+" : "−"}${nombre(Math.abs(v) * 100)}\u00a0%`;
      const [f, p] = [variation(fiche.fossile), variation(fiche.propre)];
      // Une base proche de zéro donnerait un pourcentage sans signification.
      const petiteBase = fiche.propre[i] < fiche.fossile[i] * 0.01;
      titre = sens(f) === sens(p)
        ? (sens(f) === "reste stable" ? "Le fossile et le bas-carbone restent stables"
          : `Le fossile et le bas-carbone ${sens(f) === "augmente" ? "augmentent" : "reculent"} tous les deux`)
        : `Le fossile ${sens(f)}, le bas-carbone ${sens(p)}`;
      phrases.push(petiteBase
        ? `Depuis ${REPERE}, la consommation fossile varie de ${detail(f)}. Le bas-carbone partait de presque rien.`
        : `Depuis ${REPERE}, la consommation fossile varie de ${detail(f)} et le bas-carbone de ${detail(p)}.`);
    }
    if (fiche.sol && fiche.conso?.at(-1)) {
      const ecart = fiche.conso.at(-1) / fiche.sol.at(-1) - 1;
      if (Math.abs(ecart) >= 0.01) {
        phrases.push(ecart >= 1
          ? `Avec les échanges commerciaux, son CO₂ par habitant représente ${nombre(ecart + 1, 1)} fois ce qui est émis sur place.`
          : `Avec les échanges commerciaux, son CO₂ par habitant est ${nombre(Math.abs(ecart) * 100)}\u00a0% plus `
            + `${ecart > 0 ? "élevé" : "faible"} que ce qui est émis sur place.`);
      }
    }
    d3.select("#fiche-titre-reponse").text(`${fiche.nom}. ${titre}`);
    d3.select("#fiche-reponse").text(phrases.join(" "));
    liste.property("value", choix);
    d3.selectAll("#fiche [data-pays]").attr("aria-pressed", function () {
      return String(this.dataset.pays === choix);
    });
  }

  function choisir(iso) {
    choix = iso;
    dessiner(true);
  }

  const ensembles = ["MONDE", "UE27"];
  liste.selectAll("option").data([
    ...ensembles.map((iso) => [iso, fiches[iso].nom]),
    ...Object.entries(fiches).filter(([iso]) => !ensembles.includes(iso)).map(([iso, f]) => [iso, f.nom])
      .sort((a, b) => a[1].localeCompare(b[1], "fr")),
  ]).join("option").attr("value", (d) => d[0]).text((d) => d[1]);
  liste.on("change", function () { choisir(this.value); });
  d3.selectAll("#fiche [data-pays]").on("click", function () { choisir(this.dataset.pays); });

  dessiner(false);
  let largeur = grille.node().clientWidth;
  new ResizeObserver(() => {
    if (grille.node().clientWidth === largeur) return;
    largeur = grille.node().clientWidth;
    dessiner(false);
  }).observe(grille.node());
  // Les courbes se dessinent la première fois que la fiche apparaît.
  const premiereVue = new IntersectionObserver((entrees) => {
    if (!entrees.some((e) => e.isIntersecting)) return;
    premiereVue.disconnect();
    dessiner(true);
  }, { threshold: 0.3 });
  premiereVue.observe(grille.node());
}
