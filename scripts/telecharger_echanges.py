"""Télécharge les échanges d'énergie et les séries fines (jour, mois) dans data/raw/echanges/.

Sources, toutes publiques et sans clé :
  Energy-Charts (Fraunhofer ISE, CC BY 4.0) : flux physiques d'électricité entre pays d'Europe
  Eurostat : importations mensuelles de gaz et de pétrole brut, par pays (pas de série mensuelle pour le charbon)
  UN Comtrade : exportations mensuelles de batteries de la Chine
  Ember (CC BY 4.0) : électricité par mois, exportations chinoises de panneaux par mois
  Carbon Monitor : CO2 par jour
Usage : python scripts/telecharger_echanges.py

Un fichier déjà présent n'est pas redemandé : pour le rafraîchir, le supprimer. Une source
à la fois par serveur, pour ne pas le surcharger ; les serveurs sont interrogés en parallèle.
"""
import json
import ssl
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import certifi

RAW = Path(__file__).resolve().parent.parent / "data" / "raw" / "echanges"
AGENT = "Mozilla/5.0 (projet etudiant de visualisation)"
# Le magasin de certificats de Windows peut contenir une racine périmée : on prend la liste de certifi.
SECURITE = ssl.create_default_context(cafile=certifi.where())

# Dernier jour gardé : le fixer rend le résultat reproductible.
JOURS_ELEC = ("2022-01-01", "2026-11-30")
# Chaque frontière est donnée par ses deux pays : ces pays-là suffisent à toutes les couvrir.
PAYS_ELEC = "de fr it at hu se uk no es cz pl ee lv ro bg gr rs hr me be sk ie".split()

EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
UE = "BE BG CZ DK DE EE IE EL ES FR HR IT CY LV LT LU HU MT NL AT PL PT RO SI SK FI SE".split()

ember = "https://files.ember-energy.org/public-downloads"
LOTS = {
    "electricite": [(f"elec_{p}.json", f"https://api.energy-charts.info/cbpf?country={p}&start={JOURS_ELEC[0]}&end={JOURS_ELEC[1]}")
                    for p in PAYS_ELEC],
    "eurostat": [(f"{nom}_{geo}.json", f"{EUROSTAT}/{table}?format=JSON&lang=en&freq=M&geo={geo}&sinceTimePeriod=2019-01{filtre}")
                 for nom, table, filtre in [("gaz", "nrg_ti_gasm", "&unit=TJ_GCV&siec=G3000&siec=G3200"),
                                            ("petrole", "nrg_ti_oilm", "&unit=THS_T&siec=O4100_TOT")]
                 for geo in UE],
    "comtrade": [(f"batteries_{a}{m:02d}.json", "https://comtradeapi.un.org/public/v1/preview/C/M/HS?reporterCode=156"
                  f"&period={a}{m:02d}&cmdCode=850760&flowCode=X") for a in range(2022, 2025) for m in range(1, 13)],
    "fichiers": [("ember_mois.csv", f"{ember}/generation/outputs/release_generation_monthly_global.csv"),
                 ("ember_panneaux.csv", f"{ember}/customs/outputs/mart_solar_exports_full_release_monthly.csv"),
                 ("carbon_monitor.csv", "https://datas.carbonmonitor.org/API/downloadFullDataset.php?source=carbon_global")],
}


def demander(url):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(req, timeout=120, context=SECURITE) as r:
        return r.read()


def lot(nom):
    ratés = []
    for fichier, url in LOTS[nom]:
        cible = RAW / fichier
        if cible.exists():
            continue
        for essai in range(5):
            try:
                corps = demander(url)
                if fichier.endswith(".json"):
                    json.loads(corps)
                cible.write_bytes(corps)
                time.sleep(4 if nom == "electricite" else 0.7)
                break
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ConnectionError) as e:
                if getattr(e, "code", None) in (400, 404):
                    ratés.append((fichier, e.code, e.read()[:200]))
                    break
                # 429 : trop de demandes, on laisse le serveur souffler.
                time.sleep(20 * (essai + 1) if getattr(e, "code", None) == 429 else 4 * (essai + 1))
        else:
            ratés.append((fichier, "abandon"))
    print(nom, len(LOTS[nom]) - len(ratés), "sur", len(LOTS[nom]), ratés[:4], flush=True)


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(len(LOTS)) as pool:
        list(pool.map(lot, LOTS))


if __name__ == "__main__":
    main()
