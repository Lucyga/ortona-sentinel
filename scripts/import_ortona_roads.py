#!/usr/bin/env python3
"""Import Ortona (CH, Abruzzo) road network from OpenStreetMap Overpass API into PostGIS."""

import argparse
import json
import os
import sys
from pathlib import Path

import httpx
import psycopg2
from psycopg2.extras import execute_values

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

HEADERS = {
    "User-Agent": "OrtonaStrade/1.0 (https://github.com/Lucyga/ortona-sentinel)",
    "Accept": "application/json",
}

OVERPASS_QUERY = """
[out:json][timeout:180];
area["boundary"="administrative"]["name"="Ortona"]["admin_level"="8"]->.ortona;
(
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|service|living_street)$"](area.ortona);
);
out geom;
""".strip()


def fetch_overpass_data() -> dict:
    last_error = None
    for endpoint in OVERPASS_ENDPOINTS:
        print(f"Interrogazione Overpass API: {endpoint} ...")
        try:
            with httpx.Client(timeout=190.0, headers=HEADERS) as client:
                resp = client.post(endpoint, data={"data": OVERPASS_QUERY})
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            print(f"Errore su {endpoint}: {exc}", file=sys.stderr)
            last_error = exc
    raise RuntimeError(f"Impossibile scaricare i dati da Overpass API: {last_error}")


def parse_ways(data: dict) -> list[tuple[int, str | None, str, str]]:
    """Return list of (osm_id, nome_via, tipologia, wkt_linestring)."""
    rows: list[tuple[int, str | None, str, str]] = []
    seen_ids: set[int] = set()

    for element in data.get("elements", []):
        if element.get("type") != "way":
            continue
        osm_id = element.get("id")
        geom = element.get("geometry") or []
        if not osm_id or len(geom) < 2 or osm_id in seen_ids:
            continue

        seen_ids.add(osm_id)
        tags = element.get("tags") or {}
        nome_via = tags.get("name") or tags.get("ref")
        tipologia = tags.get("highway", "unclassified")

        coords = ", ".join(f"{pt['lon']} {pt['lat']}" for pt in geom)
        wkt = f"LINESTRING({coords})"
        rows.append((int(osm_id), nome_via, tipologia, wkt))

    return rows


def upsert_roads(sync_db_url: str, rows: list[tuple[int, str | None, str, str]]) -> None:
    if not rows:
        print("Nessuna strada trovata da importare.")
        return

    conn = psycopg2.connect(sync_db_url)
    try:
        with conn:
            with conn.cursor() as cur:
                query = """
                INSERT INTO roads (osm_id, nome_via, tipologia, geometria, lunghezza_m, stato_attuale, indice_gravita)
                SELECT
                    v.osm_id,
                    v.nome_via,
                    v.tipologia,
                    ST_GeomFromText(v.wkt, 4326),
                    ST_Length(ST_GeomFromText(v.wkt, 4326)::geography),
                    'ottimo'::road_status_enum,
                    0.0
                FROM (VALUES %s) AS v(osm_id, nome_via, tipologia, wkt)
                ON CONFLICT (osm_id) DO UPDATE SET
                    nome_via = COALESCE(EXCLUDED.nome_via, roads.nome_via),
                    tipologia = EXCLUDED.tipologia,
                    geometria = EXCLUDED.geometria,
                    lunghezza_m = EXCLUDED.lunghezza_m,
                    updated_at = NOW();
                """
                execute_values(cur, query, rows, page_size=500)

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
    else:
        data = fetch_overpass_data()

    rows = parse_ways(data)
    print(f"Tratti stradali validi estratti per Ortona: {len(rows)}")

    if args.dry_run:
        print("Modalità --dry-run attiva: nessuna scrittura su DB.")
        return

    upsert_roads(args.db_url, rows)


if __name__ == "__main__":
    main()
