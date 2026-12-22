#!/usr/bin/env node
/**
 * check-generated.mjs — avisa si el cambio incluye archivos regenerados que
 * suelen chocar entre PRs concurrentes.
 *
 * No bloquea por defecto: los índices se regeneran en main después del merge.
 * `_manifest.json` NO está en la lista: es estado del sync y sí se commitea.
 *
 * Uso:
 *   pnpm run check-generated -- [--base origin/main] [--strict] [--json]
 *
 * --base   referencia contra la que comparar (default: origin/main)
 * --strict sale con código 1 si hay archivos generados (para CI bloqueante)
 * --json   salida JSON
 */

import { spawnSync } from 'node:child_process';

const GENERATED = [
  'EVENTS_INDEX.md',
  'sitemaps/README.md',
  'TAREAS/tareas_sitemap.md',
  'TAREAS/SEGUIMIENTO_INDEX.md',
];

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('Uso: pnpm run check-generated -- [--base origin/main] [--strict] [--json]');
    return;
  }
  const baseIndex = argv.indexOf('--base');
  const base = baseIndex >= 0 ? argv[baseIndex + 1] : 'origin/main';
  const strict = argv.includes('--strict');
  const json = argv.includes('--json');
  if (!base) fail('--base requiere una referencia git.');

  const res = spawnSync('git', ['diff', '--name-only', base], { encoding: 'utf8' });
  if (res.status !== 0) {
    fail(`✖ No se pudo comparar con "${base}": ${(res.stderr || '').trim() || 'referencia inexistente'}\n  git fetch origin ${base.replace(/^origin\//, '')}`);
  }
  const changed = res.stdout.split('\n').map((l) => l.trim().replace(/\\/g, '/')).filter(Boolean);
  const hits = changed.filter((f) => GENERATED.includes(f));

  if (json) {
    console.log(JSON.stringify({ base, generated: hits }, null, 2));
  } else if (hits.length) {
    const msg = `El cambio incluye ${hits.length} archivo(s) generado(s): ${hits.join(', ')}. Se regeneran en main tras el merge; incluirlos causa conflictos entre PRs.`;
    if (process.env.GITHUB_ACTIONS === 'true') console.log(`::warning title=Archivos generados::${msg}`);
    else console.warn(`⚠ ${msg}`);
    console.warn('  Regla: no los commitees en un PR de contenido. Si tu PR ES la regeneración, ignora este aviso.');
  } else {
    console.log(`✔ Sin archivos generados respecto a ${base}`);
  }

  if (hits.length && strict) process.exit(1);
}

main();
