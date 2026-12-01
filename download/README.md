# Dhara Naturals — deliverables

**dhara-gh-pages-deploy.zip** — the full static build of the storefront
(what is already deployed and live on GitHub Pages). Contents match the
`gh-pages` branch of https://github.com/DeepMindQ/Dhara exactly. Keep it
as a backup, or upload its contents to any static host.

Live site: https://deepmindq.github.io/Dhara/

## Updating the live site

From the project root (sandbox):

    bun run deploy

That runs the Pages export build and pushes `out/` to the `gh-pages`
branch; GitHub Pages rebuilds automatically within a minute or two.

Or rebuild the classic way:

    bun run build:pages     # produces out/ with .nojekyll
    scripts/deploy-gh-pages.sh

## This round of premium enhancements

- Circular "DHARA NATURALS · WOOD-PRESSED" brand seal stamped on all 13
  product photos (`public/products/*-sealed.png`) — the logo now appears
  on every image.
- New conversion sections: customer reviews ("Kitchens that made the
  switch"), honest FAQ accordion, floating WhatsApp order button, hero
  trust row (refund promise / COD / WhatsApp), walnut sale bar.
- Brand assets: wood-palette favicon, apple-touch-icon, 1200x630
  og-image for link shares.
