// Scène 3 : cascade horizontale des variations d'énergie depuis 2015.
// Tout est exprimé en % de l'énergie consommée en 2015 par la région,
// ce qui permet de garder le même axe pour le monde et pour l'UE.

const SOURCES = [
  { cle: "charbon", nom: "Charbon", groupe: "fossile" },
  { cle: "petrole", nom: "Pétrole", groupe: "fossile" },
  { cle: "gaz", nom: "Gaz", groupe: "fossile" },
  { cle: "nucleaire", nom: "Nucléaire", groupe: "bas-carbone" },
  { cle: "hydraulique", nom: "Hydraulique", groupe: "bas-carbone" },
  { cle: "eolien", nom: "Éolien", groupe: "bas-carbone" },
  { cle: "solaire", nom: "Solaire", groupe: "bas-carbone" },
  { cle: "autres", nom: "Autres", groupe: "bas-carbone" },
];
const LIEUX = { monde: "Monde", ue: "Union européenne" };
const DOMAINE = [-17.5, 17.5];

const fr = (n, decimales) => {
  const abs = Math.abs(n).toLocaleString("fr-FR", {
    minimumFractionDigits: decimales, maximumFractionDigits: decimales,
  });
  if (!/[1-9]/.test(abs)) return abs;
  return (n > 0 ? "+" : "−") + abs;
};
const pct = (n) => `${fr(n, 1)} %`;
const twh = (n) => `${fr(n, 0)} TWh`;

export function creerCascade(donnees) {
  const { debut, fin, regions, pays = {} } = donnees;
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", annee: fin, visibles: 0, accent: null, pays: null };
  // Un pays choisi (tableau de bord) remplace le monde ou l'UE.
  const serie = () => (etat.pays && pays[etat.pays]) || regions[etat.region];
  const lieu = () => (etat.pays && pays[etat.pays] ? pays[etat.pays].nom : LIEUX[etat.region]);
  let minuterie = null;

  const toile = d3.select("#cascade-toile");
  const svg = toile.append("svg").attr("role", "group");
  const gGrille = svg.append("g").attr("class", "grille");
  const axeTitre = svg.append("text").attr("class", "axe-titre");
  const gLiens = svg.append("g");
  const gBarres = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#cascade-lecture");
  const curseur = d3.select("#cascade-annee");

  function calculer({ annee }) {
    const base = serie()[debut];
    const actuel = serie()[annee];
    const total2015 = d3.sum(SOURCES, (s) => base[s.cle]);
    let cumul = 0;
    const lignes = SOURCES.map((s) => {
      const variation = actuel[s.cle] - base[s.cle];
      const part = (variation / total2015) * 100;
      const ligne = { ...s, variation, part, de: cumul, a: cumul + part, avant: base[s.cle], apres: actuel[s.cle] };
      cumul += part;
      return ligne;
    });
    lignes.push({
      cle: "total", nom: "Énergie totale", groupe: "total",
      variation: d3.sum(lignes, (l) => l.variation), part: cumul, de: 0, a: cumul,
      avant: total2015, apres: d3.sum(SOURCES, (s) => actuel[s.cle]),
    });
    return lignes;
  }

  function dessiner({ duree = 700, decalage = 0, dejaVisibles = 0 } = {}) {
    if (mouvementReduit.matches) duree = decalage = 0;
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 8, bas: 40, gauche: petit ? 88 : 122 };
    const lignes = calculer(etat);

    // Un pays peut varier bien plus que le monde : l'axe s'élargit si besoin, par pas de 5 points.
    const etendue = d3.extent(lignes.flatMap((l) => [l.de, l.a]));
    const x = d3.scaleLinear([Math.min(DOMAINE[0], Math.floor(etendue[0] / 5) * 5 - 2.5),
      Math.max(DOMAINE[1], Math.ceil(etendue[1] / 5) * 5 + 2.5)], [marge.gauche, width - 4]);
    // Un vide sépare les fossiles, le bas-carbone et le total.
    const rang = (i) => i + (i > 2 ? 0.45 : 0) + (i > 7 ? 0.45 : 0);
    const pas = (height - marge.haut - marge.bas) / (rang(8) + 1);
    const y = (i) => marge.haut + rang(i) * pas;
    const epaisseur = Math.min(30, pas * 0.68);
    const couleur = (l) => `var(--${l.groupe})`;
    const visible = (i) => i < etat.visibles;
    const transition = (sel) => sel.transition().duration(duree).ease(d3.easeCubicInOut)
      .delay((_, i) => (i >= dejaVisibles ? (i - dejaVisibles) * decalage : 0));

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `Variation de chaque énergie, ${lieu()}, ${debut} à ${etat.annee}`);

    const [d0, d1] = x.domain();
    const graduations = d1 - d0 > DOMAINE[1] - DOMAINE[0] ? x.ticks(petit ? 4 : 7)
      : petit ? [-10, 0, 10] : [-15, -10, -5, 0, 5, 10, 15];
    const g = gGrille.selectAll("g").data(graduations, (d) => d).join((e) => {
      const n = e.append("g").classed("zero", (d) => d === 0);
      n.append("line"); n.append("text").attr("text-anchor", "middle");
      return n;
    }).attr("transform", (d) => `translate(${x(d)},0)`);
    g.select("line").attr("y1", marge.haut).attr("y2", height - marge.bas + 4);
    g.select("text").attr("y", height - marge.bas + 18).text((d) => (d === 0 ? "2015" : `${fr(d, 0)} %`));
    axeTitre.attr("x", x(0)).attr("y", height - 4).attr("text-anchor", "middle")
      .text("en % de l'énergie consommée en 2015");

    transition(gLiens.selectAll("line").data(lignes.slice(0, 8)).join("line").attr("class", "lien"))
      .attr("x1", (l) => x(l.a)).attr("x2", (l) => x(l.a))
      .attr("y1", (_, i) => y(i) + (pas - epaisseur) / 2 + epaisseur)
      .attr("y2", (_, i) => y(i + 1) + (pas - epaisseur) / 2)
      .attr("opacity", (_, i) => (visible(i + 1) ? 0.7 : 0));

    const barres = gBarres.selectAll("g.barre").data(lignes, (l) => l.cle).join((entree) => {
      const n = entree.append("g").attr("class", (l) => `barre ${l.groupe}`)
        .attr("role", "img");
      n.append("rect").attr("class", "cible").attr("fill", "transparent");
      n.append("rect").attr("class", "forme").attr("rx", 2)
        .attr("fill", couleur).attr("x", (l) => x(l.de)).attr("width", 0);
      n.append("text").attr("class", "nom").attr("dy", ".35em").attr("x", 0);
      n.append("text").attr("class", "valeur").attr("dy", ".35em").attr("opacity", 0)
        .attr("x", (l) => x(l.de));
      return n;
    })
      .attr("transform", (_, i) => `translate(0,${y(i)})`)
      .attr("tabindex", (_, i) => (visible(i) ? 0 : null))
      .attr("aria-label", (l) => `${l.nom} : ${twh(l.variation)}, ${pct(l.part)}`)
      .classed("attenue", (l) => Boolean(etat.accent) && !etat.accent.includes(l.cle))
      .on("pointerenter focus", (_, l) => montrerBulle(l, lignes.indexOf(l)))
      .on("pointerleave blur", () => bulle.style("opacity", 0));

    barres.select(".cible").attr("width", width).attr("height", pas);
    barres.select(".nom").attr("y", pas / 2).text((l) => l.nom);
    transition(barres.select(".forme").attr("y", (pas - epaisseur) / 2).attr("height", epaisseur))
      .attr("x", (l, i) => (visible(i) ? x(Math.min(l.de, l.a)) : x(l.de)))
      .attr("width", (l, i) => (visible(i) ? Math.abs(x(l.a) - x(l.de)) : 0));

    const placeLabel = petit ? 46 : 54;
    // Étiquette du côté où va la barre, sauf si elle sortirait du cadre.
    const aGauche = (l) => (l.part < 0
      ? x(l.a) - placeLabel > marge.gauche
      : x(l.a) + placeLabel > width);
    transition(barres.select(".valeur").attr("y", pas / 2).text((l) => pct(l.part))
      .attr("text-anchor", (l) => (aGauche(l) ? "end" : "start")))
      .attr("x", (l) => (aGauche(l) ? x(Math.min(l.de, l.a)) - 7 : x(Math.max(l.de, l.a)) + 7))
      .attr("opacity", (_, i) => (visible(i) ? 1 : 0));

    function montrerBulle(l, i) {
      if (!visible(i)) return;
      const niveau = (v) => Math.round(v).toLocaleString("fr-FR");
      bulle.html("");
      bulle.append("strong").text(`${l.nom} : ${twh(l.variation)}`);
      bulle.append("span").text(`${niveau(l.avant)} TWh en ${debut}, ${niveau(l.apres)} TWh en ${etat.annee}`);
      const b = bulle.node();
      const gauche = Math.max(0, Math.min(width - b.offsetWidth, x((l.de + l.a) / 2) - b.offsetWidth / 2));
      const dessus = y(i) - b.offsetHeight - 2;
      bulle.style("left", `${gauche}px`).style("top", `${dessus < 0 ? y(i) + pas : dessus}px`).style("opacity", 1);
    }

    ecrireTextes(lignes);
  }

  function ecrireTextes(lignes) {
    const somme = (groupe) => d3.sum(lignes.filter((l) => l.groupe === groupe), (l) => l.variation);
    d3.select("#cascade-lieu").text(`${lieu()}, ${debut} à ${etat.annee}`);
    d3.select("#cascade-bilan").html("").selectAll("span")
      .data([["fossile", "Fossile"], ["bas-carbone", "Bas-carbone"]]).join("span")
      .each(function ([groupe, nom]) {
        d3.select(this).append("i").style("background", `var(--${groupe})`);
        d3.select(this).append("b").style("font-weight", 400).text(`${nom} ${twh(somme(groupe))}`);
      });
    d3.selectAll("#cascade .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    curseur.property("value", etat.annee);
    d3.select("#cascade-annee-texte").text(etat.annee);

    const table = d3.select("#cascade-tableau").html("");
    table.append("caption").text(`${lieu()}, en TWh`);
    table.append("thead").append("tr").selectAll("th")
      .data(["Énergie", debut, etat.annee, "Variation", "En % du total 2015"]).join("th").attr("scope", "col").text((d) => d);
    table.append("tbody").selectAll("tr").data(lignes).join("tr").attr("class", (l) => l.groupe)
      .each(function (l) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(l.nom);
        for (const v of [l.avant, l.apres]) tr.append("td").text(Math.round(v).toLocaleString("fr-FR"));
        tr.append("td").text(fr(l.variation, 0));
        tr.append("td").text(pct(l.part));
      });
  }

  function arreter() {
    clearInterval(minuterie);
    minuterie = null;
    bouton.text(`Lire depuis ${debut}`);
  }

  function lire() {
    if (minuterie) return arreter();
    Object.assign(etat, { annee: debut, visibles: 9, accent: null });
    dessiner({ duree: 300 });
    bouton.text("Pause");
    minuterie = setInterval(() => {
      etat.annee += 1;
      dessiner({ duree: 750 });
      if (etat.annee >= fin) arreter();
    }, 900);
  }

  function afficher(nouvelEtat) {
    arreter();
    bulle.style("opacity", 0);
    const dejaVisibles = etat.visibles;
    Object.assign(etat, nouvelEtat);
    dessiner({ duree: 800, decalage: 260, dejaVisibles });
  }

  bouton.on("click", lire);
  curseur.on("input", function () {
    arreter();
    Object.assign(etat, { annee: Number(this.value), visibles: 9, accent: null });
    dessiner({ duree: 400 });
  });
  d3.selectAll("#cascade .bascule button").on("click", function () {
    afficher({ region: this.dataset.region, visibles: 9, accent: null, pays: null });
  });
  new ResizeObserver(() => dessiner({ duree: 0, dejaVisibles: 9 })).observe(toile.node());

  return { afficher };
}
