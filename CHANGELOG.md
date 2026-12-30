# Changelog

Versions follow [semantic versioning](https://semver.org).

## 1.1.0 - 2026-12-30

### New

- A new homepage: a cairn drawn in fine engraved lines that turns, lifts apart and changes light as you scroll.
- New colours, burgundy and sky blue, all set from one short list at the top of `base.css`. The new logo is a small cairn.
- Every page redrawn on white with hairlines and aligned figures, and no illustrations. Your plan now shows your chances, what each course would cost against your money, and the next step.
- Sign-in pages share the homepage cairn.
- **Courses:** pay ranges for 144 fields, each programme plotted against the same field at other universities, and how long the loan would last in three futures.
- **Admit estimate:** sliders for your scores, the odds of each number of offers, and which change would help most.
- **Loans:** what moves the payment, a grid of rates and lengths, the saving from paying extra, and two loans side by side.
- **Countries:** a ranking you weight yourself, each country's place among the 13, and what a weaker rupee would cost.
- **Universities:** cost against selectivity on one plot, and each programme's pay against the usual for its field.
- **Shortlist, scholarships, resume, profile and part-time work:** a side-by-side table, a map of awards by country and degree, the points each fix is worth, where your score has room, and the hourly pay that would cover living costs.
- An engraved globe you can turn on the country pages, with routes from India to the countries you choose.
- Loan charts, bars and totals that move to their new values.
- New lettering, Geist, on every page.

### Fixed

- Accounts now work on Vercel without a database. Before, each request could reach a server that had never seen the account, so pages said "Please sign in first".
- Japan's visa fee, which we could not find, says "Not published" instead of ₹0.
- `/api/status` tests the database with a real write, and names the setting to change when it fails.
- Quotes, spaces and a missing `https://` in pasted settings no longer break the site.
- Signing up says when the database cannot be reached, instead of "Something went wrong".
- Error pages have their styling back.

## 1.0.0 - 2026-12-30

The first release as Cairnway. The project began as AbroadReady, inside a repository called Uni Atlas.

### New

- A new design for every page, with a dashboard that builds a cairn as your plan comes together.
- 13,720 US master's programmes with graduate pay, and 4,596 universities in 13 countries.
- Admit estimates that show every step, and a limit for very selective universities.
- Side-by-side country comparison, with a source or an estimate label on every figure.
- A loan balance chart, loan and payment tracking, and monthly budgets with notes.
- Replies, votes, editing and deleting in the community, and outcome reports on courses.
- A sources page, a password reset page and account deletion.
- Accounts that survive restarts on Vercel, with a connected Upstash Redis store.

### Fixed

- The shortlist now saves to your account.
- Course search looks at every course, not only the first page.
- Resumes are private. They used to be reachable by anyone with the address.
- Links for resetting a password, confirming an email and signing in can no longer stand in for each other.
- Text typed by one person can no longer run as code in another person's browser.

### Removed

- Rankings, placement rates, lender ratings, scholarship amounts and deadlines that had no source.
