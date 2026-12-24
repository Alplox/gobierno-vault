#!/usr/bin/env node
/**
 * renumber-event.mjs — renombra un evento y actualiza TODAS sus referencias.
 *
 * Para qué: cuando dos ramas eligen el mismo `YYYYMMDD-N`, el PR que llega
 * segundo tiene un conflicto add/add. En vez de resolverlo a mano, este
 * comando mueve el archivo al siguiente ID libre y reescribe:
 *   - `[[events/<id>]]` en cualquier evento,
 *   - valores de `relaciones` (IDs desnudos) en el frontmatter de otros eventos,
 *   - menciones en `TAREAS/` y en `EVENTS_INDEX.md`.
 *
 * Uso:
 *   pnpm run renumber-event -- <idViejo> <idNuevo> [--dry-run] [--json]
 *   pnpm run renumber-event -- --self-test
 *
 * Ejemplo:
 *   pnpm run renumber-event -- 20260921-3 20260922-1
 *
 * Después: `pnpm run generate-index` y `pnpm run validate`.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ID_RE = /^\d{8}-\d{1,3}$/;

function printHelp() {
  console.log('Uso: pnpm run renumber-event -- <idViejo> <idNuevo> [--dry-run] [--json] [--self-test]');
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function walkMd(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkMd(p, out);
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Límites: no matchea 20260921-3 dentro de 20260921-30 ni 120260921-3.
function idRegex(id) {
  return new RegExp(`(?<!\\d)${escapeRegExp(id)}(?!\\d)`, 'g');
}

function findEventFile(root, id) {
  const base = join(root, 'src', 'content', 'events');
  return walkMd(base).find((p) => p.endsWith(`${id}.md`)) ?? null;
}

/**
 * Renumera en `root`. Devuelve { oldFile, newFile, touched, applied }.
 * Con apply:false no escribe ni renombra (dry-run).
 */
export function renumber({ root, oldId, newId, apply = true }) {
  if (!ID_RE.test(oldId) || !ID_RE.test(newId)) throw new Error('IDs inválidos: usar YYYYMMDD-N');
  if (oldId === newId) throw new Error('El ID viejo y el nuevo son iguales.');

  const oldFile = findEventFile(root, oldId);
  if (!oldFile) throw new Error(`No existe ningún evento ${oldId}.md`);
  const targetDir = join(root, 'src', 'content', 'events', newId.slice(0, 4), newId.slice(4, 6));
  const newFile = join(targetDir, `${newId}.md`);
  if (existsSync(newFile)) throw new Error(`Ya existe ${newFile}`);

  const re = idRegex(oldId);
  const targets = [
    ...walkMd(join(root, 'src', 'content', 'events')),
    ...walkMd(join(root, 'TAREAS')),
    ...(existsSync(join(root, 'EVENTS_INDEX.md')) ? [join(root, 'EVENTS_INDEX.md')] : []),
  ];
  const touched = [];
  for (const file of [...new Set(targets)]) {
    const raw = readFileSync(file, 'utf8');
    const hits = [...raw.matchAll(re)].length;
    if (!hits) continue;
    touched.push({ file: file.replace(root, '').replace(/\\/g, '/').replace(/^\//, ''), hits });
    if (apply) writeFileSync(file, raw.replace(re, newId), 'utf8');
  }

  if (apply) {
    mkdirSync(targetDir, { recursive: true });
    renameSync(oldFile, newFile);
  }
  return { oldFile, newFile, touched, applied: apply };
}

function runSelfTest() {
  const root = join(ROOT, 'tmp', 'renumber-test');
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, 'src', 'content', 'events', '2026', '09'), { recursive: true });
  mkdirSync(join(root, 'TAREAS', 'PENDIENTES'), { recursive: true });
  const oldEvent = join(root, 'src', 'content', 'events', '2026', '09', '20260921-3.md');
  const otherEvent = join(root, 'src', 'content', 'events', '2026', '09', '20260921-4.md');
  const tareas = join(root, 'TAREAS', 'PENDIENTES', '2026.md');
  writeFileSync(oldEvent, '---\ntitulo: "x"\nrelaciones:\n  sucesor: 20260921-4\n---\n\nVer [[events/20260921-3]] y 20260921-3.\n', 'utf8');
  writeFileSync(otherEvent, '---\ntitulo: "y"\nrelaciones:\n  predecesor: 20260921-3\n---\n', 'utf8');
  writeFileSync(tareas, '- ⬜ `20260921-3` pendiente\n- ⬜ `20260921-30` NO tocar\n', 'utf8');

  renumber({ root, oldId: '20260921-3', newId: '20260922-1', apply: true });
  const renamed = join(root, 'src', 'content', 'events', '2026', '09', '20260922-1.md');
  const renamedText = existsSync(renamed) ? readFileSync(renamed, 'utf8') : '';
  const otherText = readFileSync(otherEvent, 'utf8');
  const tareasText = readFileSync(tareas, 'utf8');
  const checks = [
    ['archivo movido', existsSync(renamed) && !existsSync(oldEvent)],
    ['wikilink propio actualizado', renamedText.includes('[[events/20260922-1]]')],
    ['relación en otro evento', otherText.includes('predecesor: 20260922-1')],
    ['TAREAS actualizadas', tareasText.includes('`20260922-1`')],
    ['ID con prefijo común intacto', tareasText.includes('`20260921-30`')],
  ];
  rmSync(root, { recursive: true, force: true });
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? '✔' : '✖'} ${label}`);
    if (!ok) failed++;
  }
  process.exit(failed ? 1 : 0);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) return runSelfTest();
  if (argv.includes('--help') || argv.includes('-h')) { printHelp(); process.exit(0); }
  const dryRun = argv.includes('--dry-run');
  const json = argv.includes('--json');
  const ids = argv.filter((a) => !a.startsWith('--'));
  if (ids.length !== 2) { printHelp(); process.exit(2); }

  try {
    const res = renumber({ root: ROOT, oldId: ids[0], newId: ids[1], apply: !dryRun });
    if (json) {
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    console.log(`${res.applied ? '✔' : '(dry-run)'} ${ids[0]} → ${ids[1]}`);
    for (const t of res.touched) console.log(`  ${t.file}: ${t.hits} referencia(s)`);
    if (res.applied) console.log('Siguiente: pnpm run generate-index && pnpm run validate');
  } catch (error) {
    fail(`✖ ${error.message}`, 1);
  }
}

main();
