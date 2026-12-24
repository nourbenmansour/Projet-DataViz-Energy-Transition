// Les échanges d'énergie entre pays : quel fichier lire pour quel produit, quelle échelle et quel
// pas de temps, puis ce qui en découle (qui vend, qui achète, ce qui passe par chaque détroit).
// Rien n'est dessiné ici ; js/graphiques/routes.js s'occupe de la carte.
import { annees, grouperJours, grouperMois, indiceDe } from "./temps.js";

const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const precis = (v) => nombre(v, v === 0 || v >= 100 ? 0 : v >= 1 ? 1 : 2);
const UNITES = {
  "Md$": (v) => `${precis(v)}\u00a0Md$`,
  TWh: (v) => `${precis(v)}\u00a0TWh`,
  Mt: (v) => `${precis(v)}\u00a0Mt`,
  GW: (v) => `${precis(v)}\u00a0GW`,
  GWh: (v) => (v >= 1000 ? `${nombre(v / 1000, 1)}\u00a0TWh` : `${nombre(v)}\u00a0GWh`),
};

const ANNEE = ["annee"];
const MOIS = ["annee", "mois"];
const FINS = ["annee", "mois", "semaine", "jour"];
const EUROSTAT = "Eurostat, livraisons à l'Union";
const ATLAS = "Atlas of Economic Complexity";
export const PRODUITS = [
  { cle: "petrole", nom: "Pétrole", de: "de pétrole brut", accent: "RUS", pas: { monde: ANNEE, ue: MOIS }, source: { monde: ATLAS, ue: EUROSTAT },
    ue: "Livraisons de pétrole brut, d'où qu'elles viennent hors de l'Union." },
  { cle: "gaz", nom: "Gaz", de: "de gaz", accent: "RUS", pas: { monde: ANNEE, ue: MOIS }, source: { monde: ATLAS, ue: EUROSTAT },
    ue: "Le gaz est compté au nom du dernier pays traversé : le gaz russe venu par l'Ukraine apparaît sous « Ukraine »." },
  { cle: "charbon", nom: "Charbon", de: "de charbon", accent: "RUS", pas: { monde: ANNEE, ue: ANNEE }, source: { monde: ATLAS, ue: ATLAS } },
  { cle: "solaire", nom: "Panneaux solaires", de: "de panneaux et de cellules", accent: "CHN", pas: { monde: MOIS, ue: MOIS }, source: { monde: ATLAS, ue: ATLAS, mois: "Ember" },
    mois: "Par mois, seules les ventes de la Chine sont connues, en puissance (GW)." },
  { cle: "batteries", nom: "Batteries", de: "de batteries", accent: "CHN", pas: { monde: MOIS, ue: MOIS }, source: { monde: ATLAS, ue: ATLAS, mois: "UN Comtrade" },
    mois: "Par mois, seules les ventes de la Chine sont connues." },
  { cle: "electricite", nom: "Électricité", de: "d'électricité", accent: null, europe: true, pas: { monde: FINS, ue: FINS }, source: { monde: "Energy-Charts", ue: "Energy-Charts" },
    monde: "Ce qui passe vraiment sur les lignes entre voisins, solde de la période. Nos données par jour ne couvrent que l'Europe." },
];
export const DETROITS = [
  { cle: "ormuz", nom: "Ormuz", complet: "le détroit d'Ormuz", lieu: [56.4, 26.4] },
  { cle: "malacca", nom: "Malacca", complet: "le détroit de Malacca", lieu: [101, 2.8] },
  { cle: "suez", nom: "Suez", complet: "le canal de Suez", lieu: [32.6, 29.8] },
  { cle: "panama", nom: "Panama", complet: "le canal de Panama", lieu: [-79.7, 9.1] },
  { cle: "bosphore", nom: "Bosphore", complet: "le Bosphore", lieu: [29.1, 41.1] },
];
export const produitDe = (cle) => PRODUITS.find((p) => p.cle === cle);
// Nos données d'électricité ne couvrent que l'Europe : la carte s'y place, sans changer le choix du lecteur.
export const regionDe = (produit, region) => (produit.europe ? "ue" : region);

export function fichiersDe({ cle }, pas) {
  if (cle === "electricite") return ["electricite-jour"];
  return pas === "annee" && ["solaire", "batteries"].includes(cle) ? ["flux", "routes"] : ["echanges", "routes"];
}

const somme = (v, de, a) => { let s = 0; for (let i = de; i < a; i += 1) s += v[i] ?? 0; return s; };

// Un jeu : des périodes, et pour chaque couple de pays une valeur par période.
const jeux = new Map();
export function lireJeu(donnees, produit, region, pas, estUE) {
  const id = [produit.cle, region, pas].join("|");
  if (!jeux.has(id)) jeux.set(id, construire(donnees, produit, region, pas, estUE));
  return jeux.get(id);
}
function construire(d, produit, region, pas, estUE) {
  const { cle } = produit;
  const entrant = (f) => region !== "ue" || (estUE(f.vers) && !estUE(f.de));
  if (cle === "electricite") {
    const { debut, jours, paires } = d["electricite-jour"];
    const periodes = grouperJours(debut, jours, pas);
    // Une valeur négative veut dire que le courant va de b vers a.
    return { periodes, unite: UNITES.GWh, signe: true,
      flux: paires.map(([de, vers, v]) => ({ de, vers, voie: "t", v: periodes.map((p) => somme(v, p.de, p.a) / 10) })) };
  }
  if (pas === "annee" && (cle === "solaire" || cle === "batteries")) {
    const { annees: a, produits } = d.flux;
    const parPaire = new Map();
    a.forEach((an, i) => produits[cle].flux[an].forEach((f) => {
      const k = `${f.de}-${f.vers}`;
      if (!parPaire.has(k)) parPaire.set(k, { de: f.de, vers: f.vers, voie: "b", v: a.map(() => 0) });
      parPaire.get(k).v[i] = f.v;
    }));
    return { periodes: annees(a[0], a.at(-1)), unite: UNITES["Md$"], flux: [...parPaire.values()].filter(entrant) };
  }
  const { jeux: tous } = d.echanges;
  const jeu = tous[`${cle}|${region}|mois`] ?? tous[`${cle}|monde|${pas}`];
  const mois = jeu.periodes[0].length === 7;
  const periodes = mois ? grouperMois(jeu.periodes, pas) : annees(Number(jeu.periodes[0]), Number(jeu.periodes.at(-1)));
  const reduire = (v) => (mois ? periodes.map((p) => somme(v, p.de, p.a)) : v);
  return {
    periodes, unite: UNITES[jeu.unite],
    total: region === "monde" && jeu.total ? reduire(jeu.total) : null,
    imprecis: jeu.imprecis ? reduire(jeu.imprecis) : null,
    flux: jeu.flux.map(([de, vers, voie, v]) => ({ de, vers, voie, v: reduire(v) })).filter(entrant),
  };
}

// Les flux d'une période, orientés du vendeur vers l'acheteur.
export function fluxDe(jeu, i, pays = null) {
  return jeu.flux.filter((f) => f.v[i] && (!pays || f.de === pays || f.vers === pays))
    .map((f) => (f.v[i] < 0 ? { de: f.vers, vers: f.de, voie: f.voie, v: -f.v[i] } : { de: f.de, vers: f.vers, voie: f.voie, v: f.v[i] }))
    .sort((a, b) => b.v - a.v);
}
export function bilans(flux) {
  const b = new Map();
  const de = (iso) => { if (!b.has(iso)) b.set(iso, { achats: 0, ventes: 0 }); return b.get(iso); };
  for (const f of flux) { de(f.de).ventes += f.v; de(f.vers).achats += f.v; }
  return b;
}
// La courbe de la frise : tout ce qui circule, ou ce qui concerne le pays choisi.
const series = new WeakMap(); // elle ne dépend pas de la date : on la garde pendant la lecture
export function serieDe(jeu, pays) {
  if (!series.has(jeu)) series.set(jeu, new Map());
  const connues = series.get(jeu);
  if (!connues.has(pays)) connues.set(pays, calculerSerie(jeu, pays));
  return connues.get(pays);
}
function calculerSerie(jeu, pays) {
  if (!pays) return { nom: "Total échangé", v: jeu.total ?? jeu.periodes.map((_, i) => d3.sum(jeu.flux, (f) => Math.abs(f.v[i]))) };
  const cumul = (cle) => jeu.periodes.map((_, i) => d3.sum(jeu.flux, (f) => (f[cle] === pays ? f.v[i] : 0)));
  const [achats, ventes] = [cumul("vers"), cumul("de")];
  if (jeu.signe) return { nom: "Ventes moins achats", v: ventes.map((v, i) => v - achats[i]) };
  return d3.sum(ventes) > d3.sum(achats) ? { nom: "Ventes", v: ventes } : { nom: "Achats", v: achats };
}

// ---- Routes maritimes ----

// Le gaz liquéfié a parfois ses propres ports : la route « RUS-ESP:gaz » passe alors avant « RUS-ESP ».
const trajet = (routes, f, produit) => (f.voie === "b" ? routes?.routes[`${f.de}-${f.vers}:${produit}`] ?? routes?.routes[`${f.de}-${f.vers}`] ?? null : null);

// Chaque flux avec son chemin. Un détroit fermé allonge la route, ou la coupe s'il n'y a pas d'autre mer.
export function tracer(routes, flux, ferme, produit) {
  return flux.map((f) => {
    const r = trajet(routes, f, produit);
    if (!r) return { ...f, noeuds: null, passe: [] };
    const base = { ...f, passe: r.p, km: r.km, iso: r.fin ? f.vers : null };
    if (!ferme || !r.p.includes(ferme)) return { ...base, noeuds: r.c };
    const d = r.d?.[ferme];
    return d ? { ...base, noeuds: d.c, detour: d.km - r.km } : { ...base, noeuds: null, bloque: true };
  });
}
export function passages(traces) {
  const total = d3.sum(traces, (f) => f.v);
  return DETROITS.map((d) => ({ ...d, v: d3.sum(traces, (f) => (f.passe.includes(d.cle) ? f.v : 0)) }))
    .map((d) => ({ ...d, part: total ? d.v / total : 0 })).filter((d) => d.v > 0).sort((a, b) => b.v - a.v);
}
// Ce que change une fermeture : ce qui est coupé, ce qui est rallongé, et pour qui.
export function fermeture(traces, ferme) {
  if (!ferme) return null;
  const touches = traces.filter((f) => f.passe.includes(ferme));
  const bloques = touches.filter((f) => f.bloque);
  const detournes = touches.filter((f) => f.detour !== undefined);
  const [bloque, detourne] = [d3.sum(bloques, (f) => f.v), d3.sum(detournes, (f) => f.v)];
  const achats = d3.rollup(traces, (l) => d3.sum(l, (f) => f.v), (f) => f.vers);
  const acheteurs = [...d3.rollup(touches, (l) => d3.sum(l, (f) => f.v), (f) => f.vers)]
    .map(([iso, v]) => ({ iso, v, part: v / achats.get(iso) })).sort((a, b) => b.v - a.v);
  return { bloque, detourne, km: detourne ? d3.sum(detournes, (f) => f.v * f.detour) / detourne : 0, acheteurs };
}
export { indiceDe };
