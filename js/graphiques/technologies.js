// Scène 8 : la nouvelle dépendance. Diagramme de flux « qui vend → qui achète »
// pour les panneaux solaires et les batteries. L'épaisseur suit la valeur
// échangée ; la même échelle sert au monde et à l'UE pour un produit donné.

const LIEUX = { monde: "Monde", ue: "Achats de l'UE hors de ses frontières" };
const DUREE = 900;
const COURTS = { "autres-ue": "Autres UE", reste: "Reste du monde" };

const fr = (v, d = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const dollars = (v) => `${fr(v, v < 1 ? 2 : 1)}\u00a0Md$`;
const pct = (v) => (v > 0 && v < 0.5 ? "<\u00a01\u00a0%" : `${fr(v, 0)}\u00a0%`);

export function creerTechnologies(donnees) {
  const { annees } = donnees;
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const etat = { region: "monde", produit: "solaire", annee: annees.at(-1), accent: [] };
  let horloge = null;

  // Valeur la plus haute d'un produit, toutes années et échelles : elle fixe l'échelle.
  const maximum = {};
  for (const [cle, p] of Object.entries(donnees.produits)) {
    maximum[cle] = d3.max(Object.values(p.monde), (f) => d3.sum(f, (x) => x.v));
  }

  const toile = d3.select("#techno-toile");
  const svg = toile.append("svg").attr("role", "img");
  const gLiens = svg.append("g");
  const gNoeuds = svg.append("g");
  const gNoms = svg.append("g");
  const bulle = toile.append("div").attr("class", "bulle");
  const bouton = d3.select("#techno-lecture");
  const curseur = d3.select("#techno-annee");

  function donneesCourantes() {
    const p = donnees.produits[etat.produit];
    const vue = etat.region === "monde" ? p : p.ue;
    const flux = (etat.region === "monde" ? p.monde : p.ue.flux)[etat.annee];
    return { nom: p.nom, sources: vue.sources, cibles: vue.cibles, flux };
  }

  function dessiner(duree = DUREE) {
    if (mouvementReduit.matches) duree = 0;
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    const petit = width < 480;
    const largeurNoeud = 10;
    const ecart = petit ? 7 : 10;
    const { nom, sources, cibles, flux } = donneesCourantes();
    const total = d3.sum(flux, (x) => x.v);
    const nomCourt = (n) => (petit && COURTS[n.id]) || n.nom;
    const texte = (n, cle) => `${nomCourt(n)} ${pct(100 * d3.sum(flux.filter((f) => f[cle] === n.id), (f) => f.v) / total)}`;
    // Les marges suivent la largeur réelle des noms, pour qu'aucun ne sorte du cadre.
    const mesure = svg.append("text").attr("class", "nom-flux accent");
    const largeur = (liste, cle) => d3.max(liste, (n) => mesure.text(texte(n, cle)).node().getComputedTextLength());
    const marge = { haut: 8, bas: 8, gauche: largeur(sources, "de") + 12, droite: largeur(cibles, "vers") + 12 };
    mesure.remove();
    const place = height - marge.haut - marge.bas - ecart * (Math.max(sources.length, cibles.length) - 1);
    const k = place / maximum[etat.produit]; // pixels par milliard de dollars

    // Hauteur et position de chaque nœud, centrées verticalement.
    function colonne(liste, cle, x) {
      const noeuds = liste.map((n) => ({ ...n, v: d3.sum(flux.filter((f) => f[cle] === n.id), (f) => f.v), x }));
      const hauteur = d3.sum(noeuds, (n) => n.v * k) + ecart * (noeuds.length - 1);
      let y = marge.haut + (height - marge.haut - marge.bas - hauteur) / 2;
      for (const n of noeuds) {
        n.y = y;
        n.h = n.v * k;
        y += n.h + ecart;
      }
      return noeuds;
    }
    const gauche = colonne(sources, "de", marge.gauche);
    const droite = colonne(cibles, "vers", width - marge.droite - largeurNoeud);
    const parId = (liste) => new Map(liste.map((n) => [n.id, n]));
    const [g, d] = [parId(gauche), parId(droite)];

    // Chaque lien prend sa place dans le nœud de départ et dans celui d'arrivée.
    const departs = new Map(gauche.map((n) => [n.id, n.y]));
    const arrivees = new Map(droite.map((n) => [n.id, n.y]));
    const liens = [];
    for (const s of gauche) {
      for (const c of droite) {
        const f = flux.find((x) => x.de === s.id && x.vers === c.id);
        const e = (f?.v ?? 0) * k;
        const y0 = departs.get(s.id);
        const y1 = arrivees.get(c.id);
        departs.set(s.id, y0 + e);
        arrivees.set(c.id, y1 + e);
        liens.push({ cle: `${etat.region}-${s.id}-${c.id}`, s, c, v: f?.v ?? 0, y0, y1, e });
      }
    }
    const x0 = marge.gauche + largeurNoeud;
    const x1 = width - marge.droite - largeurNoeud;
    const xm = (x0 + x1) / 2;
    const ruban = (l) => `M${x0},${l.y0}C${xm},${l.y0} ${xm},${l.y1} ${x1},${l.y1}`
      + `L${x1},${l.y1 + l.e}C${xm},${l.y1 + l.e} ${xm},${l.y0 + l.e} ${x0},${l.y0 + l.e}Z`;
    const accentue = (l) => etat.accent.includes(l.s.id);

    svg.attr("viewBox", `0 0 ${width} ${height}`).attr("aria-label",
      `${nom}, ${LIEUX[etat.region]}, ${etat.annee} : ${dollars(total)} échangés. Les chiffres sont dans le tableau.`);

    gLiens.selectAll("path").data(liens, (l) => l.cle).join(
      (e) => e.append("path").attr("d", ruban).attr("opacity", 0),
      (m) => m,
      (s) => s.transition().duration(duree / 2).attr("opacity", 0).remove(),
    ).attr("class", (l) => `lien-flux ${accentue(l) ? "accent" : ""}`)
      .on("pointerenter", (ev, l) => montrer(ev, `${l.s.nom} → ${l.c.nom}`, `${dollars(l.v)}, ${pct(100 * l.v / total)} du total`))
      .on("pointerleave", () => bulle.style("opacity", 0))
      .transition().duration(duree).ease(d3.easeCubicInOut)
      .attr("d", ruban).attr("opacity", (l) => (l.v > 0 ? 1 : 0));

    const noeuds = [...gauche, ...droite];
    gNoeuds.selectAll("rect").data(noeuds, (n) => `${etat.region}-${n.x === marge.gauche ? "g" : "d"}-${n.id}`).join(
      (e) => e.append("rect").attr("x", (n) => n.x).attr("y", (n) => n.y).attr("height", (n) => n.h).attr("opacity", 0),
    ).attr("class", (n) => `noeud ${etat.accent.includes(n.id) ? "accent" : ""}`).attr("width", largeurNoeud)
      .transition().duration(duree).ease(d3.easeCubicInOut)
      .attr("x", (n) => n.x).attr("y", (n) => n.y).attr("height", (n) => Math.max(1, n.h)).attr("opacity", 1);

    // Noms à côté des nœuds, écartés s'ils se chevauchent.
    function etiquettes(liste, cote) {
      const hauteurLigne = petit ? 15 : 17;
      let bas = -Infinity;
      return liste.map((n) => {
        let y = Math.max(n.y + n.h / 2, bas + hauteurLigne);
        y = Math.min(y, height - 6);
        bas = y;
        return { n, y, cote };
      });
    }
    const noms = [...etiquettes(gauche, "g"), ...etiquettes(droite, "d")];
    gNoms.selectAll("text").data(noms, (t) => `${etat.region}-${t.cote}-${t.n.id}`).join(
      (e) => e.append("text").attr("dy", ".35em").attr("y", (t) => t.y).attr("opacity", 0),
    ).attr("class", (t) => `nom-flux ${etat.accent.includes(t.n.id) ? "accent" : ""}`)
      .attr("text-anchor", (t) => (t.cote === "g" ? "end" : "start"))
      .attr("x", (t) => (t.cote === "g" ? marge.gauche - 6 : width - marge.droite + 6))
      .text((t) => texte(t.n, t.cote === "g" ? "de" : "vers"))
      .transition().duration(duree).ease(d3.easeCubicInOut).attr("y", (t) => t.y).attr("opacity", 1);

    d3.select("#techno-lieu").text(`${LIEUX[etat.region]}, ${nom.toLowerCase()}, ${etat.annee}`);
    d3.select("#techno-total").text(`${dollars(total)} échangés · ${etat.region === "monde" ? "qui exporte → qui achète" : "d'où viennent les achats → quel pays de l'UE achète"}`);
    curseur.property("value", etat.annee);
    d3.select("#techno-annee-texte").text(etat.annee);
    d3.selectAll("#techno [data-region]").attr("aria-pressed", function () { return String(this.dataset.region === etat.region); });
    d3.selectAll("#techno [data-produit]").attr("aria-pressed", function () { return String(this.dataset.produit === etat.produit); });
  }

  function montrer(ev, titre, texte) {
    bulle.html("");
    bulle.append("strong").text(titre);
    bulle.append("span").text(texte);
    const [px, py] = d3.pointer(ev, toile.node());
    const b = bulle.node();
    bulle.style("left", `${Math.max(0, Math.min(toile.node().clientWidth - b.offsetWidth, px - b.offsetWidth / 2))}px`)
      .style("top", `${Math.max(0, py - b.offsetHeight - 12)}px`).style("opacity", 1);
  }

  function arreter() {
    horloge?.stop();
    horloge = null;
    bouton.text(`Lire ${annees[0]} → ${annees.at(-1)}`);
  }

  function lire() {
    etat.annee = annees[0];
    dessiner();
    if (mouvementReduit.matches) return;
    bouton.text("Pause");
    let i = 0;
    horloge = d3.interval(() => {
      i += 1;
      etat.annee = annees[i];
      dessiner();
      if (i >= annees.length - 1) arreter();
    }, 1400);
  }

  function afficher({ lire: lancer = false, ...nouvelEtat }) {
    arreter();
    bulle.style("opacity", 0);
    Object.assign(etat, nouvelEtat);
    etat.accent ??= [];
    if (lancer) lire();
    else dessiner();
  }

  function ecrireTableau() {
    const table = d3.select("#techno-tableau");
    table.append("caption").text("Exportations mondiales en milliards de dollars courants, et part de la Chine");
    table.append("thead").append("tr").selectAll("th")
      .data(["Produit", "Année", "Total mondial", "Chine", "Achats de l'UE hors UE", "Dont Chine"])
      .join("th").attr("scope", "col").text((d) => d);
    const lignes = [];
    for (const p of Object.values(donnees.produits)) {
      for (const an of annees) {
        const m = p.monde[an];
        const u = p.ue.flux[an];
        const t = d3.sum(m, (x) => x.v);
        const tu = d3.sum(u, (x) => x.v);
        lignes.push([p.nom, an, dollars(t), pct(100 * d3.sum(m.filter((x) => x.de === "CHN"), (x) => x.v) / t),
          dollars(tu), pct(100 * d3.sum(u.filter((x) => x.de === "CHN"), (x) => x.v) / tu)]);
      }
    }
    table.append("tbody").selectAll("tr").data(lignes).join("tr").each(function (l) {
      const tr = d3.select(this);
      tr.append("th").attr("scope", "row").text(l[0]);
      l.slice(1).forEach((v) => tr.append("td").text(v));
    });
  }

  bouton.on("click", () => (horloge ? arreter() : lire()));
  curseur.on("input", function () {
    arreter();
    etat.annee = Number(this.value);
    dessiner();
  });
  d3.selectAll("#techno [data-region]").on("click", function () { afficher({ region: this.dataset.region }); });
  d3.selectAll("#techno [data-produit]").on("click", function () { afficher({ produit: this.dataset.produit }); });
  ecrireTableau();
  new ResizeObserver(() => dessiner(0)).observe(toile.node());

  return { afficher };
}
