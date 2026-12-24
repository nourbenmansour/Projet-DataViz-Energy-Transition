// Le mode « Échanges et routes » de l'accueil : ce que la carte doit dessiner, le volet et la légende.
import {
  bilans, DETROITS, fermeture, fluxDe, indiceDe, lireJeu, passages, serieDe, tracer,
} from "../commun/echanges.js";
import { direPeriode, ecrirePeriode } from "../commun/temps.js";

const pct = (v) => `${v > 0 && v < 0.01 ? "moins de 1" : Math.round(100 * v)}\u00a0%`;
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
const signe = (v, unite) => `${v < 0 ? "−" : "+"}${unite(Math.abs(v))}`;

// Tout ce qui découle du choix du lecteur. `nom` donne le nom d'un pays, `estUE` son appartenance.
export function preparer(donnees, { produit, region, pas, date, pays, ferme }, { nom, estUE }) {
  const jeu = lireJeu(donnees, produit, region, pas, estUE);
  const i = indiceDe(jeu.periodes, date);
  const { cle } = jeu.periodes[i];
  const { unite } = jeu;
  const routes = produit.europe ? null : donnees.routes;
  const tous = fluxDe(jeu, i);
  const bilan = bilans(tous);
  const choisis = pays ? tous.filter((f) => f.de === pays || f.vers === pays) : tous;
  const traces = tracer(routes, choisis, ferme, produit.cle);
  const serie = serieDe(jeu, pays);
  const pointe = d3.maxIndex(serie.v, Math.abs);
  const solde = (iso) => { const b = bilan.get(iso); return b ? b.ventes - b.achats : null; };

  // Sur la carte, les chiffres n'ont pas d'unité : la même pour tous les pays, donnée dans la légende.
  const enTWh = pas === "annee" || pas === "mois";
  const chiffre = (v) => (enTWh ? v / 1000 : v).toLocaleString("fr-FR", { minimumFractionDigits: enTWh ? 1 : 0, maximumFractionDigits: enTWh ? 1 : 0 });

  // Le fond de carte reste gris : la couleur est réservée aux routes.
  const indicateur = {
    titre: `Échanges ${produit.de}`, seuils: [-0.2, 0.2], couleurs: ["var(--b1)", "var(--b2)", "var(--b3)"],
    bulle(iso) {
      const b = bilan.get(iso);
      return `${[b.achats && `Achète ${unite(b.achats)}`, b.ventes && `Vend ${unite(b.ventes)}`].filter(Boolean).join("\n")}\n${majuscule(direPeriode(cle, pas))}`;
    },
    etiquette: (iso) => (produit.europe && solde(iso) !== null ? signe(solde(iso), chiffre) : null),
  };
  const valeur = (iso) => { const b = bilan.get(iso); return b ? (b.achats - b.ventes) / (b.achats + b.ventes) : null; };

  const vue = {
    traces, ferme, routes, accent: produit.accent, passages: passages(traces),
    cleRepere: [produit.cle, region, pas, pays].join("|"),
    pointe: () => tracer(routes, fluxDe(jeu, pointe, pays), null, produit.cle),
    dire({ flux, couloir, detroit }) {
      if (flux) return [`${nom(flux.de)} → ${nom(flux.vers)}`, unite(flux.v)];
      if (detroit) {
        if (detroit.ferme) return [majuscule(detroit.complet), "Fermé dans cette simulation.\nCliquer pour le rouvrir."];
        return [majuscule(detroit.complet), `${unite(detroit.v)}, soit ${pct(detroit.part)} des flux affichés.\nCliquer pour simuler sa fermeture.`];
      }
      const reste = couloir.flux.length - 4;
      return [`Route maritime : ${unite(couloir.v)}`,
        [...couloir.flux].sort((a, b) => b.v - a.v).slice(0, 4).map((f) => `${nom(f.de)} → ${nom(f.vers)} : ${unite(f.v)}`)
          .concat(reste > 0 ? `et ${reste} autre${reste > 1 ? "s" : ""}` : []).join("\n")];
    },
  };
  return { produit, region, pas, cle, i, jeu, unite, pays, bilan, solde, serie, vue, indicateur, valeur, ferme, nom, estUE, montre: d3.sum(tous, (f) => f.v) };
}

// Lignes « nom, valeur » cliquables, communes aux vendeurs, aux acheteurs et aux partenaires.
function classement(volet, titre, lignes, e, choisir, ecrire = (l) => e.unite(l.v)) {
  if (!lignes.length) return;
  volet.append("h3").text(titre);
  const b = volet.append("ol").attr("class", "classement flux-liste").selectAll("li").data(lignes).join("li")
    .append("button").attr("type", "button").on("click", (_, l) => choisir(l.iso));
  b.append("i").classed("accent", (l) => l.iso === e.produit.accent);
  b.append("span").text((l) => e.nom(l.iso));
  b.append("b").text(ecrire);
}
const cumul = (flux, cle) => [...d3.rollup(flux, (l) => d3.sum(l, (f) => f.v), (f) => f[cle])].map(([iso, v]) => ({ iso, v })).sort((a, b) => b.v - a.v);

function ecrireDetroits(volet, e, fermer) {
  if (!e.vue.passages.length && !e.ferme) return;
  const f = fermeture(e.vue.traces, e.ferme);
  if (f) {
    const d = DETROITS.find((x) => x.cle === e.ferme);
    const bloc = volet.append("div").attr("class", "simulation");
    bloc.append("h3").text(`Si ${d.complet} ferme`);
    if (!f.bloque && !f.detourne) bloc.append("p").text("Aucun flux affiché n'y passe : rien ne change ici.");
    if (f.bloque) bloc.append("p").html("").call((p) => { p.append("b").text(e.unite(f.bloque)); p.append("span").text(" sans autre route maritime."); });
    if (f.detourne) bloc.append("p").call((p) => {
      p.append("b").text(e.unite(f.detourne));
      p.append("span").text(` doivent faire un détour de ${Math.round(f.km / 100) * 100 >= 1000 ? (Math.round(f.km / 100) * 100).toLocaleString("fr-FR") : Math.round(f.km)}\u00a0km en moyenne.`);
    });
    if (!e.pays && f.acheteurs.length) {
      const l = bloc.append("ul").attr("class", "touches").selectAll("li").data(f.acheteurs.slice(0, 4)).join("li");
      l.append("span").text((a) => e.nom(a.iso));
      l.append("b").text((a) => `${pct(a.part)} de ses achats`);
    }
    if (e.ferme === "suez") bloc.append("p").attr("class", "volet-note").text("Depuis fin 2023, beaucoup de navires font déjà ce détour par l'Afrique pour éviter la mer Rouge.");
    if (e.ferme === "ormuz" && e.produit.cle === "petrole") bloc.append("p").attr("class", "volet-note").text("En réalité, l'Arabie saoudite et les Émirats peuvent en sortir une partie par oléoduc.");
  }
  volet.append("h3").text("Passages obligés : cliquer pour en fermer un");
  const portes = DETROITS.map((d) => ({ ...d, v: 0, part: 0, ...e.vue.passages.find((p) => p.cle === d.cle) })).filter((d) => d.v || d.cle === e.ferme).sort((a, b) => b.v - a.v);
  const b = volet.append("ul").attr("class", "classement portes").selectAll("li").data(portes).join("li")
    .append("button").attr("type", "button").attr("aria-pressed", (d) => String(d.cle === e.ferme)).on("click", (_, d) => fermer(d.cle));
  b.append("i");
  b.append("span").text((d) => `${d.nom}${d.cle === e.ferme ? " (fermé)" : ""}`);
  b.append("b").text((d) => `${e.unite(d.v)}, ${pct(d.part)}`);
  volet.append("p").attr("class", "volet-note").text("Routes calculées : le plus court chemin en mer entre les grands ports. Ce ne sont pas des navires suivis.");
}

export function ecrireVolet(volet, e, { choisir, fermer }) {
  const { produit, region, pas, cle, i, jeu, unite, pays } = e;
  const quand = ecrirePeriode(cle, pas);
  const lignes = e.vue.traces;

  if (pays) {
    const tete = volet.append("div").attr("class", "volet-tete");
    tete.append("h2").text(e.nom(pays));
    tete.append("button").attr("type", "button").attr("class", "fermer").attr("aria-label", "Fermer la fiche").text("×").on("click", () => choisir(pays));
    const b = e.bilan.get(pays);
    if (!b) {
      volet.append("p").attr("class", "volet-reponse").text(`Aucun échange ${produit.de} connu ${direPeriode(cle, pas)}${region === "ue" && !produit.europe ? " avec l'Union" : ""}.`);
      return;
    }
    const vend = b.ventes > b.achats;
    volet.append("p").attr("class", "volet-lieu").text(`${produit.nom}, ${quand}`);
    volet.append("p").attr("class", "volet-valeur").text(unite(jeu.signe ? Math.abs(b.ventes - b.achats) : Math.max(b.ventes, b.achats)));
    volet.append("p").attr("class", "volet-titre").text(jeu.signe ? vend ? "vendus, une fois ses achats déduits" : "achetés, une fois ses ventes déduites" : vend ? "vendus à l'étranger" : "achetés à l'étranger");
    const porte = !vend && e.vue.passages[0];
    if (porte && porte.part >= 0.1) volet.append("p").attr("class", "volet-reponse").text(`${pct(porte.part)} de ces achats passent par ${porte.complet}.`);
    classement(volet, "Achète à", cumul(lignes.filter((f) => f.vers === pays), "de").slice(0, 5), e, choisir);
    classement(volet, "Vend à", cumul(lignes.filter((f) => f.de === pays), "vers").slice(0, 5), e, choisir);
    ecrireDetroits(volet, e, fermer);
    return;
  }

  const total = jeu.total?.[i] ?? e.montre;
  volet.append("p").attr("class", "volet-lieu").text(`${produit.nom}, ${quand}`);
  volet.append("p").attr("class", "volet-valeur").text(unite(total));
  const chinois = jeu.flux.every((f) => f.de === "CHN");
  volet.append("p").attr("class", "volet-titre").text(chinois ? `vendus par la Chine${region === "ue" ? " à l'Union européenne" : ""}`
    : produit.europe ? "échangés entre pays voisins d'Europe" : region === "ue" ? "achetés par l'Union européenne à l'extérieur" : "échangés entre pays du monde");
  const [porte] = e.vue.passages;
  volet.append("p").attr("class", "volet-reponse").text(produit.europe ? produit.monde
    : porte && porte.part >= 0.1 ? `Le passage le plus chargé est ${porte.complet} : ${pct(porte.part)} des flux affichés y passent.` : "Ces flux dépendent peu des grands détroits.");
  if (e.ferme) ecrireDetroits(volet, e, fermer);
  if (jeu.signe) {
    const soldes = [...e.bilan.keys()].map((iso) => ({ iso, v: e.solde(iso) })).sort((a, b) => b.v - a.v);
    classement(volet, "Vendent plus qu'ils n'achètent", soldes.filter((l) => l.v > 0).slice(0, 5), e, choisir);
    classement(volet, "Achètent plus qu'ils ne vendent", soldes.filter((l) => l.v < 0).reverse().slice(0, 5).map((l) => ({ iso: l.iso, v: -l.v })), e, choisir);
  } else {
    if (!chinois) classement(volet, "Principaux vendeurs", cumul(lignes, "de").slice(0, 5), e, choisir);
    classement(volet, "Principaux acheteurs", cumul(lignes, "vers").slice(0, 5), e, choisir);
  }
  if (!e.ferme) ecrireDetroits(volet, e, fermer);
  const notes = [region === "ue" ? produit.ue : null, pas === "mois" ? produit.mois : null,
    jeu.total && e.montre < 0.97 * total ? `La carte montre les flux les plus importants : ${unite(e.montre)}.` : null,
    jeu.imprecis?.[i] >= 1 ? `${unite(jeu.imprecis[i])} arrivent d'un pays non précisé et ne sont pas sur la carte.` : null].filter(Boolean);
  notes.forEach((t) => volet.append("p").attr("class", "volet-note").text(t));
  if (produit.accent === "CHN") volet.append("a").attr("class", "volet-lien").attr("href", "these.html#effet").text("Voir l'effet de cette chaîne");
}

export function ecrireLegende(legende, e) {
  const { produit, vue } = e;
  legende.append("p").text(produit.europe ? "Lignes électriques" : "Routes et gazoducs");
  const cles = legende.append("ul").attr("class", "legende-routes");
  if (produit.accent) cles.append("li").attr("class", "accent").html("<i></i>").append("span").text(`Vendu par ${produit.accent === "CHN" ? "la Chine" : "la Russie"}`);
  if (!e.jeu.flux.every((f) => f.de === "CHN")) cles.append("li").html("<i></i>").append("span").text(produit.accent ? "Par un autre pays" : "Courant échangé");
  if (vue.routes) cles.append("li").attr("class", "porte").html("<i></i>").append("span").text("Passage obligé");
  legende.append("p").attr("class", "legende-note").text(`Plus le trait est épais, plus il en passe.${produit.europe ? ` Chiffres : ventes moins achats, en ${e.pas === "annee" || e.pas === "mois" ? "TWh" : "GWh"}.` : ""}`);
  const fond = legende.append("div").attr("class", "legende-bilan").selectAll("span").data([["var(--b1)", "vend"], ["var(--b2)", "équilibre"], ["var(--b3)", "achète"]]).join("span");
  fond.append("i").style("background", ([c]) => c);
  fond.append("span").text(([, t]) => t);
  legende.append("p").attr("class", "legende-note").text(`Source : ${(e.pas === "mois" && produit.source.mois) || produit.source[e.region]}`);
}

// Le même contenu en phrases, pour l'assistant.
export function resumer(e) {
  const { produit, region, pas, cle, unite, i, jeu, bilan, pays } = e;
  const vendeurs = cumul(e.vue.traces, "de").slice(0, 3).map((l) => `${e.nom(l.iso)} (${unite(l.v)})`).join(", ");
  const [porte] = e.vue.passages;
  const b = pays && bilan.get(pays);
  return { source: (pas === "mois" && produit.source.mois) || produit.source[region], paragraphes: [
    `La carte montre les échanges ${produit.de} ${direPeriode(cle, pas)}${region === "ue" && !produit.europe ? ", vers l'Union européenne" : ""} : ${unite(jeu.total?.[i] ?? e.montre)} au total.`,
    pays ? (b ? `${e.nom(pays)} achète ${unite(b.achats)} et vend ${unite(b.ventes)}.` : `${e.nom(pays)} n'a pas d'échange connu à cette date.`) : `Premiers vendeurs : ${vendeurs}.`,
    porte && `Le passage le plus chargé est ${porte.complet}, avec ${pct(porte.part)} des flux affichés. Cliquez dessus pour voir ce que changerait sa fermeture.`,
    !produit.europe && "Les routes sont calculées : c'est le plus court chemin en mer entre les grands ports.",
  ].filter(Boolean) };
}
