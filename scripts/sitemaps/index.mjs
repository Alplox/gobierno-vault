#!/usr/bin/env node
/**
 * sitemaps-index.mjs — Genera `sitemaps/README.md`, un índice de estadísticas
 * del catálogo de artículos (totales y conteo por medio). El dato fuente son
 * los JSONL de `sitemaps/websites/<medio>/<año>.jsonl` y
 * `sitemaps/youtube_channels/<slug>/<año>.jsonl` (generados con `pnpm run sitemaps-sync`).
 *
 * Uso:
 *   pnpm run sitemaps-index
 */

import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA } from './media.mjs';
import { CHANNELS } from './channels.mjs';
import { WEBSITES_DIR, CHANNELS_DIR } from './paths.mjs';
import { listJsonlFiles } from './jsonl.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '../..');
const SITEMAPS_DIR = join(ROOT, 'sitemaps');
const MANIFEST_PATH = join(SITEMAPS_DIR, '_manifest.json');
const OUT = join(SITEMAPS_DIR, 'README.md');

function readManifest() {
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return { actualizado: null, medios: {} };
  }
}

// Procesa los JSONL en streaming y devuelve solo agregados (no los items),
// para evitar cargar ~13M objetos en memoria (OOM).
async function loadCatalog() {
  const stats = { total: 0, totalVideos: 0, porMedio: {}, porCanal: {}, rangoCanal: {}, index: [] };
  if (!existsSync(SITEMAPS_DIR)) return stats;
  for (const root of [WEBSITES_DIR, CHANNELS_DIR]) {
    if (!existsSync(root)) continue;
    for (const medio of readdirSync(root)) {
      const medioDir = join(root, medio);
      if (!statSync(medioDir).isDirectory() || medio.startsWith('.') || medio.startsWith('_')) continue;
      const isYt = !!CHANNELS[medio];
      for (const file of listJsonlFiles(medioDir)) {
        let n = 0, nt = 0, min = null, max = null;
        const rl = createInterface({ input: createReadStream(join(medioDir, file.name), { encoding: 'utf8' }), crlfDelay: Infinity });
        for await (const line of rl) {
          if (!line.trim()) continue;
          n++;
          const dm = line.match(/"d":"(\d{4}-\d{2}-\d{2})"/);
          if (dm) {
            if (!min || dm[1] < min) min = dm[1];
            if (!max || dm[1] > max) max = dm[1];
          }
          if (/"t":/.test(line)) nt++;
          // Prensa: solo se cuentan artículos. sync escribe una línea JSON válida
          // por URL, así que contar líneas evita parsear ~2.8GB de JSON.
          if (!isYt) {
            stats.total++;
            stats.porMedio[medio] = (stats.porMedio[medio] ?? 0) + 1;
            continue;
          }
          let e;
          try { e = JSON.parse(line); } catch { continue; }
          stats.total++;
          stats.totalVideos++;
          stats.porCanal[medio] = (stats.porCanal[medio] ?? 0) + 1;
          const y = (e.d || '').slice(0, 4);
          if (/^\d{4}$/.test(y)) {
            const r = stats.rangoCanal[medio] ??= { min: y, max: y };
            if (y < r.min) r.min = y;
            if (y > r.max) r.max = y;
          }
        }
        stats.index.push({
          p: `${root === WEBSITES_DIR ? 'websites' : 'youtube_channels'}/${medio}/${file.name}`,
          m: medio,
          k: isYt ? 'yt' : 'prensa',
          n,
          b: statSync(join(medioDir, file.name)).size,
          min,
          max,
          nt,
        });
      }
    }
  }
  return stats;
}

function nombreDe(medio, manifest) {
  return MEDIA[medio]?.nombre ?? CHANNELS[medio]?.nombre ?? manifest.medios?.[medio]?.nombre ?? medio;
}

function buildMarkdown(stats, manifest) {
  const l = [];
  l.push('# Catálogo de Sitemaps');
  l.push('');
  l.push('> Este archivo se genera automáticamente con `pnpm run sitemaps-index`');
  l.push('> Los datos crudos viven en `sitemaps/websites/<medio>/<año>.jsonl` y `sitemaps/youtube_channels/<slug>/<año>.jsonl` (una línea JSON por artículo/video).');
  l.push('');

  const actualizado = manifest.actualizado;
  const totalMedios = Object.keys(manifest.medios ?? {}).length;
  const totalCanales = Object.keys(CHANNELS).length;
  const totalVideos = stats.totalVideos;
  l.push(`- **Última sincronización:** ${actualizado ? new Date(actualizado).toLocaleString('es-ES') : 'pendiente'}`);
  l.push(`- **Medios registrados:** ${totalMedios}`);
  l.push(`- **Artículos indexados:** ${stats.total.toLocaleString('es-ES')}`);
  l.push(`- **Canales de YouTube:** ${totalCanales} (${totalVideos.toLocaleString('es-ES')} videos)`);
  l.push('');

  const porMedio = stats.porMedio;
  const porCanal = stats.porCanal;
  const rangoCanal = stats.rangoCanal;
  if (Object.keys(porMedio).length) {
    l.push('## Por medio');
    l.push('');
    l.push('| Medio | Artículos |');
    l.push('| --- | --- |');
    for (const [medio, n] of Object.entries(porMedio).sort((a, b) => b[1] - a[1])) {
      l.push(`| ${nombreDe(medio, manifest)} | ${n.toLocaleString('es-ES')} |`);
    }
    l.push('');
  }
  if (Object.keys(porCanal).length) {
    l.push('## Canales de YouTube');
    l.push('');
    l.push('| Canal | Videos | Años |');
    l.push('| --- | --- | --- |');
    for (const [medio, n] of Object.entries(porCanal).sort((a, b) => b[1] - a[1])) {
      const r = rangoCanal[medio];
      const años = r ? (r.min === r.max ? r.min : `${r.min}–${r.max}`) : '—';
      l.push(`| ${nombreDe(medio, manifest)} | ${n.toLocaleString('es-ES')} | ${años} |`);
    }
    l.push('');
  }

  return l.join('\n');
}

const MEDIOS_OUT = join(SITEMAPS_DIR, 'MEDIOS.md');

function buildMediosMd(manifest) {
  const l = [];
  l.push('# Medios registrados');
  l.push('');
  l.push('> Generado por `pnpm run sitemaps-index` desde `scripts/sitemaps/media.mjs:MEDIA` + `scripts/sitemaps/channels.mjs:CHANNELS` + `sitemaps/_manifest.json`. No editar a mano.');
  l.push('> Para el resumen por conteo ver `sitemaps/README.md`; el nombre y el total salen del registro y del disco, y `_manifest.json` aporta solo el estado de sync.');
  l.push('');
  l.push('| Slug | Nombre | Sitemap(s) | Filtro | Artículos | Años |');
  l.push('| --- | --- | --- | --- | --- | --- |');
  const slugs = Object.keys(MEDIA).sort((a, b) => a.localeCompare(b));
  for (const slug of slugs) {
    const conf = MEDIA[slug];
    const estado = manifest.medios?.[slug];
    const urls = [
      ...(conf.robots ? [conf.robots] : []),
      ...(conf.index ? [conf.index] : []),
      ...(conf.extra ?? []),
    ];
    const sitemaps = urls.map((u) => u.replace(/^https?:\/\//, '')).join(', ');
    const filtro = conf.includeRe ? 'includeRe' : conf.articleOnly ? 'articleOnly (Yoast)' : '—';
    const articulos = estado?.articulos != null ? String(estado.articulos).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—';
    const años = estado?.años != null ? estado.años : '—';
    l.push(`| \`${slug}\` | ${conf.nombre} | \`${sitemaps}\` | ${filtro} | ${articulos} | ${años} |`);
  }
  l.push('');
  l.push('## Canales de YouTube');
  l.push('');
  l.push('> Sincronizados con yt-dlp (`scripts/sitemaps/youtube.mjs`), no con sitemaps XML.');
  l.push('> `s:"yt"` = fecha estimada del tab · `s:"yt-exact"` = fecha real verificada.');
  l.push('');
  l.push('| Slug | Nombre | Canal | Tab | Videos | Años |');
  l.push('| --- | --- | --- | --- | --- | --- |');
  for (const slug of Object.keys(CHANNELS).sort()) {
    const conf = CHANNELS[slug];
    const estado = manifest.medios?.[slug];
    const videos = estado?.articulos != null ? String(estado.articulos).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—';
    const anos = estado?.años != null ? estado.años : '—';
    l.push(`| \`${slug}\` | ${conf.nombre} | \`${conf.channel}\` | ${conf.tab ?? 'videos'} | ${videos} | ${anos} |`);
  }
  l.push('');
  l.push('Nota: los JSONL no se commitean (regenerables); el estado vive en `_manifest.json`.');
  l.push('');
  return l.join('\n');
}

const stats = await loadCatalog();
const manifest = readManifest();
const md = buildMarkdown(stats, manifest);
writeFileSync(OUT, md, 'utf8');
console.log(`✔ sitemaps/README.md generado: ${stats.total.toLocaleString('es-ES')} artículos`);
const mediosMd = buildMediosMd(manifest);
writeFileSync(MEDIOS_OUT, mediosMd, 'utf8');
console.log(`✔ sitemaps/MEDIOS.md generado: ${Object.keys(MEDIA).length} slugs`);

// Índice por archivo (gitignored, como los JSONL): permite elegir qué escanear
// por medio/año/rango de fechas sin abrir el catálogo completo.
const INDEX_OUT = join(SITEMAPS_DIR, 'INDEX.jsonl');
const indexLines = stats.index
  .sort((a, b) => a.p.localeCompare(b.p))
  .map((e) => JSON.stringify(e));
writeFileSync(INDEX_OUT, indexLines.join('\n') + (indexLines.length ? '\n' : ''), 'utf8');
console.log(`✔ sitemaps/INDEX.jsonl generado: ${indexLines.length} archivo(s)`);