# Gobierno Vault

Base de conocimiento estática sobre eventos de gobierno en Chile. Astro 7 + Tailwind, salida `static` (SSG). Eventos en Markdown con frontmatter YAML, fuentes verificables y wikilinks para personas, organizaciones, cifras y referencias.

## Sitio

- <https://gobierno-vault.pages.dev/>

## Notas

- Sitio aún esta en desarrollo. Lo que implica constantes cambios, evolución y correcciones (o dejar abandonado).
- Sitio esta de momento con una carga fuerte en cuanto a lo que tacharia de *recency bias*. Idea es con el tiempo nivelar esto con `TAREAS/` y `EVENTS_INDEX.md` para que no sea asi.
- Se usa LLM para investigación/redacción, pero el formato Markdown/YAML es editable a mano.
- Para contribuir, ver `AGENTS.md` (guía para agentes/humanos) y `.agents/skills/content-model/SKILL.md#plantilla-copiable` (plantilla copiable). Reporta fallas o sesgo vía issue/PR.
- <https://xkcd.com/927/>
- Sitio web es eso, un sitio web. No una fuente de la verdad. Se RECOMIENDA siempre usar multiples fuentes respecto a eventos catalogados como noticias para asi obtener multiples puntos de vista/información.

## Características

- SSG Astro con `ClientRouter`, prefetch y transiciones.
- Contenido en `src/content/events/YYYY/MM/YYYYMMDD-N.md` con validación de frontmatter y wikilinks.
- Contenido en `src/content/people|organizations|topics|sources|cifras/*.md` (markdown puro, Obsidian, sin YAML monolito) + `src/data/` solo `colectivos.yaml`/`sectores.yaml`/`sueldos.yaml`.
- Wikilinks `[[people/id]]` `[[organizations/id]]` `[[sources/id]]` `[[cifras/...]]` `[[events/...]]` con plugin `remarkWikiLinks`.
- Timeline lazy, rail temporal, grafo de relaciones y TTS (Piper) en cliente.
- Catálogo local de prensa en `sitemaps/` (JSONL por medio/año, no commiteado) para búsquedas sin tocar la red.

## Estructura principal

- `src/content/events/` — eventos por año/mes.
- `src/content/people|organizations|topics|sources|cifras/*.md` — personas, orgs, temas, fuentes, cifras (markdown, 9046 archivos).
- `src/data/` — `colectivos.yaml`, `sectores.yaml`, `sueldos.yaml` (pequeños, no monolito).
- `src/lib/` — `registry.ts`, `queries.ts`, `extractEntities.ts`, `remarkWikiLinks.mjs`, `cabinet.ts`, etc.
- `src/components/` / `src/pages/` / `src/layouts/` — UI y rutas (`/`, `/events`, `/people`, `/gabinete`, `/sueldos`, `/llm.txt`).
- `.agents/skills/*/SKILL.md` — guías modulares por dominio (contenido, reglas, frontend, datos, build, gabinete, sitemaps, fuentes gubernamentales, redes, backup, tools).
- `sitemaps/` — `*.jsonl` (gitignored), `.cache/` (XML), `_manifest.json`, `README.md`.
- `scripts/` — `validate/validate.mjs` + `generate/` + `sitemaps/sync.mjs` + `extract/add-source.mjs` + `backup/backup.mjs` + `lib/` (ver `scripts/README.md`).
- `TAREAS/` — pendientes `PENDIENTES/YYYY.md` + `SEGUIMIENTO/YYYY.md` y `SEGUIMIENTO_INDEX.md` (anti recency bias).

## Comandos útiles

Usa **pnpm** (no npm). `pnpm install` primero.

- `pnpm run dev` — servidor de desarrollo.
- `pnpm run build` — `validate` + build estático (~1m40s).
- `pnpm run preview` — `wrangler pages dev dist`.
- `pnpm run deploy` — build local + `wrangler pages deploy dist --project-name gobierno-vault`.
- `pnpm run validate` — valida wikilinks, `medio`, mojibake/BOM y prose (falla antes del build).
- `pnpm run generate-index` — regenera `EVENTS_INDEX.md` + `README.md` › Estadísticas del vault.
- `pnpm run add-source -- <URL>` — genera `src/content/sources/<id>.md` (flags: `--append` crea `.md` sin colisión, `--catalog-only`, `--search <texto>` con `--medio`/`--fecha`).
- `pnpm run sitemaps-sync -- <medio>` — sincroniza catálogo desde sitemaps públicos.
- `pnpm run sitemaps-resync` — merge incremental diario + regenera índice y backup.
- `pnpm run sitemaps-index` — regenera `sitemaps/README.md` (resumen + tabla por medio) e `INDEX.jsonl`.
- `pnpm run sitemaps-backup` — empaqueta `sitemaps/sitemaps.gvault` (compacto lossless + Brotli; `--chunk-size 45` lo parte en `part1/2`).
- `pnpm run backup` — respaldo `.light.gvault` en `public/backup/` (commiteado).
- `pnpm run verify -- <archivo.gvault>` / `pnpm run restore -- <archivo.gvault> --dest <ruta>` — verifica/restaura.
- `node scripts/validate/validate-fuentes.mjs` — valida URLs de `.agents/skills/fuentes-gubernamentales/SKILL.md`.
- `pnpm run fetch-content -- <URL>` — cadena de mirrors (`r.jina` → `defuddle` → `paywallskip` → `archive` → `fetch-impersonate`).

## Ayudar con los respaldos (sin ser técnico)

El repo registra política/corrupción y podría desaparecer. El respaldo público `.gvault` en `public/backup/` (servido en `/backup/`) permite que sobreviva. **Ayuda guardando una copia.**

### ¿Qué son los `.gvault`?

Fotografías comprimidas (Brotli + SHA-256) del proyecto: `gob-vault-backup-...light.gvault` (contenido actual). Sin contraseña, públicos.

### Cómo ayudar (3 pasos)

1. **Descarga** desde `public/backup/` o footer del sitio (botón “Descargar respaldo”).
2. **Guarda** fuera de GitHub: USB, Drive, correo a ti mismo u otra persona.
3. (Opcional) **Verifica** con Node.js:

```javascript
node -e "const{readFileSync}=require('fs'),{createHash}=require('crypto'),{brotliDecompressSync}=require('zlib');const t=readFileSync(process.argv[1],'utf8'),a=t.lastIndexOf('===METADATA==='),n1=t.indexOf('\n',a),n2=t.indexOf('\n',n1+1),m=JSON.parse(t.slice(n1+1,n2)),c=Buffer.from(t.slice(n2+1),'base64');if(createHash('sha256').update(c).digest('hex')!==m.sha256){console.error('CORRUPTO');process.exit(1)}console.log('OK, integro:',m.kind,m.fileCount,'archivos')" nombre.gvault
```

`OK, integro` = bien; `CORRUPTO` = descarta y re-descarga. El `.gvault` trae estas instrucciones dentro.

## Convenciones de contenido

- Frontmatter con `titulo`, `fecha` (ISO 8601 UTC), `tipo` (14 valores), `tema` (IDs de `src/content/topics/*.md`), `creado`/`actualizado` (YYYY-MM-DD); opcionales `etiquetas`, `impacto`, `relaciones`, `svg_backup`.
- `tema` usa IDs de `src/content/topics/*.md`; `impacto` usa IDs de `src/data/colectivos.yaml`/`sectores.yaml` (excepción YAML).
- Fuentes inline `[[sources/id]]` al final de la afirmación, nunca en `## Referencias`.
- Personas/orgs/cifras/eventos con wikilinks; IDs desnudos `20260618-3` auto-enlazan.
- Prioriza fuente gubernamental directa (ver `.agents/skills/fuentes-gubernamentales/SKILL.md`) antes que prensa.

Ver `.agents/skills/content-model/SKILL.md#plantilla-copiable` (plantilla copiable) + `event-rules/SKILL.md` para detalle.

## Datos y entidades

- `src/content/people/*.md` — personas (`nombre`, `cargo`, `cargos[]`).
- `src/content/organizations/*.md` — organizaciones (`nombre`, `tipo`).
- `src/content/cifras/*.md` — cifras (`nombre`, `unidad_default`).
- `src/content/sources/*.md` — fuentes (`medio-YYYY-MM-DD-slug`, URL completa, `medio` exacto).
- `src/content/topics/*.md` — taxonomía de temas.
- `colectivos.yaml` / `sectores.yaml` — arrays planos.
- `sueldos.yaml` — montos y series de `/sueldos` sin hardcodear (resueltas vía `getPeopleRegistry`/`getSourcesRegistry`).

## Skills para agentes

`AGENTS.md` es el router liviano (≤300 líneas). El detalle vive en `.agents/skills/*/SKILL.md` y se carga bajo demanda:

- `content-model` — frontmatter/wikilinks/`svg_backup`/cifras en disputa/votaciones
- `event-rules` — 16 reglas, enforcement prose, ciclo `TAREAS`
- `frontend` — View Transitions, TimelineNav, grafo, filtros, TTS, Tailwind
- `data-yaml` — YAML, encoding, `WHITELIST_MEDIOS`
- `build-deploy` — build, validate, pnpm, wrangler
- `gabinete` — `cargos[]`, `cabinet.ts`, Cuentas Públicas `YYYY0601-1`
- `sitemaps` — catálogo, `rg -uu`, `MEDIA`, `sync/index/backup`
- `fuentes-gubernamentales` — Presidencia/ministerios/BCN/Cámara/Senado (anti-sesgo)
- `social-media` — Reddit/X/FB/IG/TikTok/YT + verificación imagen viral
- `backup` — `.gvault` público
- `tools` — mirrors, `fetch-content`/`fetch-impersonate`, PDF/Office/OCR, video, `rg`

Cada skill se auto-actualiza: si tocas su dominio, actualízala en la misma PR (ver `AGENTS.md`).

## Contribuir

1. Revisa `AGENTS.md` y `.agents/skills/content-model/SKILL.md#plantilla-copiable`.
2. Crea `src/content/events/YYYY/MM/YYYYMMDD-N.md` (N secuencial) copiando plantilla de `content-model`.
3. Agrega entidades/fuentes/temas en `src/content/people|organizations|cifras|topics|sources/*.md` o `src/data/colectivos.yaml|sectores.yaml` si faltan.
4. Consulta `sitemaps/README.md` y `rg -uu` antes de buscar en web; prioriza fuente oficial.
5. Ejecuta `pnpm run validate` y `pnpm run build` antes de PR.

## Recursos adicionales

- `.agents/skills/content-model/SKILL.md#plantilla-copiable` — plantilla copiable de evento.
- `AGENTS.md` — flujo interno y reglas.
- `EVENTS_INDEX.md` — índice auto-generado (y `README.md` › Estadísticas del vault).
- `.agents/skills/` — guías modulares.
- `sitemaps/README.md` — catálogo para editores (resumen, tabla por medio y canales).

<!-- AUTO-GENERATED:ESTADISTICAS:START -->
## Estadísticas del vault

> Generado por `pnpm run generate-index` (no editar a mano). Para el índice por evento ver `EVENTS_INDEX.md`.

**Total de eventos:** 2530

**Cobertura de fuentes:** 2068 de 2530 eventos con 3+ fuentes (462 requieren más fuentes para reducir sesgo)

**Eventos por año:**
- 2027: 1
- 2026: 2017
- 2025: 112
- 2024: 49
- 2023: 41
- 2022: 41
- 2021: 27
- 2020: 58
- 2019: 67
- 2018: 8
- 2017: 2
- 2016: 7
- 2015: 11
- 2014: 8
- 2013: 4
- 2012: 6
- 2011: 5
- 2010: 7
- 2009: 7
- 2008: 1
- 2007: 2
- 2006: 3
- 2005: 1
- 2003: 1
- 2002: 1
- 1999: 1
- 1998: 1
- 1988: 1
- 1987: 2
- 1983: 1
- 1982: 1
- 1981: 2
- 1980: 1
- 1977: 1
- 1976: 1
- 1975: 5
- 1973: 10
- 1972: 1
- 1971: 3
- 1969: 2
- 1965: 1
- 1960: 1
- 1957: 1
- 1954: 1
- 1951: 1
- 1945: 1
- 1939: 1
- 1923: 1
- 1922: 1
- 1921: 1

**Temas más frecuentes (Top 10):**
- Politica (879)
- Justicia (720)
- Economia (555)
- Gobierno y gestion presidencial (394)
- Defensa y seguridad (385)
- Derechos humanos (328)
- Administración pública (290)
- Proceso legislativo (261)
- Relaciones internacionales (216)
- Finanzas publicas (204)

**Tipos de eventos más frecuentes (Top 10):**
- accion (589)
- declaracion (365)
- investigacion (316)
- reaccion (225)
- resultado (217)
- publicacion (209)
- anuncio (169)
- fallo_judicial (161)
- entrevista (76)
- votacion (62)

**Entidades registradas:**
- Personas: 3256
- Organizaciones: 2093
- Cifras: 46
- Fuentes: 18058
- Temas: 82
<!-- AUTO-GENERATED:ESTADISTICAS:END -->

## Requisitos

- Node.js compatible con Astro 7.
- **pnpm** (`npm i -g pnpm` o `corepack enable`).
- `pnpm-workspace.yaml` requiere `onlyBuiltDependencies: [esbuild, protobufjs]` para `onnxruntime-web`.

---

Proyecto para capturar y navegar eventos de gobierno en Chile con datos estructurados y trazabilidad de fuentes.
