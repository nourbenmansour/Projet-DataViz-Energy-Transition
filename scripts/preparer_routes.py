"""Routes maritimes entre vendeurs et acheteurs d'énergie, et détours si un passage ferme.

Entrées : data/echanges.json et data/flux.json (les couples de pays à relier)
          scripts/sources/ports.json (principaux ports, placés à la main)
          paquet searoute (réseau de routes maritimes, licence Apache 2.0) : pip install searoute
Sortie  : data/routes.json
Usage   : python scripts/preparer_routes.py   (après preparer_echanges.py)

Une route est le plus court chemin en mer entre deux ports. Ce n'est pas le trajet suivi par
un vrai navire. Depuis fin 2023, par exemple, beaucoup évitent la mer Rouge et Suez.
"""
import json
from functools import lru_cache
from pathlib import Path

import networkx as nx
from searoute.classes.marnet import Marnet
from searoute.data.marnet_dict import edge_list as ARETES
from searoute.data.marnet_dict import node_list as NOEUDS

RACINE = Path(__file__).resolve().parent.parent
DATA = RACINE / "data"
# Les passages que la carte permet de fermer. Fermer Suez ferme aussi la mer Rouge.
NOMS = {"babalmandab": "suez", "suez": "suez", "ormuz": "ormuz", "malacca": "malacca", "panama": "panama", "bosporus": "bosphore", "dardanelles": "bosphore"}

RESEAU = nx.Graph()
for depart, voisins in ARETES.items():
    for arrivee, a in voisins.items():
        if a.get("passage") != "northwest":  # la route du Nord n'est pas une route commerciale régulière
            RESEAU.add_edge(depart, arrivee, poids=a["weight"], passage=NOMS.get(a.get("passage")))
RESEAU = RESEAU.subgraph(max(nx.connected_components(RESEAU), key=len)).copy()


@lru_cache(None)
def noeud(port):
    x, y = port
    return min(RESEAU, key=lambda n: (n[0] - x) ** 2 + (n[1] - y) ** 2)


@lru_cache(None)
def chemins(port, ferme):
    """Tous les plus courts chemins depuis un port, un passage étant fermé ou non."""
    def poids(a, b, d):
        if ferme and d["passage"] == ferme:
            return None
        # Suez fermé, les navires passent par le cap de Bonne-Espérance et non par Panama.
        if ferme == "suez" and d["passage"] == "panama":
            return None
        return d["poids"]
    return nx.single_source_dijkstra(RESEAU, noeud(port), weight=poids)


def meilleure(departs, arrivees, ferme=None):
    choix = []
    for d in departs:
        distances, routes = chemins(tuple(d), ferme)
        for a in arrivees:
            n = noeud(tuple(a))
            if n in distances and distances[n] > 0:
                choix.append((distances[n], routes[n]))
    return min(choix, key=lambda c: c[0]) if choix else None


def passages(route):
    vus = []
    for a, b in zip(route, route[1:]):
        p = RESEAU[a][b]["passage"]
        if p and p not in vus:
            vus.append(p)
    return vus


def frontieres():
    """Les pays qui se touchent : leurs échanges sont tracés par la terre."""
    topo = json.loads((DATA / "frontieres-50m.json").read_text(encoding="utf-8"))
    pays_de = {}

    def arcs(x):
        return [abs(x) if x >= 0 else ~x] if isinstance(x, int) else [a for y in x for a in arcs(y)]
    for f in topo["objects"]["pays"]["geometries"]:
        for a in set(arcs(f.get("arcs", []))):
            pays_de.setdefault(a, set()).add(f["id"])
    return {frozenset(p) for p in pays_de.values() if len(p) == 2}


def main():
    p = json.loads((Path(__file__).parent / "sources" / "ports.json").read_text(encoding="utf-8"))
    couples = set()  # (vendeur, acheteur, exception de produit ou "")
    gaz = p["gaz"]
    for nom, j in json.loads((DATA / "echanges.json").read_text(encoding="utf-8"))["jeux"].items():
        for de, vers, voie, _ in j["flux"]:
            if voie == "b":
                a_part = nom.startswith("gaz") and (de in gaz["ports"] or vers in gaz["passe_par"])
                couples.add((de, vers, "gaz" if a_part else ""))
    for produit in json.loads((DATA / "flux.json").read_text(encoding="utf-8"))["produits"].values():
        couples |= {(x["de"], x["vers"], "") for f in produit["flux"].values() for x in f}
    terre = (frontieres() | {frozenset(c) for c in p["terre"]}) - {frozenset(c) for c in p["mer_malgre_frontiere"]}

    index, routes, par_terre, sans_port = {}, {}, [], set()
    coder = lambda route: [index.setdefault(n, len(index)) for n in route]
    for de, vers, special in sorted(couples):
        regles = gaz if special else {"ports": {}, "passe_par": {}}
        cle = f"{de}-{vers}" + (f":{special}" if special else "")
        if frozenset((de, vers)) in terre:
            par_terre.append(f"{de}-{vers}")
            continue
        bouts = [regles["passe_par"].get(x) or p["passe_par"].get(x, x) for x in (de, vers)]
        manque = [x for x, b in zip((de, vers), bouts) if b not in p["ports"]]
        if manque or bouts[0] == bouts[1]:
            sans_port |= set(manque)
            par_terre.append(f"{de}-{vers}")
            continue
        departs = regles["ports"].get(bouts[0]) or p["export"].get(bouts[0], p["ports"][bouts[0]])
        arrivees = p["ports"][bouts[1]]
        r = meilleure(departs, arrivees)
        if not r:
            par_terre.append(f"{de}-{vers}")
            continue
        fiche = {"c": coder(r[1]), "km": round(r[0]), "p": passages(r[1])}
        if bouts[1] != vers:
            fiche["fin"] = 1  # la fin du trajet se fait par la terre
        for passage in fiche["p"]:
            d = meilleure(departs, arrivees, passage)
            fiche.setdefault("d", {})[passage] = {"c": coder(d[1]), "km": round(d[0])} if d else None
        routes[cle] = fiche
    noeuds = [round(x, 2) for n in index for x in n]
    sortie = {"noeuds": noeuds, "routes": routes, "terre": par_terre}
    (DATA / "routes.json").write_text(json.dumps(sortie, separators=(",", ":")), encoding="utf-8")
    print("ok data/routes.json", (DATA / "routes.json").stat().st_size // 1000, "ko ;", len(routes), "routes,", len(par_terre), "par la terre ; sans port :", sorted(sans_port))
    for k in ("CHN-NLD", "SAU-CHN", "RUS-IND", "QAT-FRA", "USA-JPN", "CHN-USA", "KAZ-ITA", "AUS-JPN", "NGA-IND", "CHN-HUN"):
        r = routes.get(k)
        print(k, r and (r["km"], r["p"], {a: b and b["km"] for a, b in r.get("d", {}).items()}))


if __name__ == "__main__":
    main()
