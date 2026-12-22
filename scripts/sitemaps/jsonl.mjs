/**
 * jsonl.mjs — formato y acceso a los JSONL del catálogo de sitemaps.
 *
 * Una línea por entrada: {"u":"https://…","d":"YYYY-MM-DD","t":"título","s":"news|slug"}
 * (`t`/`s` son opcionales).
 *
 * Archivos por medio:
 *   <AAAA>.jsonl       archivo anual (formato histórico)
 *   <AAAA-MM>.jsonl    shard mensual (medios gigantes, ver sitemaps-shard)
 *
 * Un año puede estar en cualquiera de los dos formatos, nunca en ambos: la
 * migración borra el anual después de verificar los mensuales. Los lectores
 * deben usar siempre estas funciones y nunca hardcodear `${año}.jsonl`.
 */
import { readdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const JSONL_RE = /^(\d{4})(?:-(\d{2}))?\.jsonl$/;

/** Archivos JSONL de un directorio, ordenados por año/mes. */
export function listJsonlFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => {
      const m = name.match(JSONL_RE);
      return m ? { name, year: m[1], month: m[2] ?? null } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.year === b.year
      ? String(a.month ?? '').localeCompare(String(b.month ?? ''))
      : a.year.localeCompare(b.year)));
}

/** Años que ya están partidos en shards mensuales. */
export function shardedYears(dir) {
  return new Set(listJsonlFiles(dir).filter((f) => f.month).map((f) => f.year));
}

/**
 * Clave de archivo donde va una entrada de fecha `date`: el shard mensual si
 * ese año ya está partido, el archivo anual si no.
 */
export function bucketKeyFor(date, sharded) {
  const value = String(date ?? '');
  const year = value.slice(0, 4);
  return sharded.has(year) ? `${year}-${value.slice(5, 7)}` : year;
}

/**
 * Título aproximado desde el último segmento del path. Es la ÚNICA
 * implementación: la usan sync (para decidir si guarda `t`), backup (para no
 * guardarlo dos veces) y los lectores (para reconstruirlo si no está).
 */
export function titleFromSlugPath(lastSegment) {
  const withoutExt = String(lastSegment || '').replace(/\.s?html?$/i, '').replace(/\.\d+$/, '');
  const words = withoutExt
    .split(/[-_]+/)
    .filter((w) => !/^\d{4,}$/.test(w) && !/^\d{1,2}\/\d{1,2}$/.test(w))
    .join(' ');
  if (words.length < 4) return null;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Título derivable del slug de una URL (o null). */
export function deriveSlugTitle(url) {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
    return titleFromSlugPath(last);
  } catch {
    return null;
  }
}

/**
 * Título efectivo de una entrada: el guardado o, para `s:"slug"`, el derivado
 * de la URL. Los JSONL nuevos omiten `t` cuando es derivable (ver
 * `sitemaps-repair`), así que todo consumidor debe usar esto y no `e.t`.
 */
export function entryTitle(e) {
  if (typeof e?.t === 'string' && e.t) return e.t;
  if (e?.s === 'slug') return deriveSlugTitle(e.u) ?? '';
  return '';
}

/** Escritura atómica: un corte a mitad no deja el JSONL truncado. */
export function writeFileAtomic(file, data) {
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, data, 'utf8');
  renameSync(temp, file);
}

/**
 * Lee `sitemaps/INDEX.jsonl` (lo genera sitemaps-index) como Map keyed por la
 * ruta relativa `websites/<medio>/<archivo>.jsonl`. Devuelve null si no existe:
 * los consumidores deben caer al escaneo normal, nunca asumir que está.
 */
export function readCatalogIndex(indexFile) {
  if (!existsSync(indexFile)) return null;
  const map = new Map();
  for (const line of readFileSync(indexFile, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e?.p) map.set(String(e.p).replace(/\\/g, '/'), e);
    } catch { /* línea mala */ }
  }
  return map;
}

/** Itera las entradas de todos los archivos (opcionalmente filtrado por años). */
export function* readJsonlEntries(dir, { years = null } = {}) {
  for (const file of listJsonlFiles(dir)) {
    if (years && !years.has(file.year)) continue;
    for (const line of readFileSync(join(dir, file.name), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        yield JSON.parse(line);
      } catch {
        /* línea corrupta: se omite */
      }
    }
  }
}
