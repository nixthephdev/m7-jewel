(() => {
  const key = 'm7-local-preview-cart-v1';
  const money = value => `${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100)} USD`;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const getCart = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const setCart = cart => { localStorage.setItem(key, JSON.stringify(cart)); updateCount(); };
  const updateCount = () => {
    if (document.body.dataset.previewDemo !== 'true') return;
    const count = getCart().reduce((sum, line) => sum + line.quantity, 0);
    document.querySelectorAll('[data-cart-count], [data-m7-cart-count]').forEach(node => { node.textContent = count; });
    document.querySelectorAll('.m7-bag-count').forEach(node => { node.textContent = `(${count})`; });
    document.querySelectorAll('.m7-bag').forEach(node => { node.setAttribute('aria-label', `Preview shopping bag, ${count} items`); });
  };
  if (document.body.dataset.previewDemo === 'true') document.querySelectorAll('a[href^="/"]').forEach(link => { const url = new URL(link.href); if (url.origin !== location.origin || !['/', '/cart', '/search'].includes(url.pathname) && !url.pathname.startsWith('/collections')) return; url.searchParams.set('demo', '1'); link.href = url.pathname + url.search + url.hash; });
  updateCount();

  const productRoot = document.querySelector('[data-preview-product]');
  if (productRoot) {
    const product = JSON.parse(productRoot.querySelector('[data-preview-product-json]').textContent);
    let variant = product.variants[0];
    const add = productRoot.querySelector('[data-preview-add]');
    const status = productRoot.querySelector('[data-preview-product-status]');
    const quantity = productRoot.querySelector('#PreviewQuantity');
    const clampQuantity = () => { quantity.value = Math.min(10, Math.max(1, Number.parseInt(quantity.value, 10) || 1)); return Number(quantity.value); };
    productRoot.querySelectorAll('[data-preview-variant]').forEach(button => button.addEventListener('click', () => {
      variant = product.variants.find(item => item.id === Number(button.dataset.previewVariant));
      productRoot.querySelectorAll('[data-preview-variant]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      productRoot.querySelector('[data-preview-price]').textContent = money(variant.price);
      add.disabled = !variant.available;
      add.textContent = variant.available ? 'Add to preview bag' : 'Sold out';
      status.textContent = variant.available ? '' : 'This sample variant is sold out.';
    }));
    productRoot.querySelectorAll('[data-preview-gallery]').forEach(button => button.addEventListener('click', () => {
      productRoot.querySelectorAll('[data-preview-gallery]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      productRoot.querySelector('[data-preview-main-image]').classList.toggle('m7-preview-detail-crop', button.dataset.previewGallery === 'detail');
    }));
    quantity.addEventListener('change', clampQuantity);
    productRoot.querySelectorAll('[data-preview-qty]').forEach(button => button.addEventListener('click', () => { quantity.value = clampQuantity() + Number(button.dataset.previewQty); clampQuantity(); }));
    add.addEventListener('click', () => {
      if (!variant.available) return;
      const cart = getCart();
      const existing = cart.find(line => line.variantId === variant.id);
      if (existing) existing.quantity = Math.min(99, existing.quantity + clampQuantity());
      else cart.push({ variantId: variant.id, title: product.title, variantTitle: variant.title, image: product.featured_image.src, price: variant.price, quantity: clampQuantity(), handle: product.handle });
      setCart(cart);
      status.textContent = `${clampQuantity()} sample ${clampQuantity() === 1 ? 'item' : 'items'} added to your preview bag.`;
    });
  }

  const cartRoot = document.querySelector('[data-preview-cart]');
  if (cartRoot) {
    const renderCart = () => {
      const cart = document.body.dataset.previewDemo === 'true' ? getCart() : [];
      cartRoot.querySelector('[data-preview-cart-summary]').hidden = !cart.length;
      cartRoot.querySelector('[data-preview-cart-lines]').innerHTML = cart.length ? cart.map(line => `<article class="m7-preview-line" data-preview-line="${line.variantId}"><img src="${escape(line.image)}" alt="${escape(line.title)}"><div><h2>${escape(line.title)}</h2><p>${escape(line.variantTitle)}</p><div class="m7-preview-quantity"><button type="button" data-preview-cart-qty="-1" aria-label="Decrease quantity of ${escape(line.title)}">−</button><span data-preview-line-quantity>${line.quantity}</span><button type="button" data-preview-cart-qty="1" aria-label="Increase quantity of ${escape(line.title)}">+</button><button type="button" class="m7-preview-remove" data-preview-remove>Remove</button></div></div><p class="m7-preview-line-price">${money(line.price * line.quantity)}</p></article>`).join('') : '<div class="m7-preview-empty"><h2 class="m7-preview-title" style="font-size:38px">A little space for something special.</h2><p class="m7-preview-description" style="margin:0 auto 24px">Your preview bag is empty. Explore the sample catalog to try the shopping flow.</p><a class="m7-preview-back" href="/?demo=1#products">EXPLORE THE SAMPLE EDIT →</a></div>';
      cartRoot.querySelector('[data-preview-subtotal]').textContent = money(cart.reduce((sum, line) => sum + line.price * line.quantity, 0));
    };
    cartRoot.addEventListener('click', event => {
      const button = event.target.closest('[data-preview-cart-qty], [data-preview-remove]');
      if (!button) return;
      const id = Number(button.closest('[data-preview-line]').dataset.previewLine);
      const cart = getCart();
      const line = cart.find(item => item.variantId === id);
      if (!line) return;
      if ('previewRemove' in button.dataset) line.quantity = 0;
      else line.quantity = Math.min(99, Math.max(0, line.quantity + Number(button.dataset.previewCartQty)));
      setCart(cart.filter(item => item.quantity > 0));
      renderCart();
    });
    cartRoot.querySelector('[data-preview-checkout]').addEventListener('click', () => { cartRoot.querySelector('[data-preview-checkout-status]').textContent = 'Checkout requires a connected Shopify store. No payment or order has been created.'; });
    renderCart();
  }
})();
