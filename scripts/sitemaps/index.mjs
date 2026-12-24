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
  const stats = { total: 0, totalVideos: 0, porMedio: {}, porCanal: {}, rangoCanal: {}, aniosMedio: {}, index: [] };
  if (!existsSync(SITEMAPS_DIR)) return stats;
  for (const root of [WEBSITES_DIR, CHANNELS_DIR]) {
    if (!existsSync(root)) continue;
    for (const medio of readdirSync(root)) {
      const medioDir = join(root, medio);
      if (!statSync(medioDir).isDirectory() || medio.startsWith('.') || medio.startsWith('_')) continue;
      const isYt = !!CHANNELS[medio];
      for (const file of listJsonlFiles(medioDir)) {
        if (!isYt) (stats.aniosMedio[medio] ??= new Set()).add(file.year);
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

const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Un solo archivo para editores: resumen + tabla completa por medio + canales.
// Los conteos salen del disco y caen al manifest cuando el medio no tiene JSONL.
function buildMarkdown(stats, manifest) {
  const l = [];
  l.push('# Catálogo de Sitemaps');
  l.push('');
  l.push('> Este archivo se genera automáticamente con `pnpm run sitemaps-index`');
  l.push('> Los datos crudos viven en `sitemaps/websites/<medio>/<año>[-<mes>].jsonl` y `sitemaps/youtube_channels/<slug>/<año>.jsonl` (una línea JSON por artículo/video).');
  l.push('');

  const actualizado = manifest.actualizado;
  const totalCanales = Object.keys(CHANNELS).length;
  l.push(`- **Última sincronización:** ${actualizado ? new Date(actualizado).toLocaleString('es-ES') : 'pendiente'}`);
  l.push(`- **Medios en el registro:** ${Object.keys(MEDIA).length} de prensa + ${totalCanales} canales de YouTube`);
  l.push(`- **Entradas indexadas:** ${fmtNum(stats.total)} (${fmtNum(stats.total - stats.totalVideos)} de prensa + ${fmtNum(stats.totalVideos)} videos)`);
  l.push('');

  l.push('## Prensa');
  l.push('');
  l.push('| Slug | Medio | Sitemap(s) | Filtro | Artículos | Años |');
  l.push('| --- | --- | --- | --- | --- | --- |');
  for (const slug of Object.keys(MEDIA).sort()) {
    const conf = MEDIA[slug];
    const estado = manifest.medios?.[slug];
    const urls = [
      ...(conf.robots ? [conf.robots] : []),
      ...(conf.index ? [conf.index] : []),
      ...(conf.extra ?? []),
    ];
    const sitemaps = urls.map((u) => u.replace(/^https?:\/\//, '')).join(', ');
    const filtro = conf.includeRe ? 'includeRe' : conf.articleOnly ? 'articleOnly (Yoast)' : '—';
    const exacto = stats.porMedio[slug];
    const articulos = exacto != null
      ? fmtNum(exacto)
      : (estado?.articulos != null ? `~${fmtNum(estado.articulos)}` : '—');
    // Años reales del disco si hay JSONL local; si no, el manifest.
    const años = stats.aniosMedio[slug]?.size ?? estado?.años ?? '—';
    l.push(`| \`${slug}\` | ${conf.nombre} | \`${sitemaps}\` | ${filtro} | ${articulos} | ${años} |`);
  }
  l.push('');
  l.push('`~N` = conteo del `_manifest.json` (ese medio no tiene JSONL local en este checkout).');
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
    const exacto = stats.porCanal[slug];
    const videos = exacto != null
      ? fmtNum(exacto)
      : (estado?.articulos != null ? `~${fmtNum(estado.articulos)}` : '—');
    const r = stats.rangoCanal[slug];
    const años = r ? (r.min === r.max ? r.min : `${r.min}–${r.max}`) : (estado?.años ?? '—');
    l.push(`| \`${slug}\` | ${conf.nombre} | \`${conf.channel}\` | ${conf.tab ?? 'videos'} | ${videos} | ${años} |`);
  }
  l.push('');
  l.push('Nota: los JSONL no se commitean (regenerables); el estado vive en `_manifest.json`.');
  return l.join('\n');
}

// Guard: en un clon o worktree sin JSONL (no están commiteados) este script
// reescribiría README.md/INDEX.jsonl con totales en cero, sin error.
const hasCatalogData = existsSync(WEBSITES_DIR) && readdirSync(WEBSITES_DIR).some((m) => {
  try {
    return statSync(join(WEBSITES_DIR, m)).isDirectory() && listJsonlFiles(join(WEBSITES_DIR, m)).length > 0;
  } catch {
    return false;
  }
});
if (Object.keys(MEDIA).length > 0 && !hasCatalogData) {
  console.error('✖ No hay JSONL de prensa en sitemaps/websites/: aborto para no sobrescribir README.md/INDEX.jsonl con totales en cero (clon o worktree sin catálogo). Sincroniza primero: pnpm run sitemaps-sync -- <medio>');
  process.exit(1);
}

const stats = await loadCatalog();
const manifest = readManifest();
const md = buildMarkdown(stats, manifest);
writeFileSync(OUT, md, 'utf8');
console.log(`✔ sitemaps/README.md generado: ${stats.total.toLocaleString('es-ES')} entradas`);

// Índice por archivo (gitignored, como los JSONL): permite elegir qué escanear
// por medio/año/rango de fechas sin abrir el catálogo completo.
const INDEX_OUT = join(SITEMAPS_DIR, 'INDEX.jsonl');
const indexLines = stats.index
  .sort((a, b) => a.p.localeCompare(b.p))
  .map((e) => JSON.stringify(e));
writeFileSync(INDEX_OUT, indexLines.join('\n') + (indexLines.length ? '\n' : ''), 'utf8');
console.log(`✔ sitemaps/INDEX.jsonl generado: ${indexLines.length} archivo(s)`);