// Assistant de démonstration : des règles simples, et des chiffres calculés dans data/.
// repondre(question, contexte) renvoie { paragraphes, source }, comme le fera le vrai modèle.
import { DETROITS, fermeture, fluxDe, lireJeu, passages, produitDe, tracer } from "../commun/echanges.js";
import { FIN, INDICATEURS } from "../commun/indicateurs.js";
import { projeter, seuil, tendance } from "../graphiques/simulateur.js";

const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v) => `${nombre(v)}\u00a0%`;
const signe = (v) => `${v > 0 ? "+" : "−"}${nombre(Math.abs(v))}\u00a0%`;
const somme = (liste, f = (x) => x) => liste.reduce((s, x) => s + f(x), 0);
const normaliser = (s) => s.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, " ");
const enListe = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l.at(-1)}`);

const OWID = "Our World in Data, d'après l'Energy Institute et Ember";
const CO2 = "Our World in Data, d'après le Global Carbon Project";
const LONGUE = "Our World in Data, d'après Smil (2017) et l'Energy Institute (2026)";
const EMBER = "Ember, données annuelles sur l'électricité";
const AIE = "Agence internationale de l'énergie (2025), parts lues sur un graphique";
const ATLAS = "Atlas of Economic Complexity (Harvard Growth Lab)";

const memoire = new Map();
function charger(nom) {
  if (!memoire.has(nom)) {
    memoire.set(nom, fetch(`data/${nom}.json`).then((r) => {
      if (!r.ok) throw new Error(`${nom} : ${r.status}`);
      return r.json();
    }).catch((erreur) => { memoire.delete(nom); throw erreur; }));
  }
  return memoire.get(nom);
}

// Les fiches, complétées par l'intensité carbone d'Ember.
async function chargerFiches() {
  const [{ fiches }, { pays }] = await Promise.all([charger("fiches"), charger("electricite")]);
  for (const [iso, p] of Object.entries(pays)) if (fiches[iso]) fiches[iso].intensite = p.intensite;
  return fiches;
}

const lieu = (region) => (region === "ue" ? "Dans l'Union européenne" : "Dans le monde");
const indicateur = (cle) => INDICATEURS.find((i) => i.cle === cle);

// Une explication par graphique : comment le lire, puis ce qu'il montre ici.
const GRAPHIQUES = {
  async cascade({ region, annee }) {
    const { regions } = await charger("cascade");
    const an = Math.max(2015, annee);
    const lire = "Chaque barre montre ce qu'une énergie a gagné ou perdu depuis 2015. Elle part de l'endroit où la précédente s'arrête, et la dernière donne le total.";
    if (an === 2015) return { paragraphes: [lire, "2015 est l'année de départ : avancez dans le temps pour voir les écarts."], source: OWID };
    const ecart = (cles) => somme(cles, (c) => regions[region][an][c] - regions[region][2015][c]);
    const fossile = ecart(["charbon", "petrole", "gaz"]);
    const propre = ecart(["nucleaire", "hydraulique", "eolien", "solaire", "autres"]);
    const twh = (v) => `${nombre(Math.abs(v))}\u00a0TWh`;
    const mot = (v) => (v >= 0 ? "gagne" : "perd");
    const constat = `${lieu(region)}, de 2015 à ${an}, le fossile ${mot(fossile)} ${twh(fossile)} et le bas-carbone ${mot(propre)} ${twh(propre)}.`;
    const suite = fossile > 0 && propre > 0
      ? `Le bas-carbone couvre donc ${pct(100 * propre / (fossile + propre))} de l'énergie supplémentaire : il s'ajoute au fossile.`
      : fossile < 0 && fossile + propre < 0
        ? "La baisse du fossile vient surtout d'une consommation totale en recul, pas seulement du remplacement."
        : "Le nucléaire est compté en chaleur, ce qui grossit ses variations.";
    return { paragraphes: [lire, constat, suite], source: OWID };
  },
  async nuage({ region, annee }) {
    const d = await charger("nuage");
    const i = Math.max(d.debut, annee) - d.debut;
    const pays = d[region].filter((p) => !p.reference);
    const n = (f) => pays.filter((p) => f(p.fossile[i])).length;
    return { paragraphes: [
      "Chaque bulle est un pays, et sa taille suit l'énergie qu'il consomme. Vers le bas, le fossile recule. Vers la droite, le bas-carbone progresse.",
      `En ${d.debut + i}, sur ${pays.length} pays : fossile en baisse pour ${n((v) => v < -d.stable)}, en hausse pour ${n((v) => v > d.stable)}, stable pour ${n((v) => Math.abs(v) <= d.stable)}.`,
    ], source: OWID };
  },
  async pic({ region }) {
    const d = await charger("pic");
    const pays = d[region].slice(1);
    const passes = pays.filter((p) => p.pic < d.fin - 1);
    const recents = pays.filter((p) => p.pic >= d.fin - 1);
    return { paragraphes: [
      "Chaque courbe montre la consommation fossile d'un pays, en % de son propre record. Le point marque ce record. S'il est loin derrière, le pic est passé.",
      `Parmi les ${pays.length} pays affichés, ${passes.length} ont passé leur pic : ${enListe(passes.map((p) => `${p.nom} (${p.pic})`))}.`,
      recents.length ? `Encore à leur record en ${d.fin - 1} ou ${d.fin} : ${enListe(recents.map((p) => p.nom))}.` : "Aucun n'est encore à son record.",
    ], source: OWID };
  },
  async bulles() {
    const { pays, annees } = await charger("bulles");
    const riches = Object.values(pays).filter((p) => p.pib[0] && p.pib.at(-1) > p.pib[0] && p.co2[0] !== null && p.co2.at(-1) !== null);
    const moins = riches.filter((p) => p.co2.at(-1) < p.co2[0]).length;
    return { paragraphes: [
      "Plus une bulle est à droite, plus le pays est riche. Plus elle est haute, plus chaque habitant émet de CO₂. Sa taille suit la population.",
      `Depuis ${annees[0]}, ${riches.length} pays se sont enrichis. Parmi eux, ${moins} émettent aujourd'hui moins de CO₂ par habitant : s'enrichir n'oblige plus à polluer davantage.`,
    ], source: `${CO2} ; Banque mondiale` };
  },
  async importations({ region }) {
    const d = await charger("importations");
    const pays = d[region].filter((p) => !p.reference).map((p) => ({ ...p, e: p.conso - p.sol })).sort((a, b) => b.e - a.e);
    const [plus, moins] = [pays[0], pays.at(-1)];
    const t = (v) => `${nombre(v, 1)}\u00a0t`;
    return { paragraphes: [
      "« Sur place » compte le CO₂ émis dans le pays. « Avec échanges » compte celui des produits que ses habitants achètent, même s'ils sont fabriqués ailleurs.",
      `Le plus fort écart à la hausse : ${plus.nom}, de ${t(plus.sol)} à ${t(plus.conso)} par habitant.`
        + (moins.e < -0.05 ? ` À la baisse : ${moins.nom}, de ${t(moins.sol)} à ${t(moins.conso)}.` : ""),
      "C'est une estimation, fragile pour les petits pays très commerçants.",
    ], source: CO2 };
  },
  async dependance({ region, annee }) {
    const d = await charger("dependance");
    const i = Math.max(d.debut, annee) - d.debut;
    const pays = d[region].filter((p) => !p.reference).sort((a, b) => b.importe[i] - a.importe[i]);
    return { paragraphes: [
      "Chaque barre représente toute l'énergie d'un pays, coupée en trois : fossile importé, fossile produit sur place et bas-carbone.",
      `En ${d.debut + i}, les plus dépendants sont ${enListe(pays.slice(0, 3).map((p) => `${p.nom} (${pct(p.importe[i])} importés)`))}.`,
      "L'uranium n'est pas compté comme une importation d'énergie.",
    ], source: OWID };
  },
  async techno({ region, annee }) {
    const { produits } = await charger("technologies");
    const an = Math.max(2022, annee);
    const part = (cle) => {
      const p = produits[cle];
      const flux = region === "ue" ? p.ue.flux[an] : p.monde[an];
      return pct(100 * somme(flux.filter((f) => f.de === "CHN"), (f) => f.v) / somme(flux, (f) => f.v));
    };
    return { paragraphes: [
      "Chaque flux va d'un pays qui vend vers un pays qui achète. Son épaisseur suit la valeur échangée, en dollars.",
      region === "ue"
        ? `En ${an}, la Chine fournit ${part("solaire")} des panneaux et ${part("batteries")} des batteries que l'Union achète hors de ses frontières.`
        : `En ${an}, la Chine vend ${part("solaire")} des panneaux et ${part("batteries")} des batteries lithium-ion exportés dans le monde.`,
      "Ce sont des valeurs : une baisse peut venir des prix, pas seulement des quantités.",
    ], source: ATLAS };
  },
  async accumulation() {
    const { annees, series } = await charger("accumulation");
    const v = (cle, an) => series[cle][annees.indexOf(an)];
    const total = (an) => somme(Object.keys(series), (c) => v(c, an));
    const fois = (cle, an) => nombre(v(cle, FIN) / v(cle, an), 1);
    return { paragraphes: [
      "Chaque couche est une énergie, et la hauteur totale est toute l'énergie consommée dans le monde.",
      `En volume, tout s'empile : depuis 1900, la biomasse traditionnelle est multipliée par ${fois("bois", 1900)} et le charbon par ${fois("charbon", 1900)}.`,
      `En parts, on croit voir des remplacements : la biomasse passe de ${pct(100 * v("bois", 1800) / total(1800))} à ${pct(100 * v("bois", FIN) / total(FIN))}. C'est le reste qui a grandi.`,
      "La biomasse traditionnelle est une estimation. Elle a un peu baissé depuis 2000.",
    ], source: LONGUE };
  },
  async electricite({ region, annee, pays: iso }) {
    const { debut, pays } = await charger("electricite");
    const p = pays[iso] ?? pays[region === "ue" ? "UE27" : "MONDE"];
    const ici = pays[iso] ? `${p.nom} :` : `${lieu(region)},`;
    const lire = "Chaque couche est une source d'électricité, en TWh ou en part du total.";
    const [i, i0] = [Math.min(annee, debut + p.mix.charbon.findLastIndex((v) => v !== null)) - debut, 2015 - debut];
    const f = (k) => somme(["charbon", "petrole", "gaz"], (c) => p.mix[c][k]);
    const t = (k) => somme(Object.values(p.mix), (s) => s[k]);
    if (p.mix.charbon[i] == null) return { paragraphes: [lire, `Ember n'a pas de donnée pour ${annee}.`], source: EMBER };
    const lignes = [lire, `${ici} en ${debut + i}, ${pct(100 * (1 - f(i) / t(i)))} de l'électricité est bas-carbone.`];
    if (i > i0 && p.mix.charbon[i0] != null) {
      const [df, dt] = [f(i) - f(i0), t(i) - t(i0)];
      const ecart = (v) => `${v >= 0 ? "+" : "−"}${nombre(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}\u00a0TWh`;
      lignes.push(`Depuis 2015 : ${ecart(df)} pour le fossile, ${ecart(dt - df)} pour le bas-carbone.`
        + (df < 0 && dt - df > 0 ? " Ici, le bas-carbone prend la place du fossile." : df > 0 && dt - df > 0 ? " Les deux montent : le bas-carbone s'ajoute." : ""));
    }
    return { paragraphes: lignes, source: EMBER };
  },
  async intensite({ region, annee, pays: iso }) {
    const { debut, pays } = await charger("electricite");
    const p = pays[iso] ?? pays[region === "ue" ? "UE27" : "MONDE"];
    const v = p.intensite[annee - debut];
    const g = (x) => `${nombre(x)}\u00a0g`;
    return { paragraphes: [
      "La courbe donne le CO₂ émis pour produire 1 kWh. Elle compte aussi la fabrication des centrales et l'extraction des combustibles.",
      v == null ? `Ember n'a pas de donnée pour ${annee}.`
        : `${pays[iso] ? `${p.nom} :` : `${lieu(region)},`} ${g(v)} en ${annee}${p.intensite[0] != null && annee > debut ? `, contre ${g(p.intensite[0])} en ${debut}` : ""}.`,
    ], source: EMBER };
  },
  async mineraux() {
    const { mineraux } = await charger("mineraux");
    const chine = mineraux.filter((m) => m.iso === "CHN");
    const part = (nom) => `${nom.toLocaleLowerCase("fr")} (${pct(mineraux.find((m) => m.nom === nom).part)})`;
    return { paragraphes: [
      "Chaque barre montre la part du premier pays raffineur d'un minéral.",
      `La Chine est première pour ${chine.length} minéraux sur ${mineraux.length}. Parmi ceux des batteries : ${enListe(["Graphite", "Manganèse", "Cobalt", "Lithium"].map(part))}.`,
      "Extraire et raffiner sont deux étapes : le minerai vient souvent d'un autre pays.",
    ], source: AIE };
  },
};

const FRESSOZ = async (c) => {
  const { paragraphes } = await GRAPHIQUES.accumulation(c);
  return { paragraphes: [
    "Pour l'historien Jean-Baptiste Fressoz (« Sans transition », Seuil, 2024), il n'y a jamais eu de transition énergétique : les énergies s'additionnent et ont besoin les unes des autres.",
    ...paragraphes.slice(1, 3),
    "Limite : le passé ne dit pas tout de l'avenir. Dans l'électricité européenne, le fossile recule depuis 2015 pendant que le bas-carbone progresse.",
  ], source: `${LONGUE} ; comptes rendus du livre, voir la page À propos` };
};

async function expliquerCarte({ indicateur: cle, region, annee, pays, resume }) {
  if (resume) return resume; // échanges, ou date plus fine que l'année : la page a déjà les phrases
  const ind = indicateur(cle) ?? INDICATEURS[0];
  const fiches = await chargerFiches();
  const v = ind.valeur(fiches[region === "ue" ? "UE27" : "MONDE"], annee);
  const paragraphes = [`La carte montre « ${ind.titre} ». ${ind.note}`];
  if (v !== null) paragraphes.push(`${lieu(region)}, en ${annee} : ${ind.format(v)}.`);
  const local = pays && fiches[pays] ? ind.valeur(fiches[pays], annee) : null;
  if (local !== null) paragraphes.push(`${fiches[pays].nom} : ${ind.format(local)}.`);
  return { paragraphes, source: ind.cle === "intensite" ? EMBER : ["co2", "echanges"].includes(ind.cle) ? CO2 : OWID };
}

function resumer(f) {
  const lignes = [];
  const fossile = indicateur("fossile").valeur(f, FIN);
  if (fossile !== null) {
    lignes.push(`Consommation de fossile depuis 2015 : ${signe(fossile)}. Bas-carbone dans toute l'énergie : ${pct(indicateur("energie").valeur(f, FIN))}.`);
  } else lignes.push("Nous n'avons pas le détail de toute son énergie.");
  if (f.elec?.at(-1) != null) lignes.push(`Électricité bas-carbone : ${pct(f.elec.at(-1))} en ${FIN}${f.elec[0] !== null ? `, contre ${pct(f.elec[0])} en 2000` : ""}.`);
  if (f.intensite?.at(-1) != null) lignes.push(`CO₂ émis par kWh d'électricité : ${nombre(f.intensite.at(-1))}\u00a0g.`);
  if (f.sol?.at(-1) != null) {
    lignes.push(`CO₂ par habitant : ${nombre(f.sol.at(-1), 1)}\u00a0t émises sur place`
      + (f.conso?.at(-1) != null ? `, ${nombre(f.conso.at(-1), 1)}\u00a0t avec les échanges.` : "."));
  }
  return lignes;
}

function comparer(a, b) {
  const lignes = [`${a.nom} et ${b.nom}, en ${FIN} :`];
  for (const cle of ["fossile", "elec", "intensite", "energie", "co2"]) {
    const ind = indicateur(cle);
    const [va, vb] = [ind.valeur(a, FIN), ind.valeur(b, FIN)];
    if (va !== null && vb !== null) lignes.push(`${ind.titre} : ${ind.format(va)} contre ${ind.format(vb)}.`);
  }
  if (lignes.length === 1) lignes.push("Nous n'avons pas d'indicateur commun pour ces deux pays.");
  return lignes;
}

// Pays cités dans la question, dans l'ordre où ils apparaissent.
function trouverPays(q, fiches) {
  const noms = Object.entries(fiches).filter(([iso]) => iso !== "MONDE" && iso !== "UE27").map(([iso, f]) => [normaliser(f.nom), iso]);
  noms.push(["usa", "USA"], ["etats unis", "USA"], ["angleterre", "GBR"], ["vietnam", "VNM"], ["union europeenne", "UE27"], ["europe", "UE27"]);
  const trouves = [];
  let reste = ` ${q.replace(/[^a-z0-9]+/g, " ")} `;
  for (const [nom, iso] of noms.sort((x, y) => y[0].length - x[0].length)) {
    const cherche = ` ${nom.replace(/[^a-z0-9]+/g, " ")} `;
    const place = reste.indexOf(cherche);
    if (place < 0) continue;
    // Le nom trouvé est effacé : « Guinée équatoriale » ne compte pas aussi pour « Guinée ».
    reste = reste.slice(0, place + 1) + "#".repeat(cherche.length - 2) + reste.slice(place + cherche.length - 1);
    if (!trouves.some((t) => t.iso === iso)) trouves.push({ iso, place });
  }
  return trouves.sort((x, y) => x.place - y.place).map((t) => t.iso);
}

// La page Thèse : l'avenir, la chaîne d'approvisionnement et notre position.
const variation = (s, n) => s.at(-1) - s.at(-1 - n);
async function avenir() {
  const d = await charger("these");
  const lire = (b) => {
    const t = tendance(d, b);
    const futur = projeter(d, b, t);
    const pic = futur.reduce((m, a) => (a.fossile > m.fossile ? a : m)).annee;
    return { t, pic, ecart: 100 * (futur.at(-1).fossile / b.fossile.at(-1) - 1) };
  };
  const [energie, elec] = [lire(d.bilans.energie.MONDE), lire(d.bilans.electricite.MONDE)];
  return { paragraphes: [
    `Si le rythme de 2015-${d.fin} continue, la consommation mondiale de fossile fera ${signe(energie.ecart)} entre ${d.fin} et 2050.`,
    `Dans l'électricité seule, le fossile passerait son pic vers ${elec.pic}, puis baisserait : ${signe(elec.ecart)} en 2050.`,
    `Pour que tout le fossile baisse dès maintenant, le bas-carbone devrait croître d'environ ${pct(seuil(d.bilans.energie.MONDE, energie.t.demande))} par an, contre ${nombre(energie.t.propre, 1)}\u00a0% aujourd'hui.`,
    "Ce n'est pas une prévision, mais deux taux prolongés. Vous pouvez les changer dans la page Thèse, onglet « La suite ».",
  ], source: `${OWID} ; Ember ; calculs du groupe` };
}
async function chaineAppro() {
  const { solaire, chaine } = await charger("these");
  const [avant, apres] = [solaire.find((s) => s.annee === 2010), solaire.at(-1)];
  const part = (nom) => pct(chaine.find((c) => c.nom === nom).part);
  return { paragraphes: [
    `La chaîne passe par la Chine : elle raffine ${part("Graphite")} du graphite et ${part("Lithium")} du lithium, et vend ${part("Panneaux solaires")} des panneaux exportés.`,
    `Effet positif : depuis 2010, les panneaux sont ${nombre(avant.prix / apres.prix)} fois moins chers, et le solaire produit ${nombre(apres.twh / avant.twh)} fois plus.`,
    "Effet négatif : si les livraisons s'arrêtent, les panneaux posés continuent de produire, mais la croissance s'arrête et le fossile baisse plus tard.",
  ], source: `${ATLAS} ; ${AIE} ; Our World in Data ; Ember` };
}
async function these() {
  const { bilans, fin } = await charger("these");
  const [e, n] = [bilans.electricite.MONDE, bilans.energie.MONDE];
  const [dp, df] = [variation(e.propre, 1), variation(e.fossile, 1)];
  const [np, nf] = [variation(n.propre, fin - 2015), variation(n.fossile, fin - 2015)];
  return { paragraphes: [
    "Notre position : Fressoz a raison sur le passé, mais l'addition des énergies n'est pas une loi.",
    `Sur toute l'énergie, elle continue : depuis 2015, le bas-carbone n'a couvert que ${pct(100 * np / (np + nf))} de la demande en plus.`,
    `Dans l'électricité, elle commence à s'arrêter : en ${fin}, le bas-carbone ajoute ${nombre(dp)}\u00a0TWh pour une demande de ${nombre(dp + df)}\u00a0TWh en plus.`,
    "Il faudra plusieurs années de baisse du fossile pour en être sûr.",
  ], source: `${OWID} ; Ember` };
}

// Ce que changerait la fermeture d'un passage, calculé comme sur la carte.
async function detroits({ question }) {
  const [echanges, routes, fiches] = await Promise.all([charger("echanges"), charger("routes"), chargerFiches()]);
  const nom = (iso) => fiches[iso]?.nom ?? echanges.noms[iso] ?? iso;
  const jeu = lireJeu({ echanges, routes }, produitDe("petrole"), "monde", "annee", (iso) => Boolean(fiches[iso]?.ue));
  const i = jeu.periodes.length - 1;
  const an = jeu.periodes[i].cle.slice(0, 4);
  const flux = fluxDe(jeu, i);
  const source = `${ATLAS} ; routes maritimes calculées avec searoute`;
  const limite = "Les routes sont le plus court chemin en mer entre grands ports, pas des navires suivis.";
  const choix = DETROITS.find((d) => question.includes(d.cle));
  if (!choix) {
    const liste = passages(tracer(routes, flux, null, "petrole")).slice(0, 3).map((d) => `${d.nom} (${pct(100 * d.part)})`).join(", ");
    return { paragraphes: [`Sur la carte, le mode « Échanges et routes » montre qui vend de l'énergie à qui, et par où elle passe.`,
      `Passages les plus chargés pour le pétrole en ${an}, en part des flux affichés : ${liste}.`, limite], source };
  }
  const f = fermeture(tracer(routes, flux, choix.cle, "petrole"), choix.cle);
  return { paragraphes: [
    `Si ${choix.complet} fermait, sur la base du pétrole échangé en ${an} :`,
    f.bloque ? `${jeu.unite(f.bloque)} n'auraient pas d'autre route maritime.` : null,
    f.detourne ? `${jeu.unite(f.detourne)} feraient un détour de ${nombre(Math.round(f.km / 100) * 100)}\u00a0km en moyenne.` : null,
    f.acheteurs.length ? `Les plus touchés : ${f.acheteurs.slice(0, 3).map((a) => `${nom(a.iso)} (${pct(100 * a.part)} de ses achats)`).join(", ")}.` : null,
    limite,
  ].filter(Boolean), source };
}

const SUJETS = [
  [/ormuz|suez|malacca|panama|bosphore|detroit|\broutes?\b|navire|bateau|echanges? (d |de )?(energie|petrole|gaz|electricite)/, detroits],
  [/2050|avenir|futur|prevision|scenario|va (t il )?(se passer|arriver)|demain/, avenir],
  [/chaine|approvisionnement|livraison|fournisseur|supply/, chaineAppro],
  [/votre (these|avis|reponse|position|conclusion)|point de vue|conclu/, these],
  [/fressoz|\blivre|sans transition|deja (eu|exist)|jamais eu|histoire|histori|1800|siecle|\bbois\b|biomasse|empil|accumul/, FRESSOZ],
  [/minera|minerai|lithium|cobalt|nickel|graphite|cuivre|terres rares|raffin|metaux/, (c) => GRAPHIQUES.mineraux(c)],
  [/kwh|intensite/, (c) => GRAPHIQUES.intensite(c)],
  [/nucleaire|chaleur/, async () => ({ paragraphes: [
    "Dans ces données, le nucléaire est compté en chaleur produite, soit environ trois fois son électricité. L'éolien, le solaire et l'hydraulique sont comptés en électricité.",
    "Une centrale nucléaire qui ferme fait donc beaucoup baisser le bas-carbone dans l'énergie totale, bien plus que dans l'électricité."], source: OWID })],
  [/panneau|batterie|dependance technolog/, (c) => GRAPHIQUES.techno(c)],
  [/\bpics?\b|\brecord/, (c) => GRAPHIQUES.pic(c)],
  [/echange|co2 importe|sur place/, (c) => GRAPHIQUES.importations(c)],
  [/riche|\bpib\b/, (c) => GRAPHIQUES.bulles(c)],
  [/import|dependan|etranger/, (c) => GRAPHIQUES.dependance(c)],
  [/(definition|veut dire|c est quoi|signifie).*bas carbone|bas carbone.*(definition|veut dire|signifie)/, async () => ({ paragraphes: [
    "Une énergie bas-carbone émet très peu de CO₂ quand on l'utilise : éolien, solaire, hydraulique, biomasse et nucléaire. Le fossile, lui, regroupe le charbon, le pétrole et le gaz."] })],
  [/electri|\bmix\b/, (c) => GRAPHIQUES.electricite(c)],
  [/source|donnees|d ou vien/, async () => ({ paragraphes: [
    "L'énergie et le CO₂ viennent d'Our World in Data, le détail de l'électricité d'Ember, le PIB de la Banque mondiale.",
    "Le commerce des panneaux et des batteries vient de l'Atlas of Economic Complexity, le raffinage des minéraux de l'Agence internationale de l'énergie.",
    "La dernière année affichée est 2024."] })],
  [/rempla|ajout|transition/, async (c) => {
    const [monde, ue] = await Promise.all(["monde", "ue"].map((region) => GRAPHIQUES.cascade({ ...c, region, annee: FIN })));
    return { paragraphes: ["Dans le monde, pas encore. Dans l'Union européenne, le fossile recule, surtout parce que la consommation baisse. Dans l'électricité, le remplacement a commencé.", ...monde.paragraphes.slice(1), ...ue.paragraphes.slice(1)], source: OWID };
  }],
];

export async function repondre(question, contexte) {
  if (contexte.graphique) return GRAPHIQUES[contexte.graphique](contexte);
  const q = normaliser(question);
  const fiches = await chargerFiches();
  const cites = trouverPays(q, fiches);
  if (/ce pays/.test(q) && contexte.pays && !cites.includes(contexte.pays)) cites.unshift(contexte.pays);
  if (cites.length >= 2) return { paragraphes: comparer(fiches[cites[0]], fiches[cites[1]]), source: `${OWID} ; ${CO2}` };
  const sujet = SUJETS.find(([motif]) => motif.test(q.replace(/[-?!.,«»"]/g, " ").replace(/\s+/g, " ")));
  if (cites.length === 1 && !(sujet && cites[0] === "UE27")) {
    const f = fiches[cites[0]];
    return { paragraphes: [`${f.nom} :`, ...resumer(f)], source: `${OWID} ; ${CO2}` };
  }
  if (sujet) return sujet[1]({ ...contexte, question: q, region: cites[0] === "UE27" ? "ue" : contexte.region });
  if (/carte|expli|affich|montre/.test(q) && contexte.page === "carte") return expliquerCarte(contexte);
  return { paragraphes: [
    "Je ne sais pas répondre à cette question dans cette version de démonstration.",
    "Essayez un nom de pays, deux pays à comparer, ou un de ces sujets : remplacement, notre thèse, 2050, chaîne d'approvisionnement, histoire de l'énergie, électricité, pic, nucléaire, importations, minéraux, panneaux solaires, richesse et CO₂."] };
}
