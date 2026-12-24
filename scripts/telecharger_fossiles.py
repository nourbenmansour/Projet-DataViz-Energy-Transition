"""Commerce mondial du pétrole, du charbon et du gaz, 2000-2024, pays par pays.

Source : Atlas of Economic Complexity (Harvard Growth Lab), API publique, HS 1992, dollars courants.
Cache  : data/raw/atlas/hs92_*.json (lu par preparer_echanges.py)
Usage  : python scripts/telecharger_fossiles.py   (environ 1 minute 30 la première fois)
"""
from preparer_technologies import demander, numero

ANNEES = [2000, 2024]
# Identifiant de l'Atlas, niveau de la nomenclature, nombre de vendeurs gardés, transport.
PRODUITS = {
    "petrole": (910, 4, 18, "bateau"),   # 2709, pétrole brut
    "charbon": (902, 4, 10, "bateau"),   # 2701
    "gnl": (5850, 6, 14, "bateau"),      # 271111, gaz naturel liquéfié
    "gazoduc": (5855, 6, 14, "tuyau"),   # 271121, gaz naturel à l'état gazeux
}


def pays():
    return {numero(p["countryId"]): p["iso3Code"] for p in demander("pays", "{ locationCountry { countryId iso3Code } }")["data"]["locationCountry"]}


def totaux(cle):
    pid, niveau, _, _ = PRODUITS[cle]
    r = demander(f"hs92_{cle}_monde", f"{{ countryProductYear(productClass: HS92, productLevel: {niveau}, productId: {pid}, "
                 f"yearMin: {ANNEES[0]}, yearMax: {ANNEES[1]}) {{ countryId year exportValue }} }}")
    return [(numero(l["countryId"]), l["year"], l["exportValue"] or 0) for l in r["data"]["countryProductYear"]]


def vendeurs(cle):
    somme = {}
    for p, _, v in totaux(cle):
        somme[p] = somme.get(p, 0) + v
    return sorted(somme, key=lambda p: -somme[p])[:PRODUITS[cle][2]]


def ventes(cle, vendeur, iso):
    pid, niveau, _, _ = PRODUITS[cle]
    r = demander(f"hs92_{cle}_ventes_{iso[vendeur]}", f"{{ countryCountryProductYear(countryId: {vendeur}, productClass: HS92, "
                 f"productLevel: {niveau}, productId: {pid}, yearMin: {ANNEES[0]}, yearMax: {ANNEES[1]}) {{ partnerCountryId year exportValue }} }}")
    return [(iso.get(numero(l["partnerCountryId"])), l["year"], l["exportValue"] or 0) for l in r["data"]["countryCountryProductYear"]]


def main():
    iso = pays()
    for cle in PRODUITS:
        gros = vendeurs(cle)
        for v in gros:
            ventes(cle, v, iso)
        print("ok", cle, [iso[v] for v in gros], flush=True)


if __name__ == "__main__":
    main()
