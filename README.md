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

Completed verification: **22/22 browser checks passed** (16 actual local theme checks and 6 simulated commerce checks). Shopify CLI Theme Check passed with **0 errors and 27 inherited Dawn warnings**, with no warnings in custom M7 files; its report is `.preview/theme-check.json`. Static validation passed 1,652 checks. Desktop, tablet and phone screenshots are in `.preview/screenshots/`.

Phone performance is checked on Lighthouse's mobile profile (Moto G Power 412×823 at 1.75x, 150 ms RTT, 1.6 Mbps down, 0.75 Mbps up, 4x CPU slowdown, cache disabled) against the local preview: **LCP 0.85 s** with the 51 KB phone poster, down from 47.5 s with the former 4.6 MB PNG. The test fails above 2.5 s. After launch, confirm the field p75 in Shopify's web performance report or CrUX.

## Theme editor

The homepage JSON template contains four removable, reorderable sections:

- **M7 watch campaign:** opening image, phone image (portrait 9:16) and the share of its quiet top the headline may sit over, hosted video, motion toggle, scroll distance for the reveal (120vh by default), headline, description, button label and caption. Its shop link jumps immediately to `#products`. Uploaded images honor their Shopify focal point.
- **M7 collections:** select Watches/Jewelry collections and their images, titles and captions.
- **M7 featured products:** select a collection (all products by default), heading and product count. Product cards read Shopify images, prices, currency, variants and availability.
- **M7 in the details:** image, headline, rich text and an optional story link.

The header has an editable announcement and navigation menu. The footer has menu/contact settings and shows shipping, refund, privacy and terms links only when Shopify policy content exists.

Native Dawn product pages retain their real media galleries, variant selection, quantity controls and add to cart. Native Dawn cart forms and Shopify checkout are retained. The default cart style is the cart page. The cart icon's section uses the same M7 markup as the header so AJAX quantity changes preserve its appearance and accessible count.

## Supplied media

| Original | Theme asset | Placement |
| --- | --- | --- |
| `media/Image (15).png` | `assets/m7-hero-{1280,1920,2720}.webp` (31–98 KB) | Watch campaign poster, Watches collection and watch detail |
| `media/Image (15).png` | `assets/m7-hero-mobile-{640,960,1228}.webp` (28–73 KB, 4:5 crop around the watch) | Phone and portrait-tablet campaign poster |
| `media/Video.mp4` | `assets/m7-reveal.mp4` (re-encoded for scrubbing, 1.4 MB) | Desktop scroll controlled reveal |
| `media/Image (16).png` | `assets/m7-jewelry-{1280,1920}.webp` (70–127 KB) | Jewelry collection and empty catalog state |

Both PNGs and the MP4 first frame were visually inspected. The watch PNG matches the video opening; the other image shows a gold gemstone bracelet. The MP4 is 1280×720, 24 fps and 5.04 seconds long. Originals are preserved in `media/`; the WebP derivatives were made with ImageMagick (quality 78–80, 40 dB PSNR against the PNG in the light-shaft gradient).

The campaign keeps the poster beneath the video until decoded frames are available. Only screens at least 990 px wide with a mouse or trackpad (hover and fine pointer) scrub: scrolling a sticky stage maps directly to video time in either direction, stopping one frame (1/24 s) before the end, using passive scroll listeners, one animation frame update and one seek in flight at a time. No wheel or touch scrolling is intercepted and nothing eases or coasts. Phones, touch screens, reduced motion and Save-Data visitors keep the image and never request the MP4; preference changes are rechecked live. **Pause motion / Resume motion** sits in the campaign's bottom bar from the start; a pause is remembered in that browser, and while paused the MP4 is not downloaded. Adding or removing the scroll track keeps whatever the visitor is looking at in place. A video error or an 8 second timeout returns to the poster and normal scrolling. With JavaScript disabled, the image and native anchor remain functional. Theme editor section loading/removal is supported.

On phones and portrait tablets the headline, text and button sit above the photograph and never over the product, at 320–430 px and at 200% zoom. A portrait phone image may tuck its quiet top under the copy (the headline space setting); when the copy is taller, the section grows instead. Small labels and body text on ivory or paper use ink (13–14:1 contrast; the former grey measured 3.85–4.55:1). Champagne stays decorative, and focus rings are ink on light grounds and champagne only on the dark bands.

### Hero film encoding

`assets/m7-reveal.mp4` is re-encoded from `media/Video.mp4` for scrubbing: a keyframe every 6 frames, its index at the front (fast start) and no audio track, 1.4 MB instead of 4.4 MB (SSIM 0.994 against the original). The original had one keyframe in 121 frames, so every seek decoded from the start: in Chrome a scroll jump took 57 ms median and 133 ms worst case, and now takes 5 ms and 10 ms. Check any file, or the rendition Shopify actually delivers, with `node scripts/inspect-video.mjs <file.mp4 | https://…mp4>`; encode new films with `ffmpeg -i in.mp4 -an -c:v libx264 -preset slow -crf 20 -g 6 -keyint_min 6 -sc_threshold 0 -pix_fmt yuv420p -movflags +faststart out.mp4`. The theme scrubs the largest Shopify MP4 rendition up to 1080p; Shopify re-encodes uploads, so inspect that delivered rendition, and if it is not scrub-ready keep the film as `assets/m7-reveal.mp4`, which is served as is.

## Shopify connection

```powershell
shopify theme dev --store your-store.myshopify.com
```

Then choose real collections, upload product galleries/variants, select navigation and contact pages, and supply policies in Shopify. No store credentials were provided; nothing has been published.

Local `.preview/` sample products, USD prices, sizes, availability, gallery crops and cart storage are demonstration fixtures. They are never loaded by the production Liquid layout. Real Shopify rendering, inventory, currencies, add to cart, cart API quantities and checkout handoff, shipping/tax/payment settings require a connected store for end to end verification. See [README-preview.md](README-preview.md).

`.shopifyignore` excludes local server files, sample data, original media copies, dependencies and test artifacts from theme deployment. `dist/m7-theme.zip`, when present, contains only the theme directories and license.

Based on [Shopify Dawn](https://github.com/Shopify/dawn), source commit `779b2830977d6c9ebc817422e09de21885c33217`. The original MIT license is preserved in `LICENSE-DAWN.md`.
