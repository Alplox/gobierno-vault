#!/usr/bin/env node
/**
 * search.mjs — búsqueda web general para el vault, sin API key.
 *
 * Backends:
 *   - ddg (default sin GV_SEARXNG_URL): DuckDuckGo HTML.
 *   - searxng (default si GV_SEARXNG_URL está definida): instancia propia o
 *     pública con `format=json` habilitado.
 *   - youtube: `yt-dlp "ytsearchN:<query>"` (descubrimiento nativo de YouTube).
 *
 * Uso:
 *   pnpm run search -- "<query>" [--site dominio]... [--platform reddit,x,tiktok]
 *                     [--engine auto|ddg|searxng|youtube] [--limit N]
 *                     [--pages N] [--json] [--delay MS] [--self-test]
 *
 * `--platform` expande la query con `site:` por plataforma (redes donde no hay
 * backend de descubrimiento propio: Instagram, TikTok, Threads, Facebook,
 * Telegram, Bluesky, Mastodon, X, Reddit, YouTube). Las URLs encontradas se
 * leen después con `pnpm run social-fetch -- <URL>` o `pnpm run fetch-content`.
 *
 * Variables de entorno:
 *   GV_SEARXNG_URL   base de la instancia (ej: https://searxng.midominio.cl)
 *
 * La salida es solo descubrimiento (título, URL, snippet): no escribe fuentes
 * ni eventos. Es el escalón después del catálogo de sitemaps y `news-search`.
 */

import { spawnSync } from 'node:child_process';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/126.0 Safari/537.36 GobiernoVaultSearch/1.0';

const DDG_HTML = 'https://html.duckduckgo.com/html/';
const DEFAULT_DELAY_MS = 1200;
const REQUEST_TIMEOUT_MS = 30000;

// Plataforma → dominios que se buscan con site:. Un solo dominio por
// plataforma por defecto (evita multiplicar queries); --all-sites usa todos.
const PLATFORM_SITES = {
  x: ['x.com', 'twitter.com'],
  reddit: ['reddit.com'],
  youtube: ['youtube.com'],
  instagram: ['instagram.com'],
  tiktok: ['tiktok.com'],
  threads: ['threads.com', 'threads.net'],
  facebook: ['facebook.com'],
  telegram: ['t.me'],
  bluesky: ['bsky.app'],
  mastodon: ['mastodon.social', 'mstdn.social', 'mas.to'],
};

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
function printHelp() {
  console.log(`Uso:
  pnpm run search -- "<query>" [opciones]

Opciones:
  --site <dominio>       Restringe con site: (repetible; una query por dominio)
  --platform <lista>     Expande a site: por plataforma (coma-separada):
                         ${Object.keys(PLATFORM_SITES).join(', ')}
  --all-sites            Con --platform, usa todos los dominios de la plataforma
  --engine <nombre>      auto | ddg | searxng | youtube (default: auto)
  --limit N              Máximo total de resultados (default 20)
  --pages N              Páginas por query en searxng/ddg (default 1)
  --json                 Salida JSON (resumen a stderr)
  --delay MS             Pausa entre queries de red (default ${DEFAULT_DELAY_MS})
  --self-test            Valida los parsers con fixtures, sin red
  --help                 Esta ayuda

Backends:
  ddg      DuckDuckGo HTML (sin key). Puede devolver 403/anomaly por rate limit.
  searxng  GV_SEARXNG_URL con format=json habilitado (meta-buscador libre).
  youtube  yt-dlp "ytsearchN:<query>" (requiere yt-dlp en PATH).

Ejemplos:
  pnpm run search -- "declaración Kast seguridad" --limit 10
  pnpm run search -- "reforma previsional" --site latercera.com --site emol.com
  pnpm run search -- "protesta estudiantes" --platform instagram,tiktok,threads
  pnpm run search -- "incendio Valparaíso" --engine youtube --limit 15`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = {
    query: [],
    sites: [],
    platforms: [],
    allSites: false,
    engine: 'auto',
    limit: 20,
    pages: 1,
    json: false,
    delay: DEFAULT_DELAY_MS,
    selfTest: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--site') options.sites.push(requireValue(argv, ++i, arg));
    else if (arg === '--platform') {
      options.platforms.push(
        ...requireValue(argv, ++i, arg).split(',').map((p) => p.trim().toLowerCase()).filter(Boolean),
      );
    } else if (arg === '--all-sites') options.allSites = true;
    else if (arg === '--engine') options.engine = requireValue(argv, ++i, arg).toLowerCase();
    else if (arg === '--limit') options.limit = positiveInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--pages') options.pages = positiveInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--delay') options.delay = nonNegativeInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--json') options.json = true;
    else if (arg === '--self-test') options.selfTest = true;
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg.startsWith('--')) fail(`Opción desconocida: ${arg}`);
    else options.query.push(arg);
  }
  options.query = options.query.join(' ').trim();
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

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeEntities(text = '') {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘',
    ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', middot: '·',
  };
  return String(text).replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const hex = code[1] === 'x' || code[1] === 'X';
      const value = parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return named[code.toLowerCase()] ?? match;
  });
}

function stripTags(html = '') {
  return decodeEntities(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// Normaliza para deduplicar sin depender de add-source (que abre readline al
// importarse): host sin www, sin hash, sin tracking, sin slash final.
function normalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    u.hostname = u.hostname.replace(/^www\./i, '').toLowerCase();
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|source|mc_|igshid|s$|t$)/i.test(key)) u.searchParams.delete(key);
    }
    return u.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(url).trim().replace(/\/+$/, '').toLowerCase();
  }
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS),
    headers: {
      'User-Agent': options.ua ?? UA,
      Accept: options.accept ?? 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8',
    },
  });
  return { status: response.status, ok: response.ok, url: response.url, text: await response.text() };
}

// ---------------------------------------------------------------------------
// Backend DuckDuckGo HTML
// ---------------------------------------------------------------------------
function parseDdgHtml(html) {
  const results = [];
  const chunks = String(html).split(/class="result\s/).slice(1);
  for (const chunk of chunks) {
    const anchor =
      chunk.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
      ?? chunk.match(/<a[^>]*href="([^"]+)"[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/);
    if (!anchor) continue;
    let url = decodeEntities(anchor[1]);
    try {
      if (url.startsWith('//')) url = `https:${url}`;
      if (/duckduckgo\.com\/l\//.test(url)) {
        const wrapped = new URL(url).searchParams.get('uddg');
        if (wrapped) url = wrapped;
      }
    } catch { /* se conserva la URL cruda */ }
    if (!/^https?:\/\//i.test(url)) continue;
    const snippet = chunk.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
    results.push({
      title: stripTags(anchor[2]),
      url,
      snippet: snippet ? stripTags(snippet[1]) : '',
      engine: 'ddg',
    });
  }
  return results;
}

async function searchDdg(query, options) {
  const found = [];
  for (let page = 0; page < options.pages; page += 1) {
    const url = `${DDG_HTML}?q=${encodeURIComponent(query)}&kl=cl-es${page ? `&s=${page * 30}` : ''}`;
    const res = await request(url);
    if (!res.ok) {
      throw new Error(`DuckDuckGo respondió HTTP ${res.status}${res.status === 403 ? ' (rate limit/anomaly: probar --engine searxng o más tarde)' : ''}`);
    }
    if (/anomaly|challenge-form|result__a/i.test(res.text) === false && /robot/i.test(res.text)) {
      throw new Error('DuckDuckGo pidió verificación anti-bot; usar --engine searxng o esperar.');
    }
    const parsed = parseDdgHtml(res.text);
    if (!parsed.length) break;
    found.push(...parsed);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Backend SearXNG (JSON)
// ---------------------------------------------------------------------------
function parseSearxJson(json) {
  const list = Array.isArray(json?.results) ? json.results : [];
  return list
    .filter((r) => r && typeof r.url === 'string' && /^https?:\/\//i.test(r.url))
    .map((r) => ({
      title: stripTags(r.title ?? ''),
      url: r.url,
      snippet: stripTags(r.content ?? ''),
      engine: r.engine ?? 'searxng',
    }));
}

async function searchSearxng(query, options) {
  const base = (process.env.GV_SEARXNG_URL ?? '').replace(/\/$/, '');
  if (!base) fail('Falta GV_SEARXNG_URL para --engine searxng (ej: https://searxng.midominio.cl).', 1);
  const found = [];
  for (let page = 1; page <= options.pages; page += 1) {
    const url = `${base}/search?q=${encodeURIComponent(query)}&format=json&language=es-CL&safesearch=0&pageno=${page}`;
    const res = await request(url, { accept: 'application/json' });
    if (!res.ok) throw new Error(`SearXNG respondió HTTP ${res.status}`);
    let json;
    try {
      json = JSON.parse(res.text);
    } catch {
      throw new Error('SearXNG no devolvió JSON: la instancia tiene `format=json` deshabilitado (usar otra instancia o --engine ddg).');
    }
    const parsed = parseSearxJson(json);
    if (!parsed.length) break;
    found.push(...parsed);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Backend YouTube (yt-dlp)
// ---------------------------------------------------------------------------
async function searchYoutube(query, options) {
  const result = spawnSync(
    'yt-dlp',
    [
      `ytsearch${options.limit}:${query}`,
      '--flat-playlist',
      '--no-warnings',
      '--print',
      '%(title)s\t%(webpage_url)s\t%(channel)s',
    ],
    {
      encoding: 'utf8',
      timeout: 120000,
      // Mismo motivo que fetch-impersonate en Windows: sin esto, títulos con
      // tildes/ñ salen como caracteres de reemplazo en consolas cp1252.
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    },
  );
  if (result.error) {
    if (result.error.code === 'ENOENT') throw new Error('yt-dlp no está en PATH (instalar: winget install yt-dlp / pip install yt-dlp).');
    throw new Error(`yt-dlp falló: ${result.error.message}`);
  }
  if (result.status !== 0) throw new Error(`yt-dlp salió con ${result.status}: ${(result.stderr || '').trim().split('\n').at(-1)}`);
  return result.stdout
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const [title, url, channel] = line.split('\t');
      return { title: title ?? '', url: url ?? '', snippet: channel ? `Canal: ${channel}` : '', engine: 'youtube' };
    })
    .filter((r) => /^https?:\/\//i.test(r.url));
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
function cleanSite(value) {
  return String(value)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./i, '')
    .toLowerCase();
}

function buildQueries(options) {
  const queries = [];
  const sites = options.sites.map(cleanSite).filter(Boolean);
  for (const platform of options.platforms) {
    const domains = PLATFORM_SITES[platform];
    if (!domains) fail(`Plataforma desconocida: ${platform}. Válidas: ${Object.keys(PLATFORM_SITES).join(', ')}`);
    sites.push(...(options.allSites ? domains : domains.slice(0, 1)));
  }
  if (!sites.length) queries.push({ query: options.query, platform: null, site: null });
  else {
    for (const site of [...new Set(sites)]) {
      queries.push({
        query: `${options.query} site:${site}`,
        platform: options.platforms.find((p) => PLATFORM_SITES[p].includes(site)) ?? null,
        site,
      });
    }
  }
  return queries;
}

function resolveEngine(options) {
  if (options.engine !== 'auto') return options.engine;
  if (process.env.GV_SEARXNG_URL) return 'searxng';
  return 'ddg';
}

async function runQuery(query, options, engine) {
  if (engine === 'youtube') return searchYoutube(query, options);
  if (engine === 'searxng') return searchSearxng(query, options);
  if (engine === 'ddg') return searchDdg(query, options);
  fail(`Engine desconocido: ${engine} (auto|ddg|searxng|youtube).`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.selfTest) {
    const ddg = parseDdgHtml(`
      <div class="result results_links web-result">
        <a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.biobiochile.cl%2Fnota%2F1&amp;rut=x">Nota uno</a>
        <a class="result__snippet" href="#">Bajada &amp; uno</a>
      </div>
      <div class="result results_links web-result">
        <a class="result__a" href="https://www.emol.com/nota/2">Nota dos</a>
        <a class="result__snippet" href="#">Bajada dos</a>
      </div>`);
    const sx = parseSearxJson({ results: [{ title: 'Tres', url: 'https://t13.cl/n/3', content: 'Bajada tres', engine: 'brave' }] });
    const checks = [
      ['ddg: 2 resultados', ddg.length === 2],
      ['ddg: decodifica uddg', ddg[0].url === 'https://www.biobiochile.cl/nota/1'],
      ['ddg: entidades', ddg[0].snippet === 'Bajada & uno'],
      ['searx: 1 resultado', sx.length === 1],
      ['searx: campos', sx[0].title === 'Tres' && sx[0].engine === 'brave'],
      ['normalize: tracking fuera', normalizeUrl('https://WWW.T13.cl/n/3/?utm_source=x#f') === 'https://t13.cl/n/3'],
    ];
    let failed = 0;
    for (const [label, ok] of checks) {
      console.log(`${ok ? '✔' : '✖'} ${label}`);
      if (!ok) failed += 1;
    }
    process.exit(failed ? 1 : 0);
  }

  if (!options.query) {
    printHelp();
    process.exit(2);
  }

  const engine = resolveEngine(options);
  // yt-dlp ya busca dentro de YouTube: los sufijos site: de --platform solo
  // ensucian la query nativa.
  const queries = engine === 'youtube'
    ? [{ query: options.query, platform: 'youtube', site: null }]
    : buildQueries(options);
  const results = [];
  let queryErrors = 0;

  for (let i = 0; i < queries.length; i += 1) {
    const q = queries[i];
    if (i > 0 && options.delay > 0) await sleep(options.delay);
    try {
      const found = await runQuery(q.query, options, engine);
      for (const item of found) results.push({ ...item, platform: q.platform, site: q.site });
    } catch (error) {
      queryErrors += 1;
      console.error(`✖ ${q.query}: ${error.message}`);
    }
  }

  const seen = new Set();
  const deduped = [];
  for (const item of results) {
    const key = normalizeUrl(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
    if (deduped.length >= options.limit) break;
  }

  if (options.json) {
    console.log(JSON.stringify(deduped, null, 2));
  } else if (!deduped.length) {
    console.log('(sin resultados)');
  } else {
    deduped.forEach((item, index) => {
      console.log(`${index + 1}. ${item.title || '(sin título)'}${item.platform ? ` [${item.platform}]` : ''}`);
      console.log(`   ${item.url}`);
      if (item.snippet) console.log(`   ${item.snippet.slice(0, 220)}`);
    });
  }

  const porSitio = {};
  for (const item of deduped) {
    const key = item.site ?? (() => { try { return new URL(item.url).hostname.replace(/^www\./, ''); } catch { return '?'; } })();
    porSitio[key] = (porSitio[key] || 0) + 1;
  }
  const top = Object.entries(porSitio).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => `${k} (${n})`).join(', ');
  console.error(`\n${deduped.length} resultado(s) · motor ${engine} · ${queries.length} query(s)${queryErrors ? ` · ${queryErrors} con error` : ''}`);
  if (top) console.error(`por sitio: ${top}`);
  if (!deduped.length && queryErrors) console.error('Todas las queries fallaron: revisar rate limit/red antes de concluir que no hay cobertura.');
}

main().catch((error) => {
  console.error(`✖ ${error.message}`);
  process.exit(1);
});
