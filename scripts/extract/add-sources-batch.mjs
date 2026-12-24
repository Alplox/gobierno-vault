#!/usr/bin/env node
/**
 * add-sources-batch.mjs — crea varias fuentes (`src/content/sources/<id>.md`)
 * en una sola corrida, sin preguntas interactivas.
 *
 * Reutiliza las primitivas de add-source.mjs (metadata desde HTML/r.jina,
 * catálogo de sitemaps, mapeo dominio→medio, ID y frontmatter) para que una
 * lista de URLs descubiertas por `search`/`news-search` no obligue a repetir
 * el flujo interactivo fuente por fuente.
 *
 * Uso:
 *   pnpm run add-sources -- <URL>... [opciones]
 *   pnpm run add-sources -- --from tmp/urls.txt [opciones]
 *
 * Opciones:
 *   --from <archivo>   Lee URLs (una por línea; ignora vacías y comentarios #)
 *   --tipo <tipo>      Tipo de fuente (default: prensa)
 *   --medio <nombre>   Fuerza el medio (default: inferido por dominio/catálogo)
 *   --notas <texto>    Notas para todas las fuentes creadas
 *   --mirror           Fuerza r.jina.ai aunque el HTML directo responda
 *   --catalog-only     No hace fetch: solo usa datos del catálogo de sitemaps
 *   --archive          Genera el snapshot de Wayback ahora. Por defecto se
 *                      difiere: al final imprime `pnpm run archive-new -- --apply`
 *                      (archivar en lote es más rápido y evita rate limit)
 *   --force-save       Con --archive, intenta Save Page Now en X/Instagram/YouTube
 *   --dry-run          Muestra qué haría sin escribir archivos
 *   --json             Salida JSON (resumen legible a stderr)
 *   --limit N          Máximo de URLs procesadas
 *   --delay MS         Pausa entre fetches (default 400)
 *   --help             Esta ayuda
 *
 * Nunca reemplaza una fuente ya registrada: deduplica por URL normalizada y
 * por ID existente; si el mismo título genera otro ID, agrega sufijo -2, -3…
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveOne } from '../archive/archive-sources.mjs';
import {
  buildBlock,
  normalizeUrlForMatch,
  catalogExists,
  lookupCatalogUrl,
  CATALOG_MEDIO_NAMES,
  buildDomainMedioMap,
  fetchText,
  extractHtmlTitle,
  extractHtmlAuthor,
  extractHtmlDate,
  extractJina,
  hostnameOf,
  slugify,
} from './add-source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCES_MD_DIR = join(ROOT, 'src', 'content', 'sources');
const JINA = 'https://r.jina.ai/';

// Medio por plataforma cuando el dominio no está en el catálogo de prensa.
// Son solo defaults: --medio los pisa y validate avisa si la org no existe.
const SOCIAL_HOSTS = {
  'x.com': 'X (Twitter)',
  'twitter.com': 'X (Twitter)',
  'instagram.com': 'Instagram',
  'tiktok.com': 'TikTok',
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'facebook.com': 'Facebook',
  'threads.com': 'Threads',
  'threads.net': 'Threads',
  't.me': 'Telegram',
  'bsky.app': 'Bluesky',
};

function printHelp() {
  console.log(`Uso:
  pnpm run add-sources -- <URL>... [--from archivo] [opciones]

Opciones: --tipo --medio --notas --mirror --catalog-only --archive --force-save
          --dry-run --json --limit N --delay MS --help

Ejemplo:
  pnpm run add-sources -- --from tmp/candidatos.txt --tipo redes --dry-run
  pnpm run add-sources -- --from tmp/candidatos.txt
  pnpm run archive-new -- --apply`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = {
    urls: [],
    from: null,
    tipo: 'prensa',
    medio: null,
    notas: null,
    mirror: false,
    catalogOnly: false,
    archive: false,
    forceSave: false,
    dryRun: false,
    json: false,
    limit: Infinity,
    delay: 400,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--from') options.from = requireValue(argv, ++i, arg);
    else if (arg === '--tipo') options.tipo = requireValue(argv, ++i, arg);
    else if (arg === '--medio') options.medio = requireValue(argv, ++i, arg);
    else if (arg === '--notas') options.notas = requireValue(argv, ++i, arg);
    else if (arg === '--limit') options.limit = positiveInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--delay') options.delay = nonNegativeInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--mirror') options.mirror = true;
    else if (arg === '--catalog-only') options.catalogOnly = true;
    else if (arg === '--archive') options.archive = true;
    else if (arg === '--force-save') options.forceSave = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg.startsWith('--')) fail(`Opción desconocida: ${arg}`);
    else options.urls.push(arg);
  }
  if (options.from) {
    const raw = readFileSync(options.from, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const value = line.trim();
      if (!value || value.startsWith('#')) continue;
      options.urls.push(value);
    }
  }
  return options;
}

function requireValue(argv, index, flag) {
  const value = argv[index];
  if (!value || value.startsWith('--')) fail(`${flag} requiere un valor.`);
  return value;
}

function positiveInt(value, flag) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) fail(`${flag} debe ser un entero positivo.`);
  return n;
}

function nonNegativeInt(value, flag) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) fail(`${flag} debe ser un entero >= 0.`);
  return n;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Estado del vault
// ---------------------------------------------------------------------------
function existingSourceUrls() {
  const urls = new Set();
  if (!existsSync(SOURCES_MD_DIR)) return urls;
  for (const file of readdirSync(SOURCES_MD_DIR).filter((f) => f.endsWith('.md'))) {
    const raw = readFileSync(join(SOURCES_MD_DIR, file), 'utf8');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) continue;
    const url = fm[1].match(/^url:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
    if (url) {
      try { urls.add(normalizeUrlForMatch(url)); } catch { /* url rara */ }
    }
  }
  return urls;
}

function existingFileUrl(id) {
  const path = join(SOURCES_MD_DIR, `${id}.md`);
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, 'utf8');
  return raw.match(/^url:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') ?? '';
}

function socialMedioFor(url, host) {
  for (const [domain, medio] of Object.entries(SOCIAL_HOSTS)) {
    if (host === domain || host.endsWith(`.${domain}`)) return medio;
  }
  if (/^reddit\./.test(host) || host === 'reddit.com') {
    const sub = new URL(url).pathname.match(/^\/r\/([^/]+)/i)?.[1];
    return sub ? `Reddit r/${sub}` : 'Reddit';
  }
  if (/mastodon|mstdn|fosstodon|mas\.to/.test(host)) return `Mastodon (${host})`;
  return null;
}

// ---------------------------------------------------------------------------
// Metadata de una URL (mismo orden que add-source: catálogo → HTML → jina)
// ---------------------------------------------------------------------------
async function metadataFor(url, options, domainMap) {
  const host = hostnameOf(url);
  const catalogHit = catalogExists() ? lookupCatalogUrl(url) : null;
  const issues = [];

  let html = null;
  let jina = null;
  let resolvedUrl = url;
  let directStatus = 0;
  const skipFetch = options.catalogOnly || (catalogHit && catalogHit.entry.s === 'news');

  if (!skipFetch) {
    if (!options.mirror) {
      const res = await fetchText(url);
      directStatus = res.status;
      if (res.ok && /<html[\s>]/i.test(res.text) && extractHtmlTitle(res.text)) html = res.text;
    }
    if (!html) {
      const res = await fetchText(JINA + url);
      if (res.ok && res.text.trim()) {
        jina = res.text;
        const proxied = res.text.match(/URL Source:\s*(\S+)/i);
        if (proxied) resolvedUrl = proxied[1];
      }
    }
  }

  if (directStatus === 404 || directStatus === 410) issues.push(`origen HTTP ${directStatus}`);

  let titulo = html ? extractHtmlTitle(html) : null;
  let autor = html ? extractHtmlAuthor(html) : null;
  let fecha = html ? extractHtmlDate(html) : null;
  if (jina) {
    const j = extractJina(jina);
    titulo = titulo || j.title;
    autor = autor || j.author;
    fecha = fecha || j.date;
  }
  if (catalogHit) {
    titulo = titulo || catalogHit.entry.t || null;
    fecha = fecha || catalogHit.entry.d || null;
  }

  if (/^https?:\/\//i.test(resolvedUrl)) url = resolvedUrl;

  const medio =
    options.medio
    || domainMap[host]
    || (catalogHit ? CATALOG_MEDIO_NAMES[catalogHit.medio] : '')
    || socialMedioFor(url, host)
    || '';

  if (!medio) issues.push('medio no inferido (pasar --medio o registrar la org)');
  if (!titulo) issues.push('sin título');
  if (!fecha) issues.push('sin fecha');

  return { url, host, medio, titulo: titulo ?? '', autor: autor ?? '', fecha: fecha ?? '', issues };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.urls.length) {
    printHelp();
    process.exit(2);
  }

  const domainMap = buildDomainMedioMap();
  const knownUrls = existingSourceUrls();
  const seenInput = new Set();
  const created = [];
  const skipped = [];

  for (const rawUrl of options.urls.slice(0, options.limit === Infinity ? undefined : options.limit)) {
    let url = rawUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    let key;
    try { key = normalizeUrlForMatch(url); } catch { key = url.toLowerCase(); }

    if (seenInput.has(key)) {
      skipped.push({ url, reason: 'duplicada en la entrada' });
      continue;
    }
    seenInput.add(key);

    if (knownUrls.has(key)) {
      skipped.push({ url, reason: 'ya registrada en src/content/sources' });
      continue;
    }

    let meta;
    try {
      meta = await metadataFor(url, options, domainMap);
    } catch (error) {
      skipped.push({ url, reason: `fetch falló: ${error.message}` });
      continue;
    }

    if (meta.issues.some((issue) => /sin título|sin fecha|medio no inferido/.test(issue))) {
      skipped.push({ url, reason: meta.issues.join('; ') });
      continue;
    }

    const baseId = `${slugify(meta.medio) || 'medio'}-${meta.fecha}-${slugify(meta.titulo) || 'noticia'}`;
    let id = baseId;
    for (let n = 2; existingFileUrl(id) !== null; n += 1) {
      const existing = existingFileUrl(id);
      if (existing && normalizeUrlForMatch(existing) === normalizeUrlForMatch(meta.url)) break;
      id = `${baseId}-${n}`;
    }
    if (existingFileUrl(id) !== null && normalizeUrlForMatch(existingFileUrl(id)) === normalizeUrlForMatch(meta.url)) {
      skipped.push({ url, reason: `ya existe como ${id}` });
      continue;
    }

    let respaldo = null;
    if (options.archive) {
      const res = await archiveOne(meta.url, { forceSave: options.forceSave });
      if (res?.error) console.error(`⚠ ${id}: snapshot falló (${res.error}); se crea igual`);
      else respaldo = res;
      await sleep(4000);
    }

    const fields = {
      tipo: options.tipo,
      medio: meta.medio,
      titulo: meta.titulo,
      autor: meta.autor,
      fecha: meta.fecha,
      url: meta.url,
      notas: options.notas,
      respaldos: respaldo ? [{ servicio: respaldo.servicio, url: respaldo.url, ...(respaldo.fecha ? { fecha: respaldo.fecha } : {}), ...(respaldo.snapshot ? { snapshot: respaldo.snapshot } : {}) }] : [],
    };
    const block = buildBlock(id, fields);

    if (!options.dryRun) {
      mkdirSync(SOURCES_MD_DIR, { recursive: true });
      writeFileSync(join(SOURCES_MD_DIR, `${id}.md`), `${block}\n`, 'utf8');
    }
    created.push({ id, wikilink: `[[sources/${id}]]`, ...fields });
    knownUrls.add(normalizeUrlForMatch(meta.url));

    if (options.delay > 0) await sleep(options.delay);
  }

  const archiveCommand = created.length && !options.archive ? 'pnpm run archive-new -- --apply' : null;
  if (options.json) {
    console.log(JSON.stringify({ created, skipped, archiveCommand }, null, 2));
  } else {
    console.log(`\n${options.dryRun ? '(dry-run) ' : ''}${created.length} fuente(s) creada(s), ${skipped.length} omitida(s)`);
    for (const item of created) {
      console.log(`✔ ${item.id}`);
      console.log(`  ${item.wikilink}  ${item.url}`);
    }
    for (const item of skipped) console.log(`– ${item.url}\n  ${item.reason}`);
    if (created.length) console.log(`\nWikilinks:\n${created.map((c) => c.wikilink).join(' ')}`);
    if (archiveCommand) console.log(`\nFalta el respaldo externo (diferido): ${archiveCommand}`);
  }
}

main().catch((error) => {
  console.error(`✖ ${error.message}`);
  process.exit(1);
});
