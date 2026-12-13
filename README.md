# Capy Daily

A daily path puzzle: hop the capybara over every grass tile exactly once and finish in the hot spring.
Spec: `../briefs/capy-daily.md`.

```
npm install
npm run dev          # play locally (add ?debug=1 to expose state; ?ads=fail forces failed ads; ?date=2027-01-10 fakes the date; ?puzzle=p5-002 opens one puzzle)
npm test             # rules, solver, generator and bundled-content checks
npm run levelgen     # regenerate src/content/*.json (about 5 minutes)
npm run build        # type-check + production build into dist/
npm run check-build  # fails if dist/ is over 2.5 MB or 70 files
```

Ads and analytics are stubs (`src/platform/`). Real CrazyGames / Poki adapters are added at launch.
