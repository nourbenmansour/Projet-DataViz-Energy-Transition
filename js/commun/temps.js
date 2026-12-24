// Les quatre pas de temps du site. Une période est désignée par son premier jour ("2024-03-01"),
// quel que soit le pas : on peut donc passer de l'année au jour sans perdre la date choisie.
export const PAS = [
  { cle: "annee", nom: "Année" }, { cle: "mois", nom: "Mois" }, { cle: "semaine", nom: "Semaine" }, { cle: "jour", nom: "Jour" },
];
const JOUR = 864e5;
const enDate = (cle) => new Date(`${cle}T00:00:00Z`);
const enCle = (ms) => new Date(ms).toISOString().slice(0, 10);

function debutDe(ms, pas) {
  if (pas === "jour") return ms;
  if (pas === "semaine") return ms - ((new Date(ms).getUTCDay() + 6) % 7) * JOUR; // les semaines commencent le lundi
  return Date.parse(`${enCle(ms).slice(0, pas === "mois" ? 7 : 4)}${pas === "mois" ? "" : "-01"}-01T00:00:00Z`);
}
function finDe(cle, pas) {
  const d = enDate(cle);
  if (pas === "annee") return Date.UTC(d.getUTCFullYear() + 1, 0, 1);
  if (pas === "mois") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return +d + (pas === "semaine" ? 7 : 1) * JOUR;
}

// Regroupe des jours ou des mois : chaque groupe garde ses indices [de, a[ dans la série d'origine.
// Un groupe incomplet (l'année en cours, une semaine coupée) est écarté : il paraîtrait trop bas.
function grouper(debuts, fin, pas) {
  const groupes = [];
  debuts.forEach((ms, i) => {
    const cle = enCle(debutDe(ms, pas));
    if (groupes.at(-1)?.cle === cle) groupes.at(-1).a = i + 1;
    else groupes.push({ cle, de: i, a: i + 1 });
  });
  return groupes.filter((g) => debuts[g.de] === +enDate(g.cle) && finDe(g.cle, pas) <= (debuts[g.a] ?? fin));
}
export function grouperJours(debut, jours, pas) {
  const zero = +enDate(debut);
  return grouper(Array.from({ length: jours }, (_, i) => zero + i * JOUR), zero + jours * JOUR, pas);
}
export function grouperMois(mois, pas) {
  return grouper(mois.map((m) => +enDate(`${m}-01`)), finDe(`${mois.at(-1)}-01`, "mois"), pas);
}
export const annees = (debut, fin) => Array.from({ length: fin - debut + 1 }, (_, i) => ({ cle: `${debut + i}-01-01`, de: i, a: i + 1 }));

// La période qui contient la date, ou la plus proche.
export function indiceDe(periodes, date) {
  const i = periodes.findLastIndex((p) => p.cle <= date);
  return Math.max(0, i);
}

const francais = (options) => { const f = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...options }); return (cle) => f.format(enDate(cle)).replace(/^1 /, "1er "); };
const JOUR_COURT = francais({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
const JOUR_LONG = francais({ day: "numeric", month: "long", year: "numeric" });
const JOUR_MOYEN = francais({ day: "numeric", month: "short", year: "numeric" });
const MOIS_LONG = francais({ month: "long", year: "numeric" });

// « 2024 », « mars 2024 », « sem. du 4 mars 2024 », « lun. 4 mars 2024 »
export function ecrirePeriode(cle, pas) {
  if (pas === "annee") return cle.slice(0, 4);
  if (pas === "mois") return MOIS_LONG(cle);
  return pas === "semaine" ? `sem. du ${JOUR_MOYEN(cle)}` : JOUR_COURT(cle);
}
// Dans une phrase : « en 2024 », « en mars 2024 », « la semaine du 4 mars 2024 », « le 4 mars 2024 »
export function direPeriode(cle, pas) {
  if (pas === "annee" || pas === "mois") return `en ${ecrirePeriode(cle, pas)}`;
  return `${pas === "semaine" ? "la semaine du" : "le"} ${JOUR_LONG(cle)}`;
}
