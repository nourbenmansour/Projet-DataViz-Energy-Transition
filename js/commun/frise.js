// La frise du bas : un pas de temps (année, mois, semaine, jour), une date, une courbe, la lecture.
// Elle ne sait rien des données : la page lui donne les périodes et la série, elle rend un indice.
import { ecrirePeriode, PAS } from "./temps.js";

const CADENCE = { annee: 520, mois: 170, semaine: 130, jour: 100 }; // ms par image
const DIRE = { annee: "année", mois: "mois", semaine: "semaine", jour: "jour" };

export function creerFrise({ conteneur, avancer, changerPas, fini }) {
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  const boite = d3.select(conteneur);
  const lecture = boite.select("#lecture");
  const curseur = boite.select("#annee");
  const svg = boite.select("#frise-courbe");
  const aide = boite.select("#frise-aide");
  const [aire, ligne, sol, repere] = ["aire", "ligne", "sol", "repere"].map((c) => svg.append(c === "aire" || c === "ligne" ? "path" : "line").attr("class", c));
  const boutons = boite.select("#pas").selectAll("button").data(PAS).join("button").attr("type", "button").text((d) => d.nom);
  let etat = null;
  let dessinee = null; // la courbe ne change pas quand seule la date avance
  let minuterie = null;

  const dernier = () => etat.periodes.length - 1;
  const aller = (i) => { arreter(); avancer(Math.max(0, Math.min(dernier(), i))); };

  function arreter() {
    if (!minuterie) return;
    clearInterval(minuterie);
    minuterie = null;
    lecture.classed("en-lecture", false).attr("aria-label", "Lire la période");
    fini();
  }
  function lire() {
    if (minuterie) return arreter();
    if (mouvementReduit.matches) return avancer(dernier());
    if (etat.i >= dernier()) avancer(0);
    lecture.classed("en-lecture", true).attr("aria-label", "Mettre en pause");
    minuterie = setInterval(() => {
      if (etat.i >= dernier()) return arreter();
      avancer(etat.i + 1);
    }, CADENCE[etat.pas]);
  }

  lecture.on("click", lire);
  boite.select("#avant").on("click", () => aller(etat.i - 1));
  boite.select("#apres").on("click", () => aller(etat.i + 1));
  curseur.on("input", function () { aller(Number(this.value)); });
  boutons.on("click", (_, d) => {
    if (etat.dispo.includes(d.cle)) { arreter(); aide.attr("hidden", true); changerPas(d.cle); } else proposer(d);
  });

  // Un pas indisponible n'est pas un cul-de-sac : on dit où ces données existent.
  function proposer(d) {
    const choix = etat.ailleurs(d.cle);
    aide.attr("hidden", null).html("");
    aide.append("span").text(`Nous n'avons pas ces données par ${DIRE[d.cle]}. À la place :`);
    aide.selectAll("button").data(choix).join("button").attr("type", "button").text((c) => c.nom)
      .on("click", (_, c) => { arreter(); aide.attr("hidden", true); c.choisir(); });
  }

  function dessiner() {
    const { width: l } = svg.node().getBoundingClientRect();
    const h = 42; // le haut est réservé au nom de la courbe
    if (!l || !etat) return;
    const { periodes, serie } = etat;
    const marge = 10; // la moitié du bouton du curseur, pour que la courbe tombe juste au-dessus
    const x = d3.scaleLinear([0, Math.max(1, dernier())], [marge, l - marge]);
    const cle = [etat.cle, l].join("|");
    if (cle !== dessinee) {
      dessinee = cle;
      const y = d3.scaleLinear([Math.min(0, d3.min(serie) ?? 0), Math.max(0, d3.max(serie) ?? 1) || 1], [h - 2, 15]);
      const vrai = (v) => v !== null && v !== undefined;
      svg.attr("viewBox", `0 0 ${l} ${h}`);
      aire.attr("d", d3.area().defined(vrai).x((_, i) => x(i)).y0(y(0)).y1((v) => y(v))(serie));
      ligne.attr("d", d3.line().defined(vrai).x((_, i) => x(i)).y((v) => y(v))(serie));
      sol.attr("x1", marge).attr("x2", l - marge).attr("y1", y(0)).attr("y2", y(0));
      // Une étiquette par changement d'année, tant qu'elles ont la place.
      const debuts = periodes.map((p, i) => ({ i, an: p.cle.slice(0, 4) })).filter((d, k, tous) => k === 0 || d.an !== tous[k - 1].an);
      const place = (x(Math.min(dernier(), debuts[1]?.i ?? 1)) - x(0)) || 1;
      const saut = Math.max(1, Math.ceil(44 / Math.min(place, (l - 2 * marge) / Math.max(1, debuts.length))));
      boite.select("#frise-reperes").selectAll("span").data(debuts.filter((_, k) => (debuts.length - 1 - k) % saut === 0), (d) => d.an).join("span")
        .style("left", (d) => `${x(d.i)}px`).text((d) => d.an);
    }
    repere.attr("x1", x(etat.i)).attr("x2", x(etat.i)).attr("y1", 12).attr("y2", h);
  }
  new ResizeObserver(dessiner).observe(svg.node());

  // periodes, i, pas, dispo (pas disponibles), serie, titre de la série, cle (change quand la courbe change)
  function afficher(nouvel) {
    if (etat && nouvel.cle !== etat.cle) aide.attr("hidden", true);
    etat = nouvel;
    const texte = ecrirePeriode(etat.periodes[etat.i].cle, etat.pas);
    boite.attr("data-pas", etat.pas);
    curseur.attr("max", dernier()).property("value", etat.i).attr("aria-valuetext", texte);
    boite.select("#annee-texte").text(texte);
    boite.select("#avant").property("disabled", etat.i === 0);
    boite.select("#apres").property("disabled", etat.i === dernier());
    boite.select("#frise-serie").text(etat.titre);
    boutons.attr("aria-pressed", (d) => String(d.cle === etat.pas)).classed("absent", (d) => !etat.dispo.includes(d.cle))
      .attr("title", (d) => (etat.dispo.includes(d.cle) ? null : `Pas de données par ${DIRE[d.cle]} ici`));
    dessiner();
  }
  return { afficher, arreter, enLecture: () => Boolean(minuterie), prevenir: (texte) => aide.attr("hidden", null).html("").append("span").text(texte) };
}
