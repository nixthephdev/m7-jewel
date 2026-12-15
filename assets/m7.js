/* M7 campaign: native scrolling, one seek at a time, no animation dependencies. */
(() => {
  // Scrub only on wide screens with a mouse or trackpad; everyone else keeps the poster.
  const screen = window.matchMedia('(min-width: 990px) and (hover: hover) and (pointer: fine)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const FRAME = 1 / 24; // the film runs at 24 fps; scrubbing stops one frame short of the end
  const PAUSED = 'm7-motion-paused';
  const cleanups = new WeakMap();
  const remembered = () => { try { return localStorage.getItem(PAUSED) === '1'; } catch { return false; } };
  const remember = paused => { try { paused ? localStorage.setItem(PAUSED, '1') : localStorage.removeItem(PAUSED); } catch {} };

  function mount(root) {
    cleanups.get(root)?.();
    const video = root.querySelector('video');
    const stage = root.querySelector('.m7-hero-stage');
    const label = root.querySelector('[data-motion-label]');
    const toggle = root.querySelector('[data-motion-toggle]');
    if (!video || !stage) return;
    let active = false;
    let ready = false;
    let failed = false;
    let paused = remembered();
    let frame = 0;
    let target = 0;
    let loadTimer;

    function sync() {
      frame = 0;
      if (!active) return;
      const travel = Math.max(1, root.offsetHeight - stage.offsetHeight);
      const progress = Math.min(1, Math.max(0, -root.getBoundingClientRect().top / travel));
      root.style.setProperty('--reveal-progress', progress);
      if (!ready) return;
      target = progress * Math.max(0, video.duration - FRAME);
      // One seek in flight at a time; 'seeked' re-syncs to wherever the scroll is by then.
      if (!video.seeking && Math.abs(video.currentTime - target) > FRAME / 2) video.currentTime = target;
    }
    function update() {
      if (!frame) frame = requestAnimationFrame(sync);
    }
    function decoded() {
      if (!active || video.readyState < 2 || !Number.isFinite(video.duration)) return;
      ready = true;
      root.classList.add('is-video-ready');
      update();
    }
    function fail() {
      failed = true;
      configure();
    }
    // Adding or removing the scroll track keeps whatever the visitor is looking at in place.
    function setTrack(on) {
      const top = root.getBoundingClientRect().top + scrollY;
      const before = root.offsetHeight;
      root.classList.toggle('is-scrubbable', on);
      const delta = root.offsetHeight - before;
      if (!delta || scrollY <= top) return;
      scrollTo({ top: delta < 0 && scrollY < top - delta ? top : scrollY + delta, behavior: 'instant' });
    }
    function configure() {
      const allowed = root.dataset.enableMotion !== 'false' && screen.matches && !reduced.matches && !connection?.saveData;
      if (allowed && !failed && !paused && !video.getAttribute('src')) {
        video.preload = 'auto';
        video.src = video.dataset.videoSrc;
        video.load();
        clearTimeout(loadTimer);
        loadTimer = setTimeout(() => {
          if (video.readyState >= 2) return;
          video.removeAttribute('src');
          video.load();
          fail();
        }, 8000);
      } else if (!allowed && video.getAttribute('src')) {
        clearTimeout(loadTimer);
        video.removeAttribute('src');
        video.load();
      }
      const next = allowed && !failed && !paused;
      if (next !== active) {
        active = next;
        setTrack(active);
      }
      if (!active) {
        ready = false;
        root.classList.remove('is-video-ready');
      }
      if (toggle) {
        toggle.hidden = !(allowed && !failed);
        toggle.textContent = paused ? 'Resume motion' : 'Pause motion';
      }
      if (label) label.textContent = active ? 'Scroll to see the details' : 'Discover the collection';
      decoded();
    }
    function togglePause() {
      paused = !paused;
      remember(paused);
      configure();
    }
    video.addEventListener('loadeddata', decoded);
    video.addEventListener('seeked', update);
    video.addEventListener('error', fail);
    toggle?.addEventListener('click', togglePause);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    screen.addEventListener('change', configure);
    reduced.addEventListener('change', configure);
    connection?.addEventListener?.('change', configure);
    configure();
    cleanups.set(root, () => {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(loadTimer);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      screen.removeEventListener('change', configure);
      reduced.removeEventListener('change', configure);
      connection?.removeEventListener?.('change', configure);
      toggle?.removeEventListener('click', togglePause);
      video.removeEventListener('loadeddata', decoded);
      video.removeEventListener('seeked', update);
      video.removeEventListener('error', fail);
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
