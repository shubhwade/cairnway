"""Build data/us_universities.csv, data/us_programs.csv and data/us_fields.csv.

Source: College Scorecard, U.S. Department of Education.
https://collegescorecard.ed.gov/data/

Usage:
    python scripts/build_scorecard.py                 # find and download the current files
    python scripts/build_scorecard.py INST.zip FOS.zip  # use files already on disk

What is kept, and why:
  * universities that are operating, grant graduate degrees and enrol graduate students
  * master's programmes (credential level 5) with at least 10 graduates in one of the
    two latest award years, so that one-person programmes do not look like options
  * nothing taught entirely at a distance, because it cannot support a student visa
Suppressed values stay empty. They are never filled in or averaged.
"""

import csv
import io
import json
import re
import sys
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

PAGE = "https://collegescorecard.ed.gov/data/"
OUT = Path(__file__).resolve().parent.parent / "app" / "database" / "data"
MIN_GRADUATES = 10


def number(value):
    """Return an int or float, or None for the Scorecard's missing and suppressed codes."""
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return int(n) if n == int(n) else n


def rows(blob):
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        name = next(n for n in z.namelist() if n.endswith(".csv") and not n.startswith("__MACOSX"))
        with z.open(name) as fh:
            yield from csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig"))


def fetch(url):
    with urllib.request.urlopen(url, timeout=300) as r:
        return r.read()


def find_urls():
    page = fetch(PAGE).decode("utf-8", "replace")
    out = []
    for kind in ("Institution", "Field-of-Study"):
        hit = re.search(r'https://[^"\s]+/Most-Recent-Cohorts-%s_\d+\.zip' % kind, page)
        if not hit:
            raise SystemExit(f"No {kind} download found on {PAGE}")
        out.append(hit.group(0))
    return out


def write(name, header, data):
    with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(header)
        w.writerows(["" if v is None else v for v in row] for row in data)
    print(f"{name}: {len(data)} rows")


def main(argv):
    OUT.mkdir(parents=True, exist_ok=True)
    if len(argv) == 2:
        names = [Path(a).name for a in argv]
        inst_zip, fos_zip = (Path(a).read_bytes() for a in argv)
    else:
        urls = find_urls()
        names = [u.rsplit("/", 1)[1] for u in urls]
        inst_zip, fos_zip = (fetch(u) for u in urls)

    schools = {}
    for r in rows(inst_zip):
        if r["CURROPER"] == "1" and r["HIGHDEG"] == "4" and (number(r["GRADS"]) or 0) > 0:
            schools[r["UNITID"]] = r

    programs, fields = [], {}
    for r in rows(fos_zip):
        if r["CREDLEV"] != "5" or r["UNITID"] not in schools or r["DISTANCE"] not in ("1", "2"):
            continue
        graduates = max(number(r["IPEDSCOUNT1"]) or 0, number(r["IPEDSCOUNT2"]) or 0)
        if graduates < MIN_GRADUATES:
            continue
        cip = r["CIPCODE"].zfill(4)
        fields[cip] = r["CIPDESC"].strip().rstrip(".")
        programs.append((int(r["UNITID"]), cip, graduates, number(r["EARN_MDN_1YR"]), number(r["EARN_MDN_4YR"])))
    programs.sort()

    used = {p[0] for p in programs}
    control = {"1": "public", "2": "private nonprofit", "3": "private for-profit"}
    unis = []
    for uid in sorted(used):
        r = schools[str(uid)]
        url = r["INSTURL"].strip()
        if url and not url.startswith("http"):
            url = "https://" + url
        living = [number(r[k]) for k in ("ROOMBOARD_OFF", "OTHEREXPENSE_OFF", "BOOKSUPPLY")]
        unis.append((
            uid, r["INSTNM"].strip(), r["CITY"].strip(), r["STABBR"], url if url not in ("https://NA",) else "",
            control.get(r["CONTROL"], ""), number(r["UGDS"]), number(r["GRADS"]), number(r["ADM_RATE"]),
            number(r["TUITIONFEE_OUT"]), sum(living) if None not in living else None,
        ))

    write("us_universities.csv", ["unitid", "name", "city", "state", "website", "control", "undergraduates",
                                  "graduates", "undergrad_admission_rate", "undergrad_tuition_usd", "living_cost_usd"], unis)
    write("us_programs.csv", ["unitid", "cip4", "graduates", "earnings_1yr_usd", "earnings_4yr_usd"], programs)
    write("us_fields.csv", ["cip4", "title"], sorted(fields.items()))
    (OUT / "us_source.json").write_text(json.dumps({
        "publisher": "U.S. Department of Education, College Scorecard",
        "page": PAGE, "files": names, "built_on": date.today().isoformat(),
        "min_graduates": MIN_GRADUATES,
    }, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
