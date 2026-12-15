// Revisión del ego-grafo del detalle de evento en navegador real: comprueba que
// el SVG interactivo reemplaza al fallback, que TODOS los nodos indirectos
// llegan cargados de una vez (sin botón de tandas), que la tarjeta del nodo es
// un overlay dentro del stage (no agranda el widget) y que el tooltip indica «vía».
//
//   pnpm run build
//   node .agents/skills/frontend/scripts/serve-dist.mjs   # background, puerto 4319
//   node .agents/skills/frontend/scripts/e2e-ego-graph.mjs
import puppeteer from 'puppeteer';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function countIndirect(html) {
  const m = html.match(/<script type="application\/json" data-gv-ego-data>([\s\S]*?)<\/script>/);
  if (!m) return 0;
  try { return JSON.parse(m[1]).indirect?.length ?? 0; } catch { return 0; }
}

function findEvents(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) findEvents(p, found);
    else if (entry.name === 'index.html') {
      const html = readFileSync(p, 'utf8');
      if (html.includes('data-gv-ego-data')) found.push({ p, n: countIndirect(html) });
    }
  }
  return found;
}

const all = findEvents(join(process.cwd(), 'dist', 'events'));
if (!all.length) {
  console.error('No hay evento con ego-grafo en dist/');
  process.exit(1);
}
// Preferir uno con nodos indirectos para probar el segundo salto.
all.sort((a, b) => b.n - a.n);
const chosen = all[0];
const rel = chosen.p.split(join(process.cwd(), 'dist'))[1]
  .replace(/index\.html$/, '').replace(/\\/g, '/');
const URL = `http://localhost:4319${rel}`;

const fallos = [];
const chk = (cond, msg, extra = '') => {
  if (cond) console.log(`OK  ${msg}`);
  else { fallos.push(msg); console.error(`FAIL ${msg} ${extra}`); }
};

const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-sandbox', '--window-size=1400,1000'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000 });
const errores = [];
page.on('pageerror', (e) => errores.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errores.push(`console: ${m.text()}`); });

await page.goto(URL, { waitUntil: 'networkidle2' });
chk(errores.length === 0, 'sin errores de JS al cargar', errores.join(' | '));

const estado = () => page.evaluate(() => {
  const root = document.querySelector('[data-gv-ego-widget]');
  const svg = root?.querySelector('[data-gv-ego-stage] svg');
  const payload = JSON.parse(root?.querySelector('[data-gv-ego-data]')?.textContent ?? '{}');
  return {
    fallback: !!root?.querySelector('[data-gv-ego-fallback]'),
    nodos: svg?.querySelectorAll('a[data-node-id]').length ?? 0,
    aristas: svg?.querySelectorAll('line').length ?? 0,
    indirectos: svg?.querySelectorAll('a.is-extra').length ?? 0,
    totalPayload: payload.indirect?.length ?? 0,
    hasMoreBtn: !!root?.querySelector('[data-gv-ego-more]'),
    headerText: root?.querySelector('.gv-ego-header')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    widgetH: root?.getBoundingClientRect().height ?? 0,
  };
});

await page.waitForSelector('[data-gv-ego-stage] svg a[data-node-id]', { timeout: 15000 });
const ini = await estado();
console.log('URL:', URL, JSON.stringify(ini));
chk(!ini.fallback, 'fallback SVG eliminado al iniciar');
chk(ini.nodos >= 2, `nodos iniciales: ${ini.nodos}`);
chk(ini.indirectos === ini.totalPayload, `todos los indirectos cargados de una vez: ${ini.indirectos}/${ini.totalPayload}`);
chk(!ini.hasMoreBtn, 'sin botón de carga por tandas');
chk(!/\d+ directos|\+\d+ indirectos/.test(ini.headerText), `cabecera sin contadores: ${ini.headerText}`);

// Caso reportado: los inferidos antes mostraban «Mismo contexto · Mismo contexto».
const inferred = await page.evaluate(() => {
  const root = document.querySelector('[data-gv-ego-widget]');
  const data = JSON.parse(root?.querySelector('[data-gv-ego-data]')?.textContent ?? '{}');
  return (data.nodes ?? []).find((n) => n.kind === 'inferred') ?? null;
});
if (inferred) {
  // El nodo puede quedar fuera del viewport del stage; disparar el evento
  // directamente prueba el mismo handler sin depender de la posición del layout.
  await page.evaluate((id) => {
    const a = document.querySelector(`[data-gv-ego-stage] svg a[data-node-id="${id}"]`);
    a?.dispatchEvent(new PointerEvent('pointerenter', { clientX: 400, clientY: 300, bubbles: true }));
  }, inferred.id);
  await new Promise((r) => setTimeout(r, 200));
  const t = await page.evaluate(() => document.querySelector('[data-gv-ego-tip]')?.textContent ?? '');
  chk(t.includes('Mismo contexto') && !t.includes('Mismo contexto · Mismo contexto'),
    `tooltip inferido sin repetir la relación: ${t}`);
}

if (ini.totalPayload > 0) {
  // El nodo indirecto puede quedar tapado o fuera del stage con 70+ nodos:
  // disparar el evento directamente prueba el mismo handler.
  await page.evaluate(() => {
    const a = document.querySelector('[data-gv-ego-stage] svg a.is-extra');
    a?.dispatchEvent(new PointerEvent('pointerenter', { clientX: 400, clientY: 300, bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 200));
  const tipInfo = await page.evaluate(() => {
    const root = document.querySelector('[data-gv-ego-widget]');
    const id = root?.querySelector('[data-gv-ego-stage] svg a.is-extra')?.dataset.nodeId;
    const data = JSON.parse(root?.querySelector('[data-gv-ego-data]')?.textContent ?? '{}');
    const n = [...(data.nodes ?? []), ...(data.indirect ?? [])].find((x) => x.id === id);
    return {
      tip: document.querySelector('[data-gv-ego-tip]')?.textContent ?? '',
      relation: n?.relation ?? '',
    };
  });
  const { tip, relation } = tipInfo;
  chk(tip.includes('vía'), `tooltip indirecto con «vía»: ${tip}`);
  chk(!/[a-z]+_[a-z]+/.test(tip), `sin claves internas en el tooltip: ${tip}`);
  if (relation) {
    const veces = (tip.match(new RegExp(relation.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length;
    chk(veces === 1, `relación no repetida en el tooltip (${veces}×): ${tip}`);
  }
}

// Toque (sin arrastre) en un nodo: la tarjeta aparece como overlay DENTRO del
// stage y la altura del widget no cambia.
const tap = await page.evaluate(async () => {
  const root = document.querySelector('[data-gv-ego-widget]');
  const stage = root.querySelector('[data-gv-ego-stage]');
  const a = stage.querySelector('svg a.is-extra') ?? stage.querySelector('svg a[data-node-id]');
  const before = root.getBoundingClientRect().height;
  const r = a.getBoundingClientRect();
  const opts = { bubbles: true, pointerId: 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  a.dispatchEvent(new PointerEvent('pointerdown', opts));
  window.dispatchEvent(new PointerEvent('pointerup', opts));
  await new Promise((res) => setTimeout(res, 150));
  const card = root.querySelector('[data-gv-ego-card]');
  const out = {
    inStage: !!stage.querySelector('[data-gv-ego-card]'),
    visible: !!card && !card.classList.contains('hidden'),
    title: card?.querySelector('[data-gv-ego-card-title]')?.textContent ?? '',
    openHref: card?.querySelector('[data-gv-ego-card-open]')?.getAttribute('href') ?? '',
    heightDelta: root.getBoundingClientRect().height - before,
  };
  card?.querySelector('[data-gv-ego-card-close]')?.click();
  out.closed = card?.classList.contains('hidden') ?? true;
  return out;
});
chk(tap.inStage, 'tarjeta del nodo vive dentro del stage');
chk(tap.visible, `tarjeta visible al tocar un nodo: ${tap.title}`);
chk(!!tap.title && tap.openHref !== '#', `tarjeta con título y enlace al evento: ${tap.title} → ${tap.openHref}`);
chk(Math.abs(tap.heightDelta) < 1, `la tarjeta no agranda el widget (Δ ${tap.heightDelta.toFixed(1)} px)`);
chk(tap.closed, 'tarjeta se cierra con su botón');

// Modo ampliado: el selector de orden solo aparece ahí, el lienzo deja de ser
// cuadrado y la vista se centra en el evento actual; al minimizar vuelve a libre.
const expand = await page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.querySelector('[data-gv-ego-widget]');
  const order = root.querySelector('.gv-ego-order');
  const sel = root.querySelector('[data-gv-ego-layout]');
  const compact = { order: getComputedStyle(order).display, layout: sel.value };
  root.querySelector('[data-gv-ego-expand]').click();
  await wait(700);
  const stage = root.querySelector('[data-gv-ego-stage]');
  const sr = stage.getBoundingClientRect();
  const center = [...root.querySelectorAll('svg a[data-node-id]')]
    .find((a) => a.querySelector('circle')?.getAttribute('stroke-width') === '2.5');
  const cr = center?.getBoundingClientRect();
  const expanded = {
    order: getComputedStyle(order).display,
    layout: sel.value,
    stageW: Math.round(sr.width),
    stageH: Math.round(sr.height),
    centerInside: cr
      ? cr.x + cr.width / 2 >= sr.left && cr.x + cr.width / 2 <= sr.right &&
        cr.y + cr.height / 2 >= sr.top && cr.y + cr.height / 2 <= sr.bottom
      : null,
  };
  sel.value = 'fecha-v';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(400);
  root.querySelector('[data-gv-ego-expand]').click();
  await wait(400);
  return { compact, expanded, afterCollapseLayout: sel.value };
});
chk(expand.compact.order === 'none', 'orden oculto en el cuadrado del sidebar');
chk(expand.compact.layout === 'libre', `cuadrado arranca en libre: ${expand.compact.layout}`);
chk(expand.expanded.order === 'flex', 'orden disponible en modo ampliado');
chk(expand.expanded.stageH < expand.expanded.stageW, `lienzo ampliado usa el alto disponible (${expand.expanded.stageW}×${expand.expanded.stageH})`);
chk(expand.expanded.centerInside !== false, 'evento actual dentro de la vista ampliada');
chk(expand.afterCollapseLayout === 'libre', `al minimizar vuelve a libre: ${expand.afterCollapseLayout}`);

chk(errores.length === 0, 'sin errores de JS al final', errores.join(' | '));

await browser.close();
if (fallos.length) process.exit(1);
console.log('TODO OK');
