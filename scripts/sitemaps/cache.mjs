#!/usr/bin/env node
/**
 * cache.mjs — Mantenimiento del caché XML de sitemaps (`sitemaps/.cache/`).
 *
 * El caché evita re-descargar XML entre corridas, pero crece sin límite: es la
 * carpeta más pesada del catálogo (varios GB). El JSONL ya contiene lo parseado
 * y el caché no entra al `.gvault`, así que podar lo viejo no pierde evidencia;
 * solo hace que un resync histórico vuelva a descargar esos XML.
 *
 * Uso:
 *   pnpm run sitemaps-cache                                  # estadísticas
 *   pnpm run sitemaps-cache -- --prune --days 30              # dry-run
 *   pnpm run sitemaps-cache -- --prune --days 30 --apply      # borra
 *   pnpm run sitemaps-cache -- --prune --max-mb 500 --apply   # tope total por tamaño
 *
 * Flags:
 *   --prune        Selecciona archivos para borrar (sin esto solo muestra stats)
 *   --days N       Borra el caché con más de N días de antigüedad
 *   --max-mb N     Después de --days, borra los más viejos hasta quedar bajo N MB
 *   --apply        Ejecuta el borrado (sin esto es dry-run)
 *   --json         Salida JSON
 *   --self-test    Prueba la selección con datos sintéticos (sin red ni disco)
 */

import { readdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE_DIR = join(ROOT, 'sitemaps', '.cache');

function printHelp() {
  console.log(`Uso:
  pnpm run sitemaps-cache -- [--prune [--days N] [--max-mb N] [--apply]] [--json] [--self-test]`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = { prune: false, days: 0, maxMb: 0, apply: false, json: false, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--prune') options.prune = true;
    else if (a === '--days') options.days = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--max-mb') options.maxMb = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--apply') options.apply = true;
    else if (a === '--json') options.json = true;
    else if (a === '--self-test') options.selfTest = true;
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
    else fail(`Opción desconocida: ${a}`);
  }
  return options;
}

// Todos los archivos del caché (recursivo: hoy es plano, pero no se asume).
function cacheFiles(dir = CACHE_DIR) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...cacheFiles(p));
    else if (entry.isFile()) {
      const st = statSync(p);
      out.push({ path: p, size: st.size, mtimeMs: st.mtimeMs });
    }
  }
  return out;
}

/**
 * Selecciona qué borrar: por antigüedad y, opcionalmente, por tope de tamaño
 * (los más viejos primero). Puro: no toca el disco, se testea con --self-test.
 */
export function selectForPrune(files, { days = 0, maxMb = 0, now = Date.now() } = {}) {
  const cutoff = days > 0 ? now - days * 86400000 : -Infinity;
  const drop = [];
  const keep = [];
  for (const f of files) (f.mtimeMs < cutoff ? drop : keep).push(f);

  if (maxMb > 0) {
    const cap = maxMb * 1024 * 1024;
    let keptBytes = keep.reduce((acc, f) => acc + f.size, 0);
    if (keptBytes > cap) {
      const byAge = keep.slice().sort((a, b) => a.mtimeMs - b.mtimeMs);
      const dropped = new Set();
      for (const f of byAge) {
        if (keptBytes <= cap) break;
        drop.push(f);
        dropped.add(f);
        keptBytes -= f.size;
      }
      return { drop, keep: keep.filter((f) => !dropped.has(f)) };
    }
  }
  return { drop, keep };
}

function mb(bytes) {
  return (bytes / 1024 / 1024).toFixed(1);
}

function runSelfTest() {
  const now = Date.UTC(2026, 11, 21);
  const day = 86400000;
  const files = [
    { path: 'a.xml', size: 10, mtimeMs: now - 1 * day },
    { path: 'b.xml', size: 20, mtimeMs: now - 10 * day },
    { path: 'c.xml', size: 40, mtimeMs: now - 40 * day },
    { path: 'd.xml', size: 80, mtimeMs: now - 400 * day },
  ];
  const age = selectForPrune(files, { days: 30, now });
  const cap = selectForPrune(files, { maxMb: 0.00005, now }); // ~52 bytes
  const checks = [
    ['días: borra c y d', age.drop.map((f) => f.path).sort().join(',') === 'c.xml,d.xml'],
    ['días: conserva a y b', age.keep.map((f) => f.path).sort().join(',') === 'a.xml,b.xml'],
    ['tope: borra los más viejos primero', cap.drop.some((f) => f.path === 'd.xml')],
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

  const files = cacheFiles();
  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
  const now = Date.now();
  const buckets = { '<7d': [0, 0], '7-30d': [0, 0], '30-90d': [0, 0], '90-365d': [0, 0], '>365d': [0, 0] };
  for (const f of files) {
    const days = (now - f.mtimeMs) / 86400000;
    const key = days < 7 ? '<7d' : days < 30 ? '7-30d' : days < 90 ? '30-90d' : days < 365 ? '90-365d' : '>365d';
    buckets[key][0]++;
    buckets[key][1] += f.size;
  }

  const selection = options.prune ? selectForPrune(files, { days: options.days, maxMb: options.maxMb, now }) : null;
  const freed = selection ? selection.drop.reduce((acc, f) => acc + f.size, 0) : 0;

  if (options.apply && selection) {
    for (const f of selection.drop) rmSync(f.path, { force: true });
  }

  if (options.json) {
    console.log(JSON.stringify({
      totalFiles: files.length,
      totalBytes,
      buckets,
      pruned: selection ? { files: selection.drop.length, bytes: freed, applied: options.apply } : null,
    }, null, 2));
    return;
  }

  console.log(`Caché XML: ${files.length.toLocaleString('es-ES')} archivo(s), ${mb(totalBytes)} MB`);
  for (const [k, [n, bytes]] of Object.entries(buckets)) {
    if (n) console.log(`  ${k.padEnd(8)} ${String(n).padStart(7)} archivo(s)  ${mb(bytes).padStart(9)} MB`);
  }
  if (selection) {
    console.log(`\n${options.apply ? 'Borrados' : 'A borrar'}: ${selection.drop.length} archivo(s), ${mb(freed)} MB` +
      (options.apply ? ` · quedan ${mb(totalBytes - freed)} MB` : ' (dry-run; agregar --apply)'));
  }
}

main();
