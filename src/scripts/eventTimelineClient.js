// Rail de línea de tiempo del detalle de evento: permite volver al evento
// actual (que queda enterrado entre tarjetas al desplazarse) y avisa de cuántas
// tarjetas hay fuera del viewport, arriba y abajo.

function init() {
  const root = document.querySelector('[data-gv-tl]');
  if (!root) return () => {};
  const stage = root.querySelector('[data-gv-tl-stage]');
  const current = root.querySelector('[data-gv-tl-current]');
  const items = [...root.querySelectorAll('[data-gv-tl-item]')];
  const button = root.querySelector('[data-gv-tl-focus]');
  const offscreen = root.querySelector('[data-gv-tl-offscreen]');
  const total = Number(root.dataset.gvTlTotal || items.length);
  if (!current || !items.length) return () => {};

  // En escritorio la lista del rail tiene scroll propio: la zona visible es
  // la intersección entre el viewport y ese contenedor, no solo el viewport.
  // En móvil no hay contenedor con overflow (ver .gv-tl-scroll en global.css)
  // y se usa el viewport. Se resuelve en cada update porque `is-enhanced` lo
  // aplica otro módulo en astro:page-load: si se calculase una sola vez al
  // iniciar, dependería del orden de los scripts.
  function findScroller() {
    let node = stage?.parentElement ?? null;
    while (node && !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) {
      node = node.parentElement;
    }
    return node;
  }
  let ticking = false;
  function update() {
    ticking = false;
    const sr = findScroller()?.getBoundingClientRect();
    const top = Math.max(0, sr?.top ?? 0);
    const bottom = Math.min(window.innerHeight, sr?.bottom ?? window.innerHeight);
    let above = 0;
    let below = 0;
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.bottom < top) above++;
      else if (r.top > bottom) below++;
    }
    if (!offscreen) return;
    offscreen.textContent = above || below
      ? `↑ ${above} · ↓ ${below} · ${total} en total`
      : `${total} en total · todos visibles`;
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }
  const onFocus = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduce ? 'auto' : 'smooth';
    // En escritorio el scroller es la lista (.gv-tl-scroll): se centra la
    // tarjeta actual dentro de ella sin mover la página. scrollIntoView
    // arrastraba también el documento y descolocaba la lectura.
    const scroller = findScroller();
    if (scroller) {
      const s = scroller.getBoundingClientRect();
      const c = current.getBoundingClientRect();
      const top = scroller.scrollTop + (c.top - s.top) - (s.height - c.height) / 2;
      scroller.scrollTo({ top: Math.max(0, top), behavior });
    } else {
      current.scrollIntoView({ behavior, block: 'center' });
    }
  };

  button?.addEventListener('click', onFocus);
  // Captura: el scroll de la lista interna no burbujea hasta window y en
  // escritorio ese es el scroller principal (el rail ya no scrollea entero).
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();

  return () => {
    button?.removeEventListener('click', onFocus);
    document.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('resize', onScroll);
  };
}

export function initEventTimeline() {
  const w = window;
  if (!w.__gvTimelineInitHooked) {
    w.__gvTimelineInitHooked = true;
    document.addEventListener('astro:page-load', () => {
      w.__gvTimelineCleanup?.();
      w.__gvTimelineCleanup = w.__gvTimelineRun?.();
    });
  }
  w.__gvTimelineRun = init;
  w.__gvTimelineCleanup?.();
  w.__gvTimelineCleanup = init();
}
