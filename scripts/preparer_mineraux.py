"""Premier pays raffineur de 20 minéraux de l'énergie, d'après l'AIE.

Entrée : scripts/sources/aie_raffinage_2025.csv
Sortie : data/mineraux.json
Usage  : python scripts/preparer_mineraux.py

Le jeu de données complet de l'AIE (Critical Minerals Dataset) est gratuit mais
demande un compte. Le CSV vient d'un de ses graphiques publics, publié le
21 mai 2025 sous licence CC BY 4.0 : les parts ont été mesurées sur les barres,
à un point près.
https://www.iea.org/data-and-statistics/charts/share-of-top-refining-country-for-20-energy-related-minerals
"""
import csv
import json
from collections import Counter
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PAYS = {"CHN": "Chine", "IDN": "Indonésie"}


def main():
    with open(RACINE / "scripts" / "sources" / "aie_raffinage_2025.csv", encoding="utf-8") as f:
        lignes = [{"nom": l["minerai"], "iso": l["pays"], "pays": PAYS[l["pays"]], "part": int(l["part"])}
                  for l in csv.DictReader(f)]
    lignes.sort(key=lambda l: -l["part"])
    (RACINE / "data" / "mineraux.json").write_text(
        json.dumps({"mineraux": lignes}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(Counter(l["pays"] for l in lignes), "| Chine à plus de la moitié :",
          sum(l["iso"] == "CHN" and l["part"] > 50 for l in lignes), "| à 70 % ou plus :",
          sum(l["iso"] == "CHN" and l["part"] >= 70 for l in lignes))
    print("ok data/mineraux.json")


if __name__ == "__main__":
    main()
