"""Scène « D'où vient l'énergie ? » : part du fossile importé, 2000-2024.

Entrées : data/raw/owid_energy.csv
          data/carte.json (noms français : lancer preparer_carte.py avant)
Sortie  : data/dependance.json
Usage   : python scripts/preparer_dependance.py

Pour chaque pays et chaque année, l'énergie consommée est coupée en trois :
  fossile importé  = max(0, consommation fossile − production fossile)
  fossile local    = consommation fossile − fossile importé
  bas-carbone      = consommation bas-carbone, comptée comme produite sur place
Chaque morceau est exprimé en % de toute l'énergie consommée.
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
DEBUT, FIN = 2000, 2024
NB_MONDE = 20
PRODUCTION = ["coal_production_twh", "oil_production_twh", "gas_production_twh"]
FOSSILE, PROPRE = "fossil_fuels_energy_twh", "low_carbon_energy_twh"
UE_OWID = "European Union (27)"
# L'Estonie produit son énergie avec du schiste bitumineux, absent des colonnes de production.
EXCLUS = {"EST"}


def main():
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {iso: p["nom"] for iso, p in carte["pays"].items()} | carte["sans_donnees"]
    ue = {iso for iso, p in carte["pays"].items() if p["ue"]}

    df = pd.read_csv(DATA / "raw" / "owid_energy.csv", low_memory=False)
    df = df[df.year.between(DEBUT, FIN)]
    df.loc[df.country == UE_OWID, "iso_code"] = "UE27"
    df = df[df.iso_code.notna()].set_index(["iso_code", "year"])
    colonnes = PRODUCTION + [FOSSILE, PROPRE]
    annees = list(range(DEBUT, FIN + 1))

    def complet(iso):
        try:
            return bool(df.loc[iso].reindex(annees)[colonnes].notna().all().all())
        except KeyError:
            return False

    def ligne(iso, nom, **plus):
        d = df.loc[iso].reindex(annees)
        production = d[PRODUCTION].sum(axis=1)
        total = d[FOSSILE] + d[PROPRE]
        importe = (d[FOSSILE] - production).clip(lower=0)
        pct = lambda s: [round(float(v), 1) for v in 100 * s / total]
        return {"iso": iso, "nom": nom,
                "importe": pct(importe), "local": pct(d[FOSSILE] - importe), "propre": pct(d[PROPRE]),
                # Pour les exportateurs : production en % de leur consommation fossile.
                "production": [round(float(v)) for v in 100 * production / d[FOSSILE]],
                **plus}

    candidats = [iso for iso in noms if complet(iso) and iso not in EXCLUS]
    gros = sorted(candidats, key=lambda i: -df.loc[(i, FIN), FOSSILE])[:NB_MONDE]
    europeens = [iso for iso in candidats if iso in ue]
    print("UE absents :", sorted(ue - set(europeens)))

    reference = ligne("UE27", "UE à 27", reference=True)
    sortie = {"debut": DEBUT, "fin": FIN}
    for cle, isos in (("monde", gros), ("ue", europeens)):
        lignes = [ligne(i, noms[i]) for i in isos]
        lignes.sort(key=lambda l: (-l["importe"][-1], -l["local"][-1]))
        sortie[cle] = lignes + [reference]

    (DATA / "dependance.json").write_text(
        json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Chiffres cités dans le texte de la page : à relire si les données changent.
    def resume(l, i):
        fossile = l["importe"][i] + l["local"][i]
        part = l["importe"][i] / fossile if fossile else 0
        return (f"importé {l['importe'][i]:5.1f} local {l['local'][i]:5.1f} propre {l['propre'][i]:5.1f} "
                f"| fossile importé à {part:4.0%} | production/conso {l['production'][i]} %")
    for cle in ("monde", "ue"):
        print(cle)
        for l in sortie[cle]:
            print(f"  {l['iso']:5} 2000: {resume(l, 0)}\n        2024: {resume(l, -1)}")
    imp = [l for l in sortie["ue"][:-1]]
    print("UE : fossile importé à plus de 80 % dans",
          sum(l["importe"][-1] / (l["importe"][-1] + l["local"][-1]) > 0.8 for l in imp), "pays sur", len(imp))
    print("ok data/dependance.json")


if __name__ == "__main__":
    main()
