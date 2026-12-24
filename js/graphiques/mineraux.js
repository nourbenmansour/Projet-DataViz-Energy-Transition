// Qui raffine les minéraux de l'énergie ? Une barre par minéral : la part du premier pays.

export function creerMineraux({ mineraux }) {
  const toile = d3.select("#mineraux-toile");
  const svg = toile.append("svg").attr("role", "img")
    .attr("aria-label", "Part du premier pays raffineur pour 20 minéraux. Les chiffres sont dans le tableau.");
  const rangs = svg.selectAll("g").data(mineraux).join("g").attr("class", "rang-mineral");
  rangs.append("text").attr("class", "nom").attr("dy", ".35em").text((m) => m.nom);
  rangs.append("rect").attr("class", "piste").attr("rx", 3);
  rangs.append("rect").attr("class", (m) => `barre-mineral ${m.iso}`).attr("rx", 3);
  rangs.append("text").attr("class", "valeur").attr("dy", ".35em").text((m) => `${m.part}\u00a0%`);
  rangs.append("title").text((m) => `${m.nom} : ${m.part} % raffinés par ce pays (${m.pays})`);

  function dessiner() {
    const { width, height } = toile.node().getBoundingClientRect();
    if (!width || !height) return;
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    const colonnes = width < 760 ? 1 : 2;
    const parColonne = Math.ceil(mineraux.length / colonnes);
    const ecart = 48;
    const l = (width - ecart * (colonnes - 1)) / colonnes;
    const pas = height / parColonne;
    const [gauche, droite] = [116, 48];
    const x = d3.scaleLinear([0, 100], [0, l - gauche - droite]);
    const h = Math.min(18, pas * 0.62);
    rangs.attr("transform", (_, i) => `translate(${Math.floor(i / parColonne) * (l + ecart)},${(i % parColonne + 0.5) * pas})`);
    rangs.selectAll("rect").attr("x", gauche).attr("y", -h / 2).attr("height", h);
    rangs.select(".piste").attr("width", x(100));
    rangs.select(".barre-mineral").attr("width", (m) => x(m.part));
    rangs.select(".valeur").attr("x", gauche + x(100) + 8);
  }

  const table = d3.select("#mineraux-tableau");
  table.append("caption").text("Premier pays raffineur de chaque minéral, part en %");
  table.append("thead").append("tr").selectAll("th").data(["Minéral", "Premier pays", "Part"]).join("th").attr("scope", "col").text((d) => d);
  table.append("tbody").selectAll("tr").data(mineraux).join("tr").each(function (m) {
    const tr = d3.select(this);
    tr.append("th").attr("scope", "row").text(m.nom);
    tr.append("td").text(m.pays);
    tr.append("td").text(`${m.part}\u00a0%`);
  });
  const chine = mineraux.filter((m) => m.iso === "CHN");
  d3.select("#mineraux .constat").text(`La Chine est le premier raffineur de ${chine.length} minéraux sur ${mineraux.length}, et fait plus de la moitié du raffinage pour ${chine.filter((m) => m.part > 50).length} d'entre eux.`);

  new ResizeObserver(dessiner).observe(toile.node());
  return { afficher: dessiner };
}
