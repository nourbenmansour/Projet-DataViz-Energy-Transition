"""Télécharge les bases du projet et le fond de carte dans data/raw/.

Usage : python scripts/telecharger_donnees.py
Aucune dépendance : bibliothèque standard uniquement.

Deux sources ne passent pas par ici : l'Atlas de Harvard, que
preparer_technologies.py interroge directement, et l'AIE, dont le fichier
demande un compte gratuit (voir preparer_mineraux.py).
"""
import csv
import json
import urllib.request
from datetime import date
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"

OWID_ENERGY = "https://catalog.ourworldindata.org/energy/owid_energy/owid_energy"
OWID_CO2 = "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2"
# Production d'électricité par pays et par source, 1985-2025 (licence CC BY 4.0)
EMBER = ("https://files.ember-energy.org/public-downloads/generation/outputs"
         "/release_generation_yearly_global.csv")
# Énergie primaire mondiale depuis 1800, biomasse traditionnelle comprise
OWID_LONGUE = "https://ourworldindata.org/grapher/global-energy-substitution.csv?v=1&csvType=full"
# Prix moyen des panneaux solaires, dollars constants de 2025 par watt
OWID_PRIX = "https://ourworldindata.org/grapher/solar-pv-prices.csv?v=1&csvType=full"
FOND_CARTE = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2"
NATURAL_EARTH = ("https://raw.githubusercontent.com/nvkelso/natural-earth-vector"
                 "/master/geojson/ne_50m_admin_0_countries.geojson")
# PIB par habitant, PPA, dollars internationaux constants
WDI = "NY.GDP.PCAP.PP.KD"
WDI_URL = (f"https://api.worldbank.org/v2/country/all/indicator/{WDI}"
           "?format=json&per_page=20000&date=1990:2025")

FICHIERS = {
    "owid_energy.csv": f"{OWID_ENERGY}.csv",
    "owid_energy_codebook.csv": f"{OWID_ENERGY}.codebook.csv",
    "owid_co2.csv": f"{OWID_CO2}-data.csv",
    "owid_co2_codebook.csv": f"{OWID_CO2}-codebook.csv",
    "owid_energie_longue.csv": OWID_LONGUE,
    "ember_electricite.csv": EMBER,
    "owid_prix_solaire.csv": OWID_PRIX,
    "carte_50m.json": f"{FOND_CARTE}/countries-50m.json",
    "carte_110m.json": f"{FOND_CARTE}/countries-110m.json",
    "natural_earth_50m.geojson": NATURAL_EARTH,
}


def lire(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def banque_mondiale():
    """L'API renvoie [métadonnées, lignes] : on aplatit en CSV."""
    meta, lignes = json.loads(lire(WDI_URL))
    if meta["pages"] != 1:
        raise RuntimeError("Réponse de la Banque mondiale incomplète (plusieurs pages)")
    with open(RAW / "banque_mondiale_pib.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["iso_code", "country", "year", "gdp_per_capita_ppp"])
        for x in lignes:
            if x["value"] is not None:
                w.writerow([x["countryiso3code"], x["country"]["value"], x["date"], x["value"]])


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    for nom, url in FICHIERS.items():
        (RAW / nom).write_bytes(lire(url))
        print("ok", nom)
    banque_mondiale()
    print("ok banque_mondiale_pib.csv")
    sources = {"date_telechargement": date.today().isoformat(),
               "fichiers": {**FICHIERS, "banque_mondiale_pib.csv": WDI_URL}}
    (RAW / "sources.json").write_text(
        json.dumps(sources, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
