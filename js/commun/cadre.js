// Menu commun aux pages du tableau de bord : un seul endroit pour le modifier.
import { basculer } from "../assistant/assistant.js";
import "./soutenance.js";

const ICONES = {
  carte: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  these: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="m5 7-2.5 6h5L5 7ZM19 7l-2.5 6h5L19 7Z"/>',
  analyses: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V5M17 16V9"/>',
  pays: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  apropos: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.1"/>',
  assistant: '<path d="M4 5h16v11H11l-5 4v-4H4V5Z"/><path d="M8 9.5h8M8 12.5h5"/>',
  lien: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
};
const PAGES = [
  { id: "carte", nom: "Carte", lien: "index.html" },
  { id: "these", nom: "Thèse", lien: "these.html" },
  { id: "analyses", nom: "Analyses", lien: "dashboard.html" },
  { id: "pays", nom: "Pays", lien: "pays.html" },
  { id: "apropos", nom: "À propos", lien: "apropos.html" },
];
const icone = (nom) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nom]}</svg>`;

const page = document.body.dataset.page;
const menu = document.createElement("nav");
menu.className = "rail";
menu.setAttribute("aria-label", "Pages du site");
menu.innerHTML = `<ul>${PAGES.map((p) => `<li><a href="${p.lien}"${p.id === page ? ' aria-current="page"' : ""}>`
  + `${icone(p.id)}<span>${p.nom}</span></a></li>`).join("")}</ul>`
  + `<div class="rail-bas"><button type="button" class="rail-assistant" aria-expanded="false" aria-controls="assistant">${icone("assistant")}<span>Assistant</span></button>`
  + `<button type="button" class="rail-lien" title="Copier le lien de cette vue">${icone("lien")}<span>Lien</span></button>`
  + `<button type="button" class="rail-theme">${icone("theme")}<span></span></button></div>`;
document.body.prepend(menu);

menu.querySelector(".rail-assistant").addEventListener("click", () => basculer());

// L'adresse décrit la vue affichée : la copier suffit pour la partager.
const lien = menu.querySelector(".rail-lien");
lien.addEventListener("click", async () => {
  let texte = "Copié";
  try { await navigator.clipboard.writeText(location.href); } catch { texte = "Refusé"; }
  lien.querySelector("span").textContent = texte;
  setTimeout(() => { lien.querySelector("span").textContent = "Lien"; }, 1600);
});

const racine = document.documentElement;
const bouton = menu.querySelector(".rail-theme");
function nommer() {
  const autre = racine.dataset.theme === "sombre" ? "Clair" : "Sombre";
  bouton.querySelector("span").textContent = autre;
  bouton.setAttribute("aria-label", `Passer au thème ${autre.toLowerCase()}`);
}
bouton.addEventListener("click", () => {
  racine.dataset.theme = racine.dataset.theme === "sombre" ? "clair" : "sombre";
  try { localStorage.setItem("theme", racine.dataset.theme); } catch { /* stockage bloqué : le choix ne dure que sur cette page */ }
  nommer();
});
nommer();
