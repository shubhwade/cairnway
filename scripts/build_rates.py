#!/usr/bin/env python3
"""Build app/database/data/exchange_rates.json.

Source: European Central Bank reference rates, through api.frankfurter.dev.
The UAE dirham is not published there, so it uses its fixed peg to the dollar.
Usage: python3 scripts/build_rates.py   (standard library only)
"""
import json
import urllib.request
from pathlib import Path

URL = "https://api.frankfurter.dev/v1/latest?base=USD"
OUT = Path(__file__).resolve().parent.parent / "app" / "database" / "data" / "exchange_rates.json"
AED_PER_USD = 3.6725


def to_rupees(reply, currencies):
    """Rupees for one unit of each currency, from rates quoted per US dollar."""
    per_usd = {**reply["rates"], "USD": 1, "AED": AED_PER_USD}
    return {c: 1 if c == "INR" else round(per_usd["INR"] / per_usd[c], 4) for c in currencies}


def main():
    saved = json.loads(OUT.read_text(encoding="utf-8"))
    request = urllib.request.Request(URL, headers={"User-Agent": "cairnway-data-build"})
    with urllib.request.urlopen(request, timeout=60) as r:
        reply = json.load(r)
    saved["date"] = reply["date"]
    saved["rate_to_inr"] = to_rupees(reply, saved["rate_to_inr"])
    OUT.write_text(json.dumps(saved, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"exchange_rates.json: {reply['date']}, 1 USD = {saved['rate_to_inr']['USD']} INR")


if __name__ == "__main__":
    main()
