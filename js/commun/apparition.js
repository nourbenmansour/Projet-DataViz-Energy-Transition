// Entrée des graphiques : chacun se dessine une seule fois, quand il arrive à l'écran.
// Les modules des graphiques n'en savent rien : ici, on anime leurs marques une fois posées.
// Chaque entrée suit ce que la marque veut dire : une barre part de zéro, une courbe suit le temps.
const SORTIE = "cubic-bezier(0.23, 1, 0.32, 1)";
const TRACE = "cubic-bezier(0.45, 0, 0.2, 1)";
const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");

const jouer = (n, images, duration, delay = 0, easing = SORTIE) => n.animate(images, { duration, delay, easing, fill: "backwards" });
// Le décalage total reste court, quel que soit le nombre de marques.
const decaler = (i, n, pas = 35, max = 350) => i * Math.min(pas, max / Math.max(1, n));

function grandir(n, axe, origine, delay) {
  n.style.transformBox = "fill-box";
  n.style.transformOrigin = origine;
  jouer(n, [{ transform: `scale${axe}(0)` }, { transform: "none" }], 650, delay)
    .finished.catch(() => {}).then(() => { n.style.transformBox = ""; n.style.transformOrigin = ""; });
}
const derouler = (n, delay, duree) => jouer(n, [{ clipPath: "inset(-12px 100% -12px -12px)" }, { clipPath: "inset(-12px -12px -12px -12px)" }], duree, delay, TRACE);

const ENTREES = {
  barres: (l, retard) => l.forEach((n, i) => {
    const d = n.__data__;
    const aGauche = d?.part < 0 || Number(n.getAttribute("x2")) < Number(n.getAttribute("x1"));
    grandir(n, "X", aGauche ? "right" : "left", retard + decaler(i, l.length));
  }),
  colonnes: (l, retard) => l.forEach((n, i) => {
    const v = n.__data__?.[n.classList.contains("barre-demande") ? "demande" : "propre"];
    grandir(n, "Y", v < 0 ? "top" : "bottom", retard + decaler(i, l.length));
  }),
  courbes: (l, retard) => l.forEach((n) => derouler(n, retard, 950)),
  rangs: (l, retard) => l.forEach((n, i) => derouler(n, retard + decaler(i, l.length), 650)),
  points: (l, retard) => {
    const largeur = l[0]?.ownerSVGElement?.getBoundingClientRect().width || 1;
    l.forEach((n) => {
      n.style.transformBox = "fill-box";
      n.style.transformOrigin = "center";
      jouer(n, [{ opacity: 0, transform: "scale(0.5)" }, { opacity: getComputedStyle(n).opacity, transform: "none" }], 420, retard + 350 * Math.min(1, Number(n.getAttribute("cx")) / largeur || 0))
        .finished.catch(() => {}).then(() => { n.style.transformBox = ""; n.style.transformOrigin = ""; });
    });
  },
  textes: (l, retard) => l.forEach((n, i) => jouer(n, [{ opacity: 0 }, { opacity: getComputedStyle(n).opacity }], 300, retard + decaler(i, l.length))),
};

// Les cartes se découvrent d'ouest en est. Animer 240 pays un par un saccade : un seul voile glisse.
const CARTES = "#monde, #carte-toile";
function voiler(carte) {
  const voile = document.createElement("div");
  voile.className = "voile-carte";
  voile.append(document.createElement("i"));
  carte.append(voile);
}

// Pour chaque conteneur : [entrée, marques, retard en ms].
const RANGS_ENSEMBLE = [["barres", ".rang-piste i", 0], ["textes", "b", 200]];
const GRAPHIQUES = {
  "#monde": [["textes", ".les-flux", 700]],
  "#ens-courbe": [["courbes", "path", 0], ["points", "circle", 450], ["textes", ".nom-couche", 550]],
  "#ens-essaim": [["points", "circle", 0], ["textes", ".nom-point, .nom-pays", 350]],
  "#ens-haut": RANGS_ENSEMBLE, "#ens-bas": RANGS_ENSEMBLE, "#ens-tiers": RANGS_ENSEMBLE, "#ens-flux": RANGS_ENSEMBLE,
  "#carte-toile": [],
  "#cascade-toile": [["barres", ".forme", 0], ["textes", ".valeur, .lien", 250]],
  "#nuage-toile": [["points", "circle", 0], ["textes", ".nom-pays, .nom-point", 400]],
  "#pic-toile": [["courbes", ".courbe-fossile", 0], ["points", ".record", 500]],
  "#bulles-toile": [["points", "circle", 0], ["textes", ".nom-pays", 400]],
  "#importations-toile": [["points", ".depart", 0], ["barres", ".ecart", 200], ["points", ".arrivee", 400]],
  "#dependance-toile": [["rangs", ".ligne-dep", 0]],
  "#techno-toile": [["courbes", ".lien-flux", 0], ["textes", ".nom-flux", 400]],
  "#accumulation-toile": [["courbes", "path", 0], ["textes", ".nom-couche", 550]],
  "#electricite-toile": [["courbes", "path", 0], ["textes", ".nom-couche", 550]],
  "#intensite-toile": [["courbes", "path", 0], ["points", "circle", 450], ["textes", ".nom-couche", 550]],
  "#mineraux-toile": [["barres", ".barre-mineral", 0], ["textes", ".valeur", 250]],
  "#etapes-toile": [["barres", ".barre-these", 0], ["textes", ".valeur", 250]],
  "#materiaux-toile": [["barres", ".barre-these", 100], ["textes", ".valeur", 350]],
  "#prix-toile": [["courbes", "path", 0], ["points", "circle", 450], ["textes", ".fin", 500]],
  "#achats-toile": [["points", "circle", 100], ["textes", ".nom-point", 500]],
  "#test-toile": [["colonnes", ".barre-demande, .barre-propre", 0], ["textes", ".sens", 300]],
  // Le passé d'abord, puis le futur simulé.
  "#simu-toile": [["courbes", ".ligne-simu path:not(.futur)", 0], ["courbes", ".futur", 550], ["points", "circle", 1000], ["textes", ".nom-couche", 1000]],
  "#fiche-graphiques": [["courbes", ".fiche-ligne", 0]],
};
// Les panneaux de la page, qui se posent l'un après l'autre à l'ouverture.
const PANNEAUX = ".accueil .volet, .accueil .legende-carte, .accueil .frise, .ens-carte, .panneau-tdb, .these-graphiques, .fiche-graphiques figure";

function entrer(boite, marques) {
  boite.classList.remove("en-attente");
  const voile = boite.querySelector(".voile-carte");
  if (voile) jouer(voile.firstChild, [{ transform: "none" }, { transform: "translateX(100%)" }], 1000, 0, TRACE).finished.catch(() => {}).then(() => voile.remove());
  for (const [entree, choix, retard] of marques) {
    const l = [...boite.querySelectorAll(choix)].filter((n) => !n.closest("defs, clipPath"));
    if (l.length) ENTREES[entree](l, retard);
  }
}

export async function pagePrete() {
  const boites = mouvementReduit.matches ? [] : Object.entries(GRAPHIQUES).map(([id, marques]) => ({ n: document.querySelector(id), marques })).filter((b) => b.n);
  for (const { n } of boites) if (n.matches(CARTES)) voiler(n); else n.classList.add("en-attente");
  // On laisse le navigateur peindre sous l'écran de chargement avant de le retirer.
  await Promise.race([new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }), new Promise((r) => { setTimeout(r, 400); })]);
  await window.finirChargement?.();
  if (mouvementReduit.matches) return;
  [...document.querySelectorAll(PANNEAUX)].filter((n) => n.offsetParent && n.getBoundingClientRect().top < innerHeight)
    .forEach((n, i, l) => jouer(n, [{ opacity: 0, translate: "0 10px" }, { opacity: 1, translate: "0 0" }], 380, decaler(i, l.length, 45)));
  document.querySelectorAll(".legende-barres i").forEach((n, i) => grandir(n, "Y", "bottom", 200 + 40 * i));
  const observateur = new IntersectionObserver((vus) => {
    for (const v of vus) {
      if (!v.isIntersecting) continue;
      observateur.unobserve(v.target);
      entrer(v.target, boites.find((b) => b.n === v.target).marques);
    }
  }, { threshold: 0.15 });
  for (const { n } of boites) observateur.observe(n);
}
