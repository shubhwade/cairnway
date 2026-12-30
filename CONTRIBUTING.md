# Contributing

Thank you for helping. Corrections to a visa rule, fee or link are as welcome as code.

## Correct a figure

1. Find the government or provider page that states it.
2. Edit the file in `app/database/data/`. For a country rule, change `value`, `source`, `status` and `note` together.
3. Run `npm test`, then open a pull request that quotes the sentence you relied on.

Please do not add a figure without a source. If you must estimate, mark it `estimate` and say how you got it.

## Change the code

```bash
npm ci
npm run dev     # restarts when a file changes
npm run check   # lint and tests
npm run test:browser
npm run test:servers
```

- Keep planning rules as pure functions in `app/lib/`, and update `docs/METHODOLOGY.md` with them.
- Build page content with the `html` template from `app/public/js/core.js`. It escapes what people type.
- Give every new route a test that a second account cannot reach the first one's data.
- Tests must not use the network or depend on today's date.
- Never use real people's data in a test or screenshot. `npm run screenshots` remakes the README images with a made-up student.

## Pipelines

| Workflow | Runs | Does |
| --- | --- | --- |
| CI | On pull requests and `main` | Lint, tests on Node.js 22 and 24, and a full journey in Chrome, on one server and across three |
| Refresh data | By hand | Rebuilds the catalogue, lists dead links, pushes a branch to review |
| Release | On a tag such as `v1.0.0` | Tests that commit and publishes its changelog section |

## Release

1. Set the version in `package.json` and `package-lock.json` with `npm version 1.1.0 --no-git-tag-version`.
2. Add a section for it at the top of `CHANGELOG.md`.
3. Merge to `main`, then tag that commit `v1.1.0` and push the tag.
