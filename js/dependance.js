// Scène 7 : d'où vient l'énergie ? Une barre par pays, toute son énergie
// consommée, coupée en fossile importé, fossile produit sur place et bas-carbone.

const LIEUX = { monde: "Les 20 plus gros consommateurs de fossile", ue: "Union européenne" };
const PARTS = [
  { cle: "importe", nom: "Fossile importé" },
  { cle: "local", nom: "Fossile produit sur place" },
  { cle: "propre", nom: "Bas-carbone" },
];
const ANNEES_PAR_SECONDE = 5;

const fr = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
const pct = (v) => `${fr(v)}\u00a0%`;

export function creerDependance(donnees) {
  const { debut, fin } = donnees;
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", temps: fin, accent: [] };
  let horloge = null;

  const toile = d3.select("#dependance-toile");
  const svg = toile.append("svg").attr("role", "group");
  const gGrille = svg.append("g").attr("class", "grille");
  const axeTitre = svg.append("text").attr("class", "axe-titre").attr("text-anchor", "end");
  const gLignes = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#dependance-lecture");
  const curseur = d3.select("#dependance-annee");

  function valeurA(serie, temps) {
    const i = Math.min(serie.length - 1, Math.floor(temps) - debut);
    const b = serie[i + 1] ?? serie[i];
    return serie[i] + (b - serie[i]) * (temps - Math.floor(temps));
  }

  // Valeur écrite au bout de la barre : la part importée, ou « exporte ».
  function etiquette(l, i) {
    return l.production[i] > 100 ? "exporte" : pct(l.importe[i]);
  }

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const marge = { haut: 4, droite: petit ? 52 : 64, bas: 36, gauche: petit ? 98 : 140 };
    const lignes = donnees[etat.region];
    const pas = (height - marge.haut - marge.bas) / (lignes.length + 0.5);
    const y = (i) => marge.haut + (i + (lignes[i].reference ? 0.5 : 0)) * pas;
    const x = d3.scaleLinear([0, 100], [marge.gauche, width - marge.droite]);
    const epaisseur = Math.max(4, pas * 0.68);
    const annee = Math.floor(etat.temps);

    svg.attr("viewBox", `0 0 ${width} ${height}`)
      .attr("aria-label", `Origine de l'énergie consommée, ${LIEUX[etat.region]}, ${annee}. Les chiffres sont dans le tableau.`);
    const g = gGrille.selectAll("g").data(petit ? [0, 50, 100] : [0, 25, 50, 75, 100], (d) => d).join((e) => {
      const n = e.append("g");
      n.append("line");
      n.append("text").attr("text-anchor", "middle").text((d) => `${d}\u00a0%`);
      return n;
    }).attr("transform", (d) => `translate(${x(d)},0)`);
    g.select("line").attr("y1", marge.haut).attr("y2", height - marge.bas + 2);
    g.select("text").attr("y", height - marge.bas + 15);
    axeTitre.attr("x", width - marge.droite).attr("y", height - 4).text("Part de toute l'énergie consommée");

    const rangs = gLignes.selectAll("g.ligne-dep").data(lignes, (l) => `${etat.region}-${l.iso}`).join((e) => {
      const n = e.append("g").attr("class", "ligne-dep").attr("role", "img").attr("tabindex", 0).attr("opacity", 0);
      n.append("rect").attr("class", "cible").attr("fill", "transparent");
      n.append("text").attr("class", "nom").attr("dy", ".35em");
      for (const p of PARTS) n.append("rect").attr("class", `part ${p.cle}`);
      n.append("text").attr("class", "valeur").attr("dy", ".35em").attr("text-anchor", "end");
      n.transition().duration(mouvementReduit.matches ? 0 : 400).attr("opacity", 1);
      return n;
    }).classed("reference", (l) => Boolean(l.reference))
      .classed("attenue", (l) => etat.accent.length > 0 && !etat.accent.includes(l.iso))
      .attr("transform", (_, i) => `translate(0,${y(i) + pas / 2})`);

    rangs.select(".cible").attr("y", -pas / 2).attr("width", width).attr("height", pas);
    rangs.select(".nom").text((l) => l.nom).style("font-size", `${Math.min(petit ? 12 : 14, pas * 0.86)}px`);
    rangs.each(function (l) {
      let depart = 0;
      for (const p of PARTS) {
        const v = valeurA(l[p.cle], etat.temps);
        // Un filet de 1 px sépare les morceaux, sans décaler l'échelle.
        d3.select(this).select(`.part.${p.cle}`).attr("x", x(depart)).attr("y", -epaisseur / 2)
          .attr("width", Math.max(0, x(depart + v) - x(depart) - (v > 0.5 ? 1 : 0))).attr("height", epaisseur);
        depart += v;
      }
    });
    rangs.select(".valeur").attr("x", width).text((l) => etiquette(l, annee - debut))
      .style("font-size", `${Math.min(petit ? 12 : 13, pas * 0.86)}px`);
    rangs.attr("aria-label", (l) => resume(l, annee))
      .on("pointerenter focus", function (_, l) { montrerBulle(l, this); })
      .on("pointerleave blur", () => bulle.style("opacity", 0));

    d3.select("#dependance-lieu").text(`${LIEUX[etat.region]}, ${annee}`);
    curseur.property("value", annee);
    d3.select("#dependance-annee-texte").text(annee);
  }

  function resume(l, annee) {
    const i = annee - debut;
    const debutPhrase = `${l.nom}, ${annee} : `;
    const parts = PARTS.map((p) => `${p.nom.toLowerCase()} ${pct(l[p.cle][i])}`).join(", ");
    const export_ = l.production[i] > 100 ? `. Produit ${fr(l.production[i])}\u00a0% du fossile qu'il consomme` : "";
    return debutPhrase + parts + export_;
  }

  function montrerBulle(l, noeud) {
    const annee = Math.floor(etat.temps);
    const i = annee - debut;
    bulle.html("");
    bulle.append("strong").text(`${l.nom}, ${annee}`);
    for (const p of PARTS) bulle.append("div").text(`${p.nom} : ${pct(l[p.cle][i])}`);
    if (l.production[i] > 100) bulle.append("div").text(`Produit ${fr(l.production[i])}\u00a0% de son fossile`);
    const cadre = toile.node().getBoundingClientRect();
    const r = noeud.getBoundingClientRect();
    const b = bulle.node();
    const dessus = r.top - cadre.top - b.offsetHeight - 4;
    bulle.style("left", `${Math.max(0, Math.min(cadre.width - b.offsetWidth, cadre.width / 2 - b.offsetWidth / 2))}px`)
      .style("top", `${dessus < 0 ? r.bottom - cadre.top + 4 : dessus}px`).style("opacity", 1);
  }

  function arreter() {
    horloge?.stop();
    horloge = null;
    bouton.text(`Lire depuis ${debut}`);
  }

  function lire() {
    bulle.style("opacity", 0);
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
    bulle.style("opacity", 0);
    Object.assign(etat, nouvelEtat);
    etat.accent ??= [];
    if (annee) etat.temps = annee;
    d3.selectAll("#dependance .bascule button").attr("aria-pressed", function () {
      return String(this.dataset.region === etat.region);
    });
    if (lancer) lire();
    else dessiner();
  }

  function ecrireTableau() {
    const table = d3.select("#dependance-tableau");
    table.append("caption").text("Part de toute l'énergie consommée, en %");
    table.append("thead").append("tr").selectAll("th")
      .data(["Pays", `Importé ${debut}`, `Importé ${fin}`, `Fossile local ${fin}`, `Bas-carbone ${fin}`])
      .join("th").attr("scope", "col").text((d) => d);
    const uniques = new Map([...donnees.monde, ...donnees.ue].map((l) => [l.iso, l]));
    table.append("tbody").selectAll("tr")
      .data([...uniques.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))).join("tr")
      .classed("total", (l) => Boolean(l.reference)).each(function (l) {
        const tr = d3.select(this);
        tr.append("th").attr("scope", "row").text(l.nom);
        tr.append("td").text(etiquette(l, 0));
        tr.append("td").text(etiquette(l, fin - debut));
        tr.append("td").text(pct(l.local.at(-1)));
        tr.append("td").text(pct(l.propre.at(-1)));
      });
  }

  bouton.on("click", () => (horloge ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    etat.temps = Number(this.value);
    dessiner();
  });
  d3.selectAll("#dependance .bascule button").on("click", function () {
    afficher({ region: this.dataset.region, accent: [] });
  });
  ecrireTableau();
  new ResizeObserver(dessiner).observe(toile.node());

  return { afficher };
}
