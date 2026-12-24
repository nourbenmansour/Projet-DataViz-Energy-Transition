// Flux de panneaux et de batteries de la vue d'ensemble : les plus gros, pour un pays ou une échelle.
// La carte, elle, passe par js/commun/echanges.js et js/graphiques/routes.js.

export const PRODUITS = [
  { cle: "aucun", nom: "Sans flux" },
  { cle: "solaire", nom: "Panneaux solaires" },
  { cle: "batteries", nom: "Batteries" },
];
const MAX = 45;

export const anneeFlux = (d, annee) => Math.max(d.annees[0], Math.min(d.annees.at(-1), annee));

// Les flux à montrer : tous ceux d'un pays, ou les plus gros de l'échelle choisie.
export function choisirFlux(d, { flux, annee, pays, region }, estUE, max = MAX) {
  if (!flux || flux === "aucun") return [];
  const tous = d.produits[flux].flux[anneeFlux(d, annee)];
  const garde = pays ? (f) => f.de === pays || f.vers === pays
    : region === "ue" ? (f) => estUE(f.vers) && !estUE(f.de) : () => true;
  return tous.filter(garde).slice(0, max);
}
