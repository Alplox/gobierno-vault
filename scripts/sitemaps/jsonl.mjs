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
import { readdirSync, readFileSync, existsSync } from 'node:fs';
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
