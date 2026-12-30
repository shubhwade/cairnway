#!/usr/bin/env python3
"""Build app/database/data/universities.csv.

Sources
  1. Hipo "university-domains-list" (MIT licence): names, websites, regions.
  2. us_universities.csv, already built from the US College Scorecard. A US
     entry whose website or name matches a Scorecard school is dropped here,
     because the Scorecard row carries the official figures.

Usage: python3 scripts/build_universities.py [local_world_universities.json]
Standard library only.
"""
import csv
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

URL = ("https://raw.githubusercontent.com/Hipo/university-domains-list/"
       "master/world_universities_and_domains.json")
DATA = Path(__file__).resolve().parent.parent / "app" / "database" / "data"
COUNTRIES = {
    "United States": "usa", "United Kingdom": "uk", "Canada": "canada",
    "Germany": "germany", "Australia": "australia", "Ireland": "ireland",
    "Singapore": "singapore", "Netherlands": "netherlands", "Sweden": "sweden",
    "New Zealand": "newzealand", "France": "france", "Japan": "japan",
    "United Arab Emirates": "dubai",
}


def host(url):
    """Registrable-ish host: www.cs.cmu.edu -> cmu.edu for .edu, else no www."""
    name = (urlparse(url if "//" in url else "//" + url).hostname or "").lower()
    name = re.sub(r"^www\d*\.", "", name)
    return ".".join(name.split(".")[-2:]) if name.endswith(".edu") else name


def norm(name):
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    text = re.sub(r"\(.*?\)", " ", text.lower()).replace("&", " and ")
    return " ".join(w for w in re.findall(r"[a-z0-9]+", text)
                    if w not in {"the", "of", "at", "main", "campus", "and"})


def load(path=None):
    if path:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    with urllib.request.urlopen(URL, timeout=60) as response:
        return json.load(response)


def build(world, scorecard):
    hosts = {host(r["website"]) for r in scorecard if r["website"]}
    names = {norm(r["name"]) for r in scorecard}
    seen, rows = set(), []
    for item in world:
        code = COUNTRIES.get(item["country"])
        name = " ".join(item["name"].split())
        site = (item.get("web_pages") or [""])[0].strip()
        key = (code, norm(name))
        if not code or not key[1] or key in seen:
            continue
        if code == "usa" and (host(site) in hosts or key[1] in names):
            continue
        seen.add(key)
        rows.append({"country": code, "name": name,
                     "region": item.get("state-province") or "", "website": site})
    return sorted(rows, key=lambda r: (r["country"], r["name"].lower()))


def main():
    with open(DATA / "us_universities.csv", encoding="utf-8", newline="") as handle:
        scorecard = list(csv.DictReader(handle))
    rows = build(load(sys.argv[1] if len(sys.argv) > 1 else None), scorecard)
    with open(DATA / "universities.csv", "w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, ["country", "name", "region", "website"],
                                lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(rows)} directory universities")


if __name__ == "__main__":
    main()
