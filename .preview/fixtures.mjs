const image = (src, alt, id) => ({ src, url: src, alt, id, width: 2720, height: 1536, aspect_ratio: 2720 / 1536 });

export const demoProducts = [
  {
    id: 70001, handle: 'signature-watch', title: 'M7 Signature Watch', type: 'Watch', vendor: 'M7', url: '/preview/product?handle=signature-watch&demo=1',
    description: 'A local sample product using your supplied watch photograph. Sizes, prices, and availability are demonstration values; the live storefront reads these from Shopify.',
    featured_image: image('/assets/m7-hero-1280.webp', 'M7 stainless steel watch on charcoal', 70011),
    images: [image('/assets/m7-hero-1280.webp', 'M7 stainless steel watch on charcoal', 70011)],
    featured_media: { preview_image: image('/assets/m7-hero-1280.webp', 'M7 stainless steel watch on charcoal', 70011) },
    price: 28500, price_min: 28500, price_max: 29500, price_varies: true, compare_at_price: null, available: true,
    options: ['Size'], options_with_values: [{ name: 'Size', values: ['38 mm', '42 mm'] }],
    variants: [
      { id: 700101, title: '38 mm', option1: '38 mm', options: ['38 mm'], available: true, price: 28500 },
      { id: 700102, title: '42 mm', option1: '42 mm', options: ['42 mm'], available: false, price: 29500 },
    ],
  },
  {
    id: 70002, handle: 'gemstone-bracelet', title: 'Gemstone Bracelet', type: 'Jewelry', vendor: 'M7', url: '/preview/product?handle=gemstone-bracelet&demo=1',
    description: 'A local sample product using your supplied gemstone bracelet photograph. Sizes, prices, and availability are demonstration values; the live storefront reads these from Shopify.',
    featured_image: image('/assets/m7-jewelry-1280.webp', 'Gold bracelet set with colorful gemstones on ivory', 70021),
    images: [image('/assets/m7-jewelry-1280.webp', 'Gold bracelet set with colorful gemstones on ivory', 70021)],
    featured_media: { preview_image: image('/assets/m7-jewelry-1280.webp', 'Gold bracelet set with colorful gemstones on ivory', 70021) },
    price: 14500, price_min: 14500, price_max: 14500, price_varies: false, compare_at_price: null, available: true,
    options: ['Size'], options_with_values: [{ name: 'Size', values: ['16 cm', '18 cm'] }],
    variants: [
      { id: 700201, title: '16 cm', option1: '16 cm', options: ['16 cm'], available: true, price: 14500 },
      { id: 700202, title: '18 cm', option1: '18 cm', options: ['18 cm'], available: false, price: 14500 },
    ],
  },
].map(product => ({ ...product, selected_or_first_available_variant: product.variants.find(variant => variant.available), has_only_default_variant: false }));
