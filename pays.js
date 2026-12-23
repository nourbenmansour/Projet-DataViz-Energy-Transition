import { creerFiche } from "./js/fiche.js";

await d3.json("data/fiches.json").then(creerFiche);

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
