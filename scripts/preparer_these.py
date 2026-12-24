"""Page « Thèse » : chaîne d'approvisionnement, test du remplacement, point de départ du simulateur.

Entrées : data/raw/owid_energy.csv, ember_electricite.csv, owid_prix_solaire.csv
          data/raw/atlas/ (réponses de l'API de l'Atlas, demandées si absentes)
          data/mineraux.json, technologies.json, bulles.json, fiches.json
          scripts/sources/aie_materiaux_2021.csv (graphique public de l'AIE,
          totaux lus sur les barres et arrondis à la centaine, CC BY 4.0 :
          https://www.iea.org/data-and-statistics/charts/minerals-used-in-clean-energy-technologies-compared-to-other-power-generation-sources)
Sortie  : data/these.json
Usage   : python scripts/preparer_these.py   (en dernier)

Cette page va jusqu'en 2025, dernière année des sources, alors que le reste du
site s'arrête en 2024 : 2025 est l'année où le résultat change pour l'électricité.
"""
import csv
import json

import pandas as pd

from preparer_technologies import DATA, PRODUITS, demander, numero

DEBUT, FIN = 2000, 2025
LIEUX = {"MONDE": ("World", "World"), "UE27": ("European Union (27)", "EU"),
         "CHN": ("China", "China"), "IND": ("India", "India"), "USA": ("United States", "United States")}
ACHATS = (2022, 2024)


def lire_json(nom):
    return json.loads((DATA / nom).read_text(encoding="utf-8"))


def main():
    fiches = lire_json("fiches.json")["fiches"]
    ember = pd.read_csv(DATA / "raw" / "ember_electricite.csv", low_memory=False)
    owid = pd.read_csv(DATA / "raw" / "owid_energy.csv", low_memory=False)
    annees = list(range(DEBUT, FIN + 1))

    # 1. Fossile et bas-carbone, année par année, pour les deux périmètres.
    bilans = {"electricite": {}, "energie": {}}
    for iso, (nom_owid, nom_ember) in LIEUX.items():
        e = ember[ember.Area == nom_ember].pivot_table(index="Year", columns="Electricity source",
                                                      values="Generation (TWh)", aggfunc="first").reindex(annees)
        if e.empty or e["Fossil"].isna().all():
            raise RuntimeError(f"Ember : {nom_ember} introuvable")
        o = owid[owid.country == nom_owid].set_index("year").reindex(annees)
        for cle, f, p in (("electricite", e["Fossil"], e["Clean"]),
                          ("energie", o["fossil_fuels_energy_twh"], o["low_carbon_energy_twh"])):
            if f.isna().any() or p.isna().any():
                raise RuntimeError(f"{cle} {iso} : années manquantes")
            bilans[cle][iso] = {"fossile": [round(float(v), 1) for v in f], "propre": [round(float(v), 1) for v in p]}

    # 2. Prix des panneaux et électricité solaire mondiale.
    prix = pd.read_csv(DATA / "raw" / "owid_prix_solaire.csv").set_index("Year")["Solar PV module cost"]
    solaire = ember[(ember.Area == "World") & (ember["Electricity source"] == "Solar")].set_index("Year")["Generation (TWh)"]
    courbe = [{"annee": a, "prix": round(float(prix[a]), 3), "twh": round(float(solaire[a]), 1)} for a in annees]

    # 3. Part de la Chine à chaque étape.
    mineraux = {m["nom"]: m["part"] for m in lire_json("mineraux.json")["mineraux"] if m["iso"] == "CHN"}
    techno = lire_json("technologies.json")["produits"]
    def export(cle):
        flux = techno[cle]["monde"]["2024"]
        return round(100 * sum(f["v"] for f in flux if f["de"] == "CHN") / sum(f["v"] for f in flux))
    chine = ember[(ember.Area == "China") & (ember.Year == 2024)].set_index("Electricity source")["Generation (TWh)"]
    monde = ember[(ember.Area == "World") & (ember.Year == 2024)].set_index("Electricity source")["Generation (TWh)"]
    chaine = [
        {"etape": "Raffiner", "nom": "Graphite", "part": mineraux["Graphite"]},
        {"etape": "Raffiner", "nom": "Silicium métal", "part": mineraux["Silicium métal"]},
        {"etape": "Raffiner", "nom": "Lithium", "part": mineraux["Lithium"]},
        {"etape": "Vendre", "nom": "Panneaux solaires", "part": export("solaire")},
        {"etape": "Vendre", "nom": "Batteries", "part": export("batteries")},
        {"etape": "Produire", "nom": "Électricité solaire", "part": round(100 * chine["Solar"] / monde["Solar"])},
        {"etape": "Produire", "nom": "Électricité au charbon", "part": round(100 * chine["Coal"] / monde["Coal"]), "fossile": True},
    ]
    with open(DATA.parent / "scripts" / "sources" / "aie_materiaux_2021.csv", encoding="utf-8") as f:
        materiaux = [{"nom": l["technologie"], "groupe": l["groupe"], "kg": int(l["kg_par_mw"])} for l in csv.DictReader(f)]

    # 4. Panneaux achetés à l'étranger et solaire gagné, par habitant.
    pays = demander("pays", "{ locationCountry { countryId iso3Code } }")["data"]["locationCountry"]
    iso_de = {numero(p["countryId"]): p["iso3Code"] for p in pays}
    achats = {}
    for code, pid in PRODUITS["solaire"]["codes"].items():
        r = demander(f"{code}_achats", f"{{ countryProductYear(productClass: HS22, productLevel: 6, productId: {pid}, "
                                       f"yearMin: {ACHATS[0]}, yearMax: {ACHATS[1]}) {{ countryId year importValue }} }}")
        for l in r["data"]["countryProductYear"]:
            iso = iso_de.get(numero(l["countryId"]))
            achats[iso] = achats.get(iso, 0) + (l["importValue"] or 0)
    e = ember[(ember["Electricity source"] == "Solar") & ember["ISO 3 code"].notna()].set_index(["ISO 3 code", "Year"])["Generation (TWh)"]
    bulles = lire_json("bulles.json")
    i = bulles["annees"].index(ACHATS[1])
    points = []
    for iso, valeur in achats.items():
        p = bulles["pays"].get(iso)
        if iso == "CHN" or not p or iso not in fiches or (iso, 2021) not in e.index or (iso, 2024) not in e.index:
            continue
        pop = p["pop"][i]
        gain = float(e[(iso, 2024)] - e[(iso, 2021)])
        if not pop or valeur <= 0 or gain <= 0:
            continue
        points.append({"iso": iso, "nom": fiches[iso]["nom"], "ue": bool(p.get("ue")), "pop": pop,  # millions
                       "achats": round(valeur / 1e6, 1), "gain": round(gain, 3)})
    json.dump({"debut": DEBUT, "fin": FIN, "bilans": bilans, "solaire": courbe, "chaine": chaine,
               "materiaux": materiaux, "achats": points},
              open(DATA / "these.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    # Chiffres cités sur la page.
    for cle in bilans:
        for iso in LIEUX:
            b = bilans[cle][iso]
            f, p = b["fossile"], b["propre"]
            for a, z in ((15, 24), (24, 25)):
                dt, dp = f[z] + p[z] - f[a] - p[a], p[z] - p[a]
                print(f"{cle:12} {iso:6} {DEBUT + a}-{DEBUT + z} demande {dt:+8.0f} bas-carbone {dp:+8.0f} fossile {f[z] - f[a]:+8.0f}"
                      + (f" | couvre {100 * dp / dt:.0f} %" if dt > 0 else ""))
    print(courbe[10], courbe[-1], chaine, sep="\n")
    print(len(points), "pays ;", points[:2])
    print("ok data/these.json")


if __name__ == "__main__":
    main()
