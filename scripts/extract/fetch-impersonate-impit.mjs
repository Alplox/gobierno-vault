#!/usr/bin/env node
/**
 * fetch-impersonate-impit.mjs — Fetch con impersonación TLS vía impit/koon (Rust).
 *
 * Alternativa a fetch-impersonate.mjs (Python+curl_cffi). Usa paquetes Node con
 * core Rust (impit o koonjs) para emular fingerprint TLS/HTTP2/HTTP3 de navegador
 * real. Útil contra WAF/Cloudflare que bloquean por fingerprint (403), pero no
 * contra challenges JS/Turnstile (para eso: browser-stealth --headed).
 *
 * Uso:
 *   node scripts/extract/fetch-impersonate-impit.mjs -- <URL>
 *   node scripts/extract/fetch-impersonate-impit.mjs -- <URL> --json
 *   node scripts/extract/fetch-impersonate-impit.mjs --check
 *
 * Requisito: `impit` ya está en devDependencies; si se prefiere koonjs,
 * instalar con `npm i -D koonjs` (se usa solo si impit no está disponible).
 */

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http'));
const wantJson = args.includes('--json');
const checkOnly = args.includes('--check');
const HEADERS = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'es-CL,es;q=0.9,en;q=0.5',
};

async function loadClient() {
  const errors = [];
  try {
    const m = await import('impit');
    return {
      name: 'impit',
      make: () => new m.Impit({ browser: 'chrome', timeout: 30000 }),
      fetch: async (c, u) => {
        const r = await c.fetch(u, { headers: HEADERS });
        return { status: r.status, ok: r.status >= 200 && r.status < 400, text: await r.text() };
      },
    };
  } catch (e) {
    errors.push(`impit: ${e.message?.slice(0, 120)}`);
  }
  try {
    const m = await import('koonjs');
    return {
      name: 'koonjs',
      make: () => new m.Koon({ browser: 'chrome' }),
      fetch: async (c, u) => {
        const r = await c.get(u, { headers: HEADERS });
        return { status: r.status, ok: r.ok, text: r.text() };
      },
    };
  } catch (e) {
    errors.push(`koonjs: ${e.message?.slice(0, 120)}`);
  }
  const err = new Error('No hay cliente TLS disponible. Instala uno: npm i -D impit (o npm i -D koonjs)');
  err.detail = errors.join(' | ');
  throw err;
}

export async function fetchImpersonateImpit(url) {
  const client = await loadClient();
  const c = client.make();
  const r = await client.fetch(c, url);
  return { ...r, engine: client.name, url };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href;
if (isMain) {
  if (checkOnly) {
    try {
      const c = await loadClient();
      console.log(JSON.stringify({ ok: true, engine: c.name }));
    } catch (e) {
      console.log(JSON.stringify({ ok: false, error: e.message, detail: e.detail }));
      process.exit(1);
    }
    process.exit(0);
  }
  if (!url) {
    console.error('Uso: fetch-impersonate-impit -- <URL> [--json] [--check]');
    process.exit(1);
  }
  try {
    const r = await fetchImpersonateImpit(url);
    if (wantJson) {
      const title = (r.text.match(/<title[^>]*>([^<]{0,200})/i) || [])[1] || '';
      console.log(JSON.stringify({ ok: r.ok, status: r.status, engine: r.engine, len: r.text.length, title: title.trim() }));
    } else {
      console.error(`[fetch-impersonate-impit] ${r.engine} status ${r.status} | ${r.text.length} chars`);
      process.stdout.write(r.text);
    }
  } catch (e) {
    console.error(`[fetch-impersonate-impit] ${e.message}`);
    if (e.detail) console.error(`  detalle: ${e.detail}`);
    process.exit(1);
  }
}
