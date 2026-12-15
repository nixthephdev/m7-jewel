/* M7 campaign: native scrolling, one seek at a time, no animation dependencies. */
(() => {
  const desktop = window.matchMedia('(min-width: 990px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const saveData = navigator.connection?.saveData;
  const cleanups = new WeakMap();

  function mount(root) {
    cleanups.get(root)?.();
    const video = root.querySelector('video');
    const label = root.querySelector('[data-motion-label]');
    if (!video) return;
    let active = false;
    let ready = false;
    let frame = 0;
    let target = 0;
    let loadTimer;

    function seek() {
      if (!active || !ready || !Number.isFinite(video.duration)) return;
      const travel = Math.max(1, root.offsetHeight - root.querySelector('.m7-hero-stage').offsetHeight);
      const progress = Math.min(1, Math.max(0, -root.getBoundingClientRect().top / travel));
      root.style.setProperty('--reveal-progress', progress);
      target = progress * Math.max(0, video.duration - 0.06);
      if (!video.seeking && Math.abs(video.currentTime - target) > 0.035) video.currentTime = target;
    }
    function update() {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; seek(); });
    }
    function decoded() {
      if (!active || video.readyState < 2) return;
      clearTimeout(loadTimer);
      ready = true;
      root.classList.add('is-video-ready');
      update();
    }
    function seeked() {
      decoded();
      if (active && ready && Math.abs(video.currentTime - target) > 0.08) update();
    }
    function fallback() {
      ready = false;
      root.classList.remove('is-video-ready');
      // Retain the desktop track after a load error to avoid moving the page.
      if (label) label.textContent = 'Discover the collection';
    }
    function configure() {
      active = desktop.matches && !reduced.matches && !saveData && root.dataset.enableMotion !== 'false';
      root.classList.toggle('is-scrubbable', active);
      if (active) {
        if (label) label.textContent = 'Scroll to see the details';
        if (!video.getAttribute('src')) {
          video.preload = 'auto';
          video.src = video.dataset.videoSrc;
          video.load();
          loadTimer = setTimeout(() => { if (!ready) fallback(); }, 8000);
        }
        if (video.readyState >= 2) decoded();
        update();
      } else {
        ready = false;
        clearTimeout(loadTimer);
        video.pause();
        video.removeAttribute('src');
        video.load();
        root.classList.remove('is-video-ready');
        if (label) label.textContent = 'Discover the collection';
      }
    }
    video.addEventListener('loadeddata', decoded);
    video.addEventListener('seeked', seeked);
    video.addEventListener('error', fallback);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    desktop.addEventListener('change', configure);
    reduced.addEventListener('change', configure);
    configure();
    cleanups.set(root, () => {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(loadTimer);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      desktop.removeEventListener('change', configure);
      reduced.removeEventListener('change', configure);
      video.removeEventListener('loadeddata', decoded);
      video.removeEventListener('seeked', seeked);
      video.removeEventListener('error', fallback);
    });
  }

  function init(scope = document) { scope.querySelectorAll('[data-watch-reveal]').forEach(mount); }
  init();
  document.addEventListener('shopify:section:load', (event) => init(event.target));
  document.addEventListener('shopify:section:unload', (event) => {
    event.target.querySelectorAll('[data-watch-reveal]').forEach(root => cleanups.get(root)?.());
  });
  // Never wait for video or the reveal track: shop links jump to the actual grid.
  document.addEventListener('click', (event) => {
    const jump = event.target.closest('[data-shop-jump]');
    if (jump) {
      const destination = document.getElementById('products');
      if (destination) {
        event.preventDefault();
        destination.scrollIntoView({ behavior: 'instant', block: 'start' });
        destination.setAttribute('tabindex', '-1');
        destination.focus({ preventScroll: true });
        history.replaceState(null, '', '#products');
      }
    }
    const menuLink = event.target.closest('.m7-mobile-menu a');
    if (menuLink) menuLink.closest('details').open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') document.querySelectorAll('.m7-mobile-menu[open]').forEach(menu => { menu.open = false; menu.querySelector('summary').focus(); });
  });
})();
