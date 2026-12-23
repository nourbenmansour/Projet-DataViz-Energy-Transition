import { creerFiche } from "./js/fiche.js?v=4";

// Toujours redemander les fichiers au serveur : une copie ancienne en cache
// mélangerait des données et du code de versions différentes.
const FRAIS = { cache: "no-cache" };

await d3.json("data/fiches.json", FRAIS).then(creerFiche);

// Un lien comme pays.html#FRA ouvre directement la fiche de ce pays.
function depuisAdresse() {
  const iso = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  const liste = document.getElementById("fiche-pays");
  if (iso && [...liste.options].some((o) => o.value === iso)) {
    liste.value = iso;
    liste.dispatchEvent(new Event("change"));
  }
}
addEventListener("hashchange", depuisAdresse);
depuisAdresse();
