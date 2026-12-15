import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.env.M7_PREVIEW_URL || 'http://127.0.0.1:9292';
const output = path.join(root, '.preview');
await mkdir(path.join(output, 'screenshots'), { recursive: true });
const report = {
  testedAt: new Date().toISOString(),
  url: base,
  scope: 'Actual homepage Liquid/CSS/JavaScript and supplied media rendered by the local preview. Commerce tests use explicitly labeled local fixtures and browser storage; they do not test Shopify.',
  tests: [],
  pageErrors: [],
  screenshots: [],
  needsShopify: ['Real catalog, prices, currency and inventory', 'Native Dawn product media gallery and variant selection', 'Shopify cart add/change/quantity and error responses', 'Native Shopify checkout handoff and payment', 'Merchant policies, contact page, menus and theme-editor save/reload'],
};
const browserPath = process.env.M7_BROWSER_PATH || (existsSync(chromium.executablePath()) ? undefined : ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync));
const browser = await chromium.launch({ headless: true, ...(browserPath ? { executablePath: browserPath } : {}) });
async function test(name, callback, mode = 'actual-local-theme') {
  const started = Date.now();
  try { const evidence = await callback(); report.tests.push({ name, mode, passed: true, milliseconds: Date.now() - started, evidence }); console.log(`PASS ${name}`); }
  catch (error) { report.tests.push({ name, mode, passed: false, milliseconds: Date.now() - started, error: error.stack || String(error) }); console.error(`FAIL ${name}: ${error.message}`); }
}
async function context(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  ctx.setDefaultTimeout(10000);
  ctx.on('page', page => page.on('pageerror', error => report.pageErrors.push({ url: page.url(), message: error.message })));
  return ctx;
}
async function screenshot(page, name, fullPage = false) {
  const relative = `.preview/screenshots/${name}.png`;
  await page.screenshot({ path: path.join(root, relative), fullPage });
  report.screenshots.push(relative);
}
const noOverflow = page => page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth, passed: document.documentElement.scrollWidth <= innerWidth + 1 }));
const desktopContext = await context();
const desktop = await desktopContext.newPage();
await test('Desktop homepage renders supplied assets and editable sections', async () => {
  const response = await desktop.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  await desktop.locator('.m7-hero-poster').waitFor();
  await desktop.waitForFunction(() => { const img = document.querySelector('.m7-hero-poster'); return img.complete && img.naturalWidth >= 1440 && /m7-hero-\d+\.webp$/.test(img.currentSrc); });
  assert.match(await desktop.locator('h1').innerText(), /Time,[\s\n]+in detail\./);
  assert.equal(await desktop.locator('#collections').count(), 1);
  assert.equal(await desktop.locator('#products .m7-product-card').count(), 2);
  assert.equal(await desktop.locator('#detail').count(), 1);
  assert.match(await desktop.locator('.m7-collection-card--jewelry img').getAttribute('src'), /m7-jewelry-1280\.webp/);
  const overflow = await noOverflow(desktop); assert(overflow.passed);
  await screenshot(desktop, 'desktop-home');
  return { viewport: '1440×900', ...overflow };
});
await test('Desktop scroll controls MP4 currentTime and reverses with native scrolling', async () => {
  await desktop.waitForFunction(() => document.querySelector('[data-watch-reveal]').classList.contains('is-video-ready'), { timeout: 20000 });
  const geometry = await desktop.locator('[data-watch-reveal]').evaluate(root => ({ top: root.getBoundingClientRect().top + scrollY, travel: root.offsetHeight - root.querySelector('.m7-hero-stage').offsetHeight, duration: root.querySelector('video').duration }));
  assert(Math.abs(geometry.travel - 900 * 1.2) <= 2, `scrub distance ${geometry.travel}px, expected 120vh`); assert(geometry.duration > 1);
  await desktop.evaluate(y => scrollTo(0, y), geometry.top + geometry.travel * .72);
  await desktop.waitForFunction(() => { const video = document.querySelector('.m7-hero-video'); return !video.seeking && video.currentTime > video.duration * .6; }, { timeout: 20000 });
  const down = await desktop.locator('video').evaluate(video => video.currentTime);
  const sticky = await desktop.locator('.m7-hero-stage').evaluate(stage => ({ top: stage.getBoundingClientRect().top, position: getComputedStyle(stage).position }));
  assert.equal(sticky.position, 'sticky'); assert(Math.abs(sticky.top) < 2);
  await desktop.evaluate(y => scrollTo(0, y), geometry.top + geometry.travel * .2);
  await desktop.waitForFunction(downTime => { const video = document.querySelector('.m7-hero-video'); return !video.seeking && video.currentTime < downTime - .5; }, down, { timeout: 20000 });
  const up = await desktop.locator('video').evaluate(video => video.currentTime);
  assert(up < down);
  await desktop.evaluate(() => scrollTo(0, 0));
  await screenshot(desktop, 'desktop-reveal-start');
  return { duration: geometry.duration, travel: geometry.travel, downTime: down, reversedTime: up, sticky };
});
await test('Desktop Shop the collection jumps directly to product grid and focuses it', async () => {
  await desktop.getByRole('link', { name: 'Shop the collection', exact: true }).click();
  const result = await desktop.locator('#products').evaluate(node => ({ top: node.getBoundingClientRect().top, focused: document.activeElement === node, hash: location.hash }));
  assert(result.top >= 0 && result.top < 70); assert(result.focused); assert.equal(result.hash, '#products');
  await screenshot(desktop, 'desktop-products');
  return result;
});
await test('Desktop collection and detail navigation anchors resolve', async () => {
  const links = await desktop.locator('.m7-nav a').evaluateAll(links => links.filter(link => new URL(link.href).hash).map(link => ({ href: link.getAttribute('href'), exists: !!document.querySelector(new URL(link.href).hash) })));
  assert(links.length >= 3); assert(links.every(link => link.exists));
  return links;
});
await test('No-catalog homepage honestly omits fabricated prices/products', async () => {
  const page = await desktopContext.newPage(); await page.goto(base, { waitUntil: 'domcontentloaded' });
  assert.equal(await page.locator('.m7-product-card').count(), 0);
  assert.equal(await page.locator('.m7-products-empty').count(), 1);
  assert.equal(await page.locator('.m7-footer__links a').count(), 0);
  await page.close(); return 'Empty state visible; unsupplied shipping, returns and contact omitted.';
});

const mobileContext = await context({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true });
const mobile = await mobileContext.newPage();
await test('Phone homepage shows poster, headline and shop button immediately with no video request', async () => {
  const videoRequests = []; mobile.on('request', request => { if (request.url().includes('.mp4')) videoRequests.push(request.url()); });
  await mobile.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  await mobile.waitForFunction(() => document.querySelector('.m7-hero-poster').naturalWidth > 0);
  const result = await mobile.evaluate(() => { const root = document.querySelector('[data-watch-reveal]'); const button = root.querySelector('[data-shop-jump]').getBoundingClientRect(); return { videoSrc: root.querySelector('video').getAttribute('src'), scrubbable: root.classList.contains('is-scrubbable'), button: { top: button.top, bottom: button.bottom }, posterLoaded: root.querySelector('img').complete }; });
  assert.equal(result.videoSrc, null); assert.equal(result.scrubbable, false); assert.equal(videoRequests.length, 0); assert(result.button.top > 0 && result.button.bottom < 844); assert(result.posterLoaded);
  const overflow = await noOverflow(mobile); assert(overflow.passed);
  await screenshot(mobile, 'mobile-home');
  await screenshot(mobile, 'mobile-home-full', true);
  return { viewport: '390×844', ...result, ...overflow, videoRequests: videoRequests.length };
});
await test('Phone shop jump and menu anchor/Escape behavior', async () => {
  await mobile.getByRole('link', { name: 'Shop the collection', exact: true }).click();
  const top = await mobile.locator('#products').evaluate(node => node.getBoundingClientRect().top); assert(top >= 0 && top < 70);
  await mobile.evaluate(() => scrollTo(0, 0));
  const summary = mobile.locator('.m7-mobile-menu summary'); await summary.click();
  assert.equal(await mobile.locator('.m7-mobile-menu').getAttribute('open'), '');
  const links = await mobile.locator('.m7-mobile-menu nav a').allTextContents(); assert(links.length >= 3);
  await mobile.keyboard.press('Escape');
  assert.equal(await mobile.locator('.m7-mobile-menu').getAttribute('open'), null);
  await summary.click(); await mobile.locator('.m7-mobile-menu a[href$="#detail"]').click();
  assert.equal(await mobile.locator('.m7-mobile-menu').getAttribute('open'), null);
  return { productTop: top, menuLinks: links, closesAfterLinkAndEscape: true };
});

const reducedContext = await context({ reducedMotion: 'reduce' });
const reduced = await reducedContext.newPage();
await test('Reduced-motion desktop does not load or pin the video', async () => {
  let videoRequests = 0; reduced.on('request', request => { if (request.url().includes('.mp4')) videoRequests++; });
  await reduced.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  const state = await reduced.locator('[data-watch-reveal]').evaluate(root => ({ src: root.querySelector('video').getAttribute('src'), scrubbable: root.classList.contains('is-scrubbable'), position: getComputedStyle(root.querySelector('.m7-hero-stage')).position }));
  assert.equal(state.src, null); assert.equal(state.scrubbable, false); assert.notEqual(state.position, 'sticky'); assert.equal(videoRequests, 0);
  return { ...state, videoRequests };
});

const missingContext = await context();
const missing = await missingContext.newPage();
await missing.route('**/*.mp4', route => route.abort('failed'));
await test('Missing video preserves supplied poster and working collection jump', async () => {
  await missing.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  await missing.waitForFunction(() => document.querySelector('video').error && document.querySelector('.m7-hero-poster').naturalWidth > 0);
  const state = await missing.locator('[data-watch-reveal]').evaluate(root => ({ ready: root.classList.contains('is-video-ready'), videoOpacity: getComputedStyle(root.querySelector('video')).opacity, posterWidth: root.querySelector('img').naturalWidth }));
  assert.equal(state.ready, false); assert.equal(state.videoOpacity, '0'); assert(state.posterWidth >= 1440);
  await missing.getByRole('link', { name: 'Shop the collection', exact: true }).click();
  assert((await missing.locator('#products').evaluate(node => node.getBoundingClientRect().top)) < 70);
  return state;
});

const slowContext = await context();
const slow = await slowContext.newPage();
let releaseVideo;
const held = new Promise(resolve => { releaseVideo = resolve; });
await slow.route('**/*.mp4', async route => { await held; try { await route.abort('failed'); } catch {} });
await test('Shop button jumps while MP4 is still blocked before readiness', async () => {
  await slow.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  assert.equal(await slow.locator('[data-watch-reveal]').evaluate(root => root.classList.contains('is-video-ready')), false);
  const start = Date.now(); await slow.getByRole('link', { name: 'Shop the collection', exact: true }).click();
  const state = await slow.locator('#products').evaluate(node => ({ top: node.getBoundingClientRect().top, focused: document.activeElement === node }));
  assert(state.top >= 0 && state.top < 70); assert(state.focused);
  return { ...state, elapsedMilliseconds: Date.now() - start, videoReady: false };
});
await test('Slow video timeout keeps image and normal scrolling usable', async () => {
  await slow.waitForFunction(() => document.querySelector('[data-motion-label]').textContent === 'Discover the collection', { timeout: 12000 });
  await slow.evaluate(() => scrollTo(0, 0));
  const state = await slow.locator('[data-watch-reveal]').evaluate(root => ({ ready: root.classList.contains('is-video-ready'), posterWidth: root.querySelector('img').naturalWidth, videoOpacity: getComputedStyle(root.querySelector('video')).opacity, bodyOverflow: getComputedStyle(document.body).overflowY }));
  assert.equal(state.ready, false); assert.equal(state.videoOpacity, '0'); assert(state.posterWidth >= 1440); assert.notEqual(state.bodyOverflow, 'hidden');
  releaseVideo(); return state;
});

await test('Phone and portrait-tablet hero keep the shop button above the photograph, without layout shift', async () => {
  const results = [];
  for (const [width, height, zoom] of [[320, 568, 1], [375, 667, 1], [390, 844, 1], [430, 932, 1], [320, 568, 2], [375, 667, 2], [390, 844, 2], [430, 932, 2], [768, 1024, 1]]) {
    // 200% zoom is the same page laid out at half the CSS width.
    const ctx = await context({ viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) }, deviceScaleFactor: zoom, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { window.__cls = 0; new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true }); });
    const page = await ctx.newPage();
    await page.goto(base, { waitUntil: 'load' });
    const state = await page.evaluate(() => {
      const media = document.querySelector('.m7-hero-media');
      const img = document.querySelector('.m7-hero-poster');
      // A portrait phone image may tuck its quiet top (negative margin) under the copy; the product starts below that.
      const productTop = media.getBoundingClientRect().top - parseFloat(getComputedStyle(media).marginTop);
      return { ctaBottom: document.querySelector('[data-shop-jump]').getBoundingClientRect().bottom, productTop, image: img.currentSrc.split('/').pop(), imageKB: Math.round((performance.getEntriesByName(img.currentSrc)[0]?.encodedBodySize || 0) / 1024), overflow: document.documentElement.scrollWidth > innerWidth, cls: window.__cls };
    });
    const label = `${width}px${zoom > 1 ? ' at 200%' : ''}`;
    assert(state.ctaBottom <= state.productTop + 0.5, `${label}: button bottom ${state.ctaBottom} overlaps photograph from ${state.productTop}`);
    assert(/^m7-hero-mobile-\d+\.webp$/.test(state.image), `${label}: expected the phone crop, got ${state.image}`);
    assert(state.imageKB <= 200, `${label}: phone image ${state.imageKB} KB`);
    assert(!state.overflow, `${label}: horizontal overflow`);
    assert(state.cls < 0.01, `${label}: layout shift ${state.cls}`);
    if (width === 390 && zoom === 1) await screenshot(page, 'mobile-hero-390');
    if (width === 768) await screenshot(page, 'tablet-portrait-768');
    results.push({ viewport: label, gapPx: Math.round(state.productTop - state.ctaBottom), image: state.image, imageKB: state.imageKB, cls: +state.cls.toFixed(4) });
    await ctx.close();
  }
  return results;
});

const motionContext = await context();
const motion = await motionContext.newPage();
await motion.addInitScript(() => {
  // Count seeks issued while another is still in flight: the reveal must coalesce them.
  const native = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  window.__seeks = { issued: 0, overlapping: 0 };
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get: native.get, set(value) { window.__seeks.issued++; if (this.seeking) window.__seeks.overlapping++; native.set.call(this, value); } });
});
await test('Fast wheel scrolling issues one seek at a time; Pause motion holds the view, is remembered and Resume restores it', async () => {
  await motion.goto(`${base}/?demo=1`, { waitUntil: 'domcontentloaded' });
  await motion.waitForFunction(() => document.querySelector('[data-watch-reveal]').classList.contains('is-video-ready'), null, { timeout: 20000 });
  const toggle = motion.locator('[data-motion-toggle]');
  assert.equal(await toggle.innerText(), 'Pause motion');
  await motion.mouse.move(700, 400);
  for (let i = 0; i < 12; i++) await motion.mouse.wheel(0, 120);
  for (let i = 0; i < 6; i++) await motion.mouse.wheel(0, -120);
  await motion.waitForFunction(() => !document.querySelector('.m7-hero-video').seeking);
  const seeks = await motion.evaluate(() => window.__seeks);
  assert(seeks.issued > 0); assert.equal(seeks.overlapping, 0);
  const track = await motion.locator('[data-watch-reveal]').evaluate(root => ({ top: root.getBoundingClientRect().top + scrollY, travel: root.offsetHeight - root.querySelector('.m7-hero-stage').offsetHeight }));
  await motion.evaluate(y => scrollTo(0, y), track.top + track.travel * .5);
  await toggle.click();
  await motion.waitForFunction(() => getComputedStyle(document.querySelector('.m7-hero-video')).opacity === '0'); // 0.3 s fade back to the poster
  const paused = await motion.locator('[data-watch-reveal]').evaluate(root => ({ scrubbable: root.classList.contains('is-scrubbable'), videoShown: root.classList.contains('is-video-ready'), stageTop: Math.round(root.querySelector('.m7-hero-stage').getBoundingClientRect().top), toggle: root.querySelector('[data-motion-toggle]').textContent, remembered: localStorage.getItem('m7-motion-paused') }));
  assert.equal(paused.scrubbable, false); assert.equal(paused.videoShown, false); assert(Math.abs(paused.stageTop) <= 1, `stage moved to ${paused.stageTop}`); assert.equal(paused.toggle, 'Resume motion'); assert.equal(paused.remembered, '1');
  let videoRequests = 0; const count = request => { if (request.url().includes('.mp4')) videoRequests++; };
  motion.on('request', count);
  await motion.reload({ waitUntil: 'load' });
  const reloaded = await motion.locator('[data-watch-reveal]').evaluate(root => ({ scrubbable: root.classList.contains('is-scrubbable'), src: root.querySelector('video').getAttribute('src'), toggle: root.querySelector('[data-motion-toggle]').textContent }));
  assert.equal(reloaded.scrubbable, false); assert.equal(reloaded.src, null); assert.equal(reloaded.toggle, 'Resume motion'); assert.equal(videoRequests, 0);
  motion.off('request', count);
  await motion.evaluate(() => scrollTo(0, 0));
  await toggle.click();
  await motion.waitForFunction(() => document.querySelector('[data-watch-reveal]').classList.contains('is-video-ready'), null, { timeout: 20000 });
  const resumed = await motion.locator('[data-watch-reveal]').evaluate(root => ({ scrubbable: root.classList.contains('is-scrubbable'), toggle: root.querySelector('[data-motion-toggle]').textContent, remembered: localStorage.getItem('m7-motion-paused') }));
  assert.equal(resumed.scrubbable, true); assert.equal(resumed.toggle, 'Pause motion'); assert.equal(resumed.remembered, null);
  return { seeks, paused, reloadedWhilePaused: { ...reloaded, videoRequests }, resumed };
});

await test('Wide touch screens and Save-Data visitors keep the poster and never request the MP4', async () => {
  const results = {};
  const saveData = () => Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { saveData: true }) });
  for (const [name, options, init] of [['touch 1280×800', { viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true }], ['Save-Data 1440×900', {}, saveData]]) {
    const ctx = await context(options);
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    let videoRequests = 0; page.on('request', request => { if (request.url().includes('.mp4')) videoRequests++; });
    await page.goto(`${base}/?demo=1`, { waitUntil: 'load' });
    const state = await page.locator('[data-watch-reveal]').evaluate(root => ({ scrubbable: root.classList.contains('is-scrubbable'), src: root.querySelector('video').getAttribute('src'), toggleHidden: root.querySelector('[data-motion-toggle]').hidden }));
    assert.equal(state.scrubbable, false, name); assert.equal(state.src, null, name); assert.equal(state.toggleHidden, true, name); assert.equal(videoRequests, 0, name);
    results[name] = { ...state, videoRequests };
    await ctx.close();
  }
  return results;
});

await test('Phone LCP under 2.5 s on emulated midrange Android over slow 4G, cold cache', async () => {
  const ctx = await context({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => { window.__lcp = []; new PerformanceObserver(list => window.__lcp.push(...list.getEntries())).observe({ type: 'largest-contentful-paint', buffered: true }); });
  await page.goto(base, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(500);
  const result = await page.evaluate(() => { const entry = window.__lcp.at(-1); const img = document.querySelector('.m7-hero-poster'); return { lcpMs: Math.round(entry.startTime), lcpElement: entry.element?.className, image: img.currentSrc.split('/').pop(), imageKB: Math.round((performance.getEntriesByName(img.currentSrc)[0]?.encodedBodySize || 0) / 1024) }; });
  await ctx.close();
  assert(result.lcpMs < 2500, `LCP ${result.lcpMs} ms`);
  return { profile: 'Lighthouse mobile: Moto G Power 412×823 at 1.75x, 150 ms RTT, 1.6 Mbps down, 0.75 Mbps up, 4x CPU slowdown, cache disabled', ...result };
});

const commerceContext = await context();
const product = await commerceContext.newPage();
await test('Sample product gallery switches between full photograph and detail crop', async () => {
  await product.goto(`${base}/preview/product?handle=signature-watch&demo=1`, { waitUntil: 'domcontentloaded' });
  assert.match(await product.locator('.m7-preview-notice').innerText(), /sample catalog/i);
  await product.locator('[data-preview-gallery="detail"]').click(); assert(await product.locator('[data-preview-main-image]').evaluate(node => node.classList.contains('m7-preview-detail-crop')));
  await product.locator('[data-preview-gallery="full"]').click(); assert.equal(await product.locator('[data-preview-main-image]').evaluate(node => node.classList.contains('m7-preview-detail-crop')), false);
  return 'Same supplied photograph; full view and detail crop buttons work.';
}, 'simulated-local-commerce-fixture');
await test('Sample variant selection updates price and disables sold-out Add to bag', async () => {
  await product.locator('[data-preview-variant="700102"]').click();
  assert.equal(await product.locator('[data-preview-add]').isDisabled(), true);
  assert.match(await product.locator('[data-preview-add]').innerText(), /sold out/i);
  assert.match(await product.locator('[data-preview-price]').innerText(), /295\.00 USD/);
  await product.locator('[data-preview-variant="700101"]').click();
  assert.equal(await product.locator('[data-preview-add]').isDisabled(), false);
  assert.match(await product.locator('[data-preview-price]').innerText(), /285\.00 USD/);
  return { availableVariantPrice: '$285.00 USD', soldOutVariantPrice: '$295.00 USD', soldOutAddDisabled: true };
}, 'simulated-local-commerce-fixture');
await test('Sample add to bag and cart quantity controls update count, line total and subtotal', async () => {
  await product.locator('#PreviewQuantity').fill('2');
  await product.locator('[data-preview-add]').click();
  assert.match(await product.locator('[data-preview-product-status]').innerText(), /2 sample items added/);
  assert.match(await product.locator('.m7-bag-count').innerText(), /2/);
  await product.goto(`${base}/cart?demo=1`, { waitUntil: 'domcontentloaded' });
  assert.equal(await product.locator('[data-preview-line-quantity]').innerText(), '2');
  assert.match(await product.locator('[data-preview-subtotal]').innerText(), /570\.00 USD/);
  await product.locator('[data-preview-cart-qty="1"]').click();
  assert.equal(await product.locator('[data-preview-line-quantity]').innerText(), '3');
  assert.match(await product.locator('[data-preview-subtotal]').innerText(), /855\.00 USD/);
  await product.locator('[data-preview-cart-qty="-1"]').click();
  assert.equal(await product.locator('[data-preview-line-quantity]').innerText(), '2');
  return { quantityAfterAdd: 2, quantityAfterIncrease: 3, subtotalAfterIncrease: '$855.00 USD' };
}, 'simulated-local-commerce-fixture');
await test('Local checkout is explicitly blocked without creating payment or order', async () => {
  const before = product.url(); await product.locator('[data-preview-checkout]').click();
  assert.match(await product.locator('[data-preview-checkout-status]').innerText(), /connected Shopify store.*No payment or order has been created/);
  assert.equal(product.url(), before);
  return 'Checkout button explains store connection requirement; page does not submit or navigate.';
}, 'simulated-local-commerce-fixture');
await test('Sample cart removal returns to empty state', async () => {
  await product.locator('[data-preview-remove]').click();
  assert.equal(await product.locator('[data-preview-line]').count(), 0);
  assert.match(await product.locator('[data-preview-cart-lines]').innerText(), /preview bag is empty/);
  assert.equal(await product.locator('[data-preview-cart-summary]').isVisible(), false);
  return 'Item removed and subtotal/checkout hidden.';
}, 'simulated-local-commerce-fixture');
await test('Phone sample product and cart fit viewport', async () => {
  await mobile.goto(`${base}/preview/product?handle=signature-watch&demo=1`, { waitUntil: 'domcontentloaded' });
  let overflow = await noOverflow(mobile); assert(overflow.passed, `Product overflow: ${JSON.stringify(overflow)}`);
  await screenshot(mobile, 'mobile-product', true);
  await mobile.locator('[data-preview-add]').click();
  await mobile.goto(`${base}/cart?demo=1`, { waitUntil: 'domcontentloaded' });
  overflow = await noOverflow(mobile); assert(overflow.passed, `Cart overflow: ${JSON.stringify(overflow)}`);
  await screenshot(mobile, 'mobile-cart');
  return { viewport: '390×844', ...overflow };
}, 'simulated-local-commerce-fixture');
await test('No uncaught browser JavaScript errors', async () => { assert.equal(report.pageErrors.length, 0, JSON.stringify(report.pageErrors)); return { count: report.pageErrors.length }; });

report.summary = { passed: report.tests.filter(test => test.passed).length, failed: report.tests.filter(test => !test.passed).length, actualThemeChecks: report.tests.filter(test => test.mode === 'actual-local-theme').length, simulatedCommerceChecks: report.tests.filter(test => test.mode === 'simulated-local-commerce-fixture').length };
await writeFile(path.join(output, 'test-report.json'), JSON.stringify(report, null, 2) + '\n');
await browser.close();
console.log(JSON.stringify(report.summary));
if (report.summary.failed) process.exitCode = 1;
