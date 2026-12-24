"""Séries fines : électricité échangée chaque jour, CO2 de chaque jour, électricité de chaque mois.

Entrées : data/raw/echanges/ (telecharger_echanges.py), data/raw/owid_co2.csv (population)
Sorties : data/electricite-jour.json  flux nets entre pays d'Europe, en dixièmes de GWh par jour
          data/co2-jour.json          CO2 en dixièmes de kg par habitant et par jour
          data/electricite-mois.json  part bas-carbone (%) et CO2 par kWh, par mois
Usage   : python scripts/preparer_quotidien.py
"""
import json

import numpy as np
import pandas as pd

from preparer_technologies import DATA
from telecharger_echanges import JOURS_ELEC, PAYS_ELEC

RAW = DATA / "raw" / "echanges"
NOMS = {"Albania": "ALB", "Austria": "AUT", "Belgium": "BEL", "Bosnia-Herzegovina": "BIH", "Bulgaria": "BGR", "Croatia": "HRV",
        "Czech Republic": "CZE", "Denmark": "DNK", "Estonia": "EST", "Finland": "FIN", "France": "FRA", "Germany": "DEU", "Greece": "GRC",
        "Hungary": "HUN", "Ireland": "IRL", "Italy": "ITA", "Kosovo": "XKX", "Latvia": "LVA", "Lithuania": "LTU", "Luxembourg": "LUX",
        "Malta": "MLT", "Moldova": "MDA", "Montenegro": "MNE", "Morocco": "MAR", "Netherlands": "NLD", "North Macedonia": "MKD",
        "Northern Ireland": "GBR", "Norway": "NOR", "Poland": "POL", "Portugal": "PRT", "Romania": "ROU", "Russia": "RUS", "Belarus": "BLR",
        "Serbia": "SRB", "Slovakia": "SVK", "Slovenia": "SVN", "Spain": "ESP", "Sweden": "SWE", "Switzerland": "CHE", "Turkey": "TUR",
        "Ukraine": "UKR", "United Kingdom": "GBR", "Brazil": "BRA", "China": "CHN", "Cyprus": "CYP", "India": "IND", "Japan": "JPN",
        "Russian Federation": "RUS", "United States": "USA", "EU27": "UE27", "WORLD": "MONDE"}
CODES = dict(zip(PAYS_ELEC, "DEU FRA ITA AUT HUN SWE GBR NOR ESP CZE POL EST LVA ROU BGR GRC SRB HRV MNE BEL SVK IRL".split()))


def ecrire(nom, objet):
    (DATA / nom).write_text(json.dumps(objet, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ok", nom, (DATA / nom).stat().st_size // 1000, "ko")


def electricite():
    jours = pd.date_range(*JOURS_ELEC)
    base = int(jours[0].timestamp()) - 3600  # minuit, heure d'hiver d'Europe centrale
    paires, inconnus = {}, set()
    for code in PAYS_ELEC:
        f = RAW / f"elec_{code}.json"
        if not f.exists():
            print("absent :", f.name)
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        t = np.array(d["unix_seconds"])
        heures = np.append(np.diff(t), 3600) / 3600
        heures[heures > 1] = 1  # un trou dans les données ne compte pas double
        jour = (t - base) // 86400
        bon = (jour >= 0) & (jour < len(jours))
        ici = {}
        for c in d["countries"]:
            if c["name"] == "sum":
                continue
            autre = NOMS.get(c["name"])
            if not autre:
                inconnus.add(c["name"])
                continue
            if autre == CODES[code]:
                continue
            gw = np.array([np.nan if x is None else x for x in c["data"]], float)
            s = np.bincount(jour[bon], np.nan_to_num(gw * heures)[bon], len(jours))
            ici[autre] = ici.get(autre, 0) + s
        for autre, s in ici.items():  # positif : le pays reçoit
            paires.setdefault(tuple(sorted((CODES[code], autre))), {})[CODES[code]] = s
    sortie, ecarts = [], []
    for (a, b), vues in sorted(paires.items()):
        # Une frontière vue des deux côtés : on garde la première, l'autre sert de contrôle.
        net = -vues[a] if a in vues else vues[b]
        if len(vues) == 2:
            ecarts.append((round(abs((-vues[a]).sum() - vues[b].sum()) / 1000, 2), a, b))
        if np.abs(net).sum() > 20:
            sortie.append([a, b, [int(x) for x in np.round(net * 10)]])
    print("noms inconnus :", inconnus, "; écarts entre les deux côtés (TWh) :", sorted(ecarts, reverse=True)[:4])
    solde = {}
    for a, b, v in sortie:
        for an in range(2022, 2026):
            x = sum(v[i] for i in np.flatnonzero(jours.year == an)) / 10000
            solde[(a, an)] = solde.get((a, an), 0) + x
            solde[(b, an)] = solde.get((b, an), 0) - x
    print("ventes nettes (TWh) :", {p: [round(solde[(p, an)], 1) for an in range(2022, 2026)] for p in ("FRA", "DEU", "ITA", "SWE", "GBR")})
    print(len(sortie), "frontières ; jours vides :", int((np.abs(np.array([v for _, _, v in sortie])).sum(0) == 0).sum()))
    ecrire("electricite-jour.json", {"debut": JOURS_ELEC[0], "jours": len(jours), "paires": sortie})


def co2():
    t = pd.read_csv(RAW / "carbon_monitor.csv", usecols=["country", "date", "sector", "value"])
    t = t[t.sector != "International Aviation"]
    t["iso"] = t.country.map(NOMS)
    print("CO2 sans code :", set(t[t.iso.isna()].country))
    t["date"] = pd.to_datetime(t.date, dayfirst=True)
    s = t[t.iso.notna()].pivot_table(index="date", columns="iso", values="value", aggfunc="sum").asfreq("D")
    pop = pd.read_csv(DATA / "raw" / "owid_co2.csv", usecols=["country", "iso_code", "year", "population"])
    pop["iso"] = pop.iso_code.where(pop.iso_code.notna(), pop.country.map({"World": "MONDE", "European Union (27)": "UE27"}))
    pop = pop[pop.iso.isin(s.columns)].sort_values("year").groupby("iso").population.last()
    kg = s * 1e9 / pop[s.columns]
    an = (s["2024-01-01":"2024-12-31"].sum() * 1e6 / pop[s.columns]).round(1)
    print("tonnes par habitant en 2024 :", an[["MONDE", "UE27", "FRA", "USA", "CHN", "IND"]].to_dict(), "; trous :", int(s.isna().sum().sum()))
    ecrire("co2-jour.json", {"debut": str(s.index[0].date()), "jours": len(s), "pays": {i: [None if np.isnan(x) else int(round(x * 10)) for x in kg[i]] for i in kg}})


def mois():
    t = pd.read_csv(RAW / "ember_mois.csv", usecols=["Area", "ISO 3 code", "Date", "Electricity source", "Share of generation (%)", "Emissions intensity (gCO2e/kWh)"])
    t["iso"] = t["ISO 3 code"].where(t["ISO 3 code"].notna(), t.Area.map({"World": "MONDE", "EU": "UE27"}))
    t = t[t.iso.notna() & (t.Date >= "2015-01-01")]
    periodes = [str(p) for p in pd.period_range(t.Date.min()[:7], t.Date.max()[:7], freq="M")]
    rang, pays = {p: i for i, p in enumerate(periodes)}, {}
    for source, colonne, cle in [("Clean", "Share of generation (%)", "elec"), ("Total generation", "Emissions intensity (gCO2e/kWh)", "intensite")]:
        for iso, date, v in t[t["Electricity source"] == source][["iso", "Date", colonne]].itertuples(index=False):
            if not np.isnan(v):
                pays.setdefault(iso, {}).setdefault(cle, [None] * len(periodes))[rang[date[:7]]] = int(round(v))
    # Les derniers mois ne couvrent qu'une partie des pays : la série s'arrête quand la moitié manque.
    compte = [sum(p["elec"][i] is not None for p in pays.values() if "elec" in p) for i in range(len(periodes))]
    fin = max(i for i, n in enumerate(compte) if n >= 0.75 * max(compte)) + 1
    print("électricité par mois :", len(pays), "pays,", periodes[0], "à", periodes[fin - 1], "; France", pays["FRA"]["elec"][fin - 3:fin], "; monde présent :", "MONDE" in pays)
    ecrire("electricite-mois.json", {"periodes": periodes[:fin], "pays": {i: {k: v[:fin] for k, v in p.items()} for i, p in pays.items()}})


if __name__ == "__main__":
    co2()
    mois()
    electricite()
