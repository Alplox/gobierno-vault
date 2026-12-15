#!/usr/bin/env node
/**
 * video-transcript.mjs — Transcripciones de video sin descargar el video completo.
 *
 * Orden de la cascada:
 *   1. Pista de subtítulos/captions de la plataforma (yt-dlp, solo subtítulos).
 *   2. YouTube: Invidious y Piped si yt-dlp falla.
 *   3. Whisper local sobre el audio SOLO si no se pasó --captions-only.
 *
 * Uso:
 *   node scripts/extract/video-transcript.mjs -- <URL>
 *   node scripts/extract/video-transcript.mjs -- <URL> --lang es
 *   node scripts/extract/video-transcript.mjs -- <URL> --captions-only
 *   node scripts/extract/video-transcript.mjs -- <URL> --list
 *   node scripts/extract/video-transcript.mjs -- <URL> --out transcripcion.txt
 *   node scripts/extract/video-transcript.mjs --check
 *
 * Flags:
 *   --lang X          Idioma preferido (default: es; luego es-419 y en)
 *   --auto            Solo auto-subtítulos
 *   --captions-only   Nunca descarga audio ni ejecuta Whisper
 *   --no-whisper      Alias de --captions-only
 *   --list            Lista pistas disponibles sin descargar
 *   --out X           Guarda la transcripción en X
 *   --check           Verifica yt-dlp
 *
 * Plataformas con captions verificadas: YouTube (siempre), Facebook (a veces).
 * X, TikTok, Instagram, Threads, Telegram, Bluesky y Mastodon normalmente no
 * exponen pista de transcripción: sin --captions-only se intenta Whisper local.
 *
 * Requisito: yt-dlp. Whisper es opcional (solo para el fallback local).
 */

import { execFileSync } from 'node:child_process';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TMP_DIR = join(ROOT, 'tmp', 'video-transcript');
const PIPED_API = (process.env.GV_PIPED_API ?? 'https://api.piped.private.coffee').replace(/\/$/, '');
const USER_AGENT = 'Mozilla/5.0 GobiernoVaultVideoTranscript/1.0';
// Prefijo por proceso: dos agentes pueden correr el script a la vez.
const RUN_ID = String(process.pid);
const CAP_PREFIX = `cap_${RUN_ID}_`;
const AUDIO_PREFIX = `audio_${RUN_ID}_`;

// ═══════════════════════════════════════════════════════════════
// Argumentos
// ═══════════════════════════════════════════════════════════════

const args = process.argv.slice(2);
const checkMode = args.includes('--check');
const listMode = args.includes('--list');
const autoOnly = args.includes('--auto');
const captionsOnly = args.includes('--captions-only') || args.includes('--no-whisper');
const langIdx = args.indexOf('--lang');
const lang = langIdx !== -1 ? args[langIdx + 1] : 'es';
const outIdx = args.indexOf('--out');
const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
const url = args.find((arg) => arg.startsWith('http'));

// ═══════════════════════════════════════════════════════════════
// Plataforma y utilidades
// ═══════════════════════════════════════════════════════════════

function detectPlatform(value) {
  if (/youtube\.com|youtu\.be/.test(value)) return 'youtube';
  if (/tiktok\.com/.test(value)) return 'tiktok';
  if (/instagram\.com/.test(value)) return 'instagram';
  if (/twitter\.com|x\.com/.test(value)) return 'x';
  if (/facebook\.com|fb\.watch/.test(value)) return 'facebook';
  if (/threads\.(com|net)/.test(value)) return 'threads';
  if (/t\.me|telegram\.me/.test(value)) return 'telegram';
  if (/bsky\.app/.test(value)) return 'bluesky';
  return 'unknown';
}

function ensureTmp() {
  mkdirSync(TMP_DIR, { recursive: true });
}

function tmpFiles(prefix) {
  if (!existsSync(TMP_DIR)) return [];
  return readdirSync(TMP_DIR).filter((name) => name.startsWith(prefix));
}

function clearTmp(prefix) {
  for (const name of tmpFiles(prefix)) {
    try { unlinkSync(join(TMP_DIR, name)); } catch { /* archivo en uso */ }
  }
}

function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function dedupe(lines) {
  const out = [];
  let last = '';
  for (const line of lines) {
    const clean = line.trim();
    if (clean && clean !== last) {
      out.push(clean);
      last = clean;
    }
  }
  return out;
}

function normalizeCode(code) {
  return String(code ?? '').toLowerCase().replace(/_/g, '-');
}

// ═══════════════════════════════════════════════════════════════
// Parsers de subtítulos
// ═══════════════════════════════════════════════════════════════

function finish(lines) {
  const text = dedupe(lines).join('\n');
  return { ok: text.length > 50, content: text, chars: text.length };
}

function parseVTT(raw) {
  const lines = [];
  for (const line of String(raw).replace(/\r/g, '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'WEBVTT') continue;
    if (/^(Kind|Language|NOTE|STYLE|REGION):/i.test(trimmed)) continue;
    if (/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->/.test(trimmed)) continue;
    if (/^\d+$/.test(trimmed)) continue;
    lines.push(decodeEntities(trimmed.replace(/<[^>]+>/g, '')));
  }
  return finish(lines);
}

function parseSRT(raw) {
  const lines = [];
  for (const line of String(raw).replace(/\r/g, '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->/.test(trimmed)) continue;
    lines.push(decodeEntities(trimmed.replace(/<[^>]+>/g, '')));
  }
  return finish(lines);
}

function parseTTML(raw) {
  const lines = [...String(raw).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => match[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    .flatMap((text) => decodeEntities(text).split('\n'))
    .map((text) => text.replace(/\s+/g, ' ').trim());
  return finish(lines);
}

function parseCaptions(raw, kind) {
  if (kind === 'srt') return parseSRT(raw);
  if (kind === 'ttml') return parseTTML(raw);
  return parseVTT(raw);
}

// ═══════════════════════════════════════════════════════════════
// Peldaño 1: captions de la plataforma vía yt-dlp
// ═══════════════════════════════════════════════════════════════

function captionsFromYtDlp(target, options) {
  ensureTmp();
  clearTmp(CAP_PREFIX);

  // Variantes explícitas: los regex amplios (es.*) también capturan traducciones
  // como es-en y multiplican descargas/429.
  const preferred = [...new Set([
    options.lang,
    options.lang === 'es' ? 'es-419' : null,
    options.lang === 'es' ? 'es-ES' : null,
    'en', 'en-US', 'en-GB', 'en_US', 'en_GB',
  ].filter(Boolean))];
  const ytArgs = [
    '--skip-download',
    ...(options.autoOnly ? ['--write-auto-sub'] : ['--write-sub', '--write-auto-sub']),
    '--sub-langs', preferred.join(','),
    '--sub-format', 'vtt/srt/best',
    '--no-warnings',
    '-o', join(TMP_DIR, `${CAP_PREFIX}%(id)s.%(ext)s`),
    target,
  ];

  try {
    execFileSync('yt-dlp', ytArgs, { encoding: 'utf-8', timeout: 120000, maxBuffer: 20 * 1024 * 1024 });
  } catch {
    // Puede fallar un idioma y haberse escrito otro: se revisan los archivos.
  }

  const files = tmpFiles(CAP_PREFIX);
  if (!files.length) return { ok: false, error: 'yt-dlp no encontró subtítulos' };

  const ranked = files.map((name) => {
    const match = name.match(/\.([a-zA-Z_-]+)\.(vtt|srt)$/);
    const code = normalizeCode(match?.[1]);
    const rank = preferred.findIndex((item) => code === normalizeCode(item) || code.startsWith(`${normalizeCode(item)}-`));
    return { name, rank: rank === -1 ? 99 : rank, size: statSync(join(TMP_DIR, name)).size };
  }).sort((a, b) => a.rank - b.rank || b.size - a.size);

  for (const file of ranked) {
    const raw = readFileSync(join(TMP_DIR, file.name), 'utf-8');
    const parsed = parseCaptions(raw, file.name.endsWith('.srt') ? 'srt' : 'vtt');
    if (parsed.ok) {
      clearTmp(CAP_PREFIX);
      return { ...parsed, method: `yt-dlp captions (${file.name})` };
    }
  }

  clearTmp(CAP_PREFIX);
  return { ok: false, error: 'subtítulos descargados sin texto utilizable' };
}

// ═══════════════════════════════════════════════════════════════
// Peldaño 2 (YouTube): Invidious y Piped
// ═══════════════════════════════════════════════════════════════

function extractYoutubeId(value) {
  const parsed = new URL(value);
  return parsed.searchParams.get('v')
    ?? parsed.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1]
    ?? (parsed.hostname.endsWith('youtu.be') ? parsed.pathname.match(/^\/([\w-]{11})/)?.[1] : null)
    ?? null;
}

async function fetchJson(target) {
  const response = await fetch(target, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json();
}

async function fetchText(target) {
  const response = await fetch(target, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.text();
}

function pickCaption(items, lang, codeKey, labelKey, autoKey) {
  const wanted = normalizeCode(lang);
  const scored = items.map((item) => {
    const code = normalizeCode(item[codeKey]);
    const rank = code === wanted ? 0 : code.startsWith(`${wanted}-`) ? 1 : code.startsWith('en') ? 2 : 3;
    return { item, score: rank * 10 + (item[autoKey] ? 1 : 0) };
  }).sort((a, b) => a.score - b.score);
  return scored[0]?.item ?? null;
}

async function captionsFromInvidious(videoId, lang) {
  try {
    const instances = await fetchJson('https://api.invidious.io/instances.json?sort_by=health');
    const hosts = instances
      .filter(([, info]) => info?.type === 'https' && info?.api !== false)
      .map(([host]) => host);
    for (const host of hosts.slice(0, 4)) {
      const list = await fetchJson(`https://${host}/api/v1/captions/${videoId}`);
      const captions = list?.captions ?? [];
      if (!captions.length) continue;
      const picked = pickCaption(captions, lang, 'languageCode', 'label', 'autoGenerated');
      if (!picked) continue;
      const raw = await fetchText(`https://${host}${picked.url}`);
      const parsed = parseVTT(raw);
      if (parsed.ok) return { ...parsed, method: `invidious captions ${host} (${picked.label})` };
    }
    return { ok: false, error: 'Invidious sin captions utilizables' };
  } catch (error) {
    return { ok: false, error: `Invidious: ${error.message}` };
  }
}

async function captionsFromPiped(videoId, lang) {
  try {
    const streams = await fetchJson(`${PIPED_API}/streams/${videoId}`);
    const subtitles = streams?.subtitles ?? [];
    if (!subtitles.length) return { ok: false, error: 'Piped sin subtítulos' };
    const picked = pickCaption(subtitles, lang, 'code', 'name', 'autoGenerated');
    if (!picked) return { ok: false, error: 'Piped sin idioma preferido' };
    const raw = await fetchText(picked.url);
    const parsed = parseCaptions(raw, String(picked.mimeType).includes('ttml') ? 'ttml' : 'vtt');
    if (parsed.ok) return { ...parsed, method: `piped captions (${picked.name})` };
    return { ok: false, error: 'Piped devolvió subtítulos vacíos' };
  } catch (error) {
    return { ok: false, error: `Piped: ${error.message}` };
  }
}

async function getCaptions(target, platform, options) {
  const fromYtDlp = captionsFromYtDlp(target, options);
  if (fromYtDlp.ok) return fromYtDlp;
  const errors = [fromYtDlp.error];

  if (platform === 'youtube') {
    const videoId = extractYoutubeId(target);
    if (videoId) {
      const invidious = await captionsFromInvidious(videoId, options.lang);
      if (invidious.ok) return invidious;
      errors.push(invidious.error);
      const piped = await captionsFromPiped(videoId, options.lang);
      if (piped.ok) return piped;
      errors.push(piped.error);
    }
  }
  return { ok: false, error: errors.filter(Boolean).join(' · ') };
}

// ═══════════════════════════════════════════════════════════════
// Peldaño 3: audio + Whisper local (opcional)
// ═══════════════════════════════════════════════════════════════

function downloadAudio(target) {
  ensureTmp();
  clearTmp(AUDIO_PREFIX);
  execFileSync('yt-dlp', [
    '-x',
    '--audio-format', 'mp3',
    '--audio-quality', '5',
    '-o', join(TMP_DIR, `${AUDIO_PREFIX}%(id)s.%(ext)s`),
    '--no-warnings',
    target,
  ], { encoding: 'utf-8', timeout: 120000, maxBuffer: 20 * 1024 * 1024 });
  const file = tmpFiles(AUDIO_PREFIX)[0];
  return file ? join(TMP_DIR, file) : null;
}

function transcribeWithWhisper(audio, language) {
  // 1. whisper.cpp
  try {
    console.error('  Intentando whisper.cpp...');
    const base = join(TMP_DIR, `whisper_out_${RUN_ID}`);
    execFileSync('whisper-cli', [
      '-m', 'models/ggml-large-v3.bin',
      '-f', audio,
      '-l', language,
      '-otxt', '-osrt',
      '-of', base,
    ], { encoding: 'utf-8', timeout: 300000 });
    if (existsSync(`${base}.txt`)) {
      console.error('  ✅ whisper.cpp');
      return readFileSync(`${base}.txt`, 'utf-8');
    }
  } catch { /* siguiente backend */ }

  // 2. openai-whisper
  try {
    console.error('  Intentando openai-whisper...');
    execFileSync('whisper', [audio, '--language', language, '--output_format', 'txt', '--output_dir', TMP_DIR], {
      encoding: 'utf-8', timeout: 300000,
    });
    const txt = audio.replace(/\.[^.]+$/, '.txt');
    if (existsSync(txt)) {
      console.error('  ✅ openai-whisper');
      return readFileSync(txt, 'utf-8');
    }
  } catch { /* siguiente backend */ }

  // 3. faster-whisper
  try {
    console.error('  Intentando faster-whisper...');
    const script = join(TMP_DIR, `fw_transcribe_${RUN_ID}.py`);
    writeFileSync(script, `
import sys
from faster_whisper import WhisperModel
model = WhisperModel("large-v3", device="cpu", compute_type="int8")
segments, info = model.transcribe(sys.argv[1], language=sys.argv[2])
for seg in segments:
    print(seg.text)
`);
    const output = execFileSync('python', [script, audio, language], {
      encoding: 'utf-8', timeout: 300000, maxBuffer: 20 * 1024 * 1024,
    });
    console.error('  ✅ faster-whisper');
    return output;
  } catch { /* sin backend */ }

  return null;
}

function localWhisper(target, language) {
  let audio;
  try {
    console.error('Descargando audio...');
    audio = downloadAudio(target);
  } catch (error) {
    return { ok: false, error: `no se pudo descargar audio: ${error.message?.slice(0, 200)}` };
  }
  if (!audio) return { ok: false, error: 'audio no encontrado tras la descarga' };

  console.error('Transcribiendo con Whisper...');
  const content = transcribeWithWhisper(audio, language);
  try { unlinkSync(audio); } catch { /* ya eliminado */ }
  try { unlinkSync(audio.replace(/\.[^.]+$/, '.txt')); } catch { /* no existe */ }
  clearTmp(`whisper_out_${RUN_ID}`);
  clearTmp(`fw_transcribe_${RUN_ID}`);

  if (content && content.trim().length > 50) {
    return { ok: true, content: content.trim(), chars: content.trim().length, method: 'whisper local' };
  }
  return {
    ok: false,
    error: 'ningún backend de Whisper disponible (instalar whisper.cpp, openai-whisper o faster-whisper)',
  };
}

// ═══════════════════════════════════════════════════════════════
// Salida
// ═══════════════════════════════════════════════════════════════

function emit(result) {
  if (outFile) {
    writeFileSync(outFile, result.content);
    console.error(`\n✅ Transcripción guardada en ${outFile} (${result.chars} caracteres, vía ${result.method})\n`);
  } else {
    console.log(result.content);
    console.error(`\n[${result.method} · ${result.chars} caracteres]`);
  }
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

if (checkMode) {
  try {
    const version = execFileSync('yt-dlp', ['--version'], { encoding: 'utf-8', timeout: 5000 });
    console.log(`✅ yt-dlp disponible (v${version.trim()})`);
    console.log('   Captions: OK (no requiere Whisper).');
    process.exit(0);
  } catch {
    console.error('❌ yt-dlp no disponible. Instalar: pip install --user yt-dlp');
    process.exit(1);
  }
}

if (!url) {
  console.error('Uso: node scripts/extract/video-transcript.mjs -- <URL> [--lang es] [--auto] [--captions-only] [--list] [--out archivo.txt]');
  console.error('     node scripts/extract/video-transcript.mjs --check');
  process.exit(1);
}

const platform = detectPlatform(url);
console.error(`\n═══ Transcripción: ${platform} ═══\n`);

if (listMode) {
  console.error('Pistas disponibles:');
  try {
    const output = execFileSync('yt-dlp', ['--list-subs', '--skip-download', '--no-warnings', url], {
      encoding: 'utf-8',
      timeout: 120000,
      maxBuffer: 30 * 1024 * 1024,
    });
    console.log(output);
    process.exit(0);
  } catch (error) {
    console.error(`No se pudieron listar subtítulos: ${error.message?.slice(0, 200)}`);
    process.exit(1);
  }
}

const captions = await getCaptions(url, platform, { lang, autoOnly });
if (captions.ok) {
  emit(captions);
  process.exit(0);
}

if (captionsOnly) {
  console.error(`❌ No hay pista de subtítulos utilizable: ${captions.error}`);
  console.error('No se descargó audio ni se ejecutó Whisper (--captions-only).');
  console.error('Probar --list, otro idioma, o un servicio ASR hospedado con cuenta.');
  process.exit(1);
}

console.error(`Sin captions (${captions.error}); se intenta Whisper local...`);
const whisper = localWhisper(url, lang);
if (whisper.ok) {
  emit(whisper);
  process.exit(0);
}

console.error(`\n❌ No se pudo transcribir: ${whisper.error}`);
console.error('Posibles causas:');
console.error('  - El video no tiene subtítulos ni audio accesible.');
console.error('  - El video es privado o la plataforma bloqueó la descarga.');
console.error('  - No hay backend de Whisper instalado.');
process.exit(1);
