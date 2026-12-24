// L'énergie mondiale depuis 1800 : les énergies se remplacent-elles, ou s'empilent-elles ?
// En volumes tout s'ajoute ; en parts, des remplacements semblent apparaître.
import { creerEmpilement } from "./empilement.js";

const fois = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: v < 5 ? 1 : 0 });

export function creerAccumulation({ annees, series }) {
  const cles = Object.keys(series);
  const lignes = annees.map((annee, i) => ({ annee, ...Object.fromEntries(cles.map((c) => [c, series[c][i]])) }));
  const graphique = creerEmpilement({ id: "accumulation", cles, titre: "Énergie consommée par source" });
  const [en1800, en1900, fin] = [lignes[0], lignes.find((l) => l.annee === 1900), lignes.at(-1)];
  const part = (l, c) => Math.round(100 * l[c] / d3.sum(cles, (k) => l[k]));

  const constat = (mode) => (mode === "volumes"
    ? `En volume, les énergies s'empilent. Depuis 1900, la biomasse traditionnelle a été multipliée par ${fois(fin.bois / en1900.bois)} et le charbon par ${fois(fin.charbon / en1900.charbon)}.`
    : `En parts, la biomasse semble remplacée : de ${part(en1800, "bois")} % à ${part(fin, "bois")} %. Pourtant, on en brûle ${fois(fin.bois / en1800.bois)} fois plus qu'en 1800.`);

  graphique.afficher({ lignes, lieu: "Monde", constat });
  graphique.ecrireTableau([1800, 1850, 1900, 1950, 1980, 2000, 2015, fin.annee]);
  return { afficher: ({ annee }) => graphique.afficher({ annee }) };
}
