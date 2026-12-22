"""Scène « La nouvelle dépendance » : commerce des technologies propres, 2022-2024.

Source : Atlas of Economic Complexity (Harvard Growth Lab), API GraphQL publique,
         classification HS 2022, valeurs en dollars courants.
Entrée  : data/carte.json (noms français : lancer preparer_carte.py avant)
Cache   : data/raw/atlas/*.json (réponses de l'API, réutilisées si présentes)
Sortie  : data/technologies.json
Usage   : python scripts/preparer_technologies.py

Pour chaque produit, les flux « exportateur → acheteur » viennent de trois requêtes :
  exportations totales par pays, exportations vers l'UE (groupe 952), importations
  des États-Unis par pays d'origine. Le reste du monde est la différence.
Les échanges entre pays de l'UE sont retirés : l'UE compte comme un seul acheteur.
"""
import json
import time
import urllib.request
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
CACHE = DATA / "raw" / "atlas"
API = "https://atlas.hks.harvard.edu/api/graphql"
AGENT = "projet-dataviz-etudiant/1.0 (usage educatif)"
ANNEES = [2022, 2023, 2024]
UE_GROUPE = 952
NB_EXPORTATEURS = 5  # plus l'UE et « Autres »
NB_ACHETEURS_UE = 5  # plus « Autres pays de l'UE »

# Identifiants HS 2022 de l'Atlas. Un produit peut réunir plusieurs codes.
PRODUITS = {
    "solaire": {"nom": "Panneaux et cellules solaires", "codes": {"854142": 10006, "854143": 10007}},
    "batteries": {"nom": "Batteries lithium-ion", "codes": {"850760": 9809}},
}
NOMS_AJOUTES = {"HKG": "Hong Kong", "TWN": "Taïwan", "SGP": "Singapour"}


def demander(nom, requete):
    fichier = CACHE / f"{nom}.json"
    if fichier.exists():
        return json.loads(fichier.read_text(encoding="utf-8"))
    corps = json.dumps({"query": requete}).encode()
    req = urllib.request.Request(API, data=corps, headers={"Content-Type": "application/json", "User-Agent": AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        reponse = json.loads(r.read())
    assert "errors" not in reponse, reponse["errors"]
    CACHE.mkdir(parents=True, exist_ok=True)
    fichier.write_text(json.dumps(reponse), encoding="utf-8")
    time.sleep(1)  # l'API demande au plus 120 requêtes par minute
    return reponse


def numero(identifiant):
    return int(str(identifiant).split("-")[-1])


def main():
    carte = json.loads((DATA / "carte.json").read_text(encoding="utf-8"))
    noms = {iso: p["nom"] for iso, p in carte["pays"].items()} | carte["sans_donnees"] | NOMS_AJOUTES
    ue = {iso for iso, p in carte["pays"].items() if p["ue"]}
    pays = demander("pays", "{ locationCountry { countryId iso3Code } }")["data"]["locationCountry"]
    iso = {numero(p["countryId"]): p["iso3Code"] for p in pays}
    id_de = {v: k for k, v in iso.items()}
    periode = f"yearMin: {ANNEES[0]}, yearMax: {ANNEES[-1]}"

    def somme(lignes, champ, cle):
        total = {}
        for l in lignes:
            k = cle(l)
            total[k] = total.get(k, 0) + (l[champ] or 0)
        return total

    sortie = {"annees": ANNEES, "unite": "milliards de dollars", "produits": {}}
    for cle, produit in PRODUITS.items():
        exports, vers_ue, vers_usa = {}, {}, {}
        achats_ue = {}  # (acheteur UE, origine, année) -> valeur
        for code, pid in produit["codes"].items():
            base = f"productClass: HS22, productLevel: 6, productId: {pid}, {periode}"
            a = demander(f"{code}_monde", f"{{ countryProductYear({base}) {{ countryId year exportValue }} }}")
            b = demander(f"{code}_vers_ue", f"{{ countryGroupProductYear({base}, partnerGroupId: {UE_GROUPE}) "
                                             f"{{ countryId year exportValue }} }}")
            c = demander(f"{code}_usa", f"{{ countryCountryProductYear(countryId: {id_de['USA']}, {base}) "
                                         f"{{ partnerCountryId year importValue }} }}")
            for total, lignes, champ, qui in (
                    (exports, a["data"]["countryProductYear"], "exportValue", "countryId"),
                    (vers_ue, b["data"]["countryGroupProductYear"], "exportValue", "countryId"),
                    (vers_usa, c["data"]["countryCountryProductYear"], "importValue", "partnerCountryId")):
                for k, v in somme(lignes, champ, lambda l: (iso.get(numero(l[qui])), l["year"])).items():
                    total[k] = total.get(k, 0) + v
        sortie["produits"][cle] = calculer(produit["nom"], exports, vers_ue, vers_usa, ue, noms)

    # Achats des pays de l'UE par origine (vue européenne).
    for cle, produit in PRODUITS.items():
        par_acheteur = {}
        for code, pid in produit["codes"].items():
            base = f"productClass: HS22, productLevel: 6, productId: {pid}, {periode}"
            b = demander(f"{code}_vers_ue", f"{{ countryGroupProductYear({base}, partnerGroupId: {UE_GROUPE}) "
                                             f"{{ countryId year exportValue }} }}")
            for acheteur in sorted(ue):
                d = demander(f"{code}_{acheteur}", f"{{ countryCountryProductYear(countryId: {id_de[acheteur]}, {base}) "
                                                   f"{{ partnerCountryId year importValue }} }}")
                for l in d["data"]["countryCountryProductYear"]:
                    origine = iso.get(numero(l["partnerCountryId"]))
                    if origine in ue or not l["importValue"]:
                        continue
                    k = (acheteur, origine, l["year"])
                    par_acheteur[k] = par_acheteur.get(k, 0) + l["importValue"]
        sortie["produits"][cle]["ue"] = calculer_ue(par_acheteur, noms)

    (DATA / "technologies.json").write_text(
        json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    resumer(sortie)
    print("ok data/technologies.json")


def calculer(nom, exports, vers_ue, vers_usa, ue, noms):
    """Flux mondiaux : exportateurs → UE, États-Unis, reste du monde."""
    annees = {}
    for an in ANNEES:
        lignes = {}
        for (pays, a), total in exports.items():
            if a != an or not pays or not total:
                continue
            if pays in ue:
                hors_ue = total - vers_ue.get((pays, an), 0)
                ligne = lignes.setdefault("UE27", {"UE27": 0, "USA": 0, "reste": 0})
                ligne["USA"] += vers_usa.get((pays, an), 0)
                ligne["reste"] += max(0, hors_ue - vers_usa.get((pays, an), 0))
            else:
                a_ue = vers_ue.get((pays, an), 0)
                a_usa = 0 if pays == "USA" else vers_usa.get((pays, an), 0)
                lignes[pays] = {"UE27": a_ue, "USA": a_usa, "reste": max(0, total - a_ue - a_usa)}
        annees[an] = lignes
    # Les mêmes exportateurs pour les trois années : les plus gros en 2024.
    dernier = annees[ANNEES[-1]]
    gros = sorted(dernier, key=lambda p: -sum(dernier[p].values()))
    gros = [p for p in gros if p != "UE27"][:NB_EXPORTATEURS] + ["UE27"]
    noms_noeuds = {p: ("UE à 27" if p == "UE27" else noms.get(p, p)) for p in gros}
    flux = {}
    for an, lignes in annees.items():
        f = []
        for p, ligne in lignes.items():
            source = p if p in gros else "autres"
            for cible, v in ligne.items():
                f.append((source, cible, v))
        regroupe = {}
        for s, c, v in f:
            regroupe[(s, c)] = regroupe.get((s, c), 0) + v
        flux[an] = [{"de": s, "vers": c, "v": round(v / 1e9, 3)} for (s, c), v in regroupe.items() if v > 0]
    return {"nom": nom, "sources": [{"id": p, "nom": noms_noeuds[p]} for p in gros] + [{"id": "autres", "nom": "Autres"}],
            "cibles": [{"id": "UE27", "nom": "UE à 27"}, {"id": "USA", "nom": "États-Unis"}, {"id": "reste", "nom": "Reste du monde"}],
            "monde": {str(an): f for an, f in flux.items()}}


def calculer_ue(par_acheteur, noms):
    """Flux européens : pays d'origine (hors UE) → pays de l'UE acheteurs."""
    def top(index, n):
        total = {}
        for k, v in par_acheteur.items():
            if k[2] == ANNEES[-1]:
                total[k[index]] = total.get(k[index], 0) + v
        return sorted(total, key=lambda p: -total[p])[:n]
    origines, acheteurs = top(1, NB_EXPORTATEURS), top(0, NB_ACHETEURS_UE)
    flux = {}
    for an in ANNEES:
        regroupe = {}
        for (acheteur, origine, a), v in par_acheteur.items():
            if a != an:
                continue
            k = (origine if origine in origines else "autres", acheteur if acheteur in acheteurs else "autres-ue")
            regroupe[k] = regroupe.get(k, 0) + v
        flux[str(an)] = [{"de": s, "vers": c, "v": round(v / 1e9, 3)} for (s, c), v in regroupe.items() if v > 0]
    return {"sources": [{"id": p, "nom": noms.get(p, p)} for p in origines] + [{"id": "autres", "nom": "Autres"}],
            "cibles": [{"id": p, "nom": noms.get(p, p)} for p in acheteurs] + [{"id": "autres-ue", "nom": "Autres pays de l'UE"}],
            "flux": flux}


def resumer(sortie):
    """Chiffres cités dans le texte de la page : à relire si les données changent."""
    for cle, p in sortie["produits"].items():
        for an in ("2022", "2024"):
            f = p["monde"][an]
            total = sum(x["v"] for x in f)
            par_source = {}
            for x in f:
                par_source[x["de"]] = par_source.get(x["de"], 0) + x["v"]
            vers_ue = sum(x["v"] for x in f if x["vers"] == "UE27")
            chine_ue = sum(x["v"] for x in f if x["vers"] == "UE27" and x["de"] == "CHN")
            fu = p["ue"]["flux"][an]
            total_ue = sum(x["v"] for x in fu)
            chine = sum(x["v"] for x in fu if x["de"] == "CHN")
            print(f"{cle} {an} : monde {total:.1f} Md$, Chine {par_source.get('CHN', 0) / total:.0%}, "
                  f"exportateurs {', '.join(f'{s} {v:.1f}' for s, v in sorted(par_source.items(), key=lambda x: -x[1]))}")
            print(f"   UE achète hors UE {vers_ue:.1f} Md$ (Chine {chine_ue / vers_ue:.0%}) | "
                  f"vue UE : {total_ue:.1f} Md$, Chine {chine / total_ue:.0%}")


if __name__ == "__main__":
    main()
