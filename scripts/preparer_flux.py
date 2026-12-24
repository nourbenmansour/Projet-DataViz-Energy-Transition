"""Flux de panneaux solaires et de batteries entre pays, pour la carte, 2022-2024.

Source : Atlas of Economic Complexity (Harvard Growth Lab), API publique, HS 2022.
Entrée : data/raw/atlas/ (réponses de l'API, demandées si absentes), data/fiches.json, data/carte.json
Sortie : data/flux.json
Usage  : python scripts/preparer_flux.py   (après preparer_technologies.py)

On garde les plus gros vendeurs de chaque produit et, pour chacun, ses ventes de
plus de 20 millions de dollars. Les petites ventes restent dans les totaux.
"""
import json

from preparer_technologies import ANNEES, DATA, PRODUITS, demander, numero

VENDEURS = 10
MINIMUM = 20e6


def main():
    pays = demander("pays", "{ locationCountry { countryId iso3Code } }")["data"]["locationCountry"]
    iso = {numero(p["countryId"]): p["iso3Code"] for p in pays}
    id_de = {v: k for k, v in iso.items()}
    fiches = json.loads((DATA / "fiches.json").read_text(encoding="utf-8"))["fiches"]
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {i: f["nom"] for i, f in fiches.items()} | {i: p["nom"] for i, p in carte["pays"].items()} | carte["sans_donnees"]
    sortie = {"annees": ANNEES, "produits": {}}
    for cle, produit in PRODUITS.items():
        totaux, ventes = {}, {}
        for code, pid in produit["codes"].items():
            r = demander(f"{code}_monde", f"{{ countryProductYear(productClass: HS22, productLevel: 6, productId: {pid}, "
                         f"yearMin: {ANNEES[0]}, yearMax: {ANNEES[-1]}) {{ countryId year exportValue }} }}")
            for l in r["data"]["countryProductYear"]:
                k = (iso.get(numero(l["countryId"])), l["year"])
                totaux[k] = totaux.get(k, 0) + (l["exportValue"] or 0)
        gros = sorted({p for p, _ in totaux if p}, key=lambda p: -totaux.get((p, ANNEES[-1]), 0))[:VENDEURS]
        for vendeur in gros:
            for code, pid in produit["codes"].items():
                r = demander(f"{code}_ventes_{vendeur}", f"{{ countryCountryProductYear(countryId: {id_de[vendeur]}, "
                             f"productClass: HS22, productLevel: 6, productId: {pid}, yearMin: {ANNEES[0]}, yearMax: {ANNEES[-1]}) "
                             f"{{ partnerCountryId year exportValue }} }}")
                for l in r["data"]["countryCountryProductYear"]:
                    k = (vendeur, iso.get(numero(l["partnerCountryId"])), l["year"])
                    ventes[k] = ventes.get(k, 0) + (l["exportValue"] or 0)
        flux = {}
        for (de, vers, an), v in ventes.items():
            if vers and v >= MINIMUM:
                flux.setdefault(str(an), []).append({"de": de, "vers": vers, "v": round(v / 1e9, 3)})
        for f in flux.values():
            f.sort(key=lambda x: -x["v"])
        sortie["produits"][cle] = {
            "nom": produit["nom"], "flux": flux,
            "total": {str(a): round(sum(v for (_, an), v in totaux.items() if an == a) / 1e9, 2) for a in ANNEES},
            "chine": {str(a): round(totaux.get(("CHN", a), 0) / 1e9, 2) for a in ANNEES}}
        for a in ANNEES:
            t, c = sortie["produits"][cle]["total"][str(a)], sortie["produits"][cle]["chine"][str(a)]
            montre = sum(x["v"] for x in flux[str(a)])
            print(cle, a, f"{len(flux[str(a)])} flux, {montre:.1f} sur {t} Md$ ; Chine {c / t:.0%} ;", [(x["de"], x["vers"], x["v"]) for x in flux[str(a)][:5]])
    utiles = {x[k] for p in sortie["produits"].values() for f in p["flux"].values() for x in f for k in ("de", "vers")}
    sortie["noms"] = {i: noms.get(i, i) for i in sorted(utiles)}
    print("sans nom :", [i for i in utiles if i not in noms])
    (DATA / "flux.json").write_text(json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ok data/flux.json")


if __name__ == "__main__":
    main()
