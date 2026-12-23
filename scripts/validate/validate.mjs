import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import YAML from 'yaml';
import { buildPeopleIndex, findReplaceableMentions } from '../lib/proseNames.mjs';
import { getNewSourceIds } from '../lib/newSources.mjs';

const root = join(process.cwd(), 'src');
const dataDir = join(root, 'data');
const eventsDir = join(root, 'content', 'events');

// Lectura de datos del vault. Las colecciones `people`/`organizations`/`cifras`/`sources`/
// `topics` viven en src/content/<coll>/*.md (el monolito src/data/*.yaml se eliminó en
// ago-2026 y ya no existe — NO reintroducirlo). Los únicos YAML reales son
// `colectivos` y `sectores` en src/data/. La API se llama por nombre lógico de colección.
function readCollection(name) {
  // Fuente de verdad: colecciones markdown. `dataDir` solo para la excepción YAML.
  try {
    const map = { sources: 'sources', topics: 'topics' };
    const coll = map[name];
    if (coll) {
      const dir = join(process.cwd(), 'src', 'content', coll);
      const rec = {};
      for (const f of readdirSync(dir).filter(f=>f.endsWith('.md'))) {
        const id = f.replace(/\.md$/, '');
        const raw = readFileSync(join(dir, f), 'utf8');
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (m) rec[id] = YAML.parse(m[1]);
      }
      if (Object.keys(rec).length) return rec;
      throw new Error(`sin entradas en src/content/${coll}/*.md`);
    }
    if (name === 'entities') {
      const rec = { people: {}, organizations: {}, cifras: {} };
      let found = false;
      for (const [dir, key] of [[join(process.cwd(),'src/content/people'),'people'],[join(process.cwd(),'src/content/organizations'),'organizations'],[join(process.cwd(),'src/content/cifras'),'cifras']]) {
        for (const f of readdirSync(dir).filter(f=>f.endsWith('.md'))) {
          const id = f.replace(/\.md$/, '');
          const raw = readFileSync(join(dir, f), 'utf8');
          const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
          if (m) { rec[key][id] = YAML.parse(m[1]); found = true; }
        }
      }
      if (found) return rec;
      throw new Error('sin entradas en src/content/people|organizations|cifras/*.md');
    }
    return YAML.parse(readFileSync(join(dataDir, `${name}.yaml`), 'utf8')) ?? {};
  } catch (e) {
    console.error(`✖ no se pudo cargar la colección "${name}": ${e.message.split('\n')[0]}`);
    console.error(`  Causa típica: caracteres reservados sin citar en frontmatter (ej. "autor: @usuario") o grabado con encoding incorrecto (PowerShell Set-Content/Out-File).`);
    process.exit(1);
  }
}

const sourcesData = readCollection('sources');
const validSourceIds = new Set(Object.keys(sourcesData));

const topicsData = readCollection('topics');
const validTopicIds = new Set(Object.keys(topicsData));

const colectivosData = readCollection('colectivos');
const sectoresData = readCollection('sectores');
const validColectivos = new Set(Array.isArray(colectivosData) ? colectivosData : Object.keys(colectivosData));
const validSectores = new Set(Array.isArray(sectoresData) ? sectoresData : Object.keys(sectoresData));

// Regla AGENTS.md (convención de medios): el campo `medio:` de cada fuente en
// src/content/sources/*.md debe ser EXACTAMENTE el `nombre` (o un `alias`) de una
// org registrada en src/content/organizations/*.md —de cualquier tipo, no solo
// prensa— o estar en la lista blanca de emisores sin ficha (documentos efímeros,
// compilaciones ciudadanas, PDFs filtrados). La ficha org es la fuente de verdad;
// la whitelist solo cubre lo que deliberadamente no tendrá ficha. Esto impide que
// las variantes de nombre (y el mojibake de doble-encoding UTF-8) degraden la convención.
const entitiesData = readCollection('entities');
const orgsData = entitiesData.organizations ?? {};
const peopleData = entitiesData.people ?? {};
const cifrasData = entitiesData.cifras ?? {};
const cifrasAliasMap = new Map();
for (const [canonical, entry] of Object.entries(cifrasData)) {
  for (const alias of entry.aliases ?? []) {
    if (!cifrasAliasMap.has(alias)) cifrasAliasMap.set(alias, canonical);
  }
}
// Índice de personas para la regla de wikilinks en prosa (AGENTS.md n.º 8).
// Misma lógica que scripts/fix-prose-wikilinks.mjs (backlog).
const peopleProseIndex = buildPeopleIndex(peopleData);
// Nombres autorizados como `medio:`: `nombre` + `aliases[]` de TODAS las orgs
// registradas (cualquier `tipo`: prensa, ministerio, universidad, empresa,
// encuestadora…). Crear la ficha org es el único camino para un emisor estable.
const orgMedioNames = new Set();
for (const o of Object.values(orgsData)) {
  if (!o || typeof o.nombre !== 'string') continue;
  orgMedioNames.add(o.nombre);
  for (const a of Array.isArray(o.aliases) ? o.aliases : []) {
    if (typeof a === 'string' && a) orgMedioNames.add(a);
  }
}

// Lista blanca residual: emisores que aparecen como `medio:` de una fuente pero
// deliberadamente NO tienen ficha org (documentos efímeros, compilaciones
// ciudadanas, PDFs filtrados, plataformas puntuales). Todo emisor estable debe
// tener su ficha en src/content/organizations/*.md y NO estar aquí (validate
// avisa con ⚠ si una entrada ya coincide con una org). Los medios de prensa
// nuevos deben registrarse con tipo medio_comunicacion (o red_social, etc.).
const WHITELIST_MEDIOS_LIST = [
  'Gobierno de Argentina',
  'Gobierno de Reino Unido',
  'Gobierno de Hungría',
  'Puig Abogados',
  'FinCEN (Departamento del Tesoro de EE.UU.)',
  'Departamento de Estado de EE.UU.',
  'CompaniesMarketCap',
  'National Security Archive',
  'United States Holocaust Memorial Museum',
  'Electronic Frontier Foundation (EFF)',
  'IRS (Servicio de Impuestos Internos de EE.UU.)',
  'Unidad de Información Financiera de Italia (UIF - Banca d Italia)',
  'PNUD Chile',
  'Red de Integridad y Estado Abierto',
  'ChileAtiende',
  'Observatorio Social (MDS)',
  'Portal de Datos Abiertos del Estado (datos.gob.cl)',
  'DocDigital (doc.digital.gob.cl)',
  'Portal de Transparencia',
  'Centro de Extensión e Investigación Luis Emilio Recabarren',
  'La Vía Campesina',
  'Chile Mejor Sin TLC',
  'Universidad del Desarrollo (Ingeniería)',
  'Cuadernos del Centro de Estudios de Diseño y Comunicación (Universidad de Palermo)',
  'Tramas y Redes (CLACSO)',
  'OCMAL (Observatorio de Conflictos Mineros de América Latina)',
  'Museo Universitario Arte Contemporáneo (MUAC-UNAM)',
  'Andes Pediátrica (SciELO)',
  'Museo de la Solidaridad Salvador Allende',
  'Equipo Nizkor',
  'Archivo Andrés Aylwin',
  'Programa de gobierno Kast 2025',
  'CentroCompetencia (PDF programa Kast 2022-2026)',
  'PiensaChile (PDF del documento filtrado)',
  'RobotLabot (LaBot)',
  'Contapapaya (asesoría contable)',
  'Empresas Logros (blog)',
  'DecideChile (Unholster)',
  'Chile es Tuyo (Sernatur)',
  'Licitaciones de Chile',
  'SUSESO (Superintendencia de Seguridad Social)',
  'XTB Chile',
  'Alerta Prevencion (AGRICET)',
  'Scribd',
  'Scribd (documento filtrado)',
  'Telegram',
  'Google Drive (compilación ciudadana)',
  'Dropbox (compilación ciudadana)',
  'Imgur',
  // Espejo de posts de X: conserva el texto de posts eliminados cuando el original ya no existe
  'Collector (espejo de posts de X)',
  // Subreddits sin ficha propia: `reddit` es la plataforma y cada subreddit
  // documentado tiene su org (reddit_chile, reddit_republicadechile…); el resto
  // queda como emisor complementario en la lista blanca.
  'Reddit (r/DataHoarder)',
  'Reddit r/iamatotalpieceofshit',
  'Towards Data Science (Medium)',
  'OECO (Observatorio Ecuatoriano de Crimen Organizado)',
  'OGMDH-Chile (Observatorio de Gobernanza Migratoria y Derechos Humanos)',
  'Banco Mundial',
  // Historia económica: archivo documental y revista académica que publican fuentes primarias
  'Biblioteca Digital de la Dirección de Presupuestos',
  'Cuadernos de Historia (SciELO)',
  'Revista Santiago',
  'Perfiles Económicos',
  // Fuente primaria institucional (programas y listas de expositores de foros regionales)
  'CAF (Banco de Desarrollo de América Latina y el Caribe)',
  // Medio regional sin ficha propia; citado solo en el evento 20261029-12
  'RedHoy',
  // Sitio personal de análisis ciudadano; el autor es anónimo y no tiene ficha.
  'Mapocho Verde (análisis ciudadano)',
];
const WHITELIST_MEDIOS = new Set(WHITELIST_MEDIOS_LIST);

let errors = 0;

function findDuplicates(list) {
  const seen = new Set();
  const dupes = new Set();
  for (const item of list) {
    if (seen.has(item)) dupes.add(item);
    seen.add(item);
  }
  return [...dupes];
}

function walkMd(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walkMd(full));
    } else if (entry.endsWith('.md')) {
      files.push(full);
    }
  }
  return files;
}

function eventIdFromPath(filePath) {
  const rel = relative(eventsDir, filePath);
  return rel.replace(/\.md$/, '').replace(/\\/g, '/');
}

const allFiles = walkMd(eventsDir);
const allEventIds = new Set(allFiles.map(eventIdFromPath));
// Also index by basename (e.g. "20250822-1") since relations use that format
const allEventBasenames = new Set(allFiles.map((f) => eventIdFromPath(f).split('/').pop()));

const referencedSources = new Set();
for (const file of allFiles) {
  const content = readFileSync(file, 'utf8');
  for (const match of content.matchAll(/\[\[(?:source|sources)\/([A-Za-z0-9_.-]+)(?:\|[^\]]*)?\]\]/g)) {
    referencedSources.add(match[1]);
  }
}
// Fuentes referenciadas desde src/data/sueldos.yaml (página /sueldos): cuentan
// como citadas. Estructura: orden_refs[] + fuentes de sección + vigencias[].fuente.
const pushRef = (id) => { if (id) referencedSources.add(id); };
try {
  const sueldos = YAML.parse(readFileSync(join(process.cwd(), 'src', 'data', 'sueldos.yaml'), 'utf8'));
  for (const id of sueldos.orden_refs ?? []) pushRef(id);
  pushRef(sueldos.segundo_piso?.fuente);
  pushRef(sueldos.topes_dipres?.fuente);
  pushRef(sueldos.ipc?.registro_presidente_julio_2026?.fuente);
  for (const p of sueldos.presidentes ?? []) {
    for (const v of p.vigencias ?? []) pushRef(v.fuente);
  }
} catch {
  // sueldos.yaml ausente o ilegible: no aporta referencias (los errores propios
  // de esa página se detectan en el build de Astro).
}
// Fuentes referenciadas desde src/data/presupuesto/*.yaml (página /presupuesto):
// cuentan como citadas. Estructura: orden_refs[] + ley.fuente + hitos[].fuente +
// variaciones[].fuente + movimientos[].fuente + fuentes_secundarias[] de cada uno.
try {
  const dirPresupuesto = join(process.cwd(), 'src', 'data', 'presupuesto');
  for (const f of readdirSync(dirPresupuesto).filter((x) => x.endsWith('.yaml'))) {
    const ej = YAML.parse(readFileSync(join(dirPresupuesto, f), 'utf8'));
    for (const id of ej.orden_refs ?? []) pushRef(id);
    pushRef(ej.ley?.fuente);
    for (const h of ej.hitos ?? []) { pushRef(h.fuente); for (const id of h.fuentes_secundarias ?? []) pushRef(id); }
    for (const v of ej.variaciones ?? []) { pushRef(v.fuente); for (const id of v.fuentes_secundarias ?? []) pushRef(id); }
    for (const m of ej.movimientos ?? []) { pushRef(m.fuente); for (const id of m.fuentes_secundarias ?? []) pushRef(id); }
  }
} catch {
  // sin ejercicios o ilegibles: no aportan referencias (los errores propios
  // de esa página se detectan en el build de Astro).
}
for (const id of validSourceIds) {
  if (!referencedSources.has(id)) {
    console.error(`✖ fuente huerfana en src/content/sources/*.md: "${id}" (no citada en ningun evento)`);
    errors++;
  }
}
for (const id of referencedSources) {
  if (!validSourceIds.has(id)) {
    console.error(`✖ fuente citada sin registrar en src/content/sources/*.md: "[[sources/${id}]]"`);
    errors++;
  }
}

// Respaldo externo de fuentes nuevas (AGENTS.md regla 7). Aviso, no error: el
// servicio puede fallar y la fuente se crea igual; lo importante es que el hueco
// no pase desapercibido. `archive-new` calcula "nueva" con el mismo criterio git.
const sinRespaldoNuevas = [...getNewSourceIds(0)].filter((id) => {
  const fm = sourcesData[id];
  if (!fm) return false;
  const respaldos = Array.isArray(fm.respaldos) ? fm.respaldos : [];
  return !respaldos.some((r) => r?.servicio === 'wayback') && !/Respaldo Wayback:/.test(String(fm.notas ?? ''));
});
if (sinRespaldoNuevas.length) {
  const lista = sinRespaldoNuevas.slice(0, 8).join(', ');
  console.warn(`⚠ ${sinRespaldoNuevas.length} fuente(s) nueva(s) sin respaldo externo: ${lista}${sinRespaldoNuevas.length > 8 ? '…' : ''}`);
  console.warn('  Ejecuta: pnpm run archive-new -- --apply  (o pnpm run archive-sources -- --apply --id <id>)');
}

// Convención de medios: `medio:` debe ser `nombre`/`alias` de una org registrada
// o pertenecer a la lista blanca residual de emisores sin ficha.
// Guardarraíles anti-stale: la whitelist no puede tener duplicados (error) ni
// entradas que ya coincidan con una org (aviso: borrar de la lista).
for (const d of findDuplicates(WHITELIST_MEDIOS_LIST)) {
  console.error(`✖ medio duplicado en WHITELIST_MEDIOS_LIST: "${d}"`);
  errors++;
}
for (const w of WHITELIST_MEDIOS) {
  if (orgMedioNames.has(w)) console.warn(`⚠ "${w}" en WHITELIST_MEDIOS ya tiene ficha org → borrar de la lista`);
}
// Distancia de edición para sugerir el nombre canónico ante un typo (solo se
// usa en la ruta de error, poco frecuente).
function levMedio(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = [];
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}
const medioCands = [...orgMedioNames, ...WHITELIST_MEDIOS];
function hintMedio(medio) {
  const low = medio.toLowerCase();
  const caseHit = medioCands.find((c) => c.toLowerCase() === low);
  if (caseHit) return ` ¿quisiste decir "${caseHit}"? (difiere solo en mayúsculas/espacios)`;
  const scored = medioCands
    .map((c) => [c, levMedio(medio, c)])
    .sort((x, y) => x[1] - y[1])
    .slice(0, 3)
    .filter(([, d]) => d <= Math.max(2, Math.floor(medio.length / 4)));
  return scored.length ? ` ¿quisiste decir ${scored.map(([c]) => `"${c}"`).join(' / ')}?` : '';
}
for (const [id, src] of Object.entries(sourcesData)) {
  if (!src || typeof src.medio !== 'string' || src.medio.trim() === '') {
    console.error(`✖ fuente sin campo medio: "${id}"`);
    errors++;
    continue;
  }
  if (orgMedioNames.has(src.medio)) continue;
  if (WHITELIST_MEDIOS.has(src.medio)) continue;
  console.error(
    `✖ medio "${src.medio}" no es nombre/alias de ninguna org en src/content/organizations/*.md ni esta en la lista blanca → fuente "${id}".${hintMedio(src.medio)} Registrar la org (cualquier tipo) o agregar a WHITELIST_MEDIOS_LIST solo si es un emisor efímero sin ficha.`
  );
  errors++;
}

// Regla AGENTS.md (bitácora TAREAS): todo ID de evento marcado como ✅ hecho en
// la bitácora (patrón `✅ \`20260807-12\``, repartida en TAREAS/PENDIENTES/*.md +
// TAREAS/SEGUIMIENTO/*.md y TAREAS/SEGUIMIENTO_INDEX.md) debe referenciar un archivo de evento EXISTENTE. Esto evita la colisión recurrente
// de IDs pre-asignados: entradas que apuntaban a `20260807-11/-12/-13` antes de que
// esos IDs fueran ocupados por otros eventos, dejando la fuente registrada sin evento
// real (fuentes huérfanas).
function readTareasMarkdown() {
  const chunks = [];
  const root = process.cwd();
  const scan = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) scan(p);
      else if (e.isFile() && e.name.endsWith('.md')) chunks.push(readFileSync(p, 'utf8'));
    }
  };
  const dir = join(root, 'TAREAS');
  if (existsSync(dir)) scan(dir);
  return chunks.join('\n');
}
try {
  const tareasContent = readTareasMarkdown();
  for (const match of tareasContent.matchAll(/✅\s*`(\d{8}-\d{1,3})`/g)) {
    const id = match[1];
    if (!allEventBasenames.has(id)) {
      console.error(`✖ TAREAS/ marca como hecho el evento "${id}" pero no existe ningun archivo con ese ID (¿colisión de ID pre-asignado?)`);
      errors++;
    }
  }
} catch (e) {
  console.error(`✖ no se pudo leer TAREAS/ para verificar IDs: ${e.message}`);
  errors++;
}

// Mojibake: doble-encoding UTF-8 y round-trips ANSI degradan títulos, notas y nombres.
// Firma C2/C3 + byte 0x80-0xBF: doble-encoding clásico (Ã©, Ã±...).
// Además: controles C1 (0080-009F) = UTF-8 leído como CP1252 (ej. em-dash "â€”"),
// U+FFFD (reemplazo), cirílico, Latin Ext-A/B y CJK/kana/fullwidth (basura de
// round-trips ANSI y de ediciones con otro idioma; el vault es español — ningún
// título, nombre ni etiqueta legítimo usa esos rangos). Caso sep-2026: un
// "documenta" completo en cirílico en un evento y "sistema_frontal" con la
// etiqueta en han, que el rango anterior no cubría.
const MOJIBAKE_RE = /[\u00c2\u00C3][\u0080-\u00BF]|[\u0080-\u009F\uFFFD\u0400-\u04FF\u0100-\u024F\u2E80-\u2EFF\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/g;
const mojibakeScan = new RegExp(MOJIBAKE_RE.source, 'g');
// Origen por clave: colecciones markdown (monolito eliminado) salvo colectivos/sectores (src/data/).
const MOJIBAKE_SRC = {
  'sources': 'src/content/sources/*.md',
  'entities': 'src/content/people|organizations|cifras/*.md',
  'topics': 'src/content/topics/*.md',
  'events': 'src/content/events/**/*.md',
  'colectivos.yaml': 'src/data/colectivos.yaml',
  'sectores.yaml': 'src/data/sectores.yaml',
};
for (const f of ['sources', 'entities', 'topics', 'events', 'colectivos.yaml', 'sectores.yaml']) {
  let raw;
  const collMap = { 'sources': 'sources', 'topics': 'topics' };
  if (collMap[f]) {
    const dir = join(process.cwd(), 'src', 'content', collMap[f]);
    raw = '';
    for (const mf of readdirSync(dir).filter(f=>f.endsWith('.md'))) { try { raw += '\n' + readFileSync(join(dir, mf), 'utf8'); } catch {} }
  } else if (f === 'entities') {
    raw = '';
    for (const coll of ['people','organizations','cifras']) {
      const d = join(process.cwd(), 'src', 'content', coll);
      if (existsSync(d)) for (const mf of readdirSync(d).filter(f=>f.endsWith('.md'))) { try { raw += '\n' + readFileSync(join(d, mf), 'utf8'); } catch {} }
    }
    if (!raw) throw new Error('sin entradas en colecciones people|organizations|cifras');
  } else if (f === 'events') {
    raw = '';
    const root = join(process.cwd(), 'src', 'content', 'events');
    const stack = [root];
    while (stack.length) {
      const d = stack.pop();
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.name.endsWith('.md')) { try { raw += '\n' + readFileSync(p, 'utf8'); } catch {} }
      }
    }
    if (!raw) throw new Error('sin eventos en src/content/events');
  } else {
    raw = readFileSync(join(dataDir, f), 'utf8');
  }
  const matches = raw.match(mojibakeScan);
  if (matches) {
    const lines = raw.split(/\r?\n/);
    const sample = [];
    for (let li = 0; li < lines.length && sample.length < 3; li++) {
      mojibakeScan.lastIndex = 0;
      if (mojibakeScan.test(lines[li])) sample.push(`    línea ${li + 1}: ${lines[li].trim().slice(0, 90)}`);
    }
    console.error(`✖ mojibake/carácter inválido en ${MOJIBAKE_SRC[f]}: ${matches.length} ocurrencia(s) — corregir acentos/ñ/em-dashes dañados`);
    for (const s of sample) console.error(s);
    errors++;
  }
}

// Prevención (incidente 23-ago-2026): los archivos de la bitácora TAREAS/ no se
// parsean como YAML ni participan en el build de Astro, así que un grabado con
// encoding incorrecto (PowerShell 5.1: Get-Content asume ANSI en archivos sin
// BOM + Set-Content -Encoding UTF8 re-escribe con doble codificación y BOM)
// llegaba a commit sin que ningún chequeo lo detectara. Se aplica el mismo
// MOJIBAKE_RE de los YAML y además se rechaza el BOM UTF-8.
function walkTareasFiles(dir) {
  const files = [];
  if (!existsSync(dir)) return files;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) files.push(...walkTareasFiles(p));
    else if (e.isFile() && e.name.endsWith('.md')) files.push(p);
  }
  return files;
}
for (const f of walkTareasFiles(join(process.cwd(), 'TAREAS'))) {
  const raw = readFileSync(f, 'utf8');
  const rel = relative(process.cwd(), f).replace(/\\/g, '/');
  const problems = [];
  if (raw.charCodeAt(0) === 0xfeff) {
    problems.push('BOM UTF-8 al inicio (guardado por una herramienta que antepone BOM — re-guardar como utf8 sin BOM)');
  }
  const matches = raw.match(mojibakeScan);
  if (matches) {
    problems.push(`${matches.length} ocurrencia(s) de doble-codificación/carácter inválido — corregir acentos/ñ/em-dashes/emojis dañados`);
    const lines = raw.split(/\r?\n/);
    for (let li = 0; li < lines.length && problems.length < 4; li++) {
      mojibakeScan.lastIndex = 0;
      if (mojibakeScan.test(lines[li])) problems.push(`    línea ${li + 1}: ${lines[li].trim().slice(0, 90)}`);
    }
  }
  if (problems.length > 0) {
    console.error(`✖ encoding inválido en ${rel}: ${problems[0]}`);
    for (const s of problems.slice(1)) console.error(s);
    errors++;
  }
}

const colectivosDupes = findDuplicates([...validColectivos]);
const sectoresDupes = findDuplicates([...validSectores]);
for (const d of colectivosDupes) {
  console.error(`✖ colectivo duplicado en colectivos.yaml: "${d}"`);
  errors++;
}
for (const d of sectoresDupes) {
  console.error(`✖ sector duplicado en sectores.yaml: "${d}"`);
  errors++;
}

const eventosBajoMinimo = [];
const relacionesPorEvento = new Map();
for (const file of allFiles) {
  const content = readFileSync(file, 'utf8');
  const eventId = eventIdFromPath(file);

  // CRLF-tolerante: con core.autocrlf=true el checkout de Windows entrega
  // archivos con \r\n; si la regex exigiera \n a secas, se saltarían en silencio
  // ~2/3 de los eventos (bug real: 639 de 949 archivos nunca se validaban).
  const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) continue;

  const fm = YAML.parse(fmMatch[1]);
  if (!fm) continue;

  // Validate tema (comma-separated string or array)
  const rawTemas = Array.isArray(fm.tema) ? fm.tema : fm.tema ? String(fm.tema).split(',') : [];
  const temas = rawTemas.map((t) => String(t).trim()).filter(Boolean);
  for (const t of temas) {
    if (!validTopicIds.has(t)) {
      console.error(`✖ tema "${t}" no existe en src/content/topics/*.md → ${eventId}`);
      errors++;
    }
  }

  // Validate relaciones
  if (fm.relaciones && typeof fm.relaciones === 'object') {
    const propios = new Set();
    for (const [tipo, targets] of Object.entries(fm.relaciones)) {
      const ids = Array.isArray(targets) ? targets : [targets];
      for (const id of ids) {
        if (typeof id === 'string') {
          propios.add(id);
          if (!allEventIds.has(id) && !allEventBasenames.has(id)) {
            console.error(`✖ relacion "${tipo}: ${id}" no existe → ${eventId}`);
            errors++;
          }
        }
      }
    }
    relacionesPorEvento.set(eventId.split('/').pop(), propios);
  }

  // Wikilinks del body: replica la resolucion de remarkWikiLinks.mjs (que corre
  // en build) para detectar wikilinks rotos ANTES del build. Paridad con el
  // plugin: source/person/org/event se validan contra sus registries; cifra NO
  // se valida (el plugin no la valida en build); los IDs de evento desnudos
  // (\b20\d{6}-\d{1,3}\b) solo se enlazan si existen y no son error si no.
  // El plugin solo procesa nodos `text` del arbol markdown, asi que se excluyen
  // bloques de codigo fenced (```) e inlineCode (\`...\`) para evitar falsos
  // positivos en ejemplos/documentacion dentro del body.
  const body = content.replace(/^---[\s\S]*?---/, '');
  const noCode = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '');
  const WIKILINK_RE = /\[\[(sources?|people|person|organizations?|org|cifras|events?|event)\/([A-Za-z0-9_.-]+)(?:\/(-?[\d.,]+)(?:\/([^\]|]+))?)?(?:\|[^\]]*)?\]\]/g;
  for (const m of noCode.matchAll(/\[\[((?:sources?|people|person|organizations?|org|cifras|events?|event)\/[^\]]+?)\|[^\]]+\]\]/g)) {
    console.error(`✖ alias inline prohibido [[${m[1]}|...]] → ${eventId} (usar [[${m[1]}]]; el render muestra el nombre canónico)`);
    errors++;
  }
  for (const m of noCode.matchAll(WIKILINK_RE)) {
    const [, rawType, id] = m;
    const type = rawType === 'people' ? 'person' : rawType === 'organizations' || rawType === 'organization' ? 'org' : rawType === 'sources' ? 'source' : rawType === 'cifras' ? 'cifra' : rawType === 'events' ? 'event' : rawType;
    if (type === 'source' && !validSourceIds.has(id)) {
      console.error(`✖ wikilink roto [[${rawType}/${id}]] → ${eventId} (fuente no registrada)`);
      errors++;
    } else if (type === 'person' && !peopleData[id]) {
      console.error(`✖ wikilink roto [[${rawType}/${id}]] → ${eventId} (persona no registrada)`);
      errors++;
    } else if (type === 'org' && !orgsData[id]) {
      console.error(`✖ wikilink roto [[${rawType}/${id}]] → ${eventId} (org no registrada)`);
      errors++;
    } else if (type === 'event' && !allEventBasenames.has(id)) {
      console.error(`✖ wikilink roto [[${rawType}/${id}]] → ${eventId} (no existe evento con ese ID)`);
      errors++;
    } else if (type === 'cifra') {
      // Validación canónica con aliases (no bloqueante): alias → canónico, puntual permitido sin archivo
      if (cifrasData[id]) {
        // canónico ok
      } else if (cifrasAliasMap.has(id)) {
        const canonical = cifrasAliasMap.get(id);
        console.warn(`⚠ cifra alias [[${rawType}/${id}]] → usar [[${rawType}/${canonical}]] → ${eventId} (alias de ${canonical})`);
      } else {
        // puntual sin registro: permitido, pero si parece typo de canónico/alias cercano se avisa con sugerencia leve
        // No se incrementa errors para no romper build; solo informativo
      }
    }
  }

  // IDs no-ASCII en wikilinks (caso 20260902-7, sep-2026: [[sources/clarín-…]]
  // pasaba en silencio porque WIKILINK_RE y referencedSources solo aceptan
  // ASCII. El plugin de render (remarkWikiLinks.mjs) usa la misma clase ASCII,
  // así que tampoco renderizan. `sources` es error (slug ASCII obligatorio);
  // people/orgs/cifras/events pre-existentes con ñ/acentos solo avisan hasta
  // su migración (renombrar archivo + refs).
  for (const m of noCode.matchAll(/\[\[((?:sources?|people|person|organizations?|org|cifras|events?|event))\/([^\]\s]*[^\x00-\x7F][^\]\s]*)\]\]/g)) {
    const msg = `wikilink con ID no-ASCII [[${m[1]}/${m[2]}]] → ${eventId} (no renderiza; usar slug ASCII, ej. clarin en vez de clarín)`;
    if (m[1] === 'source' || m[1] === 'sources') {
      console.error(`✖ ${msg}`);
      errors++;
    } else {
      console.warn(`⚠ ${msg}`);
    }
  }

  // Mínimo editorial de 5 fuentes de medios distintos: las fuentes viven en el
  // body (wikilinks), así que no lo puede exigir el esquema. Se acumula y se
  // reporta agregado al final: aviso, no error (hay backlog histórico).
  const fuentesCitadas = new Set(
    [...noCode.matchAll(/\[\[(?:sources?)\/([A-Za-z0-9_.-]+)/g)].map((m) => m[1]),
  );
  if (fuentesCitadas.size < 5) {
    eventosBajoMinimo.push({ eventId, n: fuentesCitadas.size, year: eventId.slice(0, 4) });
  }

  // Regla AGENTS.md n.º 8: toda mención de una persona en el body debe llevar
  // [[people/id]] — no solo la primera. Replica la misma lógica que el fixer
  // (scripts/proseNames.mjs); si queda alguna mención reemplazable es un error
  // (correr node scripts/fix-prose-wikilinks.mjs para limpiar el backlog).
  const { mentions: proseMentions } = findReplaceableMentions(body, peopleProseIndex);
  if (proseMentions.length > 0) {
    const examples = proseMentions
      .slice(0, 5)
      .map((m) => `"${m.phrase}" → [[people/${m.personId}]]`)
      .join('; ');
    const extra = proseMentions.length > 5 ? ` y ${proseMentions.length - 5} más` : '';
    console.error(
      `✖ ${proseMentions.length} mención(es) de persona en prosa sin wikilink → ${eventId}: ${examples}${extra} (fix: node scripts/fix-prose-wikilinks.mjs)`
    );
    errors++;
  }

  // Referencias a la bitácora TAREAS (la carpeta siempre en mayúsculas) o al viejo
  // TAREAS.md: case-sensitive para no confundir con la palabra común "tareas".
  const tareasRef = body.match(/\bTAREAS(?:\/|\.md|\b)/);
  // Frases de metanota de editor en minúsculas (case-insensitive).
  const editorNote = body.match(
    /nota de verificación|nota del editor|nota editorial|pendiente evento|queda pendiente de verificación|registrad[oa] para seguimiento|agenda de pendientes|pendiente de validación cruzada|validación cruzada|pendiente de reacciones|pendiente el desenlace|matiz sobre sesgo|no se agregan como fuentes|complementarios por definición|reduce el riesgo de reinterpretación|medio con línea editorial/i
  );
  const note = tareasRef ? tareasRef[0] : (editorNote ? editorNote[0] : null);
  if (note) {
    console.error(`✖ metanota de editor en body → ${eventId}: "${note}"`);
    errors++;
  }

  // Regla AGENTS.md (respaldo ASCII de imagen): el campo `svg_backup` declara
  // `archivo` (ruta a un .svg en public/, render con <img> — sin XSS) o `svg`
  // (contenido inline, render con set:html). Nunca guardar un SVG sin
  // confirmación visual humana — la convención lo exige al generarlo en la web
  // externa. Si declara `fuente`, debe ser una URL http(s) de la imagen original.
  if (fm.svg_backup && typeof fm.svg_backup === 'object') {
    const sb = fm.svg_backup;
    if (typeof sb.archivo === 'string') {
      if (!sb.archivo.startsWith('/') || !/\.svg$/i.test(sb.archivo)) {
        console.error(`✖ svg_backup.archivo debe ser una ruta absoluta del sitio que termine en .svg → ${eventId}: "${sb.archivo}"`);
        errors++;
      } else {
        const publicPath = join(process.cwd(), 'public', sb.archivo.replace(/^\//, ''));
        if (!existsSync(publicPath)) {
          console.error(`✖ svg_backup.archivo no existe en public/ → ${eventId}: "${sb.archivo}" (esperado en ${publicPath})`);
          errors++;
        }
      }
    }
    if (typeof sb.svg === 'string' && sb.svg.trim() !== '') {
      if (!/^\s*<svg/i.test(sb.svg)) {
        console.error(`✖ svg_backup.svg no comienza con <svg (respaldo ASCII inválido) → ${eventId}`);
        errors++;
      } else if (/<script|\son\w+\s*=|javascript:/i.test(sb.svg)) {
        console.error(`✖ svg_backup.svg contiene código ejecutable (<script/on*/javascript:) — no permitido → ${eventId}`);
        errors++;
      } else if (sb.svg.length > 100_000) {
        console.error(`✖ svg_backup.svg excede 100.000 caracteres (${sb.svg.length}) → ${eventId}`);
        errors++;
      }
    }
    if (sb.fuente !== undefined && (typeof sb.fuente !== 'string' || !/^https?:\/\//.test(sb.fuente))) {
      console.error(`✖ svg_backup.fuente no es una URL http(s) válida → ${eventId}`);
      errors++;
    }
  }

  // Validate impacto.colectivos and impacto.sectores against YAML registries
  for (const [key, validIds] of [
    ['colectivos', validColectivos],
    ['sectores', validSectores],
  ]) {
    const raw = fm.impacto?.[key];
    if (!raw) continue;
    const ids = Array.isArray(raw) ? raw : String(raw).split(',');
    const clean = ids.map((i) => String(i).trim()).filter(Boolean);
    const dupes = findDuplicates(clean);
    for (const d of dupes) {
      console.error(`✖ ${key} duplicado en ${eventId}: "${d}"`);
      errors++;
    }
    for (const id of clean) {
      if (!validIds.has(id)) {
        console.error(`✖ ${key} "${id}" no existe en ${key}.yaml → ${eventId}`);
        errors++;
      }
    }
  }
}

// Relaciones declaradas en ambas direcciones (A→B y B→A): el timeline ya las
// deduplica, pero la convención es declararlas una sola vez. También es un
// conflicto semántico típico cuando dos ramas editan archivos distintos del
// mismo par: cada PR pasa solo, juntos duplican.
const reciprocos = [];
for (const [id, targets] of relacionesPorEvento) {
  for (const target of targets) {
    if (id < target && relacionesPorEvento.get(target)?.has(id)) reciprocos.push(`${id} ↔ ${target}`);
  }
}
if (reciprocos.length) {
  console.warn(`⚠ ${reciprocos.length} par(es) de eventos con relación en ambas direcciones (dejar una sola): ${reciprocos.slice(0, 10).join(', ')}${reciprocos.length > 10 ? ' …' : ''}`);
}

// Mínimo de fuentes: un solo aviso agregado, nunca una línea por evento.
if (eventosBajoMinimo.length) {
  const porAnio = {};
  for (const e of eventosBajoMinimo) porAnio[e.year] = (porAnio[e.year] || 0) + 1;
  const anios = Object.entries(porAnio).sort().map(([y, n]) => `${y}: ${n}`).join(', ');
  const ejemplos = eventosBajoMinimo.slice(0, 10).map((e) => `${e.eventId} (${e.n})`).join(', ');
  console.warn(`⚠ ${eventosBajoMinimo.length} evento(s) con menos de 5 fuentes distintas citadas (${anios})`);
  console.warn(`  ejemplos: ${ejemplos}${eventosBajoMinimo.length > 10 ? ' …' : ''}`);
  console.warn('  Antes de cerrar una búsqueda: .agents/skills/event-rules/SKILL.md → "Barrido antes de cerrar la búsqueda".');
}

// Anti-duplicados: aviso informativo, NO cuenta como error (rompería el build
// mientras haya entidades duplicadas legítimas por consolidar). El detalle vive en
// scripts/validate/check-duplicates.mjs; se ejecuta aquí solo para dar visibilidad
// en cada `pnpm run validate` sin obligar a un paso extra.
try {
  const { readdirSync: rd, readFileSync: rf, existsSync: ex } = await import('node:fs');
  const { join: jn } = await import('node:path');
  const normName = (s) => (s || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  const orgDir = jn(process.cwd(), 'src', 'content', 'organizations');
  if (ex(orgDir)) {
    const byName = new Map();
    for (const f of rd(orgDir).filter(f => f.endsWith('.md'))) {
      const raw = rf(jn(orgDir, f), 'utf8');
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!m) continue;
      let d = {}; try { d = YAML.parse(m[1]) ?? {}; } catch { continue; }
      const k = normName(d.nombre);
      if (k.length < 5) continue;
      const pk = (d.pais || '').toLowerCase().trim() || '(sin pais)';
      const key = `${k}::${pk}`;
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(f.replace(/\.md$/, ''));
    }
    const dupes = [...byName.values()].filter(g => g.length > 1);
    if (dupes.length) {
      console.warn(`⚠ ${dupes.length} organización(es) con nombre duplicado (ver check-duplicates.mjs):`);
      for (const g of dupes) console.warn(`  ${g.join(' | ')}`);
    }
  }
} catch { /* el aviso de duplicados nunca debe romper la validación */ }

if (errors > 0) {
  console.error(`\n✖ ${errors} error(es) de validación`);
  process.exit(1);
} else {
  console.log(`✔ ${allFiles.length} archivos validados`);
}
