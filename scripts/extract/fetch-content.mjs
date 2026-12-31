#!/usr/bin/env node
/**
 * fetch-content.mjs — Fetch de contenido con cadena de fallbacks para agentes.
 *
 * Intenta múltiples métodos para obtener el contenido legible de una URL:
 *   0. pre-chequeo de origen (404/410 aborta; 403 sigue a mirrors)
 *   1. fetch directo (Node)
 *   2. r.jina.ai (Jina AI reader)
 *   3. defuddle.md (Defuddle reader)
 *   4. markdown.new (Markdown converter)
 *   5. paywallskip.com (Paywall bypass)
 *   6. archive.ph (Web archive)
 *   7. fetch-impersonate (curl_cffi con impersonación TLS)
 *   8. impit (TLS fingerprint Rust, devDependency; fallback koonjs; sin challenge JS)
 *   9. html-raw (HTML crudo + article/JSON-LD)
 *  10. blood-browser (opcional: navegador ligero sin Chromium, sin stealth)
 *  11. browser (Chrome real vía puppeteer-core, sin dependencias nuevas)
 *  12. browser-stealth (nodriver, opcional: pip install --user -r scripts/extract/requirements-browser.txt)
 *  13. add-source (extracción de metadata)
 *
 * Cada resultado pasa por el clasificador soft-404 de scripts/lib/soft404.mjs:
 * un mirror con HTTP 200 puede traer la página de error/bloqueo del sitio.
 *
 * Uso:
 *   node scripts/extract/fetch-content.mjs -- https://sitio.cl/articulo
 *   node scripts/extract/fetch-content.mjs -- https://sitio.cl/articulo --verbose
 *   node scripts/extract/fetch-content.mjs -- https://sitio.cl/articulo --method browser
 *
 * Flags:
 *   --verbose    Muestra detalles de cada intento
 *   --method X   Solo usa el método especificado (r.jina.ai, defuddle.md, markdown.new, paywallskip.com, archive.ph, fetch-impersonate, impit, html-raw, blood-browser, browser, browser-stealth, add-source)
 *   --min-chars N Mínimo de caracteres para considerar exitoso (default: 500)
 *   --headed     Chrome visible en browser/browser-stealth (Cloudflare Turnstile que no pasa en headless)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isSoft404, checkOriginStatus } from '../lib/soft404.mjs';
import { runBloodBrowser } from './blood-browser.mjs';
import { fetchImpersonateImpit } from './fetch-impersonate-impit.mjs';

const args = process.argv.slice(2);
const url = args.find(a => a.startsWith('http'));
const verbose = args.includes('--verbose');
const headed = args.includes('--headed');
const methodOnly = args.find((a, i) => args[i - 1] === '--method');
const minChars = parseInt(args.find((a, i) => args[i - 1] === '--min-chars') || '500');

if (!url) {
  console.error('Uso: node scripts/extract/fetch-content.mjs -- <URL> [--verbose] [--method X] [--min-chars N] [--headed]');
  process.exit(1);
}

const log = verbose ? (msg) => console.error(`  ${msg}`) : () => {};

// Acepta un texto como contenido real: largo mínimo + sin señales de
// soft-404 (scripts/lib/soft404.mjs). Un mirror con HTTP 200 puede traer la
// página de error del sitio en vez del artículo.
function acceptResult(text, method, min = minChars, url = '') {
  if (!(text.length > min)) return { ok: false, chars: text.length };
  const verdict = isSoft404(text, { url });
  if (verdict.soft) return { ok: false, error: `soft-404 (${verdict.reason})`, chars: text.length };
  return { ok: true, content: text, chars: text.length, method };
}

// ═══════════════════════════════════════════════════════════════
// Métodos de obtención
// ═══════════════════════════════════════════════════════════════

async function tryJina(u) {
  log(`Intentando r.jina.ai...`);
  try {
    const r = await fetch(`https://r.jina.ai/${u}`, {
      headers: { 'Accept': 'text/plain' },
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const text = await r.text();
    return acceptResult(text, 'r.jina.ai', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function tryDefuddle(u) {
  log(`Intentando defuddle.md...`);
  try {
    const r = await fetch(`https://defuddle.md/${u}`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const text = await r.text();
    return acceptResult(text, 'defuddle.md', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function tryMarkdownNew(u) {
  log(`Intentando markdown.new...`);
  try {
    const r = await fetch(`https://markdown.new/${u}`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const text = await r.text();
    return acceptResult(text, 'markdown.new', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function tryPaywallskip(u) {
  log(`Intentando paywallskip.com...`);
  try {
    const r = await fetch(`https://www.paywallskip.com/article?url=${encodeURIComponent(u)}`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const text = await r.text();
    return acceptResult(text, 'paywallskip.com', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function tryArchive(u) {
  log(`Intentando archive.ph...`);
  try {
    const r = await fetch(`https://archive.ph/${u}`, {
      signal: AbortSignal.timeout(30000),
      redirect: 'follow',
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const text = await r.text();
    // Archive.ph returns HTML, check for actual content
    if (text.includes('This URL has never been archived')) {
      return { ok: false, error: 'URL nunca archivada' };
    }
    return acceptResult(text, 'archive.ph', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function tryImpersonate(u) {
  log(`Intentando fetch-impersonate (curl_cffi)...`);
  try {
    const output = execFileSync('node', ['scripts/extract/fetch-impersonate.mjs', '--', u], {
      encoding: 'utf-8',
      timeout: 60000,
      maxBuffer: 10 * 1024 * 1024,
    });
    return acceptResult(output, 'fetch-impersonate', minChars, u);
  } catch (e) {
    return { ok: false, error: e.message?.slice(0, 200) };
  }
}

async function tryImpit(u) {
  log(`Intentando impit/koonjs (TLS fingerprint Rust)...`);
  try {
    const r = await fetchImpersonateImpit(u);
    if (!r.ok) return { ok: false, error: `HTTP ${r.status} (${r.engine})` };
    return acceptResult(r.text, `impit(${r.engine})`, minChars, u);
  } catch (e) {
    return { ok: false, error: e.message?.slice(0, 200) };
  }
}

async function tryHtmlRaw(u) {
  log(`Intentando descarga HTML crudo...`);
  try {
    const r = await fetch(u, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(30000),
      redirect: 'follow',
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    const html = await r.text();
    // Try to extract content from common patterns
    // 1. Look for article body in common selectors
    const articleMatch = html.match(/<article[\s\S]*?>([\s\S]*?)<\/article>/i)
      || html.match(/<div[^>]*class="[^"]*(?:article|post|entry|content|body)[^"]*"[\s\S]*?>([\s\S]*?)<\/div>/i);
    if (articleMatch) {
      // Strip HTML tags but keep text
      const text = articleMatch[1]
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length > minChars) {
        return acceptResult(text, 'html-raw', minChars, u);
      }
    }
    // 2. Try to find JSON-LD structured data
    const jsonLdMatch = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
    if (jsonLdMatch) {
      try {
        const data = JSON.parse(jsonLdMatch[1]);
        const text = data.articleBody || data.description || '';
        if (text.length > minChars) {
          return acceptResult(text, 'html-jsonld', minChars, u);
        }
      } catch {}
    }
    // 3. Fallback: strip all tags from full HTML
    const fullText = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    // Check if it's just navigation/layout
    if (fullText.includes('Selecciona tu región') && fullText.length < 5000) {
      return { ok: false, error: 'HTML es solo navigation/layout', chars: fullText.length };
    }
    return acceptResult(fullText, 'html-full', minChars * 2, u);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ═══════════════════════════════════════════════════════════════
// Método opcional: blood-browser (navegador ligero sin Chromium)
// ═══════════════════════════════════════════════════════════════

function acceptBloodResult(res, u) {
  if (!res.ok) return { ok: false, error: res.error };
  if (res.status >= 400) return { ok: false, error: `HTTP ${res.status}` };
  const content = (res.content || '').trim();
  // Algunos sitios (camara.cl) tienen <title> genérico ("Camara Diputados")
  // mientras el H1 del markdown sí trae el titular; isSoft404 necesita el H1
  // para el chequeo de overlap con el slug y de título genérico.
  const h1 = content.match(/^#\s+(.+)$/m)?.[1]
    ?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').trim() || '';
  const title = (h1 || res.title || '').trim();
  const titleLine = title ? `Title: ${title}\n` : '';
  const synthesized = `${titleLine}URL: ${res.url || u}\n\n${content}`;
  const verdict = isSoft404(synthesized, { url: u });
  if (verdict.soft) return { ok: false, error: `soft-404 (${verdict.reason})`, chars: content.length };
  // Misma guarda que acceptBrowserJson: markdown de portada/nav no cuenta como artículo.
  const lines = content.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length >= 60);
  const maxParagraph = lines.reduce((m, s) => Math.max(m, s.length), 0);
  const pSum = lines.reduce((a, s) => a + s.length, 0);
  if (lines.length < 2 || maxParagraph < 250 || pSum < 600) {
    return { ok: false, error: 'sin cuerpo (solo navegación)', chars: content.length };
  }
  if (!(content.length > minChars)) return { ok: false, chars: content.length };
  return {
    ok: true,
    content,
    chars: content.length,
    method: 'blood-browser',
    meta: { title, status: res.status, ms: res.ms, source: res.source },
  };
}

function tryBloodBrowser(u) {
  log('Intentando blood-browser (opcional, sin Chromium)...');
  return acceptBloodResult(runBloodBrowser(u, { timeoutMs: 30000 }), u);
}

// ═══════════════════════════════════════════════════════════════
// Métodos de navegador real (último recurso antes de metadata)
// ═══════════════════════════════════════════════════════════════

const BROWSER_EXTRACT = fileURLToPath(new URL('./browser-extract.mjs', import.meta.url));
const BROWSER_STEALTH = fileURLToPath(new URL('./browser-stealth.py', import.meta.url));

let pythonCache;
function findPython() {
  if (pythonCache !== undefined) return pythonCache;
  for (const cmd of [process.env.PYTHON, 'python3', 'python']) {
    if (!cmd) continue;
    try {
      execFileSync(cmd, ['--version'], { stdio: 'ignore', timeout: 5000, windowsHide: true });
      pythonCache = cmd;
      return cmd;
    } catch {}
  }
  pythonCache = null;
  return null;
}

let stealthCache;
function stealthAvailable() {
  if (stealthCache !== undefined) return stealthCache;
  const python = findPython();
  if (!python) {
    stealthCache = false;
    return false;
  }
  try {
    execFileSync(python, ['-c', 'import nodriver'], { stdio: 'ignore', timeout: 20000, windowsHide: true });
    stealthCache = true;
  } catch {
    stealthCache = false;
  }
  return stealthCache;
}

// El script de navegador devuelve JSON con title/finalUrl/content. Se valida
// con soft404 sintetizando la línea "Title:" (habilita los chequeos de titular
// vs slug y de título genérico que usan los mirrors) y se devuelve el texto
// limpio sin el prefijo.
function acceptBrowserJson(raw, method, u) {
  let meta;
  try {
    meta = JSON.parse(raw);
  } catch {
    return acceptResult(raw, method, minChars, u);
  }
  const content = (meta.content || '').trim();
  const title = (meta.title || '').trim();
  const titleLine = title ? `Title: ${title}\n` : '';
  const synthesized = `${titleLine}URL: ${meta.finalUrl || u}\n\n${content}`;
  const verdict = isSoft404(synthesized, { url: u });
  if (verdict.soft) return { ok: false, error: `soft-404 (${verdict.reason})`, chars: content.length };
  if (meta.rootTag === 'BODY') {
    const pCount = Number(meta.pCount) || 0;
    const maxParagraph = Number(meta.maxParagraph) || 0;
    const pSum = Number(meta.pSum) || 0;
    if (pCount < 2 || maxParagraph < 250 || pSum < 600) {
      return { ok: false, error: 'sin cuerpo (solo navegación)', chars: content.length };
    }
  }
  if (!(content.length > minChars)) return { ok: false, chars: content.length };
  return {
    ok: true,
    content,
    chars: content.length,
    method,
    meta: { title: meta.title, status: meta.status, ms: meta.ms, rootTag: meta.rootTag },
  };
}

function tryBrowser(u) {
  log('Intentando browser (Chrome real vía puppeteer-core)...');
  try {
    const raw = execFileSync(
      process.execPath,
      [BROWSER_EXTRACT, '--url', u, '--json', '--timeout', '30', ...(headed ? ['--headed'] : [])],
      { encoding: 'utf-8', timeout: 90000, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
    );
    return acceptBrowserJson(raw, 'browser', u);
  } catch (e) {
    const stderr = e.stderr ? Buffer.from(e.stderr).toString('utf-8').trim() : '';
    return { ok: false, error: (stderr || e.message || 'error').slice(0, 300) };
  }
}

function tryBrowserStealth(u) {
  log('Intentando browser-stealth (nodriver)...');
  if (!stealthAvailable()) {
    return {
      ok: false,
      error: 'nodriver no instalado (pip install --user -r scripts/extract/requirements-browser.txt)',
    };
  }
  const python = findPython();
  try {
    const raw = execFileSync(
      python,
      [BROWSER_STEALTH, '--url', u, '--json', '--timeout', '40', ...(headed ? ['--headed'] : [])],
      {
        encoding: 'utf-8',
        timeout: 120000,
        maxBuffer: 20 * 1024 * 1024,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      },
    );
    return acceptBrowserJson(raw, 'browser-stealth', u);
  } catch (e) {
    const stderr = e.stderr ? Buffer.from(e.stderr).toString('utf-8').trim() : '';
    return { ok: false, error: (stderr || e.message || 'error').slice(0, 300) };
  }
}

function tryAddSource(u) {
  log(`Intentando add-source (metadata)...`);
  try {
    const output = execFileSync('node', ['scripts/extract/add-source.mjs', '--', u], {
      encoding: 'utf-8',
      timeout: 30000,
    });
    // Extract the generated block
    const match = output.match(/BLOQUE GENERADO[\s\S]*?={3,}\n([\s\S]*?)={3,}/);
    if (match) {
      return { ok: true, content: match[1].trim(), chars: match[1].length, method: 'add-source', metadata: true };
    }
    return { ok: false, error: 'No se pudo extraer bloque YAML' };
  } catch (e) {
    return { ok: false, error: e.message?.slice(0, 200) };
  }
}

// ═══════════════════════════════════════════════════════════════
// Cadena de fallback
// ═══════════════════════════════════════════════════════════════

const FALLBACK_CHAIN = [
  { name: 'r.jina.ai', fn: tryJina },
  { name: 'defuddle.md', fn: tryDefuddle },
  { name: 'markdown.new', fn: tryMarkdownNew },
  { name: 'paywallskip.com', fn: tryPaywallskip },
  { name: 'archive.ph', fn: tryArchive },
  { name: 'fetch-impersonate', fn: tryImpersonate },
  { name: 'impit', fn: tryImpit },
  { name: 'html-raw', fn: tryHtmlRaw },
  { name: 'blood-browser', fn: tryBloodBrowser },
  { name: 'browser', fn: tryBrowser },
  { name: 'browser-stealth', fn: tryBrowserStealth },
  { name: 'add-source', fn: tryAddSource },
];

async function main() {
  console.error(`\n═══ Fetching: ${url} ═══\n`);

  // Pre-chequeo de origen (scripts/lib/soft404.mjs): un 404/410 es decisivo
  // —la URL no existe— y se omite la cadena para evitar falsos éxitos de los
  // mirrors (un 200 del mirror con la página de error del sitio). Un 403 es
  // WAF/bot-block, no veredicto: se sigue con mirrors.
  const origin = await checkOriginStatus(url);
  if (origin.status === 404 || origin.status === 410) {
    console.error(`✖ El origen responde HTTP ${origin.status}: la URL no existe. Cadena omitida.`);
    process.exit(1);
  }
  if (origin.status === 403) log('Origen 403 (WAF/bot-block): se intenta vía mirrors.');
  else if (origin.status) log(`Origen HTTP ${origin.status}.`);
  else log(`Origen sin respuesta directa (${origin.error}): se intenta vía mirrors.`);

  const results = [];

  if (methodOnly) {
    // Single method mode
    const method = FALLBACK_CHAIN.find(m => m.name === methodOnly);
    if (!method) {
      console.error(`Método desconocido: ${methodOnly}. Disponibles: ${FALLBACK_CHAIN.map(m => m.name).join(', ')}`);
      process.exit(1);
    }
    const result = await method.fn(url);
    results.push({ ...result, name: method.name });
    if (result.ok) {
      console.error(`\n✅ Éxito con ${method.name} (${result.chars} caracteres)\n`);
      console.log(result.content);
      return;
    }
  } else {
    // Full chain
    for (const method of FALLBACK_CHAIN) {
      const result = await method.fn(url);
      results.push({ ...result, name: method.name });
      log(`${method.name}: ${result.ok ? `✅ ${result.chars} chars` : `❌ ${result.error}`}`);

      if (result.ok) {
        console.error(`\n✅ Éxito con ${method.name} (${result.chars} caracteres)\n`);
        console.log(result.content);
        return;
      }
    }
  }

  // All methods failed
  console.error('\n═══ TODOS LOS MÉTODOS FALLARON ═══\n');
  console.error('Resumen de intentos:');
  for (const r of results) {
    console.error(`  ${r.name}: ❌ ${r.error || 'contenido insuficiente'}${r.chars ? ` (${r.chars} chars)` : ''}`);
  }
  console.error('\nPosibles causas:');
  console.error('  - Sitio requiere JavaScript pesado (no resuelve ningún mirror)');
  console.error('  - Sitio bloquea por geolocación o rate-limit');
  console.error('  - Paywall requiere suscripción');
  console.error('  - URL es un video/embebido sin contenido textual');
  console.error('\nAcción sugerida: pedir al usuario que copie y pegue el contenido del artículo.');
  process.exit(1);
}

main().catch(e => {
  console.error(`Error inesperado: ${e.message}`);
  process.exit(1);
});
