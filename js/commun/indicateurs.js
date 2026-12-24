// Les indicateurs de la carte d'accueil. Chacun donne une valeur par pays et par
// année, les seuils de ses cinq classes, et la façon de l'écrire.
// `fin` décrit la même mesure à un pas plus court, quand une source la publie : le fichier,
// la série d'un pays, et ce qui change dans l'affichage. Seule la carte d'accueil s'en sert.

const nombre = (v, d = 0) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v) => `${nombre(v)}\u00a0%`;
const signe = (v) => `${Math.round(v) > 0 ? "+" : Math.round(v) < 0 ? "−" : ""}${nombre(Math.abs(Math.round(v)))}\u00a0%`;
const tonnes = (v) => `${nombre(v, v < 0.1 ? 2 : 1)}\u00a0t`;
const grammes = (v) => `${nombre(v)}\u00a0g`;

export const DEBUT = 2000;
export const FIN = 2024;
export const REPERE = 2015; // même point de départ que les autres graphiques

const DIVERGENTE = ["var(--d1)", "var(--d2)", "var(--d3)", "var(--d4)", "var(--d5)"];
const INVERSE = [...DIVERGENTE].reverse();
const FOSSILE = ["var(--f1)", "var(--f2)", "var(--f3)", "var(--f4)", "var(--f5)"];
const ECHANGES = ["var(--e1)", "var(--e2)", "var(--e3)", "var(--e4)", "var(--e5)"];

// Une valeur absente à l'une des deux dates rend le calcul impossible.
const a = (serie, annee) => serie?.[annee - DEBUT] ?? null;

export const INDICATEURS = [
  {
    cle: "fossile", onglet: "Fossile depuis 2015", debut: REPERE,
    titre: "Consommation de fossile depuis 2015",
    note: "Charbon, pétrole et gaz. Une baisse peut venir du remplacement, mais aussi d'une guerre, d'une crise ou d'une consommation en recul.",
    seuils: [-20, -2, 2, 20], couleurs: INVERSE, format: signe, signe: true,
    bas: "Plus fortes baisses", haut: "Plus fortes hausses",
    classes: [
      { nom: "en baisse", test: (v) => v < -2, couleur: "var(--bas-carbone)" },
      { nom: "stables", test: (v) => v >= -2 && v <= 2, couleur: "var(--d3)" },
      { nom: "en hausse", test: (v) => v > 2, couleur: "var(--fossile)" },
    ],
    valeur(f, annee) {
      const [avant, apres] = [a(f.fossile, REPERE), a(f.fossile, annee)];
      return avant && apres !== null ? 100 * (apres / avant - 1) : null;
    },
  },
  {
    cle: "elec", onglet: "Électricité bas-carbone", debut: DEBUT,
    titre: "Part bas-carbone de l'électricité",
    note: "Électricité produite par les renouvelables et le nucléaire.",
    seuils: [20, 40, 60, 80], couleurs: DIVERGENTE, format: pct,
    bas: "Parts les plus faibles", haut: "Parts les plus fortes",
    valeur: (f, annee) => a(f.elec, annee),
    fin: { fichier: "electricite-mois", pas: ["mois"], serie: (p) => p.elec, note: "Électricité produite par les renouvelables et le nucléaire, mois par mois, dans les pays suivis par Ember." },
  },
  {
    cle: "intensite", onglet: "CO₂ de l'électricité", debut: DEBUT,
    titre: "CO₂ émis par kWh d'électricité",
    note: "Grammes de CO₂ par kWh produit, fabrication des centrales comprise. Un pays peut avoir une électricité propre et brûler beaucoup de pétrole ailleurs.",
    seuils: [100, 250, 400, 600], couleurs: FOSSILE, format: grammes,
    bas: "Électricité la plus propre", haut: "Électricité la plus polluante",
    valeur: (f, annee) => a(f.intensite, annee),
    fin: { fichier: "electricite-mois", pas: ["mois"], serie: (p) => p.intensite, note: "Grammes de CO₂ par kWh produit, mois par mois, dans les pays suivis par Ember." },
  },
  {
    cle: "energie", onglet: "Énergie bas-carbone", debut: DEBUT,
    titre: "Part bas-carbone de toute l'énergie",
    note: "Avec les carburants, le chauffage et l'industrie, la part est bien plus faible que dans l'électricité seule.",
    seuils: [20, 40, 60, 80], couleurs: DIVERGENTE, format: pct,
    bas: "Parts les plus faibles", haut: "Parts les plus fortes",
    valeur(f, annee) {
      const [fossile, propre] = [a(f.fossile, annee), a(f.propre, annee)];
      return fossile !== null && propre !== null && fossile + propre > 0 ? 100 * propre / (fossile + propre) : null;
    },
  },
  {
    cle: "co2", onglet: "CO₂ par habitant", debut: DEBUT,
    titre: "CO₂ émis par habitant",
    note: "Émissions sur le sol du pays, en tonnes par an et par habitant.",
    seuils: [1, 3, 6, 10], couleurs: FOSSILE, format: tonnes,
    bas: "Émissions les plus faibles", haut: "Émissions les plus fortes",
    valeur: (f, annee) => a(f.sol, annee),
    // Les seuils annuels ramenés à une journée : les couleurs gardent à peu près le même sens.
    fin: { fichier: "co2-jour", pas: ["mois", "semaine", "jour"], serie: (p) => p.map((v) => (v === null ? null : v / 10)),
      titre: "CO₂ émis par habitant et par jour", seuils: [3, 8, 16, 27], format: (v) => `${nombre(v, 1)}\u00a0kg`,
      note: "Estimation de Carbon Monitor pour 34 pays : industrie, électricité, transports et logements. En kilogrammes par jour, en moyenne sur la période." },
  },
  {
    cle: "echanges", onglet: "CO₂ importé", debut: DEBUT,
    titre: "CO₂ ajouté par les échanges",
    note: "Écart entre le CO₂ des produits consommés et le CO₂ émis sur place. Positif : le pays importe du CO₂.",
    seuils: [-25, -5, 5, 25], couleurs: ECHANGES, format: signe, signe: true,
    bas: "Plus gros exportateurs", haut: "Plus gros importateurs",
    valeur(f, annee) {
      const [sol, conso] = [a(f.sol, annee), a(f.conso, annee)];
      return sol && conso !== null ? 100 * (conso / sol - 1) : null;
    },
  },
];
