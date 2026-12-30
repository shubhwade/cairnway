# Cairnway

Cairnway helps Indian students plan a degree abroad. It estimates admission chances, matches scholarships, compares living costs in 13 countries and shows what an education loan really costs, and it tells you where every figure comes from.

![A stack of engraved stones turns and lifts apart beside the words Plan your degree abroad](docs/images/home.gif)

[![CI](https://github.com/shubhwade/cairnway/actions/workflows/ci.yml/badge.svg)](https://github.com/shubhwade/cairnway/actions/workflows/ci.yml) [![MIT licence](https://img.shields.io/badge/licence-MIT-7d1736)](LICENSE)

Hikers stack stones into a cairn so the next person can find the way. In Cairnway each part of your plan is a stone, and your plan page shows which ones you have placed.

![A plan with chances, costs and the next step](docs/images/dashboard.png)

## What you can do

| Stone | What it does |
| --- | --- |
| **Profile** | Scores your academics, tests, work, research and finances with a fixed, published formula. |
| **Resume check** | Reads a PDF and lists what to fix first, with the points each fix is worth. It works without AI, and a key adds written advice. |
| **Admit estimate** | Estimates up to ten courses at once and shows every step behind each number. |
| **Scholarships** | Matches 48 awards to your countries and degree, with a link to each provider. |
| **Loan plan** | Works out payments, study-period interest and total cost, compares lenders and tracks real loans. |
| **Shortlist** | A board you drag cards across, from researching to decision. |

There are also country guides with a globe you can turn, part-time work limits, monthly budgets, a portfolio check, and a community with anonymous posts.

## Questions it can answer

- **Does this programme pay for its price?** Every US programme is plotted against the same field elsewhere, by cost and by pay after one and four years.
- **When would the loan be gone?** Change your savings, rate and pay, and compare staying in the US, earning a quarter less and returning to India.
- **What should I improve first?** Move your scores and watch the whole list respond, with the odds of each number of offers.
- **Which country suits me?** Weight living costs, stay-back time, work hours and visa fees, and all 13 countries re-rank.
- **What makes a loan expensive?** See which term moves the payment most, and what an extra ₹5,000 a month saves.

![Pay against yearly cost for every programme in one field](docs/images/course.png)

<table>
  <tr>
    <td><img src="docs/images/estimate.png" alt="Chances at several universities on one scale, with sliders for your scores" /></td>
    <td><img src="docs/images/loan.png" alt="Loan sliders beside the balance over time" /></td>
  </tr>
  <tr>
    <td><img src="docs/images/countries.png" alt="Germany, the UK and the US compared, each figure labelled with its source" /></td>
    <td><img src="docs/images/shortlist.png" alt="Applications on the shortlist board, compared side by side" /></td>
  </tr>
</table>

It works on a phone too.

<p>
  <img src="docs/images/phone-dashboard.png" alt="The dashboard on a phone" width="260" />
  <img src="docs/images/phone-loan.png" alt="The loan planner on a phone" width="260" />
</p>

## Run it

You need [Node.js](https://nodejs.org) 22 or 24. No keys and no database server are needed.

```bash
git clone https://github.com/shubhwade/cairnway.git
cd cairnway
npm ci
npm start
```

Open <http://localhost:3000>. The catalogue loads by itself on the first start, and your data stays in `app/database/cairnway.db`.

To try the planning rules without the site:

```bash
node examples/estimate.js
```

Optional features such as Google sign-in, email links and AI advice each need a key. [`.env.example`](.env.example) lists them, and [docs/DEPLOY.md](docs/DEPLOY.md) explains how to put the site online.

## Where the data comes from

| Data | Size | Source |
| --- | --- | --- |
| US universities and master's programmes, with graduate pay | 1,440 and 13,720 | [College Scorecard](https://collegescorecard.ed.gov/data/), US Department of Education |
| Other universities, names and websites only | 3,156 | [University domains list](https://github.com/Hipo/university-domains-list) |
| Visa fees, funds, work limits and stay-back time | 13 countries | Government pages where we could read them, each linked |
| Exchange rates | 10 currencies | [European Central Bank, through Frankfurter](https://frankfurter.dev) |

Every country figure is labelled *official*, *reported* or *estimate*. Figures the government withholds stay blank. [docs/DATA.md](docs/DATA.md) covers the sources and their gaps, and [docs/METHODOLOGY.md](docs/METHODOLOGY.md) has the formulas with worked examples.

**Please read this first.** The admit estimate is a set of planning rules, not a model trained on admission decisions. US pay figures mostly leave out international students. Rules and fees change, so check the official page before you apply or pay.

## How it is built

- **Server:** Express and SQLite. On hosts without a disk, such as Vercel, a free Upstash Redis database keeps the accounts. Until you connect one, each browser carries an encrypted copy of its own.
- **Pages:** plain HTML, CSS and JavaScript modules, with no framework, no build step and no scripts from other sites.
- **Security:** private resume files, escaped templates, a strict content policy and single-use reset links. See [SECURITY.md](SECURITY.md).

```text
app/
  database/   schema, loader and the reference files
  lib/        planning rules, storage, email, AI and security
  routes/     one file for each part of the API
  views/      page content, placed inside one shared layout
  public/     styles, scripts, font and icon
scripts/      rebuild the data, check links, write release notes
tests/        unit, API, data and page tests
e2e/          one student's journey in a real browser
```

## Test it

```bash
npm test                # about 5 seconds, no network
npm run lint
npm run test:browser    # needs Chrome
npm run test:servers    # the same journey, across three servers that share nothing
```

GitHub runs them all on every pull request. The data refresh and release pipelines are described in [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). The data, font and drag-and-drop library keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
