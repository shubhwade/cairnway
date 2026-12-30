# Data

The files are in [`app/database/data/`](../app/database/data). They are loaded into SQLite on the first start, and again whenever one of them changes. Nothing is downloaded while the site runs, except today's exchange rates.

## Labels

Each country figure carries a `source`, a `status` and a `note`.

- `official`: read on the site of the government or body that sets it.
- `secondary`: read on another site, because the official page could not be opened from our build machine.
- `estimate`: a planning figure of our own, or a well-known rule whose official page we could not open.

A test fails if a figure has no label, or if an `official` or `secondary` figure has no link.

## US universities and programmes

**Source:** [College Scorecard](https://collegescorecard.ed.gov/data/), US Department of Education. `us_source.json` names the exact files.

**Kept:** operating universities with graduate students, and master's programmes that reported at least ten graduates in one of the two latest years and are not taught entirely online.

**Know before you use it:**

- *Pay* is the median one and four years after finishing. It covers graduates who were working and had received federal student aid. International students cannot get that aid, so they are mostly missing.
- *Cost for a year* is the out-of-state **undergraduate** tuition plus off-campus living and books. Master's fees differ by programme.
- *Admission rate* is for **undergraduates**. There is no national graduate rate.
- *Programmes* are fields of study under federal CIP codes, so one row can cover several degrees with their own names.
- *STEM* is marked only for CIP series 14, 26, 27 and 40. Other fields can qualify, so they show as "check", never as "no".
- Withheld values stay blank. They are never filled in.

## Universities elsewhere

**Source:** Hipo's [university-domains-list](https://github.com/Hipo/university-domains-list). It is kept by volunteers and gives a name and a website, so that is all we show. US entries that match a Scorecard school are dropped.

## Countries

**File:** `countries.json`, read on 30 December 2026. The [sources page](../app/views/sources.html) of the site lists every figure with its link.

The lists of banks, phone networks, shops and cities, and the monthly split between rent and food, are general pointers and estimates.

## Exchange rates

**File:** `exchange_rates.json`, the European Central Bank's reference rates through [Frankfurter](https://frankfurter.dev). The bank does not publish the UAE dirham, so that one uses its fixed peg of 3.6725 to the US dollar. The site asks for today's rates and falls back to this file.

## Lenders

**File:** `lenders.json`. Interest rates are planning estimates, because lenders do not publish one rate for everyone. SBI's loan limits come from its own page.

## Scholarships

**File:** `scholarships.json`. Names, providers and links only. We leave out amounts and deadlines, because an old one is worse than none.

## Refresh it

```bash
python3 scripts/build_scorecard.py       # downloads about 100 MB
python3 scripts/build_universities.py
python3 scripts/build_rates.py
node scripts/check-links.js
npm test
```

Or run **Refresh data** from the repository's Actions tab. It does the same and pushes a branch to review. Two tests hold the catalogue's size and a sample programme, so after a refresh update those tests and the counts in the README and pages.

Country rules are read by a person. Change the value, its `source`, `status` and `note`, and the file's `checked_on` date together.
