import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Liquid } from 'liquidjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
let checks = 0;
const check = (condition, message) => {
  checks++;
  if (!condition) errors.push(message);
};
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const exists = relative => fs.existsSync(path.join(root, relative));
const files = directory => fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => {
  const relative = `${directory}/${entry.name}`;
  return entry.isDirectory() ? files(relative) : [relative];
});
const stripDocumentation = text => text.replace(/{%-?\s*(comment|doc)\b[\s\S]*?{%-?\s*end\1\s*-?%}/g, '');
const parseJSON = (source, label) => {
  try {
    const json = JSON.parse(source.replace(/^\uFEFF/, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
    checks++;
    return json;
  } catch (error) {
    errors.push(`${label}: invalid JSON (${error.message})`);
    return null;
  }
};

const themeFiles = ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'].flatMap(files);
const jsonFiles = themeFiles.filter(file => file.endsWith('.json'));
const json = new Map(jsonFiles.map(file => [file, parseJSON(read(file), file)]));
const schemas = new Map();

function validateSettings(settings = [], label, custom) {
  const ids = new Set();
  for (const setting of settings) {
    if (!setting.id) continue;
    check(!ids.has(setting.id), `${label}: duplicate setting ${setting.id}`);
    ids.add(setting.id);
    if (!custom || setting.default === undefined) continue;
    if (['text', 'textarea', 'richtext', 'inline_richtext', 'url'].includes(setting.type)) {
      check(setting.default !== '', `${label}.${setting.id}: omit empty string defaults from Shopify schemas`);
    }
    if (setting.type === 'checkbox') check(typeof setting.default === 'boolean', `${label}.${setting.id}: checkbox default must be boolean`);
    if (setting.type === 'range') {
      const { min, max, step = 1, default: value } = setting;
      check(Number.isFinite(value) && value >= min && value <= max, `${label}.${setting.id}: range default outside limits`);
      check(Math.abs((value - min) / step - Math.round((value - min) / step)) < 0.001, `${label}.${setting.id}: range default does not align with step`);
      check((max - min) / step <= 100, `${label}.${setting.id}: Shopify range has more than 101 steps`);
    }
    if (['select', 'radio'].includes(setting.type)) {
      check(setting.options?.some(option => option.value === setting.default), `${label}.${setting.id}: default must match an option`);
    }
  }
  return ids;
}

for (const file of themeFiles.filter(file => file.startsWith('sections/') && file.endsWith('.liquid'))) {
  const source = read(file);
  const match = source.match(/{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/);
  const custom = path.basename(file).startsWith('m7-');
  if (!match) {
    if (custom) check(false, `${file}: editable custom section requires a schema`);
    continue;
  }
  const schema = parseJSON(match[1], `${file} schema`);
  if (!schema) continue;
  schemas.set(path.basename(file, '.liquid'), schema);
  validateSettings(schema.settings, file, custom);
  for (const block of schema.blocks ?? []) validateSettings(block.settings, `${file} block ${block.type}`, custom);
  if (custom) {
    check(typeof schema.name === 'string' && schema.name.length <= 25, `${file}: Shopify section names must be at most 25 characters`);
    check((schema.presets?.length ?? 0) > 0 || schema.limit === 1 || /header|footer/.test(file), `${file}: homepage section should have a theme editor preset`);
  }
}

function validateValues(values = {}, definitions = [], label) {
  const definitionsByID = new Map(definitions.filter(definition => definition.id).map(definition => [definition.id, definition]));
  for (const [id, value] of Object.entries(values)) {
    const definition = definitionsByID.get(id);
    check(Boolean(definition), `${label}: unknown setting ${id}`);
    if (!definition) continue;
    if (['select', 'radio'].includes(definition.type)) check(definition.options.some(option => option.value === value), `${label}.${id}: invalid option ${value}`);
    if (definition.type === 'checkbox') check(typeof value === 'boolean', `${label}.${id}: expected boolean`);
    if (definition.type === 'range') check(typeof value === 'number' && value >= definition.min && value <= definition.max, `${label}.${id}: invalid range value`);
  }
}

for (const [file, template] of json) {
  if (!template?.sections || !(file.startsWith('templates/') || file.startsWith('sections/'))) continue;
  for (const id of template.order ?? []) check(Boolean(template.sections[id]), `${file}: ordered section ${id} does not exist`);
  for (const [id, section] of Object.entries(template.sections)) {
    if (section.type?.startsWith('shopify://')) continue;
    const schema = schemas.get(section.type);
    check(exists(`sections/${section.type}.liquid`), `${file}.${id}: missing section ${section.type}`);
    if (!schema) continue;
    validateValues(section.settings, schema.settings, `${file}.${id}`);
    for (const blockID of section.block_order ?? []) check(Boolean(section.blocks?.[blockID]), `${file}.${id}: ordered block ${blockID} does not exist`);
    for (const [blockID, block] of Object.entries(section.blocks ?? {})) {
      if (block.type?.startsWith('shopify://')) continue;
      const definition = schema.blocks?.find(candidate => candidate.type === block.type);
      check(Boolean(definition), `${file}.${id}.${blockID}: unknown block type ${block.type}`);
      if (definition) validateValues(block.settings, definition.settings, `${file}.${id}.${blockID}`);
    }
  }
}

for (const file of themeFiles.filter(file => file.endsWith('.liquid'))) {
  const source = stripDocumentation(read(file));
  for (const match of source.matchAll(/\brender\s+['"]([^'"]+)['"]/g)) check(exists(`snippets/${match[1]}.liquid`), `${file}: missing snippet ${match[1]}`);
  for (const match of source.matchAll(/['"]([^'"]+)['"]\s*\|\s*(?:asset_url|inline_asset_content)\b/g)) check(exists(`assets/${match[1]}`), `${file}: missing asset ${match[1]}`);
  for (const match of source.matchAll(/{%-?\s*section\s+['"]([^'"]+)['"]/g)) check(exists(`sections/${match[1]}.liquid`), `${file}: missing section ${match[1]}`);
  for (const match of source.matchAll(/{%-?\s*sections\s+['"]([^'"]+)['"]/g)) check(exists(`sections/${match[1]}.json`), `${file}: missing section group ${match[1]}`);
}

const liquid = new Liquid({ strictFilters: false });
const customLiquid = themeFiles.filter(file => /\/(?:m7-[^/]+)\.liquid$/.test(file));
for (const file of customLiquid) {
  const source = stripDocumentation(read(file)).replace(/{%-?\s*schema\s*-?%}[\s\S]*?{%-?\s*endschema\s*-?%}/g, '');
  try {
    liquid.parse(source);
    checks++;
  } catch (error) {
    errors.push(`${file}: Liquid parse failed (${error.message})`);
  }
}

const anchorSources = [...customLiquid, 'layout/theme.liquid'].map(file => [file, stripDocumentation(read(file))]);
const fixedIDs = new Set(anchorSources.flatMap(([, source]) => [...source.matchAll(/\bid="([^"{]+)"/g)].map(match => match[1])));
for (const [file, source] of anchorSources) {
  for (const match of source.matchAll(/\bhref="(?:{{\s*routes\.root_url\s*}})?#([^"{]+)"/g)) {
    check(fixedIDs.has(match[1]), `${file}: anchor #${match[1]} has no matching homepage element`);
  }
}

// These checks establish the production integration, not a simulated local purchase.
const integrations = [
  ['sections/main-product.liquid', /render\s+'product-media-gallery'/, 'Product page uses Shopify media gallery'],
  ['sections/main-product.liquid', /render\s+'product-variant-picker'/, 'Product page uses Dawn variant picker'],
  ['sections/main-product.liquid', /render\s+'buy-buttons'/, 'Product page uses Dawn purchase form'],
  ['snippets/buy-buttons.liquid', /form\s+'product'/, 'Product purchase posts through Shopify product form'],
  ['snippets/buy-buttons.liquid', /selected_or_first_available_variant\.id/, 'Purchase form submits selected variant ID'],
  ['snippets/buy-buttons.liquid', /selected_or_first_available_variant\.available\s*==\s*false/, 'Sold-out variants disable purchase'],
  ['assets/product-info.js', /updateVariantInputs\(variant\?\.id\)/, 'Variant changes update purchase variant'],
  ['assets/product-info.js', /updateSourceFromDestination\('price'\)/, 'Variant changes refresh Shopify prices'],
  ['assets/cart.js', /routes\.cart_change_url/, 'Quantity changes call Shopify cart endpoint'],
  ['sections/main-cart-items.liquid', /action="{{\s*routes\.cart_url\s*}}"/, 'Cart form uses Shopify route'],
  ['sections/main-cart-footer.liquid', /name="checkout"/, 'Checkout handoff submits Shopify checkout'],
];
for (const [file, pattern, description] of integrations) check(pattern.test(read(file)), `${description}: not found in ${file}`);

if (errors.length) {
  console.error(`Theme validation failed (${errors.length} issues across ${checks} checks):\n${errors.map(error => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Theme validation passed: ${checks} checks; ${jsonFiles.length} JSON files; ${schemas.size} section schemas; ${customLiquid.length} custom Liquid files.`);
  console.log('Verified section/template settings, ordering, snippet and asset references, custom Liquid parsing, and Dawn product/cart/checkout integration paths.');
  console.log('A connected Shopify store is still required to validate real catalog data, variant inventory, cart API responses, shipping/tax, payment and checkout completion.');
}
