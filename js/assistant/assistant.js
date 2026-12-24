// Panneau de l'assistant, commun à toutes les pages.
// Il ne connaît que repondre(question, contexte) : pour passer au vrai modèle, il suffit
// d'importer une autre fonction qui a la même forme et qui appelle notre serveur.
// La clé du modèle ne doit jamais se trouver dans ce dossier : tout y est public.
import { repondre } from "./assistant-mock.js";

// Ce que le lecteur a sous les yeux. Chaque page le tient à jour.
export const contexte = { page: document.body.dataset.page, region: "monde", annee: 2024, pays: null };

const IDEES = {
  carte: ["Explique cette carte", "Et si le détroit d'Ormuz fermait ?", "Le propre remplace-t-il le fossile ?", "Compare la France et l'Allemagne"],
  these: ["Quelle est votre thèse ?", "Que va-t-il se passer d'ici 2050 ?", "Quel est l'effet de la chaîne d'approvisionnement ?"],
  analyses: ["Une transition a-t-elle déjà eu lieu ?", "Qui a passé son pic de fossile ?", "D'où viennent les panneaux solaires ?", "Pourquoi le nucléaire pèse-t-il autant ?"],
  pays: ["Résume ce pays", "Compare ce pays à la Chine", "Que veut dire « avec les échanges » ?"],
  apropos: ["D'où viennent les données ?", "Que dit le livre de Fressoz ?", "Que veut dire bas-carbone ?"],
};

const panneau = document.createElement("section");
panneau.id = "assistant";
panneau.className = "assistant";
panneau.hidden = true;
panneau.setAttribute("aria-label", "Assistant");
panneau.innerHTML = `
  <div class="assistant-tete">
    <div><h2>Assistant</h2><p>Démonstration : réponses calculées à partir de nos données, sans IA pour l'instant.</p></div>
    <button type="button" class="fermer" aria-label="Fermer l'assistant">×</button>
  </div>
  <div class="assistant-fil" role="log" aria-live="polite"></div>
  <div class="assistant-idees"></div>
  <form><label class="sr" for="assistant-question">Votre question</label>
    <input id="assistant-question" type="text" maxlength="300" placeholder="Posez une question" autocomplete="off">
    <button type="submit">Envoyer</button></form>`;
document.body.append(panneau);
const fil = panneau.querySelector(".assistant-fil");
const champ = panneau.querySelector("input");
let occupe = false;

function ecrire(auteur, paragraphes, source) {
  const message = document.createElement("div");
  message.className = `message ${auteur}`;
  // textContent partout : ni la question ni la réponse ne peuvent injecter du HTML.
  for (const texte of paragraphes) message.append(Object.assign(document.createElement("p"), { textContent: texte }));
  if (source) message.append(Object.assign(document.createElement("p"), { className: "message-source", textContent: `Source : ${source}` }));
  fil.append(message);
  fil.scrollTop = fil.scrollHeight;
  return message;
}

async function demander(question, plus = {}) {
  if (occupe || !question.trim()) return;
  occupe = true;
  ecrire("lecteur", [question]);
  const attente = ecrire("attente", ["Je regarde les données…"]);
  try {
    const { paragraphes, source } = await repondre(question, { ...contexte, ...plus });
    attente.remove();
    ecrire("assistant-reponse", paragraphes, source);
  } catch {
    attente.remove();
    ecrire("assistant-reponse", ["Je n'ai pas pu lire les données. Vérifiez votre connexion, puis reposez la question."]);
  }
  occupe = false;
}

const idees = panneau.querySelector(".assistant-idees");
for (const idee of IDEES[contexte.page] ?? []) {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: idee });
  b.addEventListener("click", () => demander(idee));
  idees.append(b);
}

export function basculer(ouvrir = panneau.hidden) {
  panneau.hidden = !ouvrir;
  document.querySelector(".rail-assistant")?.setAttribute("aria-expanded", String(ouvrir));
  if (!ouvrir) return document.querySelector(".rail-assistant")?.focus();
  if (!fil.children.length) {
    ecrire("assistant-reponse", ["Je peux expliquer un graphique, résumer un pays ou en comparer deux. Je tiens compte de ce qui est affiché à l'écran."]);
  }
  champ.focus({ preventScroll: true });
}

export function expliquer(graphique, titre) {
  basculer(true);
  demander(`Explique « ${titre} »`, { graphique });
}

panneau.querySelector(".fermer").addEventListener("click", () => basculer(false));
panneau.querySelector("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const question = champ.value;
  champ.value = "";
  demander(question);
});
panneau.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  e.stopPropagation();
  basculer(false);
});
