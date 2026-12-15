#!/usr/bin/env node
/**
 * fetch-social.mjs — cascada de lectura para posts y comentarios de redes
 * sociales, sin cuentas, cookies, tokens ni credenciales.
 *
 * Complementa a last30days-search.mjs (descubrimiento) y a fetch-content.mjs
 * (prensa). Cada plataforma tiene su propia escalera de peldaños; el primero
 * que devuelve contenido válido gana. Un peldaño puede responder 200 con una
 * página de login/bloqueo: el clasificador soft404.mjs y el chequeo local de
 * muro de login rechazan ese falso éxito y sigue el siguiente.
 *
 * Uso:
 *   node scripts/social/fetch-social.mjs -- <URL> [--json] [--verbose]
 *   node scripts/social/fetch-social.mjs -- <URL> --platform reddit
 *   node scripts/social/fetch-social.mjs -- <URL> --comments --limit 20
 *   node scripts/social/fetch-social.mjs -- <URL> --replies
 *   node scripts/social/fetch-social.mjs -- <URL> --method x-fxtwitter
 *
 * Plataformas: x, reddit, instagram, facebook, threads, tiktok, youtube,
 * telegram, bluesky, mastodon (auto-detectadas por la URL).
 *
 * Flags:
 *   --json          Salida JSON con intentos y contenido.
 *   --verbose       Log de cada peldaño a stderr.
 *   --platform X    Fuerza la plataforma (auto por defecto).
 *   --method X      Ejecuta solo el peldaño indicado.
 *   --replies       Incluye respuestas de X cuando FxTwitter las entrega.
 *   --comments      Incluye comentarios en TikTok y YouTube.
 *   --limit N       Máximo de comentarios/respuestas (default: 20).
 *   --min-chars N   Mínimo de caracteres para aceptar contenido (default: 80).
 *   --delay MS      Pausa entre peldaños (default: 250).
 *   --no-wayback    No intenta Wayback como último peldaño.
 *
 * Solo contenido público. No escribe archivos: imprime a stdout.
 */

import { isSoft404 } from '../lib/soft404.mjs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/126.0 Safari/537.36 GobiernoVaultSocial/1.0';

const DEFAULT_MIN_CHARS = 80;
const DEFAULT_LIMIT = 20;
const DEFAULT_DELAY_MS = 250;
const REQUEST_TIMEOUT_MS = 45000;

// Instancias de frontends que cambian de host con frecuencia: se pueden
// reemplazar por entorno sin editar el script cuando una cae.
const NITTER_HOST = (process.env.GV_NITTER_HOST ?? 'https://nitter.cf').replace(/\/$/, '');
const PIPED_API = (process.env.GV_PIPED_API ?? 'https://api.piped.private.coffee').replace(/\/$/, '');

// ═══════════════════════════════════════════════════════════════
// CLI
// ═══════════════════════════════════════════════════════════════

function printHelp() {
  console.log(`Uso:
  node scripts/social/fetch-social.mjs -- <URL> [opciones]

Plataformas auto-detectadas: x, reddit, instagram, facebook, threads, tiktok,
youtube, telegram, bluesky, mastodon.

Opciones:
  --json          Salida JSON (contenido + intentos).
  --verbose       Log de cada peldaño a stderr.
  --platform X    Fuerza plataforma.
  --method X      Solo ese peldaño.
  --replies       Respuestas de X (FxTwitter).
  --comments      Comentarios de TikTok/YouTube.
  --limit N       Máximo de comentarios/respuestas (default ${DEFAULT_LIMIT}).
  --min-chars N   Mínimo para aceptar (default ${DEFAULT_MIN_CHARS}).
  --delay MS      Pausa entre peldaños (default ${DEFAULT_DELAY_MS}).
  --no-wayback    Sin Wayback al final.

Solo contenido público; nunca cookies ni credenciales.
GV_NITTER_HOST y GV_PIPED_API permiten cambiar instancias caídas sin editar el script.`);
}

function fail(message, exitCode = 2) {
  console.error(message);
  process.exit(exitCode);
}

function requireValue(argv, index, flag) {
  const value = argv[index];
  if (!value || value.startsWith('--')) fail(`${flag} requiere un valor.`);
  return value;
}

function parseArgs(argv) {
  const options = {
    url: null,
    json: false,
    verbose: false,
    platform: 'auto',
    method: null,
    replies: false,
    comments: false,
    limit: DEFAULT_LIMIT,
    minChars: DEFAULT_MIN_CHARS,
    delay: DEFAULT_DELAY_MS,
    wayback: true,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    else if (arg === '--json') options.json = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--replies') options.replies = true;
    else if (arg === '--comments') options.comments = true;
    else if (arg === '--no-wayback') options.wayback = false;
    else if (arg === '--platform') options.platform = requireValue(argv, ++i, arg);
    else if (arg === '--method') options.method = requireValue(argv, ++i, arg);
    else if (arg === '--limit') options.limit = positiveInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--min-chars') options.minChars = positiveInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--delay') options.delay = nonNegativeInt(requireValue(argv, ++i, arg), arg);
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg.startsWith('-')) fail(`Opción desconocida: ${arg}`);
    else if (!options.url) options.url = arg;
    else fail(`Argumento extra: ${arg}`);
  }

  if (!options.url) {
    printHelp();
    process.exit(2);
  }
  return options;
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

// ═══════════════════════════════════════════════════════════════
// Utilidades de texto y red
// ═══════════════════════════════════════════════════════════════

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  laquo: '«',
  raquo: '»',
};

function decodeEntities(text) {
  return String(text).replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const hex = code[1] === 'x' || code[1] === 'X';
      const value = parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

function stripHtml(html) {
  const text = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote|h[1-6]|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function htmlToText(html) {
  return stripHtml(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' '),
  );
}

function oneLine(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

function metaContent(html, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const forward = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i');
  const reverse = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
  const match = String(html).match(forward) ?? String(html).match(reverse);
  return match ? decodeEntities(match[1]) : '';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(url, { accept = '*/*', timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const response = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: accept },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  return { status: response.status, ok: response.ok, text, finalUrl: response.url };
}

async function requestJson(url, options) {
  const response = await request(url, options);
  try {
    return { ...response, json: JSON.parse(response.text) };
  } catch {
    return { ...response, json: null };
  }
}

// ═══════════════════════════════════════════════════════════════
// Contrato de resultado
// ═══════════════════════════════════════════════════════════════

function ok(method, content, extra = {}) {
  return { ok: true, method, content: String(content).trim(), ...extra };
}

function failed(method, error) {
  return { ok: false, method, error };
}

// Muros que soft404.mjs no cubre o que aparecen al inicio de la página.
const LOGIN_WALL = [
  /^title:\s*login/i,
  /^title:\s*log in/i,
  /^#\s*log in/i,
  /login\s*[•·]\s*instagram/i,
  /never miss a post from/i,
  /log in or sign up for threads/i,
];

const BLOCK_WALL = [
  /you've been blocked by network security/i,
  /you have been blocked/i,
  /403: forbidden/i,
  /access denied/i,
  /rate limit exceeded/i,
  /too many requests/i,
];

function judge(result, ctx) {
  if (!result?.ok) return { ok: false, reason: result?.error ?? 'sin resultado' };
  const content = String(result.content ?? '').trim();
  const minimum = result.metadata ? 20 : ctx.options.minChars;
  if (content.length < minimum) {
    return { ok: false, reason: `muy corto (${content.length} < ${minimum})` };
  }
  const soft = isSoft404(content, { url: ctx.url });
  if (soft.soft) return { ok: false, reason: `soft-404 (${soft.reason})` };

  const head = content.slice(0, 600);
  if (LOGIN_WALL.some((pattern) => pattern.test(head))) {
    return { ok: false, reason: 'muro de login' };
  }
  if (content.length < 2000 && BLOCK_WALL.some((pattern) => pattern.test(content))) {
    return { ok: false, reason: 'muro de bloqueo' };
  }
  return { ok: true, content };
}

// ═══════════════════════════════════════════════════════════════
// Detección de plataforma, canonicalización e IDs
// ═══════════════════════════════════════════════════════════════

function detectPlatform(url) {
  const host = url.hostname.replace(/^www\./, '');
  if (/(^|\.)(x|twitter)\.com$|(^|\.)t\.co$/.test(host)) return 'x';
  if (/(^|\.)reddit\.com$|(^|\.)redd\.it$/.test(host)) return 'reddit';
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
  if (/(^|\.)facebook\.com$|(^|\.)fb\.watch$/.test(host)) return 'facebook';
  if (/(^|\.)threads\.(com|net)$/.test(host)) return 'threads';
  if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(host)) return 'youtube';
  if (/(^|\.)(t|telegram)\.me$/.test(host)) return 'telegram';
  if (/(^|\.)bsky\.app$/.test(host)) return 'bluesky';
  if (/mastodon|mstdn|fosstodon|mas\.to|social\./.test(host) || /^\/@[^/]+/.test(url.pathname)) return 'mastodon';
  return 'generic';
}

function buildContext(rawUrl, options) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    fail(`URL inválida: ${rawUrl}`);
  }
  if (!/^https?:$/.test(parsed.protocol)) fail('Solo se aceptan URLs http(s).');

  const platform = options.platform === 'auto' ? detectPlatform(parsed) : options.platform;
  const ids = {};
  const path = parsed.pathname;

  if (platform === 'x') {
    ids.tweetId = path.match(/\/status(?:es)?\/(\d+)/)?.[1] ?? null;
    ids.xHandle = path.match(/^\/([^/]+)\/status(?:es)?\//)?.[1] ?? null;
    if (ids.xHandle === 'i' || ids.xHandle === 'web') ids.xHandle = null;
  }
  if (platform === 'reddit') {
    ids.subreddit = path.match(/^\/r\/([^/]+)/)?.[1] ?? null;
    ids.postId = path.match(/\/comments\/([a-z0-9]+)/i)?.[1]
      ?? (parsed.hostname.endsWith('redd.it') ? path.match(/^\/([a-z0-9]+)/i)?.[1] : null)
      ?? null;
  }
  if (platform === 'instagram') {
    const media = path.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/);
    ids.igKind = media?.[1] ?? null;
    ids.igShortcode = media?.[2] ?? null;
    ids.igUser = path.match(/^\/([^/]+)\/?$/)?.[1] ?? null;
  }
  if (platform === 'threads') {
    ids.threadsUser = path.match(/^\/@([^/]+)/)?.[1] ?? null;
    ids.threadsPostId = path.match(/\/post\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
  }
  if (platform === 'tiktok') {
    ids.tiktokVideoId = path.match(/\/video\/(\d+)/)?.[1] ?? null;
  }
  if (platform === 'youtube') {
    ids.videoId = parsed.searchParams.get('v')
      ?? path.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1]
      ?? (parsed.hostname.endsWith('youtu.be') ? path.match(/^\/([\w-]{11})/)?.[1] : null)
      ?? null;
    ids.channelId = path.match(/^\/channel\/(UC[\w-]+)/)?.[1] ?? null;
  }
  if (platform === 'telegram') {
    const m = path.match(/^\/(?:s\/)?([^/]+)(?:\/(\d+))?/);
    ids.telegramChannel = m?.[1] ?? null;
    ids.telegramPostId = m?.[2] ?? null;
  }
  if (platform === 'bluesky') {
    ids.bskyHandle = path.match(/^\/profile\/([^/]+)/)?.[1] ?? null;
    ids.bskyRkey = path.match(/\/post\/([^/]+)/)?.[1] ?? null;
  }
  if (platform === 'mastodon') {
    ids.mastodonHost = parsed.hostname;
    ids.mastodonUser = path.match(/^\/@([^/]+)/)?.[1] ?? null;
    ids.mastodonStatusId = path.match(/^\/@[^/]+\/(\d+)/)?.[1] ?? null;
  }

  const canonical = canonicalUrl(parsed, platform, ids);
  return { url: canonical, originalUrl: rawUrl, platform, ids, options };
}

// redd.it, t.co, fb.watch y los shortlinks de TikTok/YouTube esconden la URL
// real: se expande con un HEAD antes de armar la cascada.
async function expandShortUrl(ctx) {
  const host = new URL(ctx.originalUrl).hostname.replace(/^www\./, '');
  if (!/^(redd\.it|t\.co|fb\.watch|vm\.tiktok\.com|vt\.tiktok\.com|youtu\.be)$/.test(host)) return ctx;
  try {
    const res = await fetch(ctx.originalUrl, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(15000),
    });
    if (res.url && res.url !== ctx.originalUrl) return buildContext(res.url, ctx.options);
  } catch {
    // se mantiene la URL corta
  }
  return ctx;
}

function canonicalUrl(url, platform, ids) {
  const clean = new URL(url.href);
  clean.hash = '';
  for (const key of [...clean.searchParams.keys()]) {
    if (/^(utm_|__cft__|__tn__|s$|t$|share_|fbclid|gclid)/i.test(key)) clean.searchParams.delete(key);
  }

  if (platform === 'x' && ids.tweetId) {
    return `https://x.com/${ids.xHandle ?? 'i'}/status/${ids.tweetId}`;
  }
  if (platform === 'reddit' && ids.postId) {
    return ids.subreddit
      ? `https://www.reddit.com/r/${ids.subreddit}/comments/${ids.postId}/`
      : `https://www.reddit.com/comments/${ids.postId}/`;
  }
  if (platform === 'reddit') return `https://www.reddit.com${clean.pathname}${clean.search}`;
  if (platform === 'instagram' && ids.igShortcode) {
    return `https://www.instagram.com/${ids.igKind ?? 'p'}/${ids.igShortcode}/`;
  }
  if (platform === 'youtube' && ids.videoId) return `https://www.youtube.com/watch?v=${ids.videoId}`;
  if (platform === 'facebook') return clean.href;
  if (platform === 'threads' || platform === 'tiktok' || platform === 'telegram' || platform === 'bluesky' || platform === 'mastodon') {
    clean.search = '';
    return clean.href.replace(/\/$/, '') + (url.pathname.endsWith('/') ? '/' : '');
  }
  return clean.href;
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: X / Twitter
// ═══════════════════════════════════════════════════════════════

function formatXStatus(status) {
  const author = status.author ?? {};
  return [
    `# ${author.name ?? 'X'} (@${author.screen_name ?? '?'})`,
    status.created_at ? `Fecha: ${status.created_at}` : '',
    '',
    status.text ?? status.raw_text ?? '',
    '',
    `Métricas: ${status.likes ?? 0} likes · ${status.replies ?? 0} respuestas · ${status.reposts ?? 0} reposts`,
    status.url ? `URL: ${status.url}` : '',
  ].filter((line) => line !== '').join('\n');
}

async function xFxTwitter(ctx) {
  const method = 'x-fxtwitter';
  if (!ctx.ids.tweetId) return failed(method, 'sin ID de tweet');
  const res = await requestJson(`https://api.fxtwitter.com/2/status/${ctx.ids.tweetId}`, { accept: 'application/json' });
  const status = res.json?.status ?? res.json?.tweet;
  if (!status?.text) return failed(method, `sin texto (HTTP ${res.status})`);

  const lines = [formatXStatus(status)];
  if (ctx.options.replies) {
    try {
      const conv = await requestJson(
        `https://api.fxtwitter.com/2/conversation/${ctx.ids.tweetId}?ranking_mode=likes`,
        { accept: 'application/json' },
      );
      const replies = Array.isArray(conv.json?.replies) ? conv.json.replies : [];
      const formatted = replies.slice(0, ctx.options.limit).map((reply) => {
        const item = reply.status ?? reply;
        const author = item.author?.screen_name ? `@${item.author.screen_name}` : (item.author?.name ?? '?');
        return `- ${author} (${item.likes ?? 0} likes): ${oneLine(item.text ?? '')}`;
      }).filter((line) => !line.endsWith(': '));
      if (formatted.length) lines.push('', `## Respuestas (${formatted.length})`, ...formatted);
    } catch (error) {
      lines.push('', `(No se pudieron recuperar respuestas: ${error.message})`);
    }
  }
  return ok(method, lines.join('\n'));
}

async function xOembed(ctx) {
  const method = 'x-oembed';
  const res = await requestJson(`https://publish.x.com/oembed?url=${encodeURIComponent(ctx.url)}`, { accept: 'application/json' });
  if (!res.json?.html) return failed(method, `sin html (HTTP ${res.status})`);
  return ok(method, [`# ${res.json.author_name ?? 'X'}`, '', stripHtml(res.json.html), '', ctx.url].join('\n'), { metadata: true });
}

async function xHtmlOg(ctx) {
  const method = 'x-html-og';
  const res = await request(ctx.url, { accept: 'text/html' });
  const description = metaContent(res.text, 'og:description') || metaContent(res.text, 'description');
  const title = metaContent(res.text, 'og:title') || 'X';
  if (!description) return failed(method, `sin og:description (HTTP ${res.status})`);
  return ok(method, [`# ${title}`, '', description, '', ctx.url].join('\n'));
}

async function xNitter(ctx) {
  const method = 'x-nitter';
  const { tweetId, xHandle } = ctx.ids;
  if (!tweetId) return failed(method, 'sin ID de tweet');
  const path = xHandle ? `${xHandle}/status/${tweetId}` : `i/status/${tweetId}`;
  const res = await request(`${NITTER_HOST}/${path}`, { accept: 'text/html' });
  const body = res.text.match(/<div class="tweet-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1]
    ?? metaContent(res.text, 'og:description');
  if (!body) return failed(method, `sin contenido (HTTP ${res.status})`);
  const title = decodeEntities(res.text.match(/<title>([^<]+)<\/title>/i)?.[1] ?? 'Nitter');
  return ok(method, [`# ${title}`, '', stripHtml(body), '', ctx.url].join('\n'));
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: Reddit
// ═══════════════════════════════════════════════════════════════

function redditEmbedUrl(ctx) {
  return `https://embed.reddit.com${new URL(ctx.url).pathname}`;
}

function redditEmbedMirror(method, mirror) {
  const rung = async (ctx) => {
    const embed = redditEmbedUrl(ctx);
    const res = await request(`${mirror}/${embed}`, { accept: 'text/markdown,text/plain' });
    if (res.status !== 200) return failed(method, `HTTP ${res.status}`);
    const text = res.text.trim();
    // El frontmatter y la URL de origen también mencionan reddit.com: exigir
    // señales de contenido real (titular enlazado, votos o comentarios).
    if (!/##\s*\[/.test(text) && !/\[upvotes\]/i.test(text) && !/view \d+ comments/i.test(text)) {
      return failed(method, 'sin contenido del post');
    }
    return ok(method, text);
  };
  rung.rungName = method;
  return rung;
}

async function redditOembed(ctx) {
  const method = 'reddit-oembed';
  const res = await requestJson(`https://www.reddit.com/oembed?url=${encodeURIComponent(ctx.url)}`, { accept: 'application/json' });
  if (!res.json?.html) return failed(method, `sin html (HTTP ${res.status})`);
  const firstLine = stripHtml(res.json.html).split('\n').find(Boolean) ?? '';
  return ok(method, [
    `# ${res.json.title ?? firstLine}`,
    `Autor: ${res.json.author_name ?? '?'}`,
    '',
    ctx.url,
  ].join('\n'), { metadata: true });
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: Instagram / Facebook / Threads
// ═══════════════════════════════════════════════════════════════

function readerMirror(method, base) {
  const rung = async (ctx) => {
    const res = await request(`${base}/${ctx.url}`, { accept: 'text/plain,text/markdown' });
    if (res.status !== 200) return failed(method, `HTTP ${res.status}`);
    return ok(method, res.text.trim());
  };
  rung.rungName = method;
  return rung;
}

const instagramMarkdownNew = readerMirror('instagram-markdown-new', 'https://markdown.new');
const instagramJina = readerMirror('instagram-jina', 'https://r.jina.ai');
const instagramDefuddle = readerMirror('instagram-defuddle', 'https://defuddle.md');

const facebookJina = readerMirror('facebook-jina', 'https://r.jina.ai');
const facebookMarkdownNew = readerMirror('facebook-markdown-new', 'https://markdown.new');

async function facebookOembed(ctx) {
  const method = 'facebook-oembed';
  const res = await requestJson(
    `https://graph.facebook.com/v26.0/oembed_post?url=${encodeURIComponent(ctx.url)}`,
    { accept: 'application/json' },
  );
  if (!res.json?.html) return failed(method, `sin html (HTTP ${res.status})`);
  return ok(method, [
    `# Facebook oEmbed`,
    `Proveedor: ${res.json.provider_name ?? 'Facebook'}`,
    `URL: ${ctx.url}`,
    '',
    stripHtml(res.json.html).slice(0, 1200),
  ].join('\n'), { metadata: true });
}

const threadsMarkdownNew = readerMirror('threads-markdown-new', 'https://markdown.new');
const threadsDefuddle = readerMirror('threads-defuddle', 'https://defuddle.md');
const threadsJina = readerMirror('threads-jina', 'https://r.jina.ai');

// ═══════════════════════════════════════════════════════════════
// Peldaños: TikTok
// ═══════════════════════════════════════════════════════════════

async function tiktokTikwm(ctx) {
  const method = 'tiktok-tikwm';
  const res = await requestJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(ctx.url)}`, { accept: 'application/json' });
  const data = res.json?.data;
  if (!data) return failed(method, `sin datos (HTTP ${res.status})`);

  const lines = [
    `# ${data.title || 'TikTok'}`,
    `Autor: @${data.author?.unique_id ?? '?'}`,
    `Métricas: ${data.play_count ?? 0} views · ${data.digg_count ?? 0} likes · ${data.comment_count ?? 0} comentarios · ${data.share_count ?? 0} shares`,
    '',
    `URL: ${ctx.url}`,
  ];

  if (ctx.options.comments) {
    const comments = await requestJson(
      `https://www.tikwm.com/api/comment/list?url=${encodeURIComponent(ctx.url)}&count=${ctx.options.limit}&cursor=0`,
      { accept: 'application/json' },
    );
    const list = comments.json?.data?.comments ?? [];
    if (list.length) {
      lines.push('', `## Comentarios (${list.length})`);
      for (const item of list) {
        lines.push(`- @${item.user?.unique_id ?? '?'} (${item.digg_count ?? 0} likes): ${oneLine(item.text ?? '')}`);
      }
    }
  }
  return ok(method, lines.join('\n'));
}

async function tiktokOembed(ctx) {
  const method = 'tiktok-oembed';
  const res = await requestJson(`https://www.tiktok.com/oembed?url=${encodeURIComponent(ctx.url)}`, { accept: 'application/json' });
  if (!res.json?.title) return failed(method, `sin título (HTTP ${res.status})`);
  return ok(method, [
    `# ${res.json.title}`,
    `Autor: ${res.json.author_name ?? '?'}`,
    `Autor URL: ${res.json.author_url ?? ''}`,
    '',
    ctx.url,
  ].join('\n'), { metadata: true });
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: YouTube
// ═══════════════════════════════════════════════════════════════

async function youtubeOembed(ctx) {
  const method = 'youtube-oembed';
  const res = await requestJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(ctx.url)}&format=json`, { accept: 'application/json' });
  if (!res.json?.title) return failed(method, `sin título (HTTP ${res.status})`);
  return ok(method, [
    `# ${res.json.title}`,
    `Canal: ${res.json.author_name ?? '?'}`,
    '',
    ctx.url,
  ].join('\n'), { metadata: true });
}

async function youtubeHtmlOg(ctx) {
  const method = 'youtube-html-og';
  const res = await request(ctx.url, { accept: 'text/html' });
  const description = metaContent(res.text, 'og:description') || metaContent(res.text, 'description');
  const title = metaContent(res.text, 'og:title');
  if (!description && !title) return failed(method, `sin metadata (HTTP ${res.status})`);
  return ok(method, [`# ${title || 'YouTube'}`, '', description].filter(Boolean).join('\n'));
}

async function youtubeComments(ctx) {
  const method = 'youtube-comments';
  if (!ctx.options.comments) return failed(method, 'requiere --comments');
  const videoId = ctx.ids.videoId;
  if (!videoId) return failed(method, 'sin ID de video');

  const header = await youtubeOembed(ctx);
  let comments = [];
  let source = null;

  try {
    const instances = await requestJson('https://api.invidious.io/instances.json?sort_by=health', { accept: 'application/json' });
    const hosts = Array.isArray(instances.json)
      ? instances.json.filter(([, info]) => info?.type === 'https' && info?.api !== false).map(([host]) => host)
      : [];
    for (const host of hosts.slice(0, 4)) {
      const res = await requestJson(`https://${host}/api/v1/comments/${videoId}?sort_by=top`, { accept: 'application/json' });
      const list = res.json?.comments;
      if (Array.isArray(list) && list.length) {
        comments = list;
        source = `invidious ${host}`;
        break;
      }
    }
  } catch {
    // sigue con Piped
  }

  if (!comments.length) {
    try {
      const res = await requestJson(`${PIPED_API}/comments/${videoId}`, { accept: 'application/json' });
      const list = res.json?.comments;
      if (Array.isArray(list) && list.length) {
        comments = list.map((item) => ({
          author: item.author,
          content: item.commentText,
          likeCount: item.likeCount,
          publishedText: item.commentedTime,
        }));
        source = 'piped api.piped.private.coffee';
      }
    } catch {
      // sin comentarios
    }
  }

  if (!comments.length) return failed(method, 'ninguna instancia devolvió comentarios');

  const lines = [
    header.ok ? header.content : `# YouTube ${videoId}`,
    '',
    `## Comentarios (${Math.min(comments.length, ctx.options.limit)} de ${comments.length}, vía ${source})`,
  ];
  for (const comment of comments.slice(0, ctx.options.limit)) {
    lines.push(`- ${comment.author ?? '?'} (${comment.likeCount ?? 0} likes, ${comment.publishedText ?? ''}): ${oneLine(stripHtml(comment.content ?? ''))}`);
  }
  return ok(method, lines.join('\n'));
}

async function youtubeRss(ctx) {
  const method = 'youtube-rss';
  if (!ctx.ids.channelId) return failed(method, 'solo para URLs /channel/<ID>');
  const res = await request(`https://www.youtube.com/feeds/videos.xml?channel_id=${ctx.ids.channelId}`, { accept: 'application/xml' });
  if (res.status !== 200) return failed(method, `HTTP ${res.status}`);
  const entries = [...res.text.matchAll(/<entry>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<link rel="alternate" href="([^"]+)"/g)]
    .slice(0, ctx.options.limit)
    .map((m) => `- ${decodeEntities(m[1])} — ${m[2]}`);
  if (!entries.length) return failed(method, 'sin entradas');
  return ok(method, [`# YouTube RSS ${ctx.ids.channelId}`, '', ...entries].join('\n'));
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: Telegram
// ═══════════════════════════════════════════════════════════════

async function telegramPost(ctx) {
  const method = 'telegram-post';
  if (!ctx.ids.telegramPostId) return failed(method, 'sin ID de post');
  const res = await request(ctx.url, { accept: 'text/html' });
  const description = metaContent(res.text, 'og:description');
  const title = metaContent(res.text, 'og:title');
  if (!description) return failed(method, `sin og:description (HTTP ${res.status})`);
  return ok(method, [`# ${title || 'Telegram'}`, '', description, '', ctx.url].join('\n'));
}

async function telegramChannel(ctx) {
  const method = 'telegram-channel';
  const channel = ctx.ids.telegramChannel;
  if (!channel) return failed(method, 'sin canal');
  const res = await request(`https://t.me/s/${channel}`, { accept: 'text/html' });
  const messages = [...res.text.matchAll(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter(Boolean);
  if (!messages.length) return failed(method, `sin mensajes (HTTP ${res.status})`);
  return ok(method, [
    `# Telegram @${channel}`,
    '',
    ...messages.slice(-ctx.options.limit).map((message) => `- ${oneLine(message)}`),
  ].join('\n'));
}

async function telegramEmbed(ctx) {
  const method = 'telegram-embed';
  if (!ctx.ids.telegramPostId) return failed(method, 'sin ID de post');
  const res = await request(`${ctx.url}?embed=1`, { accept: 'text/html' });
  const text = htmlToText(res.text);
  if (text.length < 40) return failed(method, `sin texto (HTTP ${res.status})`);
  return ok(method, text);
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: Bluesky
// ═══════════════════════════════════════════════════════════════

async function blueskyThread(ctx) {
  const method = 'bluesky-thread';
  const { bskyHandle, bskyRkey } = ctx.ids;
  if (!bskyHandle || !bskyRkey) return failed(method, 'sin handle o rkey');

  const resolved = await requestJson(
    `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(bskyHandle)}`,
    { accept: 'application/json' },
  );
  const did = resolved.json?.did;
  if (!did) return failed(method, 'no se resolvió el handle');

  const getThread = (uri) => requestJson(
    `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(uri)}&depth=2&parentHeight=0`,
    { accept: 'application/json' },
  );

  let res = await getThread(`at://${did}/app.bsky.feed.post/${bskyRkey}`);
  let post = res.json?.thread?.post;

  // resolveHandle puede devolver un DID distinto al autor real del post
  // (bsky.app es el caso conocido): se busca el rkey en el feed del autor.
  if (!post) {
    const feed = await requestJson(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(bskyHandle)}&limit=50`,
      { accept: 'application/json' },
    );
    const entry = (feed.json?.feed ?? []).find((item) => item.post?.uri?.endsWith(`/${bskyRkey}`));
    if (entry?.post?.uri) {
      res = await getThread(entry.post.uri);
      post = res.json?.thread?.post;
    }
  }
  if (!post) return failed(method, `sin post (HTTP ${res.status})`);

  const lines = [
    `# ${post.author?.displayName ?? post.author?.handle ?? 'Bluesky'} (@${post.author?.handle ?? '?'})`,
    '',
    post.record?.text ?? '',
    '',
    `Métricas: ${post.likeCount ?? 0} likes · ${post.replyCount ?? 0} respuestas · ${post.repostCount ?? 0} reposts`,
    `URL: ${ctx.url}`,
  ];

  const replies = (res.json?.thread?.replies ?? []).slice(0, ctx.options.limit);
  if (replies.length) {
    lines.push('', `## Respuestas (${replies.length})`);
    for (const reply of replies) {
      const item = reply.post;
      if (!item) continue;
      lines.push(`- @${item.author?.handle ?? '?'} (${item.likeCount ?? 0} likes): ${oneLine(item.record?.text ?? '')}`);
    }
  }
  return ok(method, lines.join('\n'));
}

async function blueskyProfile(ctx) {
  const method = 'bluesky-profile';
  const handle = ctx.ids.bskyHandle;
  if (!handle) return failed(method, 'sin handle');
  if (ctx.ids.bskyRkey) return failed(method, 'la URL es un post, no un perfil');
  const res = await requestJson(
    `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(handle)}`,
    { accept: 'application/json' },
  );
  const profile = res.json;
  if (!profile?.handle) return failed(method, `sin perfil (HTTP ${res.status})`);
  return ok(method, [
    `# ${profile.displayName ?? profile.handle} (@${profile.handle})`,
    '',
    profile.description ?? '',
    '',
    `Seguidores: ${profile.followersCount ?? 0} · Sigue a: ${profile.followsCount ?? 0} · Posts: ${profile.postsCount ?? 0}`,
  ].join('\n'));
}

// ═══════════════════════════════════════════════════════════════
// Peldaños: Mastodon
// ═══════════════════════════════════════════════════════════════

async function mastodonApi(ctx) {
  const method = 'mastodon-api';
  const { mastodonHost, mastodonUser, mastodonStatusId } = ctx.ids;
  if (!mastodonHost) return failed(method, 'sin host');

  if (mastodonStatusId) {
    const res = await requestJson(`https://${mastodonHost}/api/v1/statuses/${mastodonStatusId}`, { accept: 'application/json' });
    const status = res.json;
    if (!status?.content) return failed(method, `sin status (HTTP ${res.status})`);
    return ok(method, [
      `# ${status.account?.display_name ?? status.account?.acct ?? 'Mastodon'} (@${status.account?.acct ?? '?'})`,
      `Fecha: ${status.created_at ?? '?'}`,
      '',
      stripHtml(status.content),
      '',
      `Métricas: ${status.favourites_count ?? 0} favoritos · ${status.replies_count ?? 0} respuestas · ${status.reblogs_count ?? 0} boosts`,
    ].join('\n'));
  }

  if (mastodonUser) {
    const res = await requestJson(`https://${mastodonHost}/api/v1/accounts/lookup?acct=${encodeURIComponent(mastodonUser)}`, { accept: 'application/json' });
    const account = res.json;
    if (!account?.username) return failed(method, `sin cuenta (HTTP ${res.status})`);
    return ok(method, [
      `# ${account.display_name ?? account.username} (@${account.acct})`,
      '',
      stripHtml(account.note ?? ''),
      '',
      `Seguidores: ${account.followers_count ?? 0} · Posts: ${account.statuses_count ?? 0}`,
    ].join('\n'));
  }

  return failed(method, 'URL no reconocida');
}

const mastodonMarkdownNew = readerMirror('mastodon-markdown-new', 'https://markdown.new');
const mastodonDefuddle = readerMirror('mastodon-defuddle', 'https://defuddle.md');
const mastodonJina = readerMirror('mastodon-jina', 'https://r.jina.ai');

// ═══════════════════════════════════════════════════════════════
// Peldaños genéricos y Wayback
// ═══════════════════════════════════════════════════════════════

const genericJina = readerMirror('generic-jina', 'https://r.jina.ai');
const genericDefuddle = readerMirror('generic-defuddle', 'https://defuddle.md');
const genericMarkdownNew = readerMirror('generic-markdown-new', 'https://markdown.new');

async function wayback(ctx) {
  const method = 'wayback';
  const available = await requestJson(
    `https://archive.org/wayback/available?url=${encodeURIComponent(ctx.url)}`,
    { accept: 'application/json' },
  );
  const snapshot = available.json?.archived_snapshots?.closest?.url;
  if (!snapshot) return failed(method, `sin snapshot (HTTP ${available.status})`);

  const res = await request(snapshot, { accept: 'text/html' });
  if (!res.ok) return failed(method, `HTTP ${res.status}`);
  const text = htmlToText(res.text);
  if (!text) return failed(method, 'snapshot vacío');
  return ok(method, `${text}\n\nSnapshot: ${snapshot}`);
}

// ═══════════════════════════════════════════════════════════════
// Registro de cascadas
// ═══════════════════════════════════════════════════════════════

const PLATFORM_RUNGS = {
  x: [xFxTwitter, xOembed, xHtmlOg, xNitter],
  reddit: [
    redditEmbedMirror('reddit-embed-defuddle', 'https://defuddle.md'),
    redditEmbedMirror('reddit-embed-markdown-new', 'https://markdown.new'),
    redditOembed,
  ],
  instagram: [instagramMarkdownNew, instagramJina, instagramDefuddle],
  facebook: [facebookJina, facebookMarkdownNew, facebookOembed],
  threads: [threadsMarkdownNew, threadsDefuddle, threadsJina],
  tiktok: [tiktokTikwm, tiktokOembed],
  youtube: [youtubeComments, youtubeOembed, youtubeRss, youtubeHtmlOg],
  telegram: [telegramPost, telegramChannel, telegramEmbed],
  bluesky: [blueskyThread, blueskyProfile],
  mastodon: [mastodonApi, mastodonMarkdownNew, mastodonDefuddle, mastodonJina],
};

const COMMON_RUNGS = [genericJina, genericDefuddle, genericMarkdownNew];

function rungsFor(ctx) {
  const list = [
    ...(PLATFORM_RUNGS[ctx.platform] ?? []),
    ...COMMON_RUNGS,
    ...(ctx.options.wayback ? [wayback] : []),
  ];
  const seen = new Set();
  return list.filter((rung) => {
    const label = rungLabel(rung);
    if (seen.has(label)) return false;
    seen.add(label);
    if (ctx.options.method && label !== ctx.options.method) return false;
    if (label === 'youtube-comments' && !ctx.options.comments) return false;
    return true;
  });
}

// ═══════════════════════════════════════════════════════════════
// Runner
// ═══════════════════════════════════════════════════════════════

function rungLabel(rung) {
  return rung.rungName ?? rung.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

async function runCascade(ctx) {
  const attempts = [];
  const rungs = rungsFor(ctx);
  const log = ctx.options.verbose ? (message) => console.error(`  ${message}`) : () => {};

  for (const rung of rungs) {
    const label = rungLabel(rung);
    if (attempts.length > 0 && ctx.options.delay > 0) await sleep(ctx.options.delay);
    log(`Intentando ${label}...`);
    let result;
    try {
      result = await rung(ctx);
    } catch (error) {
      result = failed(label, error.name === 'TimeoutError' ? 'timeout' : error.message);
    }

    const verdict = judge(result, ctx);
    attempts.push({
      method: label,
      ok: verdict.ok,
      chars: result?.content?.length ?? 0,
      error: verdict.ok ? undefined : (result?.error ?? verdict.reason),
    });
    log(verdict.ok ? `✅ ${label} (${verdict.content.length} chars)` : `❌ ${label}: ${attempts.at(-1).error}`);

    if (verdict.ok) return { ok: true, method: label, content: verdict.content, attempts };
  }
  return { ok: false, attempts };
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

const options = parseArgs(process.argv.slice(2));
let ctx = buildContext(options.url, options);
ctx = await expandShortUrl(ctx);
if (options.verbose) console.error(`Plataforma: ${ctx.platform} · URL canónica: ${ctx.url}`);

const result = await runCascade(ctx);
const capturedAt = new Date().toISOString();

if (options.json) {
  console.log(JSON.stringify({
    url: ctx.url,
    originalUrl: ctx.originalUrl,
    platform: ctx.platform,
    ok: result.ok,
    method: result.method ?? null,
    chars: result.content?.length ?? 0,
    content: result.content ?? null,
    attempts: result.attempts,
    capturedAt,
  }, null, 2));
  if (!result.ok) process.exitCode = 1;
} else if (result.ok) {
  console.log(result.content);
  if (options.verbose) console.error(`\n[método: ${result.method} · ${result.content.length} chars · ${capturedAt}]`);
} else {
  console.error(`No se pudo obtener contenido de ${ctx.url}`);
  for (const attempt of result.attempts) {
    console.error(`  ${attempt.method}: ❌ ${attempt.error}`);
  }
  process.exitCode = 1;
}
