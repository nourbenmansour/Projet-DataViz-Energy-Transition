// Mode soutenance : une barre en bas de l'écran suit le plan imposé (6 minutes) et ouvre, à
// chaque étape, la bonne vue du site. Il n'y a pas de diapositive : on montre la visualisation.
// Entrée : index.html?soutenance, ou le lien de la page À propos. Télécommande et Page↑/Page↓ marchent.
const ETAPES = [
  { titre: "Contexte et motivation", duree: 50, lien: "index.html#indicateur=fossile&region=monde&annee=2024" },
  { titre: "La théorie qu'on met à l'épreuve", duree: 35, lien: "these.html#theorie" },
  { titre: "Public et tâches", duree: 35, lien: "apropos.html#public" },
  { titre: "Démo : la chaîne sur la carte", duree: 60, lien: "index.html#indicateur=intensite&region=monde&annee=2024&flux=solaire" },
  { titre: "Démo : suivre un pays", duree: 50, lien: "dashboard.html#vue=ensemble&region=ue&annee=2024&indicateur=fossile&pays=DEU" },
  { titre: "Démo : le test, puis 2050", duree: 60, lien: "these.html#test" },
  { titre: "Points forts et originalité", duree: 35, lien: "these.html#reponse" },
  { titre: "Limites et perspectives", duree: 35, lien: "apropos.html#limites" },
];
const CLE = "soutenance";
const total = ETAPES.reduce((s, e) => s + e.duree, 0);
const lire = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch { return null; } };
const garder = (s) => { try { if (s) sessionStorage.setItem(CLE, JSON.stringify(s)); else sessionStorage.removeItem(CLE); } catch { /* sans stockage, la barre ne suit pas d'une page à l'autre */ } };
const horloge = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let suivi = lire();
if (new URLSearchParams(location.search).has("soutenance")) {
  suivi = { etape: 0, depart: null };
  garder(suivi);
  history.replaceState(null, "", location.pathname + location.hash);
}
if (suivi) installer();

function installer() {
  const barre = document.createElement("div");
  barre.className = "barre-soutenance";
  barre.setAttribute("role", "region");
  barre.setAttribute("aria-label", "Mode soutenance");
  barre.innerHTML = `<button type="button" data-pas="-1" aria-label="Étape précédente">‹</button><span class="sout-place"></span><strong class="sout-titre"></strong>
    <span class="sout-suivant"></span><button type="button" class="sout-temps"></button><button type="button" data-pas="1" aria-label="Étape suivante">›</button><button type="button" class="sout-fin" aria-label="Quitter le mode soutenance">×</button>
    <i class="sout-jauge"></i>`;
  document.body.append(barre);
  document.documentElement.classList.add("en-soutenance");
  const q = (s) => barre.querySelector(s);

  function ecrire() {
    const e = ETAPES[suivi.etape];
    const prevu = ETAPES.slice(0, suivi.etape + 1).reduce((s, x) => s + x.duree, 0);
    const passe = suivi.depart ? (Date.now() - suivi.depart) / 1000 : 0;
    q(".sout-place").textContent = `${suivi.etape + 1}/${ETAPES.length}`;
    q(".sout-titre").textContent = e.titre;
    q(".sout-suivant").textContent = ETAPES[suivi.etape + 1] ? `Ensuite : ${ETAPES[suivi.etape + 1].titre}` : "Place aux questions";
    q(".sout-temps").textContent = suivi.depart ? `${horloge(passe)} / ${horloge(prevu)}` : "Démarrer";
    q(".sout-temps").setAttribute("aria-label", suivi.depart ? "Remettre le chronomètre à zéro" : "Démarrer le chronomètre");
    barre.classList.toggle("en-retard", passe > prevu);
    q(".sout-jauge").style.width = `${Math.min(100, 100 * passe / total)}%`;
    q('[data-pas="-1"]').disabled = suivi.etape === 0;
    q('[data-pas="1"]').disabled = suivi.etape === ETAPES.length - 1;
  }
  function aller(pas) {
    const etape = Math.max(0, Math.min(ETAPES.length - 1, suivi.etape + pas));
    if (etape === suivi.etape) return;
    suivi = { etape, depart: suivi.depart ?? Date.now() };
    garder(suivi);
    const cible = new URL(ETAPES[etape].lien, location.href);
    // Même page : seul le fragment change, et la page se met à jour sans se recharger.
    if (cible.pathname === location.pathname) location.hash = cible.hash;
    else location.href = cible;
    ecrire();
  }
  barre.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pas) return aller(Number(b.dataset.pas));
    if (b.classList.contains("sout-temps")) { suivi.depart = suivi.depart ? null : Date.now(); garder(suivi); return ecrire(); }
    garder(null);
    clearInterval(minuterie);
    barre.remove();
    document.documentElement.classList.remove("en-soutenance");
    dispatchEvent(new Event("resize"));
  });
  addEventListener("keydown", (e) => {
    const pas = { PageDown: 1, PageUp: -1 }[e.key];
    if (!pas || !barre.isConnected) return;
    e.preventDefault();
    aller(pas);
  });
  const minuterie = setInterval(ecrire, 500);
  ecrire();
}
