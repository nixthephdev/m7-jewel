import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';
import { demoProducts } from '../.preview/fixtures.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.M7_PREVIEW_PORT || 9292);
const engine = new Liquid({ root: path.join(root, 'snippets'), extname: '.liquid', cache: false, strictFilters: false });
const esc = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value || 0) / 100);
const argsObject = args => Object.fromEntries(args.filter(item => Array.isArray(item) && item.length === 2));
engine.registerFilter('asset_url', value => `/assets/${encodeURIComponent(value)}`);
engine.registerFilter('image_url', image => typeof image === 'string' ? image : image?.src || image?.url || '');
engine.registerFilter('image_tag', (src, ...args) => {
  const options = argsObject(args);
  const attributes = Object.entries(options).filter(([key]) => !['widths', 'preload'].includes(key)).map(([key, value]) => `${esc(key)}="${esc(value)}"`).join(' ');
  return `<img src="${esc(src)}" ${attributes}>`;
});
engine.registerFilter('money', money);
engine.registerFilter('money_with_currency', value => `${money(value)} USD`);
engine.registerFilter('stylesheet_tag', value => `<link rel="stylesheet" href="${esc(value)}">`);
engine.registerFilter('json', JSON.stringify);
engine.registerFilter('t', value => value);
engine.registerFilter('placeholder_svg_tag', (_, css = '') => `<svg class="${esc(css)}" viewBox="0 0 100 100" role="img" aria-label="Product image unavailable"><rect width="100" height="100" fill="#e8e3d9"/><path d="M30 50h40M50 30v40" stroke="#999081"/></svg>`);
engine.registerTag('doc', { parse(tagToken, remainTokens) { while (remainTokens.length && !remainTokens.shift().content?.includes('enddoc')) {} }, render() { return ''; } });

async function readJSON(relative) { return JSON.parse(await readFile(path.join(root, relative), 'utf8')); }

function context(demo, currentPath) {
  const products = demo ? demoProducts : [];
  const collection = { title: 'The M7 edit', url: `/collections/all${demo ? '?demo=1' : ''}`, products, products_count: products.length, all_products_count: products.length };
  return {
    shop: { name: 'M7', currency: 'USD', money_format: '${{amount}}', email: '', shipping_policy: null, refund_policy: null, privacy_policy: null, terms_of_service: null, enabled_payment_types: [] },
    request: { path: currentPath, origin: `http://127.0.0.1:${port}`, design_mode: false, locale: { iso_code: 'en' } },
    routes: { root_url: '/', all_products_collection_url: '/collections/all', cart_url: '/cart', search_url: '/search', account_url: '/account', collections_url: '/collections' },
    cart: { item_count: 0, items: [], total_price: 0 },
    localization: { country: { currency: { iso_code: 'USD', symbol: '$' } } },
    settings: { currency_code_enabled: true, cart_type: 'page' },
    collections: { all: collection, watches: { ...collection, title: 'Watches', url: '/collections/watches', products: products.filter(p => p.type === 'Watch') }, jewelry: { ...collection, title: 'Jewelry', url: '/collections/jewelry', products: products.filter(p => p.type === 'Jewelry') } },
    collection, pages: {}, linklists: {}, template: { name: currentPath === '/' ? 'index' : 'collection' }, preview_demo: demo,
  };
}

async function section(type, supplied = {}, id = type, ctx) {
  const source = await readFile(path.join(root, 'sections', `${type}.liquid`), 'utf8');
  const schemaMatch = source.match(/{%[-\s]*schema\s*[-]?%}([\s\S]*?){%[-\s]*endschema\s*[-]?%}/);
  const schema = schemaMatch ? JSON.parse(schemaMatch[1]) : {};
  const defaults = Object.fromEntries((schema.settings || []).filter(s => 'default' in s).map(s => [s.id, s.default]));
  const settings = { ...defaults, ...(supplied.settings || {}) };
  for (const field of schema.settings || []) {
    if (field.type === 'collection') settings[field.id] = ctx.collections[settings[field.id]] || (ctx.preview_demo && type === 'm7-featured-products' ? ctx.collection : null);
    if (field.type === 'link_list') settings[field.id] = null;
    if (field.type === 'image_picker' && typeof settings[field.id] === 'string') settings[field.id] = { src: settings[field.id], width: 2720, height: 1536 };
  }
  const blockSource = supplied.blocks || Object.fromEntries((schema.presets?.[0]?.blocks || []).map((block, i) => [`block-${i}`, block]));
  const blocks = (supplied.block_order || Object.keys(blockSource)).map(blockId => {
    const block = blockSource[blockId];
    const def = schema.blocks?.find(item => item.type === block.type);
    const blockSettings = Object.fromEntries((def?.settings || []).filter(s => 'default' in s).map(s => [s.id, s.default]));
    return { ...block, id: blockId, settings: { ...blockSettings, ...(block.settings || {}) }, shopify_attributes: '' };
  });
  const rendered = await engine.parseAndRender(source.replace(schemaMatch?.[0] || '', ''), { ...ctx, section: { id, settings, blocks } });
  return ctx.preview_demo && type === 'm7-featured-products'
    ? rendered.replace('<div class="m7-product-grid">', '<p class="m7-editor-note" role="note">Local sample catalog · demonstration USD prices · checkout requires Shopify</p><div class="m7-product-grid">')
    : rendered;
}

async function group(name, fallback, ctx) {
  try {
    const config = await readJSON(`sections/${name}.json`);
    const custom = config.order.filter(id => config.sections[id].type.startsWith('m7-'));
    if (custom.length) return (await Promise.all(custom.map(id => section(config.sections[id].type, config.sections[id], id, ctx)))).join('\n');
  } catch {}
  return section(fallback, {}, fallback, ctx);
}

const notice = demo => `<div class="m7-preview-notice" role="note">Local preview · ${demo ? 'sample catalog and USD prices · ' : ''}checkout requires Shopify${demo ? '' : ' · <a href="/?demo=1">View sample catalog</a>'}</div>`;

async function layout(content, ctx, title = 'M7 — Time, in detail.') {
  const [header, footer] = await Promise.all([group('header-group', 'm7-header', ctx), group('footer-group', 'm7-footer', ctx)]);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1c1d1b"><title>${esc(title)}</title><meta name="description" content="M7 watches and jewelry. Local development preview."><link rel="stylesheet" href="/assets/m7.css"><style>.m7-preview-notice{padding:8px 20px;background:#e8e2d6;color:#49463f;font:10px/1.5 Arial,sans-serif;text-align:center;letter-spacing:.06em}.m7-preview-notice a{color:inherit;text-underline-offset:3px}.m7-preview-shell{max-width:1320px;margin:auto;padding:64px 5vw 96px}.m7-preview-title{font:normal clamp(42px,5vw,72px)/1.1 Georgia,serif;margin:16px 0 24px}.m7-preview-description{font:14px/1.7 Arial,sans-serif;color:#666259;max-width:580px}.m7-preview-shell .m7-preview-product{padding:0;max-width:none;margin-left:0;margin-right:0}.m7-preview-product{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:6vw;align-items:start}.m7-preview-main-image{width:100%;aspect-ratio:1/1;object-fit:cover;background:#e8e3db}.m7-preview-image-watch{object-position:76% center}.m7-preview-detail-crop{object-fit:cover;object-position:80% center;transform:scale(1.2)}.m7-preview-image-wrap{overflow:hidden}.m7-preview-thumbs{display:flex;gap:12px;margin-top:12px}.m7-preview-thumbs button,.m7-preview-options button,.m7-preview-quantity button{font:11px Arial,sans-serif;padding:12px 16px;border:1px solid #c8c1b6;background:transparent;color:inherit;cursor:pointer}.m7-preview-options button[aria-pressed="true"],.m7-preview-thumbs button[aria-pressed="true"]{border-color:#2b2b27;background:#e8e2d7}.m7-preview-options button[data-available="false"]{text-decoration:line-through;color:#81786e}.m7-preview-options{display:flex;gap:10px;margin:16px 0 30px;flex-wrap:wrap}.m7-preview-info{padding-top:24px}.m7-preview-info label,.m7-preview-option-label{display:block;font:11px Arial,sans-serif;text-transform:uppercase;letter-spacing:.1em;margin-top:30px}.m7-preview-price{font:16px Arial,sans-serif}.m7-preview-add,.m7-preview-checkout{display:block;width:100%;margin:24px 0 14px;padding:18px;border:1px solid #282824;background:#282824;color:#f4f0e8;text-align:center;text-decoration:none;font:11px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}.m7-preview-add:disabled{background:#aaa69e;border-color:#aaa69e;cursor:not-allowed}.m7-preview-live{font:12px/1.6 Arial,sans-serif;min-height:20px}.m7-preview-quantity{display:flex;align-items:center;gap:14px;font:13px Arial,sans-serif}.m7-preview-quantity input{width:48px;text-align:center;border:1px solid #c8c1b6;background:transparent;padding:12px 4px;color:inherit}.m7-preview-line{display:grid;grid-template-columns:110px minmax(0,1fr) auto;gap:24px;border-bottom:1px solid #d8d1c6;padding:24px 0;align-items:center}.m7-preview-line img{width:110px;height:110px;object-fit:cover}.m7-preview-line h2{font:24px Georgia,serif;margin:0 0 8px}.m7-preview-line p,.m7-preview-line-price{font:12px/1.6 Arial,sans-serif}.m7-preview-remove{background:transparent;border:0;padding:0;text-decoration:underline;font:11px Arial,sans-serif;cursor:pointer}.m7-preview-cart-summary{max-width:420px;margin:40px 0 0 auto}.m7-preview-subtotal{display:flex;justify-content:space-between;font:16px Arial,sans-serif}.m7-preview-empty{padding:70px 0;text-align:center}.m7-preview-empty a{color:inherit}.m7-preview-collection-links{display:flex;gap:24px;margin-top:30px}.m7-preview-collection-links a{color:inherit;font:12px Arial,sans-serif}.m7-preview-back{color:inherit;font:11px Arial,sans-serif;letter-spacing:.08em;text-decoration:none}.m7-preview-empty-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:40px}.m7-preview-empty-grid article img{width:100%;aspect-ratio:4/3;object-fit:cover}.m7-preview-empty-grid h2{font:28px Georgia,serif}.m7-preview-empty-grid a{color:inherit;text-decoration:none}@media(max-width:749px){.m7-preview-shell{padding:36px 6vw 64px}.m7-preview-product{grid-template-columns:1fr;gap:16px}.m7-preview-info{padding-top:12px}.m7-preview-line{grid-template-columns:75px minmax(0,1fr);gap:16px}.m7-preview-line img{width:75px;height:90px}.m7-preview-line-price{grid-column:2}.m7-preview-empty-grid{gap:12px}.m7-preview-empty-grid h2{font-size:24px}}</style><script src="/assets/m7.js" defer></script><script src="/preview/client.js" defer></script></head><body id="top" class="m7-theme" data-preview-demo="${ctx.preview_demo}"><a class="m7-skip" href="#MainContent">Skip to content</a>${header}<main id="MainContent" tabindex="-1">${content}</main>${footer}${notice(ctx.preview_demo)}</body></html>`;
}

async function homepage(ctx) {
  const template = await readJSON('templates/index.json');
  const content = (await Promise.all(template.order.filter(id => !template.sections[id].disabled).map(id => section(template.sections[id].type, template.sections[id], id, ctx)))).join('\n');
  return layout(content, ctx);
}

async function collectionPage(ctx, handle) {
  const selected = ctx.collections[handle] || ctx.collection;
  ctx.collection = selected;
  const content = `<div class="m7-preview-shell"><a class="m7-preview-back" href="/${ctx.preview_demo ? '?demo=1' : ''}">← BACK TO M7</a><p class="m7-eyebrow" style="margin-top:40px">THE COLLECTION</p><h1 class="m7-preview-title">${esc(selected.title === 'The M7 edit' ? 'Watches & jewelry' : selected.title)}</h1>${!ctx.preview_demo ? '<p class="m7-preview-description">The collection is ready for your Shopify catalog. Connect your store and select a collection in the theme editor to display products, current prices, and availability.</p>' : ''}</div>${await section('m7-featured-products', { settings: { heading: 'Considered. Collected.', collection: handle in ctx.collections ? handle : 'all' } }, 'preview-products', ctx)}`;
  return layout(content, ctx, `M7 — ${selected.title}`);
}

async function previewProduct(ctx, handle) {
  const product = demoProducts.find(item => item.handle === handle) || demoProducts[0];
  const content = await engine.parseAndRender(await readFile(path.join(root, '.preview/product.liquid'), 'utf8'), { ...ctx, product });
  return layout(content, ctx, `M7 preview — ${product.title}`);
}

async function cartPage(ctx) {
  const content = await readFile(path.join(root, '.preview/cart.html'), 'utf8');
  return layout(content, ctx, 'M7 — Preview bag');
}

async function searchPage(ctx, query) {
  const matches = ctx.preview_demo ? demoProducts.filter(product => `${product.title} ${product.type}`.toLowerCase().includes(query.toLowerCase())) : [];
  const cards = await Promise.all(matches.map(card_product => engine.renderFile('m7-product-card', { ...ctx, card_product })));
  const content = `<section class="m7-preview-shell"><p class="m7-eyebrow">FIND YOUR EVERYDAY SIGNATURE</p><h1 class="m7-preview-title">A closer look.</h1><form action="/search" method="get" role="search" class="m7-preview-search"><label for="PreviewSearch" class="m7-preview-option-label">Search ${ctx.preview_demo ? 'the sample catalog' : 'M7'}</label><div style="display:flex;gap:12px;margin:12px 0 24px"><input type="search" name="q" id="PreviewSearch" value="${esc(query)}" placeholder="Watches, jewelry…" style="min-width:0;flex:1;padding:16px;background:transparent;border:1px solid #c8c1b6;font:14px Arial,sans-serif">${ctx.preview_demo ? '<input type="hidden" name="demo" value="1">' : ''}<button class="m7-preview-add" type="submit" style="width:auto;margin:0;padding:16px 24px">Search</button></div></form>${ctx.preview_demo ? `<p class="m7-preview-description">${matches.length} sample ${matches.length === 1 ? 'result' : 'results'}${query ? ` for “${esc(query)}”` : ''}. These products and USD prices are local demonstration data.</p><div class="m7-product-grid" style="margin-top:32px">${cards.join('')}</div>` : '<p class="m7-preview-description">Search uses your Shopify catalog when a store is connected. <a href="/search?demo=1">Try the local sample catalog</a>.</p>'}</section>`;
  return layout(content, ctx, 'M7 — Search');
}

const mime = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
async function serveFile(req, res, relative) {
  const filename = path.resolve(root, `.${relative}`);
  if (!filename.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  const fileStat = await stat(filename);
  const headers = { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const match = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (match) {
    let start = match[1] ? Number(match[1]) : Math.max(fileStat.size - Number(match[2]), 0);
    let end = match[1] && match[2] ? Number(match[2]) : fileStat.size - 1;
    end = Math.min(end, fileStat.size - 1);
    if (start > end || start >= fileStat.size) { res.writeHead(416, { 'Content-Range': `bytes */${fileStat.size}` }); res.end(); return; }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${fileStat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') res.end(); else createReadStream(filename, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': fileStat.size });
    if (req.method === 'HEAD') res.end(); else createReadStream(filename).pipe(res);
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/assets/') || pathname.startsWith('/media/')) return await serveFile(req, res, pathname);
    if (pathname === '/preview/client.js') return await serveFile(req, res, '/.preview/client.js');
    if (pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ status: 'ok', mode: 'local-preview', shopifyConnected: false })); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end('Shopify is not connected. Local preview does not accept orders.'); return; }
    const demo = url.searchParams.get('demo') === '1' || pathname === '/preview/product';
    const ctx = context(demo, pathname);
    let html;
    if (pathname === '/') html = await homepage(ctx);
    else if (/^\/collections(?:\/[^/]+)?\/?$/.test(pathname)) html = await collectionPage(ctx, pathname.split('/')[2] || 'all');
    else if (pathname === '/preview/product') html = await previewProduct(ctx, url.searchParams.get('handle'));
    else if (pathname === '/cart') html = await cartPage(ctx);
    else if (pathname === '/search') html = await searchPage(ctx, url.searchParams.get('q') || '');
    else if (pathname === '/checkout') html = await layout('<div class="m7-preview-shell"><h1 class="m7-preview-title">Checkout needs Shopify.</h1><p class="m7-preview-description">This local preview never accepts payment or creates an order. Connect a Shopify store to test the real checkout handoff.</p><a href="/cart?demo=1" class="m7-preview-back">← RETURN TO BAG</a></div>', ctx);
    else { res.writeHead(404); res.end('This page requires a connected Shopify store. Return to http://127.0.0.1:9292/'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : html);
  } catch (error) {
    console.error(error.stack || error);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`M7 local preview could not render this page.\n${error.message}`);
  }
});
server.listen(port, '0.0.0.0', () => console.log(`M7 local preview: http://127.0.0.1:${port}\nSample catalog: http://127.0.0.1:${port}/?demo=1\nShopify is not connected. No checkout or real product data.`));
