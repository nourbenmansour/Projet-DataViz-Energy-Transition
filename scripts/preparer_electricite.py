"""Mix électrique et intensité carbone de l'électricité, 2000-2024, d'après Ember.

Entrées : data/raw/ember_electricite.csv
          data/fiches.json (liste et noms des pays : lancer preparer_fin.py avant)
          data/raw/owid_energy.csv (seulement pour comparer les deux sources)
Sortie  : data/electricite.json
Usage   : python scripts/preparer_electricite.py

Pour chaque pays : la production de chaque source en TWh, et les gCO2e émis par
kWh produit. Ember compte tout le cycle de vie, y compris la fabrication.
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
DEBUT, FIN = 2000, 2024
SOURCES = {
    "charbon": ["Coal"], "petrole": ["Other fossil"], "gaz": ["Gas"],
    "nucleaire": ["Nuclear"], "hydraulique": ["Hydro"], "eolien": ["Wind"],
    "solaire": ["Solar"], "autres": ["Bioenergy", "Other renewables"],
}
ENSEMBLES = {"World": "MONDE", "EU": "UE27"}


def arrondi(v):
    return None if pd.isna(v) else round(float(v), 1 if v >= 100 else 2)


def main():
    fiches = json.loads((DATA / "fiches.json").read_text(encoding="utf-8"))["fiches"]
    df = pd.read_csv(DATA / "raw" / "ember_electricite.csv", low_memory=False)
    df["iso"] = df["ISO 3 code"].fillna(df["Area"].map(ENSEMBLES)).replace({"XKK": "XKX"})
    df = df[df.Year.between(DEBUT, FIN) & df.iso.isin(fiches)]
    annees = range(DEBUT, FIN + 1)
    production = df.pivot_table(index=["iso", "Year"], columns="Electricity source",
                                values="Generation (TWh)", aggfunc="first")
    intensite = df[df["Electricity source"] == "Total generation"].set_index(["iso", "Year"])["Emissions intensity (gCO2e/kWh)"]

    pays = {}
    for iso in fiches:
        if iso not in production.index.get_level_values(0):
            print("absent d'Ember :", iso)
            continue
        p = production.loc[iso].reindex(annees)
        connu = p["Total generation"].notna()
        pays[iso] = {
            "nom": fiches[iso]["nom"],
            # Une source absente d'une année connue vaut zéro ; une année inconnue reste vide.
            "mix": {cle: [arrondi(v) for v in p.reindex(columns=noms).sum(axis=1).where(connu)]
                    for cle, noms in SOURCES.items()},
            "intensite": [None if pd.isna(v) else round(float(v)) for v in intensite.loc[iso].reindex(annees)],
        }
        ecart = (p.reindex(columns=[n for l in SOURCES.values() for n in l]).sum(axis=1) - p["Total generation"]).abs()
        if (ecart > 0.02 * p["Total generation"] + 0.05).any():
            print("somme des sources différente du total :", iso)

    (DATA / "electricite.json").write_text(json.dumps(
        {"debut": DEBUT, "fin": FIN, "pays": pays}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Contrôle : la part bas-carbone d'Ember contre celle d'Our World in Data.
    owid = pd.read_csv(DATA / "raw" / "owid_energy.csv", low_memory=False)
    owid = owid.rename(columns={"iso_code": "iso", "year": "Year"}).set_index(["iso", "Year"])["low_carbon_electricity_share_pct"]
    propre = df[df["Electricity source"] == "Clean"].set_index(["iso", "Year"])["Share of generation (%)"]
    ecarts = (propre - owid[owid.index.isin(propre.index)]).abs().dropna()
    print(f"contrôle OWID : {len(ecarts)} valeurs, {100 * (ecarts <= 1).mean():.0f} % à moins d'un point")

    # Chiffres cités sur la page.
    for iso in ENSEMBLES.values():
        p = pays[iso]
        for an in (2000, 2015, FIN):
            v = {c: s[an - DEBUT] for c, s in p["mix"].items()}
            total = sum(v.values())
            print(iso, an, f"total {total:.0f} TWh, fossile {v['charbon'] + v['petrole'] + v['gaz']:.0f},",
                  f"intensité {p['intensite'][an - DEBUT]} g/kWh")
    print("ok data/electricite.json,", len(pays), "pays et ensembles")


if __name__ == "__main__":
    main()
