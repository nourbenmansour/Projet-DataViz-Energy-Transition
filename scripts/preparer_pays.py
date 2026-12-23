"""Scènes « Remplacer ou ajouter, pays par pays » et « Qui a passé son pic ? ».

Entrées : data/raw/owid_energy.csv
          data/carte.json (noms français : lancer preparer_carte.py avant)
Sorties : data/nuage.json (2015-2024), data/pic.json (2000-2024, record cherché depuis 1965)
Usage   : python scripts/preparer_pays.py
"""
import json
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parent.parent / "data"
DEBUT, FIN = 2015, 2024          # même période que la cascade
PIC_DEBUT = 1965                 # début des séries d'OWID : le record est cherché depuis
PIC_AFFICHE = 2000               # mais les courbes commencent en 2000, comme les autres graphiques
NB_MONDE = 30                    # les plus gros consommateurs
NB_PETITS_MULTIPLES = 11         # plus la référence (Monde ou UE) : 12 graphiques
STABLE = 2                       # moins de 2 points : stable, comme dans la fiche
REFERENCES = {"monde": ("World", "MONDE", "Monde"), "ue": ("European Union (27)", "UE27", "UE à 27")}


def main():
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {iso: p["nom"] for iso, p in carte["pays"].items()} | carte["sans_donnees"]
    ue = {iso for iso, p in carte["pays"].items() if p["ue"]}
    assert len(ue) == 27

    df = pd.read_csv(DATA / "raw" / "owid_energy.csv", low_memory=False)
    df = df[df.year.between(PIC_DEBUT, FIN)]
    fossile = df.pivot(index="year", columns="country", values="fossil_fuels_energy_twh")
    propre = df.pivot(index="year", columns="country", values="low_carbon_energy_twh")
    iso_vers_pays = (df[df.iso_code.notna() & ~df.iso_code.astype(str).str.startswith("OWID")]
                     .drop_duplicates("iso_code").set_index("iso_code").country)

    def complet(pays):
        periode = slice(DEBUT, FIN)
        return fossile[pays].loc[periode].notna().all() and propre[pays].loc[periode].notna().all()

    candidats = [iso for iso, pays in iso_vers_pays.items() if complet(pays)]
    total = {iso: fossile.at[FIN, iso_vers_pays[iso]] + propre.at[FIN, iso_vers_pays[iso]] for iso in candidats}
    groupes = {
        "monde": sorted(candidats, key=total.get, reverse=True)[:NB_MONDE],
        "ue": sorted((iso for iso in candidats if iso in ue), key=total.get, reverse=True),
    }
    print("UE sans données complètes :", sorted(ue - set(groupes["ue"])))

    # Nuage : variation depuis 2015, en % de toute l'énergie consommée en 2015.
    # Fossile et bas-carbone ont ainsi la même base et se comparent directement.
    def point(pays, iso, nom):
        f, p = fossile[pays].loc[DEBUT:FIN], propre[pays].loc[DEBUT:FIN]
        base = f[DEBUT] + p[DEBUT]
        return {"iso": iso, "nom": nom,
                "fossile": [round(100 * (v - f[DEBUT]) / base, 2) for v in f],
                "propre": [round(100 * (v - p[DEBUT]) / base, 2) for v in p],
                "energie": round(f[FIN] + p[FIN])}

    def sens(v):
        return "ajout" if v > STABLE else "remplacement" if v < -STABLE else "stable"

    nuage = {"debut": DEBUT, "fin": FIN, "stable": STABLE}
    for cle, isos in groupes.items():
        pays_ref, iso_ref, nom_ref = REFERENCES[cle]
        points = [point(iso_vers_pays[iso], iso, noms[iso]) for iso in isos]
        nuage[cle] = points + [{**point(pays_ref, iso_ref, nom_ref), "reference": True}]
        compte = pd.Series([sens(p["fossile"][-1]) for p in points]).value_counts().to_dict()
        print(f"nuage {cle} : {len(points)} pays, {compte}, référence fossile "
              f"{nuage[cle][-1]['fossile'][-1]:+.1f}, bas-carbone {nuage[cle][-1]['propre'][-1]:+.1f}")
        for p in sorted(points, key=lambda p: p["fossile"][-1]):
            print(f"   {p['iso']} {p['fossile'][-1]:+6.1f} {p['propre'][-1]:+6.1f} {sens(p['fossile'][-1])}")

    # Pic : consommation fossile en % du record de chaque pays.
    def courbe(pays, iso, nom):
        s = fossile[pays]
        maximum = s.max()
        # Meilleure valeur avant 2000 : le graphique en a besoin pour placer le record.
        avant = s[s.index < PIC_AFFICHE].dropna()
        return {"iso": iso, "nom": nom, "pic": int(s.idxmax()),
                "avant": None if avant.empty else {"annee": int(avant.idxmax()), "v": round(100 * avant.max() / maximum, 1)},
                "v": [None if pd.isna(v) else round(100 * v / maximum, 1) for v in s[s.index >= PIC_AFFICHE]]}

    pic = {"debut": PIC_AFFICHE, "fin": FIN}
    for cle, isos in groupes.items():
        pays_ref, iso_ref, nom_ref = REFERENCES[cle]
        pic[cle] = [courbe(pays_ref, iso_ref, nom_ref)] + [
            courbe(iso_vers_pays[iso], iso, noms[iso]) for iso in isos[:NB_PETITS_MULTIPLES]]
        tous = [courbe(iso_vers_pays[iso], iso, noms[iso]) for iso in isos]
        print(f"pic {cle} :", ", ".join(f"{c['iso']} {c['pic']} ({c['v'][-1]:.0f} %)" for c in pic[cle]))
        recents = [c for c in tous if c["pic"] >= FIN - 2]
        print(f"   sur {len(tous)} pays, record en {FIN - 2} ou après :", [c["iso"] for c in recents],
              "| pic le plus récent avant :", max((c["pic"], c["iso"]) for c in tous if c["pic"] < FIN - 2))
    assert len(pic["monde"][0]["v"]) == FIN - PIC_AFFICHE + 1

    for nom, contenu in (("nuage", nuage), ("pic", pic)):
        (DATA / f"{nom}.json").write_text(
            json.dumps(contenu, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ok data/nuage.json data/pic.json")


if __name__ == "__main__":
    main()
