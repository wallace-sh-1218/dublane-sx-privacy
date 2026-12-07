# dublane.com

Public site for the Dublane macOS app. Cloudflare Pages builds this repository
and serves it from `dublane.com` (`www` 301s to the apex); the same files are
also published on GitHub Pages under `/dublane-sx-privacy/`.
`dublane.pages.dev` still resolves to the same deployment and is kept as a
fallback origin.

## Layout

```
index.html            product page: features, pricing, buying, requirements, download, support
privacy.html          privacy policy (EN / 中文)
terms.html            terms of service (EN / 中文)
refund.html           refund policy (EN / 中文)
aup.html              acceptable use policy (EN / 中文)
thanks.html           post-checkout page (Waffo SUCCESS_URL)
404.html              not-found page, served with a 404 status by Cloudflare
privacy-policy.html   legacy stub, kept for old links
assets/site.css       shared styles for every page above
help/                 user guide (zh at /help/, en at /help/en/)
deploy/_headers       security and cache headers
deploy/_redirects     legacy redirects
deploy/.well-known/   domain-verification files, published when present
functions/api/waffo/  payment bridge (checkout, webhook, status, products)
scripts/build-cloudflare.sh  local build + link check
```

## URLs

Pages are linked without the `.html` extension: Cloudflare Pages serves
`/privacy` from `privacy.html`. The build's link checker accepts that form, so
keep links extensionless and root-absolute (`/refund`, not `refund.html`).

`/privacy-policy.html` and `/privacy-policy` 301 to `/privacy` — the App Store
listing and shipped 1.1.8 builds used the old path.

## Local build

```sh
scripts/build-cloudflare.sh          # writes dist/ and fails on a broken link
python3 -m http.server -d dist 8899  # preview at http://127.0.0.1:8899/
```

`SITE_ORIGIN` overrides the origin used in absolute links. Any `*.pages.dev`
origin (including the Cloudflare build default) is normalized to
`https://dublane.com`, which is also what `robots.txt` and `sitemap.xml` are
generated from, so both custom domains and `pages.dev` previews emit canonical
links for the primary domain.

## Editing rules

- Keep the page header and footer identical across pages; they are plain HTML,
  not a template, so copy them when adding a page.
- Published prices live in two places: the pricing section of `index.html` and
  the Waffo product configuration (`functions/api/waffo/_shared.ts`). Change
  both, and the matching values in the Waffo dashboard.
- The privacy policy text is mirrored from the app repository
  (`docs/privacy-policy.md` → `docs/privacy-policy.html`). When the policy
  changes, update this repository's `privacy.html` in the same pass.
- Every page must keep the footer legal links, the publisher name and
  `xmediaframework@163.com`; Waffo's store review checks them.

## Deploy

Push to `main`; Cloudflare Pages rebuilds automatically. Functions deploy with
the same push.

The payment bridge is still on Waffo **test** credentials (`WAFFO_ENV=test`).
Do not hand out DMG builds until the production key, products and webhook are
switched — see `docs/waffo-payments.md` in the app repository.
