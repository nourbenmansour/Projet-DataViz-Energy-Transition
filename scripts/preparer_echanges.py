"""Échanges d'énergie entre pays : pétrole, gaz, charbon, panneaux et batteries.

Entrées : data/raw/atlas/hs92_*.json (telecharger_fossiles.py), data/raw/echanges/ (telecharger_echanges.py)
          data/fiches.json, data/carte.json, data/flux.json (noms des pays)
Sortie  : data/echanges.json
Usage   : python scripts/preparer_echanges.py

Un jeu s'appelle « produit|échelle|pas ». Chaque flux est [vendeur, acheteur, voie, valeurs],
la voie étant b (bateau) ou t (tuyau). Les unités changent d'une source à l'autre : elles ne se comparent pas.
"""
import json

import pandas as pd

from preparer_technologies import DATA
from telecharger_echanges import UE
from telecharger_fossiles import ANNEES, PRODUITS, pays, totaux, vendeurs, ventes

RAW = DATA / "raw" / "echanges"
E_ISO2 = {"EL": "GRC", "UK": "GBR", "XK": "XKX"}
M49 = {842: "USA", 251: "FRA", 699: "IND", 579: "NOR", 757: "CHE", 381: "ITA", 344: "HKG", 490: "TWN"}


def codes():
    formes = json.loads((DATA / "raw" / "natural_earth_50m.geojson").read_text(encoding="utf-8"))["features"]
    iso2, m49, noms = dict(E_ISO2), dict(M49), {}
    for p in (f["properties"] for f in formes):
        iso = p["ISO_A3_EH"] if p["ISO_A3_EH"] != "-99" else p["ADM0_A3"]
        iso2.setdefault(p["ISO_A2_EH"], iso)
        if p["ISO_N3"].isdigit():
            m49.setdefault(int(p["ISO_N3"]), iso)
        for n in (p["NAME_EN"], p["NAME_LONG"], p["NAME"]):
            noms.setdefault(n, iso)
    return iso2, m49, noms


def garder(series, seuil, d):
    """Garde les flux dont la plus grande valeur dépasse le seuil, les plus gros d'abord."""
    f = [[de, vers, voie, [round(v, d) or 0 for v in s]] for (de, vers, voie), s in series.items() if de and vers and de != vers and max(s) >= seuil]
    return sorted(f, key=lambda x: -sum(x[3]))


def fossiles_monde():
    iso, jeux = pays(), {}
    annees = list(range(ANNEES[0], ANNEES[1] + 1))
    for produit, parties in {"petrole": ["petrole"], "charbon": ["charbon"], "gaz": ["gnl", "gazoduc"]}.items():
        series, total = {}, [0.0] * len(annees)
        for partie in parties:
            voie = "t" if PRODUITS[partie][3] == "tuyau" else "b"
            for _, an, v in totaux(partie):
                total[an - annees[0]] += v / 1e9
            for v in vendeurs(partie):
                for vers, an, x in ventes(partie, v, iso):
                    series.setdefault((iso[v], vers, voie), [0.0] * len(annees))[an - annees[0]] += x / 1e9
        flux = garder(series, 1 if produit == "petrole" else 0.3, 2)
        jeux[f"{produit}|monde|annee"] = {"periodes": [str(a) for a in annees], "unite": "Md$", "flux": flux, "total": [round(t, 1) for t in total]}
        print(produit, len(flux), "flux ; montré en 2024 :", round(sum(f[3][-1] for f in flux)), "sur", round(total[-1]), "Md$ ;",
              [(f[0], f[1], f[3][-1]) for f in sorted(flux, key=lambda f: -f[3][-1])[:4]])
    return jeux


def lire_eurostat(fichier):
    d = json.loads(fichier.read_text(encoding="utf-8"))
    axes = [sorted(d["dimension"][i]["category"]["index"], key=d["dimension"][i]["category"]["index"].get) for i in d["id"]]
    for k, v in d["value"].items():
        k, place = int(k), {}
        for nom, axe in reversed(list(zip(d["id"], axes))):
            place[nom] = axe[k % len(axe)]
            k //= len(axe)
        yield place, v


def eurostat(iso2):
    jeux = {}
    for produit, unite, diviseur, seuil, d in [("gaz", "TWh", 3600, 0.5, 2), ("petrole", "Mt", 1000, 0.1, 2)]:
        brut, declare = {}, {}
        for geo in UE:
            for p, v in lire_eurostat(RAW / f"{produit}_{geo}.json"):
                if p["partner"] == "TOTAL":
                    declare.setdefault(p["time"], set()).add(geo)
                brut[(geo, p["partner"], p["siec"], p["time"])] = v / diviseur
        # Le dernier mois n'est gardé que si presque tous les pays l'ont déclaré.
        habituel = pd.Series({m: len(g) for m, g in declare.items()}).sort_index()
        mois = [m for m in habituel.index if habituel[m] >= habituel.median() - 1]
        mois = [m for m in habituel.index if m <= max(mois)]
        rang = {m: i for i, m in enumerate(mois)}
        series, flou = {}, [0.0] * len(mois)
        for (geo, partenaire, siec, m), v in brut.items():
            if m not in rang:
                continue
            if partenaire in ("NSP", "ASI_NME_OTH", "EUR_OTH", "AFR_OTH", "ASI_OTH", "AME_OTH") and siec != "G3200":
                flou[rang[m]] += v
            if partenaire not in iso2:
                continue
            de, vers = iso2[partenaire], iso2[geo]
            zero = [0.0] * len(mois)
            if siec == "G3000":  # tout le gaz ; on en retire plus bas le gaz liquéfié
                series.setdefault((de, vers, "t"), zero)[rang[m]] += v
            elif siec == "G3200":
                series.setdefault((de, vers, "b"), zero)[rang[m]] += v
                series.setdefault((de, vers, "t"), [0.0] * len(mois))[rang[m]] -= v
            else:
                series.setdefault((de, vers, "b"), zero)[rang[m]] += v
        flux = garder(series, seuil, d)
        jeux[f"{produit}|ue|mois"] = {"periodes": mois, "unite": unite, "flux": flux, "imprecis": [round(x, 1) for x in flou]}
        extra = [f for f in flux if f[0] not in {iso2[g] for g in UE}]
        for an in ("2021", "2024"):
            s = {}
            for f in extra:
                s[f[0]] = s.get(f[0], 0) + sum(v for v, m in zip(f[3], mois) if m[:4] == an)
            print(produit, "UE", an, unite, sorted(((round(v), k) for k, v in s.items()), reverse=True)[:7], "imprécis", round(sum(x for x, m in zip(flou, mois) if m[:4] == an)))
        print(produit, "UE :", mois[0], "à", mois[-1], len(flux), "flux")
    return jeux


def chine(m49, noms):
    t = pd.read_csv(RAW / "ember_panneaux.csv")
    t = t[(t["Area type"] == "Country or economy") & t["Commodity type"].isin(["Panels", "Cells"])]
    connus = noms | {"Hong Kong": "HKG", "Taiwan": "TWN", "Turkiye": "TUR", "Türkiye": "TUR", "Czechia": "CZE", "Russian Federation (the)": "RUS",
                     "Netherlands (the)": "NLD", "Cote d'Ivoire": "CIV", "Congo (DRC)": "COD", "The Philippines": "PHL", "Viet Nam": "VNM", "Hong Kong (SAR of China)": "HKG",
                     "Tanzania (the United Republic of)": "TZA", "Bosnia Herzegovina": "BIH", "Congo": "COG"}
    t = t.assign(iso=t.Area.map(connus))
    perdus = t[t.iso.isna()].groupby("Area")["Capacity (MW)"].sum().sort_values(ascending=False)
    print("panneaux sans code pays :", dict(perdus.head(6).round()))
    mois = sorted(m[:7] for m in t.Date.unique())
    rang = {m: i for i, m in enumerate(mois)}
    series = {}
    connu = t[t.iso.notna()]
    for iso, date, mw in zip(connu.iso, connu.Date, connu["Capacity (MW)"].fillna(0)):
        series.setdefault(("CHN", iso, "b"), [0.0] * len(mois))[rang[date[:7]]] += mw / 1000
    total = t.groupby(t.Date.str[:7])["Capacity (MW)"].sum() / 1000
    panneaux = {"periodes": mois, "unite": "GW", "flux": garder(series, 0.03, 3), "total": [round(total[m], 2) for m in mois]}
    fichiers = sorted(RAW.glob("batteries_*.json"))
    mois = [f"{f.stem[10:14]}-{f.stem[14:16]}" for f in fichiers]
    series, total = {}, []
    for i, f in enumerate(fichiers):
        somme = 0
        for l in json.loads(f.read_text(encoding="utf-8"))["data"]:
            if l["partner2Code"] or l["motCode"] or l["customsCode"] != "C00":
                continue
            if l["partnerCode"] == 0:
                somme = l["primaryValue"] / 1e9
            elif m49.get(l["partnerCode"]):
                series.setdefault(("CHN", m49[l["partnerCode"]], "b"), [0.0] * len(mois))[i] += l["primaryValue"] / 1e9
        total.append(round(somme, 2))
    batteries = {"periodes": mois, "unite": "Md$", "flux": garder(series, 0.01, 3), "total": total}
    for nom, j in (("panneaux", panneaux), ("batteries", batteries)):
        par_an = {a: round(sum(v for v, m in zip(j["total"], j["periodes"]) if m[:4] == a), 1) for a in ("2022", "2023", "2024", "2025") if any(m[:4] == a for m in j["periodes"])}
        print(nom, j["periodes"][0], j["periodes"][-1], len(j["flux"]), "flux ;", par_an, j["unite"], "; mois vides :", [m for m, v in zip(j["periodes"], j["total"]) if not v])
    return {"solaire|monde|mois": panneaux, "batteries|monde|mois": batteries}


def main():
    iso2, m49, noms = codes()
    jeux = fossiles_monde() | eurostat(iso2) | chine(m49, noms)
    fiches = json.loads((DATA / "fiches.json").read_text(encoding="utf-8"))["fiches"]
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    connus = carte["sans_donnees"] | {i: p["nom"] for i, p in carte["pays"].items()} | {i: f["nom"] for i, f in fiches.items()} \
        | json.loads((DATA / "flux.json").read_text(encoding="utf-8"))["noms"]
    utiles = {x for j in jeux.values() for f in j["flux"] for x in f[:2]}
    print("sans nom :", sorted(utiles - set(connus)))
    for j in jeux.values():
        j["flux"] = [f for f in j["flux"] if f[0] in connus and f[1] in connus]
    sortie = {"noms": {i: connus[i] for i in sorted(utiles) if i in connus}, "jeux": jeux}
    (DATA / "echanges.json").write_text(json.dumps(sortie, ensure_ascii=False, separators=(",", ":")).replace(".0,", ",").replace(".0]", "]"), encoding="utf-8")
    print("ok data/echanges.json", (DATA / "echanges.json").stat().st_size // 1000, "ko")


if __name__ == "__main__":
    main()
