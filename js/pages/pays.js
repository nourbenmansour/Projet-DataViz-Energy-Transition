import { pagePrete } from "../commun/apparition.js";
import { contexte } from "../assistant/assistant.js";
import { creerFiche } from "../graphiques/fiche.js";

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
// L'assistant répond sur le pays affiché, quel que soit le bouton qui l'a choisi.
const suivre = () => { contexte.pays = document.getElementById("fiche-pays").value; };
document.getElementById("fiche").addEventListener("click", suivre);
document.getElementById("fiche-pays").addEventListener("change", suivre);
addEventListener("hashchange", depuisAdresse);
depuisAdresse();
suivre();
pagePrete();
