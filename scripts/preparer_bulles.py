"""Scène 4 (bulles) : PIB et CO2 par habitant, par pays, 2000-2024.

Entrées : data/raw/owid_co2.csv, data/raw/banque_mondiale_pib.csv
          data/carte.json (noms français : lancer preparer_carte.py avant)
Sortie  : data/bulles.json
Usage   : python scripts/preparer_bulles.py
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
DEBUT, FIN = 2000, 2024
POPULATION_MIN = 1_000_000
VOISINS = {"GBR", "NOR", "CHE"}  # montrés à l'échelle européenne, hors UE


def main():
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {iso: p["nom"] for iso, p in carte["pays"].items()} | carte["sans_donnees"]
    ue = {iso for iso, p in carte["pays"].items() if p["ue"]}
    assert len(ue) == 27

    annees = list(range(DEBUT, FIN + 1))
    co2 = pd.read_csv(DATA / "raw" / "owid_co2.csv")
    references = {
        cle: co2[(co2.country == nom) & co2.year.isin([DEBUT, FIN])]
        .set_index("year")[["co2_per_capita", "consumption_co2_per_capita"]].round(1).to_dict("index")
        for cle, nom in {"monde": "World", "ue": "European Union (27)"}.items()
    }
    co2 = co2[co2.iso_code.notna() & co2.year.isin(annees)]
    pib = pd.read_csv(DATA / "raw" / "banque_mondiale_pib.csv")
    df = co2.merge(pib[["iso_code", "year", "gdp_per_capita_ppp"]], on=["iso_code", "year"], how="left")

    def liste(serie, decimales):
        return [None if pd.isna(v) else round(v, decimales) if decimales else int(round(v)) for v in serie]

    pays, sans_pib = {}, []
    for iso, d in df.groupby("iso_code"):
        d = d.set_index("year").reindex(annees)
        # Le Luxembourg et Malte sont gardés pour que l'UE soit complète.
        if not (d.population[FIN] > POPULATION_MIN or iso in ue):
            continue
        if d.gdp_per_capita_ppp.notna().sum() == 0:
            sans_pib.append(noms[iso])
            continue
        pays[iso] = {
            "nom": noms[iso], "ue": iso in ue, "europe": iso in ue | VOISINS,
            "pib": liste(d.gdp_per_capita_ppp, 0),
            "co2": liste(d.co2_per_capita, 3),
            "pop": liste(d.population / 1e6, 2),
        }
    for iso in ue | VOISINS:
        assert None not in pays[iso]["pib"] + pays[iso]["co2"] + pays[iso]["pop"], iso

    (DATA / "bulles.json").write_text(
        json.dumps({"annees": annees, "pays": pays}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")

    # Chiffres cités dans le texte de la page : à relire si les données changent.
    print(len(pays), "pays ; sans PIB :", ", ".join(sans_pib))
    for nom, groupe in (("monde", pays.values()), ("ue", [p for p in pays.values() if p["ue"]])):
        complets = [p for p in groupe if None not in (p["pib"][0], p["pib"][-1], p["co2"][0], p["co2"][-1])]
        enrichis = [p for p in complets if p["pib"][-1] > p["pib"][0]]
        variations = [p["co2"][-1] / p["co2"][0] - 1 for p in enrichis]
        print(f"{nom}: {len(complets)} comparables, {len(enrichis)} enrichis, "
              f"CO2 en hausse {sum(v > 0 for v in variations)}, en baisse {sum(v < 0 for v in variations)}, "
              f"dont moins de 2 % d'écart {sum(abs(v) < 0.02 for v in variations)}")
    for iso in "USA CHN IND FRA DEU EST LUX PRT HRV DNK POL QAT KWT".split():
        p = pays[iso]
        print(f"{p['nom']} PIB {p['pib'][0]} -> {p['pib'][-1]}, CO2 {p['co2'][0]} -> {p['co2'][-1]}, max {max(p['co2'])}")
    print(references)


if __name__ == "__main__":
    main()
