// L'état de la vue est gardé dans l'adresse : un lien copié rouvre exactement le même écran.
export function lireAdresse() {
  return Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
}
export function ecrireAdresse(etat) {
  const utiles = Object.entries(etat).filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== "aucun");
  history.replaceState(null, "", `#${new URLSearchParams(utiles)}`);
}
