"""Scène 5 (importations) et scène 6 (fiche d'un pays).

Entrées : data/raw/owid_energy.csv, owid_co2.csv, banque_mondiale_pib.csv
          data/carte.json (noms français : lancer preparer_carte.py avant)
Sorties : data/importations.json, data/fiches.json
Usage   : python scripts/preparer_fin.py
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
RAW = DATA / "raw"
DEBUT, FIN = 2000, 2024
NB_EMETTEURS = 20
SOL, CONSO = "co2_per_capita", "consumption_co2_per_capita"
# Les deux échelles du récit : nom chez OWID et code à la Banque mondiale.
ENSEMBLES = {"MONDE": ("Monde", "World", "WLD"), "UE27": ("UE à 27", "European Union (27)", "EUU")}


def ecrire(nom, contenu):
    (DATA / nom).write_text(
        json.dumps(contenu, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))["pays"]
    energie = pd.read_csv(RAW / "owid_energy.csv", low_memory=False)
    co2 = pd.read_csv(RAW / "owid_co2.csv")
    pib = pd.read_csv(RAW / "banque_mondiale_pib.csv")
    for cle, (_, nom_owid, code_bm) in ENSEMBLES.items():
        energie.loc[energie.country == nom_owid, "iso_code"] = cle
        co2.loc[co2.country == nom_owid, "iso_code"] = cle
        pib.loc[pib.iso_code == code_bm, "iso_code"] = cle

    # Scène 5 : CO2 émis sur place et CO2 lié à la consommation
    d = co2[co2.year == FIN].dropna(subset=["iso_code"]).set_index("iso_code")

    def ligne(iso, nom, **plus):
        sol, conso = d.loc[iso, SOL], d.loc[iso, CONSO]
        assert pd.notna(sol) and pd.notna(conso), iso
        return {"iso": iso, "nom": nom, "sol": round(sol, 3), "conso": round(conso, 3), **plus}

    def groupe(isos, ensemble):
        lignes = sorted((ligne(i, carte[i]["nom"]) for i in isos), key=lambda l: -l["sol"])
        return lignes + [ligne(ensemble, ENSEMBLES[ensemble][0], reference=True)]

    ue = [i for i, p in carte.items() if p["ue"]]
    assert len(ue) == 27
    gros = list(d[d.index.isin(carte)].nlargest(NB_EMETTEURS, "co2").index)
    ecrire("importations.json", {"annee": FIN, "monde": groupe(gros, "MONDE"), "ue": groupe(ue, "UE27")})

    # Scène 6 : quatre séries par pays, plus les deux ensembles
    annees = list(range(DEBUT, FIN + 1))
    sources = {
        "elec": (energie, "low_carbon_electricity_share_pct", 1),
        "fossile": (energie, "fossil_fuels_energy_twh", 1),
        "propre": (energie, "low_carbon_energy_twh", 1),
        "sol": (co2, SOL, 3),
        "conso": (co2, CONSO, 3),
        "pib": (pib, "gdp_per_capita_ppp", 0),
    }
    tables = {cle: df[df.iso_code.notna() & df.year.isin(annees)]
              .pivot(index="iso_code", columns="year", values=col).reindex(columns=annees).round(dec)
              for cle, (df, col, dec) in sources.items()}
    noms = {cle: nom for cle, (nom, _, _) in ENSEMBLES.items()}
    noms |= {i: p["nom"] for i, p in carte.items()
             if i in d.index and (d.population[i] > 1_000_000 or p["ue"])}
    fiches = {}
    for iso, nom in noms.items():
        fiche = {"nom": nom}
        for cle, t in tables.items():
            if iso in t.index and t.loc[iso].notna().any():
                fiche[cle] = [None if pd.isna(v) else v for v in t.loc[iso]]
        # Sans les deux séries d'énergie, la comparaison n'a pas de sens.
        if not ("fossile" in fiche and fiche["fossile"][-1] is not None and "propre" in fiche):
            fiche.pop("fossile", None)
            fiche.pop("propre", None)
        fiches[iso] = fiche
    ecrire("fiches.json", {"annees": annees, "fiches": fiches})

    # Chiffres cités dans le texte de la page : à relire si les données changent.
    part = d.co2[gros].sum() / d.co2["MONDE"]
    print(f"{NB_EMETTEURS} premiers émetteurs : {part:.0%} du CO2 mondial")
    print("UE, pays où le CO2 consommé dépasse le CO2 émis sur place :",
          sum(d.loc[i, CONSO] > d.loc[i, SOL] for i in ue), "sur 27")
    for iso in ("CHN", "USA", "GBR", "FRA", "SWE", "BEL", "POL", "MLT", "UE27"):
        print(iso, round(d.loc[iso, SOL], 1), "->", round(d.loc[iso, CONSO], 1),
              "| échange net", round(d.loc[iso, "trade_co2"]), "Mt")
    s = co2[co2.iso_code == "UE27"].set_index("year")
    print(f"UE depuis {DEBUT} :", {c: f"{s[c][FIN] / s[c][DEBUT] - 1:.0%}" for c in (SOL, CONSO)})
    print(len(fiches), "fiches, dont", sum("fossile" in f for f in fiches.values()), "avec l'énergie totale")


if __name__ == "__main__":
    main()
