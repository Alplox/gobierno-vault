# Gobierno Vault — Guia para Agentes

> Este archivo se auto-actualiza. Si descubres un patron, convencion o cambio que no este documentado aqui, agregarlo. Un agente que no actualiza AGENTS.md deja de ser util para el proximo agente.
> **La misma regla aplica a `.agents/skills/*/SKILL.md`:** cada skill es un handoff de su dominio. Si cambias o actualizas algo que cubre un skill (frontmatter, validación, frontend, datos YAML, build, gabinete, sitemaps, etc.), **actualiza el skill correspondiente en la misma sesión** — un skill desactualizado rompe el scope del siguiente agente tanto como un AGENTS.md desactualizado.

## Que es esto

Base de conocimiento estatica sobre eventos de gobierno en Chile. Astro 7 + Tailwind, output `static` (SSG). Lenguaje: espanol.

- `EVENTS_INDEX.md` — inventario auto-generado de todos los eventos (contexto rapido para agentes y humanos).
- `TAREAS/` — bitacora de pendientes anti recency bias (desde 15-ago-2026). No hay `TAREAS.md` raiz ni archivo de completadas; lo hecho queda en `EVENTS_INDEX.md` + `git log`.
  - `TAREAS/PENDIENTES/YYYY.md` — `⬜ pendiente`/`🟡 parcial` por año (2016, 2019-2026)
  - `TAREAS/PENDIENTES/TRANSVERSALES.md` — sin año unico
  - `TAREAS/SEGUIMIENTO/YYYY.md` — seguimiento activo por año con IDs estables `S/A/V-YYYY-NNN` (ver `.agents/skills/seguimiento/SKILL.md`), `TAREAS/SEGUIMIENTO_INDEX.md` catálogo auto-generado

**Ciclo TAREAS:** detectar pendiente → registrar en `TAREAS/PENDIENTES/YYYY.md` (o `SEGUIMIENTO/YYYY.md` con ID `S-YYYY-NNN` y **`Origen: <url>`**) → retomar: `rg "S-2026-042" TAREAS/SEGUIMIENTO_INDEX.md` o `read TAREAS/SEGUIMIENTO/2026.md` sin parsear títulos → crear evento con `.agents/skills/content-model/SKILL.md#plantilla-copiable` + 5 fuentes de medios distintos (nunca red social sola) + `src/content/people|organizations` si era 2019-2021 → `pnpm run generate-index` + `pnpm run generate-seguimiento-index` → **eliminar la fila** de `TAREAS/` (no queda `✅`). Usuario valida con `pnpm run build`.

**El agente NUNCA genera commits git** (`git add`/`git commit`/push): deja los cambios listos en el working tree y el usuario decide cuándo committear. La justificación de selección/omisión de fuentes va en el resumen que se entrega al usuario (o en el mensaje de commit que él redacte), nunca en el body del evento (regla 4).

## Arquitectura

```
src/
  content/events/YYYY/MM/YYYYMMDD-N.md
  content/people/*.md, organizations/*.md, topics/*.md, sources/*.md, cifras/*.md ← colecciones Obsidian (markdown puro, sin YAML monolito)
  data/  colectivos.yaml, sectores.yaml, sueldos.yaml, presupuesto/*.yaml ← única excepción YAML (arrays planos / sueldos / ejercicios presupuesto, no migrado a md)
  lib/   registry.ts, queries.ts, extractEntities.ts, editorData.ts, eventTypes.ts, personStats.ts, remarkWikiLinks.mjs
  components/  EventCard, FilterBar, Timeline, SourceRef, RelationBadge, Person{ActivityChart,Network,StatTiles,TopicMix,CargoTimeline,QuoteItem,EventFilters}
  layouts/Base.astro   layout unico (nav + slot + footer + CSS global)
  pages/  /, /events, /events/[year]/[id], /people, /organizations, /sources, /topics, /stats, /admin, /llm.txt, /data/events-md/YYYYMM.md, /data/*.yaml
sitemaps/  catalogo local de prensa y YouTube (JSONL por medio/año o mes en websites/ + youtube_channels/, no commiteado)
  .cache/  XML crudo (gitignored)  _manifest.json (estado, commiteado)  README.md (indice, commiteado)
```

| Entidad | Fuente | Acceso |
| --- | --- | --- |
| Personas / Orgs / Cifras | `src/content/people \| organizations \| cifras/*.md` | `getPeopleRegistry()` / `getOrgsRegistry()` / `getCifrasRegistry()` |
| Fuentes | `src/content/sources/*.md` | `getSourcesRegistry()` |
| Temas | `src/content/topics/*.md` | `getTopicsRegistry()` |
| Colectivos / Sectores | `src/data/colectivos.yaml` / `src/data/sectores.yaml` | array plano (excepción YAML) |

`people`/`organizations`/`topics`/`sources`/`cifras` son colecciones Astro (`src/content.config.ts` + `glob`); `registry.ts`/`queries.ts` leen `.md` frontmatter directo, sin fallback (monolito 2026-08 eliminado). `colectivos.yaml`/`sectores.yaml`/`sueldos.yaml`/`presupuesto/*.yaml` se leen YAML directo (excepción). `extractEntities.ts` extrae wikilinks del `.md` crudo con regex cacheada.

## Checklist obligatorio antes de tocar `src/content/**` (`events`/`people`/`sources`/…)

Antes de revisar enlaces, crear o editar evento, **DEBES** cargar: `content-model` + `event-rules` + `data-yaml` + `sitemaps` + `tools`. Si el tema toca Estado/cifra/voto/normativa → añade `fuentes-gubernamentales`; si toca Reddit/X/FB/reacciones → añade `social-media`; si toca gabinete/`cargos[]`/Cuentas Públicas → añade `gabinete`. Sin esto no edites — `scripts/validate/validate.mjs` fallará por wikilinks, URLs o `medio`.

## Como crear/editar un evento — quick reference

Ruta `src/content/events/YYYY/MM/YYYYMMDD-N.md` (`N` secuencial del dia). Ver `.agents/skills/content-model/SKILL.md#plantilla-copiable` para plantilla copiable y detalle.

```yaml
---
titulo: "Descripcion breve"
fecha: 2026-07-20T11:00:00Z  # ISO 8601 UTC
tipo: decreto               # ver enum abajo
tema: emergencia, defensa_seguridad
etiquetas: sistema_frontal
impacto: { colectivos: [residentes], sectores: [agua_potable] }  # opcional
relaciones: { sucesor: 20260720-1 }  # opcional, sin extension
creado: 2026-07-20
actualizado: 2026-07-20
---
Cuerpo con wikilinks inline...
```

**`tipo`:** `declaracion` | `accion` | `anuncio` | `decreto` | `proyecto` | `ley` | `votacion` | `fallo_judicial` | `entrevista` | `publicacion` | `documento` | `investigacion` | `reaccion` | `resultado`

**ID del día:** `pnpm run new-event -- "<titulo>" --tema ...` asigna el siguiente `N` mirando `origin/main`, el working tree y `TAREAS/` (dos ramas concurrentes suelen elegir el mismo). Si igual chocan: `pnpm run renumber-event -- <viejo> <nuevo>` renombra el archivo y actualiza todas las referencias.

**Wikilinks en body** (siempre que menciones persona/org/fuente/cifra/evento):

| Sintaxis | Ejemplo |
| --- | --- |
| `[[people/id]]` | `[[people/jose_antonio_kast]]` |
| `[[organizations/id]]` | `[[organizations/senapred]]` |
| `[[sources/id]]` | `[[sources/latercera-2026-07-20-balance]]` |
| `[[cifras/concepto/valor/unidad]]` | `[[cifras/fallecidos/5/personas]]` |
| `[[events/20260720-1]]` | `[[events/20260720-1]]` |

`[[cifras/...]]` solo para cifras de caracter nacional/pais (series INE/BCN/gobierno, votaciones del Congreso); cifras locales/regionales van como valor en prosa, nunca como wikilink — ver `.agents/skills/content-model/SKILL.md`.

Fuentes **inline** al final de la afirmacion, nunca en `## Referencias` separada. Detalle completo (medios en prosa, formato citas, `svg_backup`, cifras en disputa, votaciones con fuente oficial) en `.agents/skills/content-model/SKILL.md`.

Citas **bidireccionales** en las 3 secciones de referencias (evento, `/sueldos`, `/presupuesto`): cada `[N]` salta a la lista final y la entrada correspondiente vuelve a cada ocurrencia con `↑1…↑k`. El prefijo `cite-` es común (`src/lib/citationAnchors.mjs`); el evento lo genera en SSR y las otras dos en cliente desde `[data-ref-back-host]` (`src/scripts/refBackLinksClient.js`). Las 3 comparten título "Referencias y Fuentes (N)", `CopyRefsButton.astro` y el estilo de mirrors (solo subrayado en hover). Detalle en `.agents/skills/frontend/SKILL.md` → "Referencias inline compactas".

**Al escribir o leer código que parsee `.md`:** el corpus es mixto LF/CRLF (mayoría CRLF) y los wikilinks son **siempre en plural** (`[[people/]]`, `[[sources/]]`). Toda regex de frontmatter necesita `\r?` (`^---\r?\n([\s\S]*?)\r?\n---`) y todo regex de entidad acepta `[[(people|person)/…]]` + alias opcional `|Alias`. Un singular o un `\n` estricto no da error: **hace que el lector se salte el archivo en silencio** (dejó las 1.711 declaraciones del vault en 0). Detalle en `.agents/skills/data-yaml/SKILL.md` → "Lectura de archivos: CRLF y wikilinks".

## Reglas rapidas (detalle en `.agents/skills/event-rules/SKILL.md`)

1. **5 fuentes** de medios distintos por evento (mínimo, sin techo: agotar las que coincidan con el body antes de descartar — ver `event-rules.md` → Máximo de fuentes). **Por defecto se incluye**: descartar solo por la lista cerrada y con fetch previo del cuerpo, nunca por "no aporta dato nuevo" ni "ya hay 5"; nunca red social como fuente unica. **Prioriza fuente gubernamental directa antes que prensa** — ver `.agents/skills/fuentes-gubernamentales/SKILL.md` (tablas Presidencia/ministerios/BCN/Cámara/Senado) para reducir reinterpretación. **Anti-duplicados:** antes de crear `organizations|people|sources/*.md`, buscar por nombre y sigla con `rg`; si ya existe, reutilizar el ID o agregar `aliases[]` (script: `node scripts/validate/check-duplicates.mjs`, detalle en `.agents/skills/data-yaml/SKILL.md` → Anti-duplicados). Antes de cerrar la búsqueda corre el barrido de `event-rules` → "Barrido antes de cerrar la búsqueda" (catálogo → news-search → search general → redes → fuente oficial): llegar a 5 no cierra la búsqueda.
2. **URLs completas** del articulo (nunca raiz). Si paywall sin URL exacta, usa secundaria que cite original + `notas` en YAML. Guarda siempre URL original, nunca la del mirror.
3. **Wikilinks obligatorios** en prosa — `scripts/validate/validate.mjs` falla si el nombre completo o el apellido de una persona enlazada aparece sin `[[people/...]]` (`scripts/lib/proseNames.mjs`; fix `scripts/validate/fix-prose-wikilinks.mjs`).
4. **Prohibido notas de editor en body** (`ver TAREAS`, `pendiente verificacion`, etc.) — van a `TAREAS/` con `⬜`/`🟡`; `validate` hace fallar el build. Cross-refs `[[events/ID]]` sí válidos (wikilink explícito, no `(ver evento X)`).
5. **Consultar catalogo sitemaps ANTES de buscar en web** para medios con sitemap: `rg -i --no-heading -uu '<terminos>' sitemaps/websites/<slug>/` o `rg -i -uu -g '*.jsonl' '<term>' sitemaps` (ver `.agents/skills/sitemaps/SKILL.md`). Si el catalogo no cubre (tema muy reciente o medio ausente), usar `pnpm run news-search -- "<query>"` antes del websearch generico; para hechos de mas de ~2 dias, `news-search` siempre con `--since/--to` o `--window` y consulta por monto/modus/lugar (no por nombre propio, ausente en titulares policiales), y nunca truncar el `rg` del catalogo (`| Select-Object -First N` deja fuera medios completos; la fecha `d` del JSONL puede ser de shard mensual y hay slugs sin fecha — detalle en `.agents/skills/sitemaps/SKILL.md` → «Trampas de búsqueda que dan falsos negativos»); el websearch generico no respeta `site:`/`OR`, escalar a Firecrawl con `includeDomains` o DuckDuckGo antes de declarar un hecho sin cobertura. Luego leer URL con mirrors de `.agents/skills/tools/SKILL.md`; si sigue bloqueada, `fetch-content` incluye `blood-browser` (opcional, sin stealth), `browser` (Chrome+Puppeteer) y `browser-stealth` (nodriver opcional), con `--headed` para Turnstile.
6. **No duplicar relaciones** bidireccionales; `relaciones` apunta a `ID` sin extension.
7. **Respaldo externo de fuentes:** `pnpm run archive-sources -- --dry-run --limit N` (default, sin red) → con `--apply` hace snapshot en Wayback y agrega una entrada a `respaldos[]` en la fuente (`{servicio, url, fecha?, snapshot?}`; múltiples servicios, idempotente, `url` original intacta). `--id <id>` apunta a una fuente registrada concreta (varios IDs separados por coma o flags repetibles; **en PowerShell la lista va entre comillas** o pnpm la parte en comas y no selecciona nada). `--migrate-only` mueve markers viejos de `notas`. X/Instagram/YouTube se omiten por defecto (solo se consulta `available`); `--force-save` lo intenta igual. **Toda fuente nueva debe nacer con snapshot:** `add-source` lo genera solo (`--no-archive` lo omite; si Wayback falla avisa pero crea la fuente igual); si escribes el `.md` a mano con metadata ya verificada, corre `pnpm run archive-new -- --apply` justo después — `--new` selecciona fuentes sin commitear (`--new-days N` incluye además las agregadas en los últimos N días) e ignora la fecha del hecho, y `validate` avisa con el comando exacto si queda alguna sin respaldo. Tandas pequeñas y `--delay`; detalle en `.agents/skills/tools/SKILL.md` → "Archivado y recuperación de fuentes" y "Generador de fuentes".

Crear muchas entidades/fuentes: verificar `git status` antes (edicion concurrente) y nunca usar PowerShell `Set-Content`/`>` sobre YAML (corrompe UTF-8). Ver `.agents/skills/data-yaml/SKILL.md`.

## Build y verificacion

```bash
pnpm run build    # validate + astro build (~4m30s, 15800+ páginas)
pnpm run dev      # preview
pnpm run deploy   # build local + wrangler pages deploy dist --project-name gobierno-vault --branch main
```

Auditoría de cobertura (puntos ciegos: prensa vs vault vs oficial): `pnpm run coverage-audit -- --from YYYY-MM-DD --to YYYY-MM-DD` — ver `.agents/skills/cobertura/SKILL.md`.

Si falla: frontmatter YAML o wikilink roto. `pnpm run validate` es la red real (Astro no aborta ante wikilink roto, deja pagina sin contenido). Detalle (CRLF, concurrency, pnpm, Cloudflare, Tailwind/daisyUI) en `.agents/skills/build-deploy/SKILL.md`.

**Entorno shell — portable:** no uses comandos específicos de un shell (`wc`/`grep`/`awk`/`sed`/`head`/`tail` en bash fallan en PowerShell como `no se reconoce como cmdlet`; `Get-Content`/`Set-Content`/`Select-String`/`Select-Object` fallan en bash y corrompen encoding). Usa herramientas cross-platform que ya están en el repo:
- Líneas / contar `##` / tamaño: `rg -c "^##" AGENTS.md`, `rg --count`, o `node -e "console.log(readFileSync('AGENTS.md','utf8').split('\n').length)"` / `statSync` — funcionan en Windows, Linux y macOS
- Búsqueda: `rg` (ver `.agents/skills/tools/SKILL.md` → ripgrep) — respeta `.gitignore`; evita `grep`/`Select-String`/`Get-ChildItem` (320× más lentos)
- Paginación / `| head -n N`: no uses `| head` (no existe en PowerShell); usa `rg --max-count N`, `rg ... | Select-Object -First N` en PowerShell, o `node` con `.slice(0,N)` — ver `.agents/skills/tools/SKILL.md` → ripgrep
- **Enumerar archivos, nunca con `ls | rg ^patrón`:** en PowerShell `ls` (= `Get-ChildItem`) imprime varios nombres por línea, así que `ls src/content/events/2026/04/ | rg "^20260406"` devuelve **0 líneas y no da error** aunque los archivos existan (caso sep-2026: se sobrescribió `20260406-1.md`, que ya era el evento del viaje de Kast a Argentina; se detectó por `git status` y se restauró con `git checkout --`). Para listar nombres usa `rg --files <dir>` o `node -e "console.log(require('fs').readdirSync('dir').join('\n'))"` — y **antes de crear un evento nuevo, enumera con esas dos formas**, no con `ls`
- **`TAREAS/PENDIENTES/*.md` no siempre terminan en salto de línea:** al agregar una fila con `appendFileSync`, prefija `\n`; si no, la fila nueva se concatena a la última y cualquier filtro "borrar la fila X" elimina ambas
- Nunca uses `>`/`Set-Content`/`Out-File` sobre YAML (ver `data-yaml/SKILL.md`) — usa `node` con `writeFileSync` `utf8` o las tools `Edit`/`Write` del agente
- **Nunca escribas backticks dentro de un `node -e "…"` (ni de comillas dobles en bash):** bash los ejecuta como command substitution, imprime `x: command not found` y el texto queda mutilado en el archivo. Para filas con backticks, escribe un `.mjs` en `tmp/` con la tool `Write` y córrelo
- `> archivo.txt` para capturar salida de comando **también** codifica UTF-16LE en PowerShell (git status, fetch-content…) — para leerlo después hay que usar `readFileSync(p,'utf16le')` o, mejor, capturar con `node -e` dentro del mismo comando
- Si necesitas un comando shell nativo, verifica primero que exista sino elige el equivalente portable (`rg --version`, `node -e "console.log(process.platform)"`)

**Dónde dejar archivos temporales:** todo lo que escribas y no sea un archivo del repo va **dentro del proyecto**, nunca al temp del sistema:

- `tmp/` (ya está en `.gitignore`) para scripts y volcados de un solo uso: análisis puntual, greps, conversiones. Es desechable; bórralo al terminar la tarea.
- Un skill que necesite herramientas reutilizables las lleva en su `scripts/` (ej. `.agents/skills/sitemaps/scripts/probe-sitemap.mjs`), y sus evals o workspaces en un hermano `<skill>-workspace/` (ej. `.agents/skills/sitemaps-workspace/`), ambos gitignoreados.
- El motivo es práctico, no de estilo: un archivo en el temp del sistema no aparece en `git status`, no se abre con un clic, y al día siguiente ni el agente que lo escribió lo encuentra. Si el trabajo sirve, que viva donde el próximo agente lo pueda ver.
- **Excepción — datos de fuentes:** el vault guarda solo eventos y la URL original de cada fuente (donde el usuario va a leerla/verla), nunca el contenido replicado. Todo dato local se escribe dentro de la raíz del repo y bajo `tmp/` (transitorio, se borra con `pnpm run research-fetch -- --clean`); nunca en `src/` ni en carpetas del usuario. "Fuera del proyecto" = servicios online independientes (Wayback, archive.today, Internet Archive, Perma.cc), referenciados en `respaldos[]` vía `pnpm run archive-sources -- --apply`. Ver `.agents/skills/tools/SKILL.md` → "Respaldos en servicios online" y "Motores de obtención de datos".

Estadisticas del vault: ver `README.md` › Estadísticas del vault (sección auto-generada por `pnpm run generate-index`; también resumido en `EVENTS_INDEX.md`). Medios del catalogo: ver `sitemaps/README.md` (resumen + tabla completa Slug/Nombre/Sitemap/Filtro/Artículos/Años y canales, generada por `pnpm run sitemaps-index`) y `sitemaps/_manifest.json` (~400 slugs, detalle en `.agents/skills/sitemaps/SKILL.md`). Cruce con el repo fuente de sitios: `TAREAS/tareas_sitemap.md` (bitácora ⬜/✅/🔒) y `TAREAS/reporte_awesome_chilean_rss.md` (sitios nuevos del repo + medios del vault ausentes en él, generado por `.agents/skills/sitemaps/scripts/report-awesome.mjs --verificar`). Ninguno se duplica aqui para evitar diffs ruidosos, pero siguen disponibles para editores.

## Skills bajo demanda

**Obligatorios para revisar enlaces/crear/editar evento o tocar `src/data/*.yaml`** (ver checklist arriba): `content-model` + `event-rules` + `data-yaml` + `sitemaps` + `tools`. El core sin ellos no cubre `validate.mjs`.

| Necesitas… | Carga… |
| --- | --- |
| Frontmatter completo, tipos, wikilinks, `svg_backup`, cifras en disputa, votaciones **(obligatorio)** | `.agents/skills/content-model/SKILL.md` |
| 16 reglas expandidas, enforcement prose, TAREAS lifecycle **(obligatorio)** | `.agents/skills/event-rules/SKILL.md` |
| Tocar `src/content/people\|organizations\|cifras/*.md`, `src/content/sources/*.md`, `src/content/topics/*.md`, `src/data/colectivos.yaml\|sectores.yaml\|sueldos.yaml`, encoding/CRLF **(obligatorio)** | `.agents/skills/data-yaml/SKILL.md` (nombre legacy; cubre md + excepción YAML) |
| Catalogo sitemaps + YouTube (sync, search, cobertura historica) **(obligatorio)** | `.agents/skills/sitemaps/SKILL.md` |
| Fetch/paywall, navegador real (Puppeteer/nodriver), PDF/Office/OCR, video transcript, ripgrep, mirrors **(obligatorio)** | `.agents/skills/tools/SKILL.md` |
| Fuente gubernamental directa (Presidencia, ministerios, BCN, Cámara/Senado, servicios) — anti-sesgo (si toca Estado/cifra/voto) | `.agents/skills/fuentes-gubernamentales/SKILL.md` |
| Redes sociales / reacciones comunitarias / verificacion imagen-viral (si toca Reddit/X/FB) | `.agents/skills/social-media/SKILL.md`; para búsqueda social ampliada usar `pnpm run social-search -- "<tema>"` (wrapper `last30days` fijado, solo Reddit/X/YouTube, sin cookies/Store/publicación); para leer un post usar `pnpm run social-fetch -- <URL>` |
| Gabinete, `cargos[]`, Cuentas Publicas (si toca gabinete) | `.agents/skills/gabinete/SKILL.md` |
| Tocar timeline/rail, grafo, filtros `/events`, View Transitions, TTS, estilos | `.agents/skills/frontend/SKILL.md` |
| Build falla, validate, deploy, pnpm, Cloudflare, Tailwind | `.agents/skills/build-deploy/SKILL.md` |
| Seguimiento con IDs `S/A/V-YYYY-NNN` por año + catálogo | `.agents/skills/seguimiento/SKILL.md` |
| Puntos ciegos / sesgo de agenda (qué pasó bajo el radar de la prensa) | `.agents/skills/cobertura/SKILL.md` |
| Web research con Firecrawl (search/scrape/crawl/agent, 1000 créditos) — alternativa a fetch-impersonate | `firecrawl` CLI (`firecrawl search/scrape --help`, `firecrawl --status`) + MCP `<https://mcp.firecrawl.dev/v2/mcp-oauth>` — ver `.agents/skills/tools/SKILL.md` para fallback |
| Respaldo offline `.gvault` | `.agents/skills/backup/SKILL.md` |

## Cuando descubras algo no documentado

1. Agregalo a la seccion correspondiente (o al skill adecuado si es detalle >5 lineas). **Si tu cambio toca un dominio de un skill, actualiza ese skill en la misma PR** — ver tabla de Skills bajo demanda.
2. Manten conciso — nada de prosa innecesaria ni cronicas de bug de >3 lineas (deja 1 linea + referencia a archivo:linea o commit). Los skills documentan comportamiento vigente e instrucciones, nunca historial: prohibido "**Bug <fecha>**:", "ya corregido", "corregido el…" y sellos "(verificado <fecha>)" en instrucciones — si la vigencia importa, una sola fecha de última revisión en el encabezado de la sección basta; si arreglas el código, borra la nota obsoleta en la misma sesión en vez de anotar la corrección.
3. Si borras/renombras campo, actualiza TODO lo que lo referencie (AGENTS.md + skills que lo mencionen).
4. Si agregas colección nueva (markdown: `src/content/<name>/*.md` + `content.config.ts` + `registry.ts`; o YAML excepcional en `src/data/*.yaml` → `ALLOWED` en `src/pages/data/[name].yaml.ts` + `src/lib/llmIndex.ts`), documenta schema.
5. Tras cambios significativos, `pnpm run generate-index` (regenera `EVENTS_INDEX.md` + `README.md` › Estadísticas del vault), `pnpm run generate-seguimiento-index` tras tocar `SEGUIMIENTO/` (regenera `SEGUIMIENTO_INDEX.md`), y si tocaste `MEDIA`/`_manifest.json`, `pnpm run sitemaps-index` (regenera `sitemaps/README.md`).

Regla de tamaño: **AGENTS.md ≤ 300 lineas**. Detalle >5 lineas va a un skill. Si crece, moverlo. **Skills también se auto-actualizan** — un skill desactualizado es tan dañino como un AGENTS.md desactualizado para el handoff.

## Archivos clave para revisar antes de cambiar algo

| Cambio | Revisar |
| --- | --- |
| Nuevo campo frontmatter | `content.config.ts`, `.agents/skills/content-model/SKILL.md#plantilla-copiable`, `admin.astro`, `.agents/skills/content-model/SKILL.md` |
| Nuevo tipo de evento/relacion | `content.config.ts`, `editorData.ts`, `lib/eventTypes.ts`, `lib/relations.ts` |
| Nueva entidad/fuente/tema | `src/content/people\|organizations\|sources\|topics\|cifras/*.md`, `.agents/skills/data-yaml/SKILL.md` |
| Tocar `/sueldos` | `src/data/sueldos.yaml`, `src/lib/sueldos.ts` |
| Tocar `/presupuesto` | `src/data/presupuesto/AAAA.yaml` (un archivo por ejercicio; movimientos/variaciones aceptan `partida` trazable y `fuentes_secundarias[]` de `orden_refs`, oficial primero), `src/lib/presupuesto.ts` (deriva `sankey`/`sankeyGlobal`, `esFuenteOficial()`), `src/components/BudgetSankey.astro` + `BudgetMovementCard.astro` + `BudgetStats.astro` (balance, top montos, cobertura) |
| Fuente gubernamental directa | `.agents/skills/fuentes-gubernamentales/SKILL.md` |
| Seguimiento `S/A/V-YYYY-NNN` | `TAREAS/SEGUIMIENTO/YYYY.md`, `TAREAS/SEGUIMIENTO_INDEX.md`, `.agents/skills/seguimiento/SKILL.md` |
| Frontend (transitions, timeline, grafo, filtros, TTS) | `.agents/skills/frontend/SKILL.md` |
| Ficha de persona (`/people/[id]`, graficos, panorama) | `.agents/skills/frontend/SKILL.md` → "Ficha de persona", `src/lib/personStats.ts` |
| Gabinete / `cargos` / Cuentas Publicas | `.agents/skills/gabinete/SKILL.md`, `src/lib/cabinet.ts` |
| Fetch / PDF / Office / OCR | `.agents/skills/tools/SKILL.md` |
| Reacciones Reddit/X/YouTube mediante backend opcional | `scripts/social/last30days-search.mjs`, `.agents/skills/social-media/SKILL.md` |
| Sitemaps / catalogo | `.agents/skills/sitemaps/SKILL.md`, `scripts/sitemaps/sync.mjs` |
| Build / deploy / estilos | `.agents/skills/build-deploy/SKILL.md` |
