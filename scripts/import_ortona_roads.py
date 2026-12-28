#!/usr/bin/env python3
"""Import Ortona (CH, Abruzzo) road network from OpenStreetMap Overpass API into PostGIS."""

import argparse
import json
import os
import re
import sys
from pathlib import Path

import httpx
import psycopg2
from psycopg2.extras import execute_values
from shapely.geometry import LineString
from shapely.geometry.base import BaseGeometry
from shapely.ops import polygonize, unary_union

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

HEADERS = {
    "User-Agent": "OrtonaStrade/1.0 (https://github.com/Lucyga/ortona-sentinel)",
    "Accept": "application/json",
}

HIGHWAY_BATCHES = [
    "motorway|motorway_link|trunk|trunk_link|primary|secondary|tertiary|residential|living_street",
    "unclassified|service",
]

# Bounding box del Comune di Ortona e frazioni (evita timeout Overpass 502/504 su area polygon scan)
ORTONA_BBOX = "42.265,14.295,42.415,14.455"


def _build_query(highway_regex: str) -> str:
    return f"""
[out:json][timeout:120];
way["highway"~"^({highway_regex})$"]({ORTONA_BBOX});
out geom;
""".strip()


def _fetch_ortona_polygon() -> BaseGeometry | None:
    """Fetch Ortona's official administrative boundary relation (admin_level=8) as a Shapely polygon."""
    boundary_query = """
[out:json][timeout:45];
relation["boundary"="administrative"]["name"="Ortona"]["admin_level"="8"];
out geom;
""".strip()
    for endpoint in OVERPASS_ENDPOINTS:
        print(f"[Confine Ortona] Interrogazione Overpass API: {endpoint} ...")
        try:
            with httpx.Client(timeout=55.0, headers=HEADERS) as client:
                resp = client.post(endpoint, data={"data": boundary_query})
                resp.raise_for_status()
                elements = resp.json().get("elements", [])
                lines = []
                for el in elements:
                    if el.get("type") != "relation":
                        continue
                    for member in el.get("members", []):
                        if member.get("type") == "way" and member.get("role", "outer") in ("outer", ""):
                            geom = member.get("geometry") or []
                            if len(geom) >= 2:
                                lines.append(LineString([(pt["lon"], pt["lat"]) for pt in geom]))
                if lines:
                    polys = list(polygonize(lines))
                    if polys:
                        return unary_union(polys)
        except Exception as exc:
            print(f"Avviso confine Ortona su {endpoint}: {exc}", file=sys.stderr)
    return None


def _fetch_road_relations() -> list[dict]:
    """Fetch OSM route=road relations to inherit network/ref/operator onto member ways."""
    rel_query = f"""
[out:json][timeout:45];
relation["route"="road"]({ORTONA_BBOX});
out;
""".strip()
    for endpoint in OVERPASS_ENDPOINTS:
        print(f"[Relazioni] Interrogazione Overpass API: {endpoint} ...")
        try:
            with httpx.Client(timeout=55.0, headers=HEADERS) as client:
                resp = client.post(endpoint, data={"data": rel_query})
                resp.raise_for_status()
                return resp.json().get("elements", [])
        except Exception as exc:
            print(f"Avviso relazioni su {endpoint}: {exc}", file=sys.stderr)
    return []


def fetch_overpass_data() -> dict:
    all_elements: list[dict] = _fetch_road_relations()
    for batch_idx, hw_regex in enumerate(HIGHWAY_BATCHES, start=1):
        query = _build_query(hw_regex)
        last_error = None
        batch_data = None
        for endpoint in OVERPASS_ENDPOINTS:
            print(f"[Batch {batch_idx}/{len(HIGHWAY_BATCHES)}] Interrogazione Overpass API: {endpoint} ...")
            try:
                with httpx.Client(timeout=130.0, headers=HEADERS) as client:
                    resp = client.post(endpoint, data={"data": query})
                    resp.raise_for_status()
                    batch_data = resp.json()
                    break
            except Exception as exc:
                print(f"Errore su {endpoint}: {exc}", file=sys.stderr)
                last_error = exc
        if batch_data is None:
            raise RuntimeError(f"Impossibile scaricare i dati da Overpass API: {last_error}")
        all_elements.extend(batch_data.get("elements", []))
    return {"elements": all_elements}


def infer_competence(tags: dict) -> str:
    """Infer road administrative competence from OpenStreetMap tags (ref, network, operator, name, access)."""
    ref = (tags.get("ref") or tags.get("nat_ref") or tags.get("int_ref") or "").upper().strip()
    network = (tags.get("network") or "").upper().strip()
    name = (tags.get("name") or "").lower().strip()
    operator = (tags.get("operator") or tags.get("owner") or "").lower()
    highway = (tags.get("highway") or "").lower()
    access = (tags.get("access") or "").lower()

    if (
        highway in ("motorway", "motorway_link")
        or network == "IT:A"
        or re.match(r"^A\d+", ref)
        or "autostrade" in operator
        or "autostrada" in name
    ):
        return "autostradale"
    if (
        network in ("IT:SS", "IT:SS:ANAS")
        or re.match(r"^SS\b|^SS\s*\d+", ref)
        or "anas" in operator
        or "strada statale" in name
        or "adriatica" in name
        or bool(re.search(r"\bss\s*\d+", name))
    ):
        return "nazionale"
    if (
        network == "IT:SR"
        or re.match(r"^SR\b|^SR\s*\d+", ref)
        or "regione" in operator
        or "strada regionale" in name
        or bool(re.search(r"\bsr\s*\d+", name))
    ):
        return "regionale"
    if (
        network == "IT:SP"
        or re.match(r"^SP\b|^SP\s*\d+", ref)
        or "provincia" in operator
        or "strada provinciale" in name
        or "provinciale" in name
        or bool(re.search(r"\bsp\s*\d+", name))
    ):
        return "provinciale"
    if (
        access in ("private", "no")
        or "privat" in operator
        or "strada privata" in name
        or "vicinale" in name
    ):
        return "privata_altro"
    return "comunale"


def parse_ways(
    data: dict, boundary_poly: BaseGeometry | None = None
) -> list[tuple[int, str | None, str, str, str]]:
    """Return list of (osm_id, nome_via, tipologia, competenza, wkt_linestring)."""
    way_rel_tags: dict[int, dict[str, str]] = {}
    for element in data.get("elements", []):
        if element.get("type") != "relation":
            continue
        rtags = element.get("tags") or {}
        if rtags.get("route") != "road":
            continue
        for member in element.get("members", []):
            if member.get("type") == "way" and member.get("ref"):
                wid = int(member["ref"])
                merged = way_rel_tags.setdefault(wid, {})
                for k in ("ref", "network", "operator", "name"):
                    if rtags.get(k) and not merged.get(k):
                        merged[k] = rtags[k]

    rows: list[tuple[int, str | None, str, str, str]] = []
    seen_ids: set[int] = set()
    skipped_outside = 0

    for element in data.get("elements", []):
        if element.get("type") != "way":
            continue
        osm_id = element.get("id")
        geom = element.get("geometry") or []
        if not osm_id or len(geom) < 2 or osm_id in seen_ids:
            continue

        seen_ids.add(osm_id)
        if boundary_poly is not None:
            line = LineString([(pt["lon"], pt["lat"]) for pt in geom])
            if not boundary_poly.intersects(line):
                skipped_outside += 1
                continue

        tags = dict(element.get("tags") or {})
        rel_tags = way_rel_tags.get(int(osm_id), {})
        for k in ("ref", "network", "operator"):
            if not tags.get(k) and rel_tags.get(k):
                tags[k] = rel_tags[k]

        nome_via = tags.get("name") or tags.get("ref") or rel_tags.get("name")
        tipologia = tags.get("highway", "unclassified")
        competenza = infer_competence(tags)

        coords = ", ".join(f"{pt['lon']} {pt['lat']}" for pt in geom)
        wkt = f"LINESTRING({coords})"
        rows.append((int(osm_id), nome_via, tipologia, competenza, wkt))

    if skipped_outside:
        print(f"Esclusi {skipped_outside} tratti fuori dai confini comunali di Ortona.")
    return rows


def upsert_roads(
    sync_db_url: str,
    rows: list[tuple[int, str | None, str, str, str]],
    prune_outside: bool = False,
) -> None:
    if not rows:
        print("Nessuna strada trovata da importare.")
        return

    conn = psycopg2.connect(sync_db_url)
    try:
        with conn:
            with conn.cursor() as cur:
                query = """
                INSERT INTO roads (osm_id, nome_via, tipologia, competenza, geometria, lunghezza_m, stato_attuale, indice_gravita)
                SELECT
                    v.osm_id,
                    v.nome_via,
                    v.tipologia,
                    v.competenza::road_competence_enum,
                    ST_GeomFromText(v.wkt, 4326),
                    ST_Length(ST_GeomFromText(v.wkt, 4326)::geography),
                    'ottimo'::road_status_enum,
                    0.0
                FROM (VALUES %s) AS v(osm_id, nome_via, tipologia, competenza, wkt)
                ON CONFLICT (osm_id) DO UPDATE SET
                    nome_via = COALESCE(EXCLUDED.nome_via, roads.nome_via),
                    tipologia = EXCLUDED.tipologia,
                    competenza = CASE
                        WHEN roads.competenza_manuale THEN roads.competenza
                        ELSE EXCLUDED.competenza
                    END,
                    geometria = EXCLUDED.geometria,
                    lunghezza_m = EXCLUDED.lunghezza_m,
                    updated_at = NOW();
                """
                execute_values(cur, query, rows, page_size=500)

                if prune_outside:
                    valid_osm_ids = [r[0] for r in rows]
                    cur.execute(
                        """
                        DELETE FROM roads
                        WHERE osm_id <> ALL(%s)
                          AND id NOT IN (SELECT DISTINCT road_id FROM reports);
                        """,
                        (valid_osm_ids,),
                    )
                    if cur.rowcount:
                        print(f"Rimossi {cur.rowcount} tratti fuori dai confini comunali di Ortona.")

                cur.execute("SELECT COUNT(*), COALESCE(SUM(lunghezza_m), 0) / 1000.0 FROM roads;")
                total_roads, total_km = cur.fetchone()
                print(
                    f"Importazione completata! Tratti elaborati: {len(rows)} | "
                    f"Totale strade nel DB: {total_roads} | Rete totale: {total_km:.2f} km"
                )
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Importa il grafo stradale di Ortona in PostGIS")
    parser.add_argument(
        "--db-url",
        default=os.getenv("SYNC_DATABASE_URL", "postgresql://ortona:ortona_secret@db:5432/ortona_strade"),
        help="URL di connessione PostgreSQL sincrono",
    )
    parser.add_argument(
        "--from-file",
        type=Path,
        default=None,
        help="File JSON Overpass locale opzionale invece della chiamata HTTP",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Scarica e analizza senza scrivere nel database",
    )
    args = parser.parse_args()

    if args.from_file:
        data = json.loads(args.from_file.read_text(encoding="utf-8"))
        boundary_poly = None
    else:
        boundary_poly = _fetch_ortona_polygon()
        if boundary_poly is None:
            print("Avviso: confine comunale non scaricato, importo l'intero bounding box.", file=sys.stderr)
        data = fetch_overpass_data()

    rows = parse_ways(data, boundary_poly=boundary_poly)
    print(f"Tratti stradali validi estratti per Ortona: {len(rows)}")

    if args.dry_run:
        print("Modalità --dry-run attiva: nessuna scrittura su DB.")
        return

    upsert_roads(args.db_url, rows, prune_outside=boundary_poly is not None)


if __name__ == "__main__":
    main()
