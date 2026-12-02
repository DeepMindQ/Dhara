# Dhara Naturals — GitHub Pages deploy bundle

`dhara-gh-pages-deploy.zip` (4.1 MB) is the complete static site, ready to
deploy. It includes the `.nojekyll` marker (fixes the GitHub Pages blank
page) and all new assets:

- 13 product photos with the real brand label (eagle crest, DHARA NATURALS,
  gold frame) printed on white labels
- 4 bundle hero shots (Everyday Kitchen Trio, Grandmother's Ritual Pack,
  Ganuga Family Box, Festival Sweets Kit)
- The wooden-barrel dark theme with gold engraved accents

## Deploy

Option A — one command from the project root (needs a PAT with repo write
access, e.g. `github_pat_...`):

    GITHUB_TOKEN=<your PAT> bun run deploy

Option B — manual:

1. Unzip `dhara-gh-pages-deploy.zip` (contents at the archive root, incl.
   `.nojekyll` — use `unzip` so the dotfile is kept).
2. Push the folder contents to the `gh-pages` branch of
   `https://github.com/DeepMindQ/Dhara` (orphan commit, root of branch).
3. GitHub Pages serves it at https://deepmindq.github.io/Dhara/
   (first build takes ~1–2 minutes).

## What was built this round

- Real logo assets extracted from `01Flex_compressed.pdf` (eagle crest,
  hexagon emblem, wordmark) and applied across the site: header, hero,
  footer, favicons, og-image and every product label.
- New product photography pipeline: base photos with blank white labels
  generated, then the exact label artwork (rendered with Cinzel/Fraunces +
  the real crest) printed via image-edit for photoreal results.
- Full theme restyle: dark espresso wood + aged gold + forest green
  ("wooden oil barrel cellar"), gold sheen buttons, floating hexagon emblem,
  shimmer ribbons, marquee, scroll reveals, reduced-motion support.
