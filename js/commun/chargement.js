// Écran de chargement, posé dès <head> pour cacher la page tant que ses données n'y sont pas.
// Première visite : l'animation se joue une fois en entier. Ensuite, on passe d'une page à
// l'autre sans attendre : l'animation n'apparaît que si le chargement traîne.
(function () {
  const PREMIERE_VISITE = 1100;
  const debut = performance.now();
  let premiere = true;
  try {
    premiere = !sessionStorage.getItem("deja-venu");
    sessionStorage.setItem("deja-venu", "1");
  } catch { /* stockage bloqué : chaque page compte comme une première visite */ }

  const ecran = document.createElement("div");
  ecran.className = `chargement${premiere ? " premiere" : ""}`;
  // Deux courbes partent du même point : le titre du projet, dessiné. Un volet les découvre en
  // glissant : ce mouvement continue même quand le navigateur est occupé à lire les données.
  ecran.innerHTML = `<div class="chargement-motif">
    <div class="chargement-volet"><svg viewBox="0 0 200 80" aria-hidden="true"><path class="trajet fossile" d="M6 62C60 60 82 40 120 32S170 18 192 8"/><path class="trajet propre" d="M6 62C62 64 96 66 128 58S172 46 192 36"/></svg></div>
    <p class="chargement-titre">Même planète, deux trajectoires</p>
    <p class="chargement-texte" role="status">Chargement des données…</p></div>`;
  document.documentElement.append(ecran);

  const texte = ecran.querySelector(".chargement-texte");
  let fini = false;
  const lent = setTimeout(() => { texte.textContent = "La connexion est lente, encore un instant…"; }, 6000);

  // Sans cela, un fichier manquant laisserait l'écran de chargement pour toujours.
  function echouer(e) {
    if (fini || (e.target !== window && !["SCRIPT", "LINK"].includes(e.target?.tagName))) return;
    clearTimeout(lent);
    ecran.classList.add("echec");
    texte.textContent = "Les données n'ont pas pu être chargées. ";
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Réessayer";
    b.addEventListener("click", () => location.reload());
    texte.append(b);
  }
  addEventListener("error", echouer, true);
  addEventListener("unhandledrejection", echouer);

  // Appelé par js/commun/apparition.js quand la page est dessinée.
  window.finirChargement = () => new Promise((suite) => {
    setTimeout(() => {
      fini = true;
      clearTimeout(lent);
      ecran.classList.add("parti");
      setTimeout(() => ecran.remove(), 300);
      suite();
    }, premiere ? Math.max(0, PREMIERE_VISITE - (performance.now() - debut)) : 0);
  });
})();
