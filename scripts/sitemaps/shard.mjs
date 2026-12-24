#!/usr/bin/env node
/**
 * shard.mjs — parte los JSONL anuales gigantes en shards mensuales
 * (`sitemaps/websites/<medio>/<AAAA>.jsonl` → `<AAAA-MM>.jsonl`).
 *
 * Por qué: un año de BioBio pesa ~310 MB y el sync lo carga COMPLETO en un Map
 * en cada corrida; además cualquier cambio reescribe el año entero. Con shards
 * mensuales el merge, la memoria y la reescritura se acotan al mes.
 *
 * Uso:
 *   pnpm run sitemaps-shard -- --medio biobiochile --min-mb 50      # dry-run
 *   pnpm run sitemaps-shard -- --medio biobiochile --apply
 *   pnpm run sitemaps-shard -- --all --min-mb 100 --apply
 *   pnpm run sitemaps-shard -- --self-test
 *
 * Flags:
 *   --medio <slug>   Medio a partir (repetible o separado por coma)
 *   --all            Todos los medios de MEDIA
 *   --min-mb N       Solo archivos de al menos N MB (default 50; 0 = todos)
 *   --apply          Escribe los shards y borra el anual. Sin esto es dry-run.
 *   --json           Salida JSON
 *   --self-test      Prueba de ida y vuelta con datos sintéticos en tmp/
 *
 * Garantías: escribe todos los shards en temporales, verifica que la suma de
 * líneas coincide con el anual y solo entonces los renombra y borra el anual.
 * Si algo falla, el anual queda intacto.
 */

import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, renameSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA } from './media.mjs';
import { medioDir } from './paths.mjs';
import { listJsonlFiles, shardedYears } from './jsonl.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function printHelp() {
  console.log(`Uso:
  pnpm run sitemaps-shard -- [--medio <slug>...|--all] [--min-mb N] [--apply] [--json]
  pnpm run sitemaps-shard -- --self-test`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = { medios: [], all: false, minMb: 50, apply: false, json: false, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--medio') {
      const v = argv[++i];
      if (!v) fail('--medio requiere un slug.');
      options.medios.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--all') options.all = true;
    else if (a === '--min-mb') options.minMb = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--apply') options.apply = true;
    else if (a === '--json') options.json = true;
    else if (a === '--self-test') options.selfTest = true;
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
    else fail(`Opción desconocida: ${a}`);
  }
  return options;
}

/**
 * Parte un archivo anual. Devuelve el plan/resultado:
 * { year, months: [{month, lines, bytes}], totalLines, applied }.
 * Con apply=false no escribe nada.
 */
function splitYearFile(file, { apply = false } = {}) {
  const raw = readFileSync(file, 'utf8');
  const lines = raw.split('\n');
  const trailing = lines.at(-1) === '' ? lines.pop() : null;
  const groups = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { throw new Error(`línea JSON inválida en ${file}`); }
    const month = String(e.d ?? '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error(`entrada sin fecha válida (d=${e.d}) en ${file}`);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(line);
  }
  const totalLines = lines.filter((l) => l.trim()).length;
  const months = [...groups.keys()].sort().map((month) => ({
    month,
    lines: groups.get(month).length,
    bytes: Buffer.byteLength(groups.get(month).join('\n') + '\n', 'utf8'),
  }));

  if (!apply) return { file, months, totalLines, applied: false, trailing };

  // 1) temporales: nada se renombra hasta que TODO esté escrito y verificado.
  const temps = [];
  try {
    for (const month of months) {
      const temp = join(dirname(file), `${month.month}.jsonl.tmp-${process.pid}`);
      writeFileSync(temp, groups.get(month.month).join('\n') + '\n', 'utf8');
      temps.push({ temp, final: join(dirname(file), `${month.month}.jsonl`) });
    }
    const written = temps.reduce((acc, t) => acc + readFileSync(t.temp, 'utf8').split('\n').filter(Boolean).length, 0);
    if (written !== totalLines) throw new Error(`verificación falló: ${written} líneas escritas vs ${totalLines} originales`);
    for (const t of temps) {
      if (existsSync(t.final)) throw new Error(`ya existe ${t.final}; abortado sin borrar el anual`);
      renameSync(t.temp, t.final);
    }
    // 2) recién con todos los shards en su lugar se borra el anual.
    rmSync(file, { force: true });
  } catch (error) {
    for (const t of temps) rmSync(t.temp, { force: true });
    throw error;
  }
  return { file, months, totalLines, applied: true, trailing };
}

function runSelfTest() {
  const dir = join(ROOT, 'tmp', 'shard-test');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const file = join(dir, '2026.jsonl');
  const original = [
    { u: 'https://ejemplo.cl/a', d: '2026-01-05', t: 'enero uno', s: 'slug' },
    { u: 'https://ejemplo.cl/b', d: '2026-01-31' },
    { u: 'https://ejemplo.cl/c', d: '2026-02-01', t: 'febrero', s: 'news' },
    { u: 'https://ejemplo.cl/d', d: '2026-02-28' },
    { u: 'https://ejemplo.cl/e', d: '2026-03-01' },
  ].map((e) => JSON.stringify(e)).join('\n') + '\n';
  writeFileSync(file, original, 'utf8');

  const plan = splitYearFile(file, { apply: false });
  const checks = [
    ['plan: 3 meses', plan.months.length === 3],
    ['plan: 5 líneas', plan.totalLines === 5],
    ['plan: no borra', existsSync(file)],
  ];
  const res = splitYearFile(file, { apply: true });
  const files = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort();
  const rebuilt = files.map((f) => readFileSync(join(dir, f), 'utf8')).join('');
  checks.push(
    ['apply: 3 shards', files.length === 3],
    ['apply: anual borrado', !existsSync(file)],
    ['apply: contenido idéntico', rebuilt === original],
    ['apply: applied', res.applied === true],
  );
  rmSync(dir, { recursive: true, force: true });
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

  const medios = options.all ? Object.keys(MEDIA) : options.medios;
  if (!medios.length) { printHelp(); process.exit(2); }

  const results = [];
  for (const medio of medios) {
    if (!MEDIA[medio]) fail(`Medio desconocido: ${medio}`);
    const dir = medioDir(medio);
    if (!existsSync(dir)) continue;
    const sharded = shardedYears(dir);
    for (const f of listJsonlFiles(dir)) {
      if (f.month) continue;
      if (sharded.has(f.year)) {
        console.error(`⚠ ${medio}/${f.name}: ya hay shards de ${f.year}; se omite (no deben coexistir)`);
        continue;
      }
      const sizeMb = statSync(join(dir, f.name)).size / 1024 / 1024;
      if (sizeMb < options.minMb) continue;
      try {
        results.push({ medio, ...splitYearFile(join(dir, f.name), { apply: options.apply }) });
      } catch (error) {
        results.push({ medio, file: join(dir, f.name), error: error.message, applied: false });
      }
    }
  }

  if (options.json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  for (const r of results) {
    const rel = r.file.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '');
    if (r.error) {
      console.error(`✖ ${rel}: ${r.error}`);
      continue;
    }
    const mb = (r.months.reduce((a, m) => a + m.bytes, 0) / 1024 / 1024).toFixed(1);
    console.log(`${r.applied ? '✔' : '·'} ${rel}: ${r.totalLines.toLocaleString('es-ES')} líneas → ${r.months.length} shard(s), ${mb} MB${r.applied ? '' : ' (dry-run)'}`);
    for (const m of r.months) console.log(`    ${m.month}: ${m.lines.toLocaleString('es-ES')} líneas`);
  }
  if (!results.length) console.log('(nada que partir con los filtros dados)');
  if (results.some((r) => r.applied)) {
    console.log('\nRegenerar índices: pnpm run sitemaps-index');
  }
}

main();
