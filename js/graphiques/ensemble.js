// Vue d'ensemble des analyses : un grand chiffre, sa trajectoire, des classements et tous les
// pays sur une ligne. Tout se clique, et chaque clic remonte au tableau de bord.
import { DEBUT, FIN, INDICATEURS } from "../commun/indicateurs.js";
import { choisirFlux, PRODUITS } from "./flux.js";

const CLES = ["fossile", "elec", "intensite", "energie", "co2"];
const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });

export function creerEnsemble({ pays, flux, changer }) {
  let etat = null;
  let produit = "solaire";
  const ind = () => INDICATEURS.find((i) => i.cle === etat.indicateur);
  const an = () => Math.max(ind().debut, etat.annee);
  const val = (iso, annee = an(), i = ind()) => { const p = pays.get(iso); return p ? i.valeur(p, annee) : null; };
  const reference = () => (etat.region === "ue" ? "UE27" : "MONDE");
  const lieu = () => etat.pays || reference();
  const nom = (iso) => ({ UE27: "Union européenne", MONDE: "Monde" }[iso] ?? pays.get(iso)?.nom ?? flux.noms[iso] ?? iso);
  const membres = () => [...pays].filter(([iso, p]) => p.classe && !["MONDE", "UE27"].includes(iso) && (etat.region === "monde" || p.ue)).map(([iso]) => iso);
  const couleur = (v) => d3.scaleThreshold(ind().seuils, ind().couleurs)(v);
  const choisir = (iso) => changer({ pays: iso === etat.pays ? "" : iso });

  /* Le grand chiffre et les autres indicateurs, qui se cliquent. */
  function ecrireTete() {
    const [i, v, ref] = [ind(), val(lieu()), val(reference())];
    d3.select("#ens-lieu").text(`${nom(lieu())}, ${an()}`);
    d3.select("#ens-valeur").text(v === null ? "–" : i.format(v));
    d3.select("#ens-titre").text(i.titre);
    const rangs = membres().map((iso) => ({ iso, v: val(iso) })).filter((p) => p.v !== null).sort((a, b) => b.v - a.v);
    const rang = rangs.findIndex((p) => p.iso === etat.pays) + 1;
    d3.select("#ens-phrase").text(etat.pays
      ? `${v === null ? "Pas de donnée cette année." : `${rang === 1 ? "1er" : `${rang}e`} sur ${rangs.length} pays, de la valeur la plus haute à la plus basse.`}${ref === null ? "" : ` ${nom(reference())} : ${i.format(ref)}.`}`
      : rangs.length ? `Le plus haut : ${nom(rangs[0].iso)}, ${i.format(rangs[0].v)}. Le plus bas : ${nom(rangs.at(-1).iso)}, ${i.format(rangs.at(-1).v)}.` : "");
    const b = d3.select("#ens-autres").selectAll("button").data(INDICATEURS.filter((k) => CLES.includes(k.cle)), (k) => k.cle).join((e) => {
      const n = e.append("button").attr("type", "button").on("click", (_, k) => changer({ indicateur: k.cle }));
      n.append("span");
      n.append("b");
      return n;
    }).attr("aria-pressed", (k) => String(k.cle === etat.indicateur));
    b.select("span").text((k) => k.onglet);
    b.select("b").text((k) => { const x = val(lieu(), Math.max(k.debut, etat.annee), k); return x === null ? "–" : k.format(x); });
  }

  /* La trajectoire : le lieu choisi, sa référence, et la zone où se trouvent 8 pays sur 10. */
  const tToile = d3.select("#ens-courbe");
  const tSvg = tToile.append("svg").attr("role", "img");
  const tGrille = tSvg.append("g").attr("class", "grille");
  const tBande = tSvg.append("path").attr("class", "ens-bande");
  const tAnnees = tSvg.append("g").attr("class", "grille");
  const tRepere = tSvg.append("line").attr("class", "repere-annee");
  const tLignes = tSvg.append("g");
  const tCible = tSvg.append("rect").attr("fill", "transparent").style("cursor", "ew-resize");
  const tBulle = tToile.append("div").attr("class", "bulle");
  tSvg.on("pointerleave", () => tBulle.style("opacity", 0));

  function dessinerCourbe() {
    const { width, height } = tToile.node().getBoundingClientRect();
    if (!etat || !width || !height) return;
    const i = ind();
    const annees = d3.range(i.debut, FIN + 1);
    const petit = width < 480;
    const [gauche, droite, haut, bas] = [56, petit ? 84 : 136, 12, 22];
    const x = d3.scaleLinear([i.debut, FIN], [gauche, width - droite]);
    const isos = membres();
    const bande = annees.map((a) => {
      const vs = isos.map((iso) => val(iso, a)).filter((v) => v !== null).sort(d3.ascending);
      return { a, bas: d3.quantileSorted(vs, 0.1), haut: d3.quantileSorted(vs, 0.9) };
    }).filter((b) => b.bas !== undefined);
    const series = [...new Set([lieu(), reference(), etat.pays ? null : etat.region === "ue" ? "MONDE" : "UE27"])].filter(Boolean)
      .map((iso, k) => ({ iso, k, v: annees.map((a) => val(iso, a)) })).filter((s) => s.v.some((v) => v !== null));
    const tout = [...bande.flatMap((b) => [b.bas, b.haut]), ...series.flatMap((s) => s.v)].filter((v) => v !== null);
    const y = d3.scaleLinear([Math.min(0, d3.min(tout)), d3.max(tout)], [height - bas, haut]).nice();
    tSvg.attr("viewBox", `0 0 ${width} ${height}`).attr("aria-label", `${i.titre}, ${nom(lieu())}, de ${i.debut} à ${FIN}.`);
    const g = tGrille.selectAll("g").data(y.ticks(4), (d) => d).join((e) => { const n = e.append("g"); n.append("line"); n.append("text").attr("text-anchor", "end").attr("dy", ".35em"); return n; })
      .attr("transform", (d) => `translate(0,${y(d)})`);
    g.select("line").attr("x1", gauche).attr("x2", width - droite);
    g.select("text").attr("x", gauche - 6).text((d) => i.format(d).replace(/,0(?=\D)/, ""));
    tBande.attr("d", d3.area((b) => x(b.a), (b) => y(b.bas), (b) => y(b.haut))(bande));
    tAnnees.selectAll("text").data(annees.filter((a) => (a - i.debut) % (i.debut === DEBUT ? 6 : 3) === 0)).join("text")
      .attr("x", (a) => x(a)).attr("y", height - 5).attr("text-anchor", "middle").text((a) => a);
    tRepere.attr("x1", x(an())).attr("x2", x(an())).attr("y1", haut).attr("y2", height - bas);
    const places = series.map((s) => ({ ...s, y: y(s.v.findLast((v) => v !== null)) })).sort((a, b) => a.y - b.y);
    places.forEach((p, k) => { if (k) p.y = Math.max(p.y, places[k - 1].y + 17); });
    const trop = Math.max(0, (places.at(-1)?.y ?? 0) - (height - bas));
    const rangs = tLignes.selectAll("g").data(places, (s) => s.iso).join((e) => { const n = e.append("g"); n.append("path"); n.append("circle").attr("r", 5); n.append("text").attr("class", "nom-couche").attr("dy", ".35em"); return n; })
      .attr("class", (s) => `ens-ligne k${s.k}`);
    rangs.select("path").attr("d", (s) => d3.line().defined((v) => v !== null).x((_, k) => x(annees[k])).y((v) => y(v))(s.v));
    rangs.select("circle").attr("cx", x(an())).attr("cy", (s) => y(s.v[an() - i.debut] ?? 0)).attr("opacity", (s) => (s.v[an() - i.debut] === null ? 0 : 1));
    rangs.select("text").attr("x", width - droite + 8).attr("y", (s) => s.y - trop).text((s) => { const n = petit && s.iso === "UE27" ? "UE à 27" : nom(s.iso); const m = petit ? 11 : 18; return n.length > m ? `${n.slice(0, m - 1)}…` : n; });
    const annee = (e) => Math.max(i.debut, Math.min(FIN, Math.round(x.invert(d3.pointer(e, tSvg.node())[0]))));
    tCible.attr("x", gauche - 8).attr("width", Math.max(0, width - gauche - droite + 16)).attr("height", height)
      .on("pointermove", (e) => {
        const a = annee(e);
        tBulle.html("").append("strong").text(a);
        for (const s of places) tBulle.append("div").text(`${nom(s.iso)} : ${s.v[a - i.debut] === null ? "–" : i.format(s.v[a - i.debut])}`);
        const n = tBulle.node();
        tBulle.style("left", `${Math.max(0, Math.min(width - n.offsetWidth, x(a) + 12))}px`).style("top", "6px").style("opacity", 1);
        if (e.buttons) changer({ annee: a });
      }).on("click", (e) => changer({ annee: annee(e) }));
  }

  /* Trois classements cliquables. */
  function barres(id, titre, sous, lignes, largeur, format, vide) {
    const c = d3.select(id);
    c.select("h2").text(titre);
    c.select(".sous-titre").text(sous);
    c.selectAll("p.vide").data(lignes.length ? [] : [vide]).join("p").attr("class", "vide volet-note").text((x) => x);
    c.select("ol").selectAll("li").data(lignes, (l) => l.iso).join((e) => {
      const li = e.append("li");
      const n = li.append("button").attr("type", "button");
      n.append("span").attr("class", "rang-nom");
      n.append("span").attr("class", "rang-piste").append("i");
      n.append("b");
      return li;
    }).order();
    const b = c.select("ol").selectAll("li").select("button").classed("choisi", (l) => l.iso === etat.pays)
      .attr("disabled", (l) => (pays.get(l.iso)?.classe ? null : true)).on("click", (_, l) => choisir(l.iso));
    b.select(".rang-nom").text((l) => (l.rang ? `${l.rang}. ${nom(l.iso)}` : nom(l.iso)));
    b.select("i").style("width", (l) => `${Math.max(2, Math.min(100, largeur(l)))}%`).style("background", (l) => l.couleur);
    b.select("b").text((l) => format(l.v));
  }

  function ecrireClassements() {
    const i = ind();
    const tous = membres().map((iso) => ({ iso, v: val(iso) })).filter((p) => p.v !== null).sort((a, b) => b.v - a.v)
      .map((p, k) => ({ ...p, rang: k + 1, couleur: couleur(p.v) }));
    const haut = i.signe ? tous.filter((p) => p.v > 0) : tous;
    const bas = (i.signe ? tous.filter((p) => p.v < 0) : tous).slice(-5).reverse();
    const max = d3.max(tous, (p) => Math.abs(p.v)) || 1;
    const large = (liste) => { const m = d3.max(liste, (p) => Math.abs(p.v)) || 1; return (p) => 100 * Math.abs(p.v) / m; };
    const depart = an() === i.debut ? "Choisissez une année plus récente : c'est l'année de départ." : "Aucun pays.";
    barres("#ens-haut", i.haut, an(), haut.slice(0, 5), large(haut.slice(0, 5)), i.format, depart);
    barres("#ens-bas", i.bas, an(), bas, i.signe ? large(bas) : (p) => 100 * Math.abs(p.v) / max, i.format, depart);
    const k = tous.findIndex((p) => p.iso === etat.pays);
    if (k >= 0) {
      const d = Math.max(0, Math.min(tous.length - 5, k - 2));
      const voisins = tous.slice(d, d + 5);
      barres("#ens-tiers", "Ses voisins au classement", `Autour du rang ${k + 1} sur ${tous.length}`, voisins, large(voisins), i.format, "");
    } else {
      const change = membres().map((iso) => { const [x, y] = [val(iso, i.debut), val(iso)]; return { iso, v: x === null || y === null ? null : y - x }; })
        .filter((p) => p.v !== null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5).map((p) => ({ ...p, couleur: "var(--encre-2)" }));
      const f = (v) => `${v > 0 ? "+" : "−"}${i.format(Math.abs(v)).replace(/^[+−]/, "").replace("%", "pts")}`;
      if (i.debut === DEBUT) barres("#ens-tiers", "Ce qui a le plus changé", `De ${i.debut} à ${an()}`, an() > i.debut ? change : [], large(change), f, depart);
      else {
        const gros = membres().map((iso) => ({ iso, v: pays.get(iso).fossile?.[an() - DEBUT] ?? null })).filter((p) => p.v !== null).sort((a, b) => b.v - a.v).slice(0, 5);
        const lignes = gros.map((p) => ({ iso: p.iso, v: val(p.iso), couleur: val(p.iso) === null ? "none" : couleur(val(p.iso)) })).filter((p) => p.v !== null);
        barres("#ens-tiers", "Les plus gros consommateurs", `Leur fossile depuis ${i.debut}`, lignes, large(lignes), i.format, "");
      }
    }
  }

  /* Tous les pays sur une ligne : la place de chacun, d'un coup d'œil. */
  const eToile = d3.select("#ens-essaim");
  const eSvg = eToile.append("svg").attr("role", "img");
  const eGrille = eSvg.append("g").attr("class", "grille");
  const eReperes = eSvg.append("g");
  const ePoints = eSvg.append("g");
  const eNoms = eSvg.append("g");
  const eBulle = eToile.append("div").attr("class", "bulle");
  eSvg.on("pointerleave", () => eBulle.style("opacity", 0));

  function dessinerEssaim() {
    const { width, height } = eToile.node().getBoundingClientRect();
    if (!etat || !width || !height) return;
    const i = ind();
    const pts = membres().map((iso) => ({ iso, v: val(iso), pop: pays.get(iso).pop ?? 5 })).filter((p) => p.v !== null);
    const vs = pts.map((p) => p.v).sort(d3.ascending);
    // Une valeur très isolée écraserait tout : elle est alors posée au bord, et le texte le dit.
    const q97 = d3.quantileSorted(vs, 0.97) ?? 1;
    const serre = vs.at(-1) > 2.2 * Math.max(q97, 1);
    const [a, b] = [vs[0] ?? 0, serre ? q97 : vs.at(-1) ?? 1];
    const x = d3.scaleLinear([Math.min(a, i.signe ? -5 : 0), Math.max(b, i.signe ? 5 : 1)], [18, width - 18]).nice().clamp(true);
    const milieu = (height - 24) / 2 + 6;
    const r = (p) => (width < 480 ? 2.2 : 3) + Math.sqrt(p.pop) * (width < 480 ? 0.32 : 0.5);
    for (const p of pts) { p.x = x(p.v); p.y = milieu; }
    d3.forceSimulation(pts).force("x", d3.forceX((p) => x(p.v)).strength(0.9)).force("y", d3.forceY(milieu).strength(0.06))
      .force("c", d3.forceCollide((p) => r(p) + 0.8)).stop().tick(110);
    for (const p of pts) p.y = Math.max(r(p) + 2, Math.min(height - 26 - r(p), p.y));
    eSvg.attr("viewBox", `0 0 ${width} ${height}`).attr("aria-label", `${i.titre}, ${an()} : ${pts.length} pays placés selon leur valeur. Les classements donnent les extrêmes.`);
    const g = eGrille.selectAll("g").data(x.ticks(width < 480 ? 4 : 8), (d) => d).join((e) => { const n = e.append("g"); n.append("line"); n.append("text").attr("text-anchor", "middle"); return n; })
      .attr("transform", (d) => `translate(${x(d)},0)`);
    g.select("line").attr("y1", 14).attr("y2", height - 22);
    g.select("text").attr("y", height - 6).text((d) => i.format(d).replace(/,0(?=\D)/, ""));
    const ref = val(reference());
    eReperes.selectAll("g").data(ref === null ? [] : [ref]).join((e) => { const n = e.append("g"); n.append("line").attr("class", "repere-annee"); n.append("text").attr("class", "nom-point"); return n; })
      .call((s) => {
        s.select("line").attr("x1", x(ref)).attr("x2", x(ref)).attr("y1", 14).attr("y2", height - 22);
        s.select("text").attr("x", Math.max(40, Math.min(width - 40, x(ref)))).attr("y", 10).attr("text-anchor", "middle").text(etat.region === "ue" ? "UE à 27" : "Monde");
      });
    ePoints.selectAll("circle").data(pts, (p) => p.iso).join("circle")
      .attr("class", (p) => `ens-point${p.iso === etat.pays ? " choisi" : ""}`).style("fill", (p) => couleur(p.v))
      .attr("cx", (p) => p.x).attr("cy", (p) => p.y).attr("r", r)
      .on("pointerenter", (_, p) => {
        eBulle.html("").append("strong").text(nom(p.iso));
        eBulle.append("span").text(i.format(p.v));
        const n = eBulle.node();
        eBulle.style("left", `${Math.max(0, Math.min(width - n.offsetWidth, p.x - n.offsetWidth / 2))}px`)
          .style("top", `${p.y - r(p) - n.offsetHeight - 6 < 0 ? p.y + r(p) + 6 : p.y - r(p) - n.offsetHeight - 6}px`).style("opacity", 1);
      }).on("click", (_, p) => choisir(p.iso));
    const choisi = pts.find((p) => p.iso === etat.pays);
    ePoints.selectAll(".choisi").raise();
    eNoms.selectAll("text").data(choisi ? [choisi] : []).join("text").attr("class", "nom-pays").attr("text-anchor", (p) => (p.x > width - 90 ? "end" : p.x < 90 ? "start" : "middle"))
      .attr("x", (p) => p.x).attr("y", (p) => (p.y - r(p) - 6 < 24 ? p.y + r(p) + 16 : p.y - r(p) - 6)).text((p) => nom(p.iso));
    d3.select("#ens-essaim-titre").text(`${i.titre} : ${pts.length} pays`);
    d3.select("#ens-essaim-texte").text(`Un point par pays, selon sa population. Cliquez-en un pour le suivre.${serre ? ` Au-delà de ${i.format(x.domain()[1])}, les points sont posés au bord.` : ""}`);
  }

  /* Les fournisseurs du lieu choisi, ou ses clients s'il vend plus qu'il n'achète. */
  function ecrireFournisseurs() {
    const estUE = (iso) => Boolean(pays.get(iso)?.ue);
    const f = choisirFlux(flux, { ...etat, flux: produit }, estUE, Infinity);
    const somme = (l) => d3.sum(l, (x) => x.v);
    const [achats, ventes] = etat.pays ? [f.filter((x) => x.vers === etat.pays), f.filter((x) => x.de === etat.pays)] : [f, []];
    const vend = somme(ventes) > somme(achats);
    const lignes = [...d3.rollup(vend ? ventes : achats, somme, (x) => (vend ? x.vers : x.de))].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([iso, v]) => ({ iso, v, couleur: iso === "CHN" || (vend && etat.pays === "CHN") ? "var(--importe)" : "var(--autres)" }));
    const annee = Math.max(flux.annees[0], etat.annee);
    const quoi = PRODUITS.find((p) => p.cle === produit).nom.toLocaleLowerCase("fr");
    barres("#ens-flux", vend ? `Qui achète ses ${quoi} ?` : etat.pays || etat.region === "ue" ? `Qui lui vend ses ${quoi} ?` : `Qui vend les ${quoi} ?`,
      `${nom(lieu())}, ${annee}, en milliards de dollars`, lignes, (l) => 100 * l.v / (lignes[0]?.v || 1), (v) => `${nombre(v, v < 1 ? 2 : 1)}`,
      "Aucun achat de plus de 20 millions de dollars.");
    d3.selectAll("[data-produit-flux]").attr("aria-pressed", function () { return String(this.dataset.produitFlux === produit); });
    d3.select("#ens-flux-carte").attr("href", `index.html#${new URLSearchParams({ indicateur: "intensite", flux: produit, region: etat.region, annee, ...(etat.pays && { pays: etat.pays }) })}`);
  }
  d3.selectAll("[data-produit-flux]").on("click", function () { produit = this.dataset.produitFlux; ecrireFournisseurs(); });

  new ResizeObserver(() => { tBulle.style("opacity", 0); dessinerCourbe(); }).observe(tToile.node());
  new ResizeObserver(() => { eBulle.style("opacity", 0); dessinerEssaim(); }).observe(eToile.node());
  return {
    afficher(nouvel) {
      etat = nouvel;
      ecrireTete();
      dessinerCourbe();
      ecrireClassements();
      dessinerEssaim();
      ecrireFournisseurs();
    },
  };
}
