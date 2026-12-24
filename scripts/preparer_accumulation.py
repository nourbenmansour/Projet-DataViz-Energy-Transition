"""Consommation mondiale d'énergie par source depuis 1800, en TWh.

Entrée : data/raw/owid_energie_longue.csv (Our World in Data, d'après
         Vaclav Smil avant 1965 et l'Energy Institute ensuite)
Sortie : data/accumulation.json
Usage  : python scripts/preparer_accumulation.py

La série n'existe que pour le monde. Elle compte un point tous les dix ans
jusqu'en 1960, puis un par an depuis 1965. La biomasse traditionnelle (bois de
feu, charbon de bois, résidus agricoles) est une estimation, figée depuis 2015.
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
FIN = 2024
SOURCES = {
    "bois": ["Traditional biomass"], "charbon": ["Coal"], "petrole": ["Oil"], "gaz": ["Gas"],
    "nucleaire": ["Nuclear"], "hydraulique": ["Hydropower"], "eolien": ["Wind"], "solaire": ["Solar"],
    "autres": ["Biofuels", "Other renewables"],
}


def main():
    df = pd.read_csv(DATA / "raw" / "owid_energie_longue.csv")
    df = df[(df.Entity == "World") & (df.Year <= FIN)].set_index("Year").sort_index()
    inconnues = set(df.columns) - {"Entity", "Code"} - {c for l in SOURCES.values() for c in l}
    if inconnues:
        raise RuntimeError(f"Colonnes non prévues : {inconnues}")
    s = pd.DataFrame({cle: df[noms].fillna(0).sum(axis=1).round() for cle, noms in SOURCES.items()}).astype(int)
    (DATA / "accumulation.json").write_text(json.dumps(
        {"annees": s.index.tolist(), "series": {c: s[c].tolist() for c in s}},
        ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Chiffres cités sur la page.
    parts = 100 * s.div(s.sum(axis=1), axis=0)
    print("total", {a: int(s.loc[a].sum()) for a in (1800, 1900, 1950, 2000, FIN)})
    for c in s:
        depuis = f"x{s.loc[FIN, c] / s.loc[1900, c]:.1f} depuis 1900" if s.loc[1900, c] else ""
        print(f"{c:12} {FIN} {s.loc[FIN, c]:6} TWh, record en {s[c].idxmax()} ({s[c].max()}) {depuis}",
              "| part", {a: float(round(parts.loc[a, c], 1)) for a in (1800, 1900, 1950, FIN)})
    print("part maximale du charbon", parts.charbon.idxmax(), round(parts.charbon.max(), 1))

    # Contrôle : depuis 2015, les fossiles doivent être ceux de la cascade.
    cascade = json.loads((DATA / "cascade.json").read_text(encoding="utf-8"))["regions"]["monde"]
    for a in (2015, FIN):
        print("contrôle cascade", a, {c: (int(s.loc[a, c]), round(cascade[str(a)][c]))
                                      for c in ("charbon", "petrole", "gaz", "nucleaire", "hydraulique", "eolien", "solaire")})
    print("ok data/accumulation.json")


if __name__ == "__main__":
    main()
