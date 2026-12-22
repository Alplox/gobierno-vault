#!/usr/bin/env node
/**
 * new-event.mjs — crea un evento con el siguiente ID libre del día.
 *
 * Por qué existe: el ID es `YYYYMMDD-N` y dos ramas concurrentes suelen elegir
 * el mismo N (cada una solo ve su working tree). Este script escanea, en orden:
 *   1. `origin/main` (la rama de la que saldrán los PRs),
 *   2. el working tree local,
 *   3. los IDs pre-asignados en `TAREAS/`,
 * y usa el máximo + 1. No elimina la carrera, pero la acota a ramas que arrancan
 * exactamente del mismo estado. Si igual colisiona: `pnpm run renumber-event`.
 *
 * Uso:
 *   pnpm run new-event -- "Título breve del hecho" [opciones]
 *
 * Opciones:
 *   --fecha YYYY-MM-DD   Día del evento (default: hoy en America/Santiago)
 *   --hora HH:MM         Hora del hecho (default: 12:00; usar UTC)
 *   --tipo <tipo>       Tipo del evento (default: accion; ver enum de content.config.ts)
 *   --tema a,b          IDs de src/content/topics/*.md (obligatorio en la práctica)
 *   --dry-run           Muestra ruta y contenido sin escribir
 *   --json              Salida JSON
 *   --help              Esta ayuda
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EVENTS_DIR = join(ROOT, 'src', 'content', 'events');
const TOPICS_DIR = join(ROOT, 'src', 'content', 'topics');
const TAREAS_DIR = join(ROOT, 'TAREAS');
const TIPOS = new Set([
  'declaracion', 'accion', 'anuncio', 'decreto', 'proyecto', 'ley', 'votacion',
  'fallo_judicial', 'entrevista', 'publicacion', 'documento', 'investigacion',
  'reaccion', 'resultado',
]);

function printHelp() {
  console.log(`Uso: pnpm run new-event -- "Título" [--fecha YYYY-MM-DD] [--hora HH:MM]
                              [--tipo accion] [--tema a,b] [--dry-run] [--json]`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = { titulo: [], fecha: null, hora: null, tipo: 'accion', tema: [], dryRun: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--fecha') options.fecha = argv[++i];
    else if (a === '--hora') options.hora = argv[++i];
    else if (a === '--tipo') options.tipo = argv[++i];
    else if (a === '--tema') options.tema.push(...String(argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--dry-run') options.dryRun = true;
    else if (a === '--json') options.json = true;
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
    else if (a.startsWith('--')) fail(`Opción desconocida: ${a}`);
    else options.titulo.push(a);
  }
  options.titulo = options.titulo.join(' ').trim();
  return options;
}

// Fecha de hoy en Chile (no UTC: el vault es chileno y después de las 21:00
// UTC el día siguiente ya sería incorrecto para el parte diario).
function hoySantiago() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}

function idsEnTexto(text, prefijo) {
  const re = new RegExp(`${prefijo}-(\\d{1,3})(?!\\d)`, 'g');
  return [...text.matchAll(re)].map((m) => Number(m[1]));
}

function idsDeOrigin(prefix, year, month) {
  const res = spawnSync(
    'git',
    ['ls-tree', '-r', '--name-only', 'origin/main', '--', `src/content/events/${year}/${month}`],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (res.status !== 0) {
    console.error('⚠ origin/main no disponible: se asigna el ID solo con el working tree y TAREAS (fetch antes si hay ramas concurrentes).');
    return [];
  }
  return res.stdout.split('\n').map((p) => p.match(/(\d{8}-\d{1,3})\.md$/)?.[1]).filter(Boolean)
    .filter((id) => id.startsWith(prefix))
    .map((id) => Number(id.split('-')[1]));
}

function idsDelDisco(prefix, year, month) {
  const dir = join(EVENTS_DIR, year, month);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => f.match(/(\d{8}-\d{1,3})\.md$/)?.[1])
    .filter((id) => id?.startsWith(prefix))
    .map((id) => Number(id.split('-')[1]));
}

function idsDeTareas(prefix) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) out.push(...idsEnTexto(readFileSync(p, 'utf8'), prefix));
    }
  };
  if (existsSync(TAREAS_DIR)) walk(TAREAS_DIR);
  return out;
}

function nextId(date) {
  const prefix = date.replace(/-/g, '');
  const year = date.slice(0, 4);
  const month = date.slice(5, 7);
  const nums = [...idsDeOrigin(prefix, year, month), ...idsDelDisco(prefix, year, month), ...idsDeTareas(prefix)];
  const max = nums.reduce((acc, n) => (Number.isInteger(n) && n > acc ? n : acc), 0);
  return `${prefix}-${max + 1}`;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.titulo) fail('Falta el título del evento.');
  if (!TIPOS.has(options.tipo)) fail(`Tipo inválido: ${options.tipo}. Válidos: ${[...TIPOS].join(', ')}`);

  const date = options.fecha ?? hoySantiago();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--fecha espera YYYY-MM-DD.');
  const hora = /^\d{2}:\d{2}$/.test(options.hora ?? '') ? options.hora : '12:00';
  const fechaIso = `${date}T${hora}:00Z`;

  for (const tema of options.tema) {
    if (!existsSync(join(TOPICS_DIR, `${tema}.md`))) {
      fail(`El tema "${tema}" no existe en src/content/topics/${tema}.md. Créalo o corrige --tema.`);
    }
  }
  if (!options.tema.length) console.error('⚠ Sin --tema: el evento nace sin temas (validate no lo exige, pero es de mala calidad).');

  const id = nextId(date);
  const [year, month] = [date.slice(0, 4), date.slice(5, 7)];
  const dir = join(EVENTS_DIR, year, month);
  const file = join(dir, `${id}.md`);

  const hoy = hoySantiago();
  const temaLine = options.tema.length ? options.tema.join(', ') : '';
  const content = [
    '---',
    `titulo: ${JSON.stringify(options.titulo)}`,
    `fecha: ${fechaIso}`,
    `tipo: ${options.tipo}`,
    `tema: ${temaLine}`,
    `creado: ${hoy}`,
    `actualizado: ${hoy}`,
    '---',
    '',
    '## Qué pasó',
    '',
  ].join('\n');

  if (options.json) {
    console.log(JSON.stringify({ id, file: file.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, ''), content, wrote: !options.dryRun }, null, 2));
  } else {
    console.log(`ID: ${id}`);
    console.log(`Archivo: ${file.replace(ROOT, '').replace(/\\/g, '/').replace(/^\//, '')}`);
    console.log(`Relaciones desde otros eventos: [[events/${id}]]`);
    if (options.dryRun) {
      console.log('\n--- contenido ---\n' + content);
    } else {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, content, 'utf8');
      console.log('✔ creado (completar el body con fuentes inline antes del PR)');
    }
  }
}

main();
