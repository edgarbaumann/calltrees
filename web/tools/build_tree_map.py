"""Rebuild the local map index with Python 3 (no dependencies).

Data: City of Vienna – data.wien.gv.at (CC BY 4.0)
Source: BAUMKATOGD. Use an optional saved CSV path to rebuild without a network call.
"""
import csv
import gzip
import io
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen


URL = ("https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0"
       "&typeName=ogdwien:BAUMKATOGD&srsName=EPSG:4326&outputFormat=csv"
       "&propertyName=BAUM_ID,SHAPE,GATTUNG_ART,PFLANZJAHR,STAMMUMFANG,"
       "BAUMHOEHE_TXT,KRONENDURCHMESSER_TXT,BEZIRK,OBJEKT_STRASSE")
TARGET = Path(__file__).resolve().parents[1] / "assets" / "vienna-trees.json.gz"


def build(stream):
    species, streets, sizes = {}, {}, {}
    points = []
    for row in csv.DictReader(stream):
        if row["GATTUNG_ART"] == "Jungbaum wird gepflanzt":
            continue  # Planned planting sites are not existing trees.
        lon, lat = map(float, row["SHAPE"].split("(")[1].split(")")[0].split())
        street = re.sub(r"^\d{1,2}\.,?\s*", "", row["OBJEKT_STRASSE"]).split(",")[0].strip()
        name = row["GATTUNG_ART"]
        height, crown = row["BAUMHOEHE_TXT"], row["KRONENDURCHMESSER_TXT"]
        points.append([
            round(lat * 1e6), round(lon * 1e6), int(row["BAUM_ID"]),
            species.setdefault(name, len(species)), streets.setdefault(street, len(streets)),
            int(row["BEZIRK"] or 0), int(row["PFLANZJAHR"] or 0), int(row["STAMMUMFANG"] or 0),
            sizes.setdefault(height, len(sizes)), sizes.setdefault(crown, len(sizes)),
        ])
    # Sorting by latitude lets the map skip rows outside its north/south bounds.
    points.sort()
    if len(points) < 200_000 or len(set(p[2] for p in points)) != len(points):
        raise ValueError("Incomplete register or duplicate tree numbers")
    return dict(species=list(species), streets=list(streets), sizes=list(sizes), points=points)


if __name__ == "__main__":
    try:
        with (open(sys.argv[1], "rb") if len(sys.argv) > 1 else urlopen(URL, timeout=40)) as data:
            index = build(io.TextIOWrapper(data, encoding="utf-8-sig"))
        raw = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode()
        archive = gzip.compress(raw, compresslevel=6, mtime=0)
        if gzip.decompress(archive) != raw:
            raise ValueError("Invalid archive")
        temp = TARGET.with_suffix(".tmp")
        temp.write_bytes(archive)
        temp.replace(TARGET)
        print(f'{len(index["points"]):,} trees, {len(archive):,} bytes')
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f"Keeping the previous map. {error}")
