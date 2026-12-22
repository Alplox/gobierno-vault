#!/usr/bin/env node
/**
 * repair.mjs — Normaliza los JSONL del catálogo sin perder entradas.
 *
 * Operaciones (opt-in):
 *   --relative-urls   Convierte `u` relativas (`/actualidad`, `nota.html`) en
 *                     absolutas usando el origen del medio. Sin esto no se
 *                     pueden abrir, buscar por dominio ni resolver en add-source.
 *   --drop-slug-titles  Borra `t` cuando `s:"slug"` y el título es exactamente el
 *                     derivable de la URL: se reconstruye al leer con
 *                     `entryTitle()` de jsonl.mjs (~900 MB menos).
 *
 * Uso:
 *   pnpm run sitemaps-repair -- --all --relative-urls --drop-slug-titles        # dry-run
 *   pnpm run sitemaps-repair -- --all --relative-urls --drop-slug-titles --apply
 *   pnpm run sitemaps-repair -- --medio 24horas --relative-urls --apply
 *   pnpm run sitemaps-repair -- --self-test
 *
 * Flags: --medio <slug> (repetible/coma), --all, --apply, --json, --self-test.
 * Escribe a temporal + rename; un archivo con error queda intacto.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA } from './media.mjs';
import { medioDir } from './paths.mjs';
import { listJsonlFiles, deriveSlugTitle, writeFileAtomic } from './jsonl.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function printHelp() {
  console.log(`Uso:
  pnpm run sitemaps-repair -- [--medio <slug>...|--all] [--relative-urls] [--drop-slug-titles] [--apply] [--json]
  pnpm run sitemaps-repair -- --self-test`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = { medios: [], all: false, relativeUrls: false, dropSlugTitles: false, apply: false, json: false, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--medio') {
      const v = argv[++i];
      if (!v) fail('--medio requiere un slug.');
      options.medios.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--all') options.all = true;
    else if (a === '--relative-urls') options.relativeUrls = true;
    else if (a === '--drop-slug-titles') options.dropSlugTitles = true;
    else if (a === '--apply') options.apply = true;
    else if (a === '--json') options.json = true;
    else if (a === '--self-test') options.selfTest = true;
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
    else fail(`Opción desconocida: ${a}`);
  }
  return options;
}

function quality(e) {
  return e.s === 'news' ? 2 : e.s === 'slug' ? 1 : 0;
}

function isHttpUrl(value) {
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
}

function originFor(medio, entries) {
  const conf = MEDIA[medio];
  for (const u of [conf?.robots, conf?.index, ...(conf?.extra ?? [])]) {
    try { return new URL(u).origin; } catch { /* siguiente */ }
  }
  // Medio legado sin ficha: el origen más repetido entre las URLs absolutas.
  const counts = new Map();
  for (const e of entries) {
    try {
      const o = new URL(e.u).origin;
      counts.set(o, (counts.get(o) || 0) + 1);
    } catch { /* relativa */ }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Puro: recibe líneas JSONL y devuelve { lines, stats }. No toca disco.
 * stats: { relativeFixed, relativeUnresolved, titlesDropped, duplicates }
 */
export function repairLines(rawLines, origin, { relativeUrls = false, dropSlugTitles = false } = {}) {
  const stats = { relativeFixed: 0, relativeUnresolved: 0, titlesDropped: 0, duplicates: 0, entries: 0 };
  const byUrl = new Map();
  const out = [];
  for (const line of rawLines) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { out.push(line); continue; }
    stats.entries++;

    if (relativeUrls && e.u && !isHttpUrl(e.u)) {
      if (origin) {
        try {
          const resolved = new URL(e.u, origin).href;
          if (isHttpUrl(resolved)) { e.u = resolved; stats.relativeFixed++; }
          else stats.relativeUnresolved++;
        } catch { stats.relativeUnresolved++; }
      } else stats.relativeUnresolved++;
    }

    if (dropSlugTitles && e.s === 'slug' && e.t && e.t === deriveSlugTitle(e.u)) {
      delete e.t;
      stats.titlesDropped++;
    }

    // Después de resolver, dos entradas pueden apuntar a la misma URL.
    const key = e.u;
    if (key && byUrl.has(key)) {
      const prev = byUrl.get(key);
      stats.duplicates++;
      if (quality(e) > quality(prev.entry)) {
        prev.entry = e;
        out[prev.pos] = JSON.stringify(e);
      }
      continue;
    }
    byUrl.set(key, { pos: out.length, entry: e });
    out.push(JSON.stringify(e));
  }
  return { lines: out, stats };
}

function runSelfTest() {
  const origin = 'https://ejemplo.cl';
  const input = [
    JSON.stringify({ u: '/actualidad', d: '2026-01-01' }),
    JSON.stringify({ u: '/nota/una-nota-larga-de-prueba', d: '2026-01-02', t: 'Una nota larga de prueba', s: 'slug' }),
    JSON.stringify({ u: '/nota/otra-nota-larga-de-prueba', d: '2026-01-03', t: 'Título editorial distinto', s: 'slug' }),
    JSON.stringify({ u: 'https://ejemplo.cl/actualidad', d: '2026-01-04', t: 'Section real', s: 'news' }),
    JSON.stringify({ u: 'https://ejemplo.cl/nota/una-nota-larga-de-prueba', d: '2026-01-05', t: 'La misma', s: 'news' }),
  ];
  const { lines, stats } = repairLines(input, origin, { relativeUrls: true, dropSlugTitles: true });
  const entries = lines.map((l) => JSON.parse(l));
  const una = entries.find((e) => e.u === 'https://ejemplo.cl/nota/una-nota-larga-de-prueba');
  const seccion = entries.find((e) => e.u === 'https://ejemplo.cl/actualidad');
  const checks = [
    ['relativa resuelta', entries.some((e) => e.u === 'https://ejemplo.cl/actualidad')],
    ['duplicado conserva el news', una?.s === 'news' && una?.t === 'La misma'],
    ['título no derivable conservado', entries.some((e) => e.t === 'Título editorial distinto')],
    ['duplicados colapsados', stats.duplicates === 2],
    ['sección única y de mayor calidad', entries.filter((e) => e.u === 'https://ejemplo.cl/actualidad').length === 1 && seccion?.s === 'news'],
    ['título derivable borrado del slug', stats.titlesDropped === 1],
  ];
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? '✔' : '✖'} ${label}`);
    if (!ok) failed++;
  }
  process.exit(failed ? 1 : 0);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.selfTest) return runSelfTest();
  if (!options.relativeUrls && !options.dropSlugTitles) {
    console.log('Nada que hacer: elegí --relative-urls y/o --drop-slug-titles.');
    printHelp();
    process.exit(2);
  }

  const medios = options.all ? Object.keys(MEDIA) : options.medios;
  if (!medios.length) fail('Indicá --medio <slug> o --all.');

  const results = [];
  for (const medio of medios) {
    if (!MEDIA[medio]) fail(`Medio desconocido: ${medio}`);
    const dir = medioDir(medio);
    if (!existsSync(dir)) continue;
    for (const f of listJsonlFiles(dir)) {
      const file = join(dir, f.name);
      const raw = readFileSync(file, 'utf8').split('\n');
      const parsed = raw.filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
      const origin = originFor(medio, parsed);
      const beforeLines = raw.filter(Boolean).length;
      const { lines, stats } = repairLines(raw, origin, options);
      const changed = lines.length !== beforeLines
        || stats.relativeFixed > 0 || stats.titlesDropped > 0 || stats.duplicates > 0;
      if (changed && options.apply) writeFileAtomic(file, lines.join('\n') + (lines.length ? '\n' : ''));
      results.push({ medio, file: `${medio}/${f.name}`, changed, applied: changed && options.apply, origin, ...stats });
    }
  }

  if (options.json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  const sum = (k) => results.reduce((acc, r) => acc + r[k], 0);
  for (const r of results) {
    if (!r.changed) continue;
    console.log(`${r.applied ? '✔' : '·'} ${r.file}: ${r.relativeFixed} URL(s) relativas, ${r.titlesDropped} título(s) derivables, ${r.duplicates} duplicado(s)${r.relativeUnresolved ? `, ${r.relativeUnresolved} sin resolver` : ''}${r.applied ? '' : ' (dry-run)'}`);
  }
  console.log(`\nTotal: ${sum('relativeFixed')} URL(s) reparadas, ${sum('titlesDropped')} título(s) eliminados, ${sum('duplicates')} duplicado(s) colapsados, ${sum('relativeUnresolved')} sin resolver${options.apply ? '' : ' (dry-run; agregar --apply)'}`);
  if (options.apply) console.log('Regenerar índices: pnpm run sitemaps-index');
}

main();
