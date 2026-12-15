# M7 storefront

A mobile first Shopify storefront built on Shopify Dawn. Open the running local preview at **http://127.0.0.1:9292/?demo=1** to see a clearly labeled sample catalog, or **http://127.0.0.1:9292/** for the homepage without sample products.

## Preview and checks

```powershell
npm.cmd install --cache .npm-cache
npm.cmd run preview
node scripts/validate-theme.mjs
npm.cmd run test:preview
```

The browser tests require Chrome, Edge, or a Playwright Chromium installation. Set `M7_BROWSER_PATH` if the browser is installed elsewhere. Preview listens on port 9292; set `M7_PREVIEW_PORT` to change it. `.preview/test-report.json` records the browser results and distinguishes actual theme checks from simulated shopping checks.

Completed verification: **18/18 browser checks passed** (12 actual local theme checks and 6 simulated commerce checks). Shopify CLI Theme Check passed with **0 errors and 27 inherited Dawn warnings**, with no warnings in custom M7 files; its report is `.preview/theme-check.json`. Static validation passed 1,629 checks. Desktop and phone screenshots are in `.preview/screenshots/`.

## Theme editor

The homepage JSON template contains four removable, reorderable sections:

- **M7 watch campaign:** opening image, hosted video, motion toggle, headline, description, button label and caption. Its shop link jumps immediately to `#products`.
- **M7 collections:** select Watches/Jewelry collections and their images, titles and captions.
- **M7 featured products:** select a collection (all products by default), heading and product count. Product cards read Shopify images, prices, currency, variants and availability.
- **M7 in the details:** image, headline, rich text and an optional story link.

The header has an editable announcement and navigation menu. The footer has menu/contact settings and shows shipping, refund, privacy and terms links only when Shopify policy content exists.

Native Dawn product pages retain their real media galleries, variant selection, quantity controls and add to cart. Native Dawn cart forms and Shopify checkout are retained. The default cart style is the cart page. The cart icon's section uses the same M7 markup as the header so AJAX quantity changes preserve its appearance and accessible count.

## Supplied media

| Original | Theme asset | Placement |
| --- | --- | --- |
| `media/Image (15).png` | `assets/m7-hero.png` | Watch campaign poster, Watches collection and watch detail |
| `media/Video.mp4` | `assets/m7-reveal.mp4` | Desktop scroll controlled reveal |
| `media/Image (16).png` | `assets/m7-jewelry.png` | Jewelry collection |

Both PNGs and the MP4 first frame were visually inspected. The watch PNG matches the video opening; the other image shows a gold gemstone bracelet. The MP4 is 1280×720 and 5.056 seconds long. Originals are preserved.

The campaign keeps the poster beneath the video until decoded frames are available. Desktop scrolling maps directly to video time in either direction through a short sticky stage, using passive scroll listeners and a single animation frame update. No wheel or touch scrolling is intercepted. Mobile, reduced motion and data saving visitors keep the image without requesting the MP4. Missing or delayed video leaves the poster and shopping link usable. With JavaScript disabled, the image and native anchor remain functional. Theme editor section loading/removal is supported.

## Shopify connection

```powershell
shopify theme dev --store your-store.myshopify.com
```

Then choose real collections, upload product galleries/variants, select navigation and contact pages, and supply policies in Shopify. No store credentials were provided; nothing has been published.

Local `.preview/` sample products, USD prices, sizes, availability, gallery crops and cart storage are demonstration fixtures. They are never loaded by the production Liquid layout. Real Shopify rendering, inventory, currencies, add to cart, cart API quantities and checkout handoff, shipping/tax/payment settings require a connected store for end to end verification. See [README-preview.md](README-preview.md).

`.shopifyignore` excludes local server files, sample data, original media copies, dependencies and test artifacts from theme deployment. `dist/m7-theme.zip`, when present, contains only the theme directories and license.

Based on [Shopify Dawn](https://github.com/Shopify/dawn), source commit `779b2830977d6c9ebc817422e09de21885c33217`. The original MIT license is preserved in `LICENSE-DAWN.md`.
