"""Scène 1 (carte) : part bas-carbone de l'électricité par pays, 2000-2024.

Entrées : data/raw/owid_energy.csv, carte_50m.json, carte_110m.json,
          natural_earth_50m.geojson (codes ISO et noms français)
Sorties : data/carte.json, data/frontieres-50m.json, data/frontieres-110m.json
Usage   : python scripts/preparer_carte.py
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
RAW = DATA / "raw"
DEBUT, FIN = 2000, 2024
COL = "low_carbon_electricity_share_pct"
UE = set("AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX "
         "MLT NLD POL PRT ROU SVK SVN ESP SWE".split())

# Territoires sans code dans le fond de carte, rattachés selon l'ONU.
SANS_CODE = {"Kosovo": "XKX", "Somaliland": "SOM", "N. Cyprus": "CYP"}
# Polygones à détacher : (pays d'origine, destination, lon min, lon max, lat min, lat max)
DETACHER = [
    ("RUS", "UKR", 32.0, 36.8, 44.0, 46.3),    # Crimée
    ("FRA", "GUF", -55.0, -51.0, 2.0, 6.0),    # Guyane
    ("FRA", "GLP", -62.0, -60.9, 15.7, 16.7),  # Guadeloupe
    ("FRA", "MTQ", -61.4, -60.7, 14.3, 15.0),  # Martinique
    ("FRA", "REU", 55.0, 56.0, -21.6, -20.7),  # La Réunion
]
NOMS_AJOUTES = {"GUF": "Guyane", "GLP": "Guadeloupe", "MTQ": "Martinique",
                "REU": "La Réunion", "XKX": "Kosovo", "CHN": "Chine"}


def etendue(topo, polygone):
    """Boîte englobante (lon/lat) de l'anneau extérieur d'un polygone TopoJSON."""
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    xs, ys = [], []
    for i in polygone[0]:
        x = y = 0
        for dx, dy in topo["arcs"][i if i >= 0 else ~i]:
            x, y = x + dx, y + dy
            xs.append(x * sx + tx)
            ys.append(y * sy + ty)
    return min(xs), max(xs), min(ys), max(ys)


def preparer_frontieres(fichier, codes):
    topo = json.loads((RAW / fichier).read_text(encoding="utf-8"))
    pays = {}
    for g in topo["objects"]["countries"]["geometries"]:
        iso = codes.get(g.get("id")) or SANS_CODE.get(g["properties"]["name"])
        if iso is None or iso == "ATA":
            continue
        polygones = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        for p in polygones:
            dest = iso
            for origine, cible, x0, x1, y0, y1 in DETACHER:
                if iso == origine:
                    a, b, c, d = etendue(topo, p)
                    if a >= x0 and b <= x1 and c >= y0 and d <= y1:
                        dest = cible
            pays.setdefault(dest, []).append(p)
    topo["objects"] = {"pays": {"type": "GeometryCollection", "geometries": [
        {"type": "MultiPolygon", "id": iso, "arcs": arcs} for iso, arcs in pays.items()]}}
    return topo, set(pays)


def main():
    props = [f["properties"] for f in json.loads(
        (RAW / "natural_earth_50m.geojson").read_text(encoding="utf-8"))["features"]]
    codes = {p["ISO_N3_EH"]: p["ISO_A3_EH"] for p in props if p["ISO_N3_EH"] != "-99"}
    # Un territoire peut partager le code de son pays : le pays, trié en dernier, garde le nom.
    props.sort(key=lambda p: p["ADM0_A3"] == p["ISO_A3_EH"])
    noms = {p["ISO_A3_EH"]: p["NAME_FR"] for p in props if p["ISO_A3_EH"] != "-99"} | NOMS_AJOUTES

    iso_carte = set()
    for detail in ("50m", "110m"):
        topo, isos = preparer_frontieres(f"carte_{detail}.json", codes)
        iso_carte |= isos
        (DATA / f"frontieres-{detail}.json").write_text(
            json.dumps(topo, separators=(",", ":")), encoding="utf-8")

    df = pd.read_csv(RAW / "owid_energy.csv", low_memory=False)
    df.loc[df.country == "Kosovo", "iso_code"] = "XKX"
    df = df[df.year.between(DEBUT, FIN)]
    annees = list(range(DEBUT, FIN + 1))

    def serie(d):
        s = d.set_index("year")[COL].reindex(annees)
        return [None if pd.isna(v) else round(v, 1) for v in s]

    pays = {}
    for iso, d in df[df.iso_code.isin(iso_carte)].groupby("iso_code"):
        v = serie(d)
        if any(x is not None for x in v):
            pays[iso] = {"nom": noms[iso], "ue": iso in UE, "v": v}
    sans_donnees = {iso: noms[iso] for iso in sorted(iso_carte - set(pays))}
    sortie = {
        "annees": annees, "pays": pays, "sans_donnees": sans_donnees,
        "references": {"monde": serie(df[df.country == "World"]),
                       "ue": serie(df[df.country == "European Union (27)"])},
    }
    ue = [p["v"] for p in pays.values() if p["ue"]]
    assert len(ue) == 27 and all(None not in v for v in ue), "série incomplète dans l'UE"
    (DATA / "carte.json").write_text(json.dumps(sortie, ensure_ascii=False), encoding="utf-8")

    # Chiffres cités dans le texte de la page : à relire si les données changent.
    complets = [p["v"] for p in pays.values() if p["v"][0] is not None and p["v"][-1] is not None]
    for nom, l in (("monde", complets), ("ue", ue)):
        print(f"{nom}: {len(l)} pays, hausse {sum(v[-1] > v[0] for v in l)}, "
              f"baisse {sum(v[-1] < v[0] for v in l)}, "
              f"plus de 50 % : {sum(v[0] > 50 for v in l)} puis {sum(v[-1] > 50 for v in l)}")
    for i in "CHN USA IND JPN POL FRA BRA DNK EST PRT LUX MLT CYP".split():
        print(pays[i]["nom"], pays[i]["v"][0], pays[i]["v"][-1], end=" ; ")
    print()


if __name__ == "__main__":
    main()
