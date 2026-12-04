# GitHub Pages preview
The independent CI run for 4be75fa passed 17 tests, migration validation, build and smoke. It allowed lint failures (4 errors, 6 warnings). This change addresses those findings and makes lint a mandatory gate. New results must be independently verified.

After a successful push CI, Publish storefront preview builds the exact passing revision and deploys it through GitHub Pages Actions. In repository Settings > Pages > Build and deployment, select GitHub Actions as Source if still configured to publish from gh-pages. No PAT required. The existing gh-pages branch is preserved. See https://deepmindq.github.io/Dhara/revision.txt after deployment to confirm the deployed SHA.

Public preview is deliberately static: no account or checkout forms, real payments, review submission or subscription activation. Existing catalog and imagery remain visible with a preview warning and noindex. Full backend functionality runs on a separate Node server with PostgreSQL. No commercial deployment, hosting purchase or domain purchase yet. This does not resolve the remaining security/financial issues in POST-MERGE-REVIEW.md.
