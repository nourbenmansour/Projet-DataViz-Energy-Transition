"""Scène 3 (qui remplace qui ?) : énergie par source, monde et UE à 27, 2015-2024.

Entrée : data/raw/owid_energy.csv    Sortie : data/cascade.json
Usage  : python scripts/preparer_cascade.py
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
DEBUT, FIN = 2015, 2024

REGIONS = {"monde": "World", "ue": "European Union (27)"}
FOSSILES = {"charbon": ["coal"], "petrole": ["oil"], "gaz": ["gas"]}
BAS_CARBONE = {
    "nucleaire": ["nuclear"],
    "hydraulique": ["hydro"],
    "eolien": ["wind"],
    "solaire": ["solar"],
    "autres": ["biofuels", "other_renewables_including_bioenergy"],
}


def main():
    df = pd.read_csv(DATA / "raw" / "owid_energy.csv", low_memory=False)
    sortie = {"debut": DEBUT, "fin": FIN, "unite": "TWh", "regions": {}}

    for cle, nom in REGIONS.items():
        d = df[(df.country == nom) & df.year.between(DEBUT, FIN)].set_index("year")
        assert len(d) == FIN - DEBUT + 1, f"années manquantes pour {nom}"
        t = pd.DataFrame({
            source: d[[f"{c}_energy_twh" for c in cols]].sum(axis=1, skipna=False)
            for source, cols in {**FOSSILES, **BAS_CARBONE}.items()
        })
        assert t.notna().all().all(), f"valeurs manquantes pour {nom}"
        # La somme des sources doit redonner les totaux publiés par OWID.
        assert (t[list(FOSSILES)].sum(axis=1) - d.fossil_fuels_energy_twh).abs().max() < 1
        assert (t[list(BAS_CARBONE)].sum(axis=1) - d.low_carbon_energy_twh).abs().max() < 1
        sortie["regions"][cle] = {
            str(an): {k: round(v, 1) for k, v in ligne.items()}
            for an, ligne in t.to_dict("index").items()
        }

    (DATA / "cascade.json").write_text(json.dumps(sortie, indent=1), encoding="utf-8")
    print("ok data/cascade.json")


if __name__ == "__main__":
    main()
