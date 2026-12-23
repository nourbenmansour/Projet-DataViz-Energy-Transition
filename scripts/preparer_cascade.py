"""Scène 3 (qui remplace qui ?) : énergie par source, monde, UE à 27 et pays, 2015-2024.

Entrées : data/raw/owid_energy.csv
          data/carte.json (noms français : lancer preparer_carte.py avant)
Sortie  : data/cascade.json

Pour les pays, OWID ne détaille pas toujours les biocarburants et les autres
renouvelables : « Autres » y est donc le bas-carbone total moins le nucléaire,
l'hydraulique, l'éolien et le solaire.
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

    # Pays : utilisés par le filtre pays du tableau de bord.
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {iso: p["nom"] for iso, p in carte["pays"].items()} | carte["sans_donnees"]
    quatre = ["nuclear", "hydro", "wind", "solar"]
    colonnes = [f"{c}_energy_twh" for c in ["coal", "oil", "gas", *quatre]] + ["low_carbon_energy_twh", "fossil_fuels_energy_twh"]
    pays = df[df.iso_code.notna() & ~df.iso_code.astype(str).str.startswith("OWID") & df.year.between(DEBUT, FIN)]
    sortie["pays"] = {}
    for iso, d in pays.groupby("iso_code"):
        d = d.set_index("year")
        if len(d) != FIN - DEBUT + 1 or d[colonnes].isna().any().any():
            continue
        t = pd.DataFrame({k: d[f"{c[0]}_energy_twh"] for k, c in {**FOSSILES, **BAS_CARBONE}.items() if k != "autres"})
        t["autres"] = d.low_carbon_energy_twh - d[[f"{c}_energy_twh" for c in quatre]].sum(axis=1)
        if t["autres"].min() < -1 or (t[list(FOSSILES)].sum(axis=1) - d.fossil_fuels_energy_twh).abs().max() >= 1:
            continue
        t["autres"] = t["autres"].clip(lower=0)
        sortie["pays"][iso] = {"nom": noms.get(iso, d.country.iloc[0]), **{
            str(an): {k: round(v, 1) for k, v in ligne.items()} for an, ligne in t.to_dict("index").items()}}
    print(len(sortie["pays"]), "pays avec toutes les sources")

    (DATA / "cascade.json").write_text(json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ok data/cascade.json")


if __name__ == "__main__":
    main()
