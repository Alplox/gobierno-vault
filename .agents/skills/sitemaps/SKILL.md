---
name: sitemaps
description: Catálogo local de sitemaps de prensa con JSONL, MEDIA, sync/index/backup y búsqueda con rg. Usa esta skill SIEMPRE al sincronizar sitemaps, al dar de alta un medio nuevo, al buscar con rg -uu en sitemaps/, al usar news-search o antes de cualquier búsqueda web para evitar fetch redundante, incluso si solo dice 'buscar en sitemaps' o 'agrega este medio al catálogo'.
---

## Qué es

`sitemaps/` en la raíz: catálogo de artículos de prensa (URL + fecha + título si existe)
extraído de los sitemaps públicos de cada medio. Layout: `sitemaps/websites/<slug>/`
(prensa, sitemaps XML) y `sitemaps/youtube_channels/<slug>/` (canales, yt-dlp).
Evita fetch/búsquedas web redundantes: el valor
está en la URL+fecha y, en los news-sitemaps, en el título real (últimos 2-3 días).
**NO guarda el cuerpo de los artículos.**

Formato JSONL, una línea por artículo:

```json
{ "u": "https://…", "d": "2026-09-26", "t": "título", "s": "news" }
```

`s:"news"` = título real del news-sitemap · `s:"slug"` = título aproximado derivado de la URL.

Los archivos se llaman `AAAA.jsonl` (anual) o `AAAA-MM.jsonl` (shard mensual; un año usa uno u otro, ver «Espacio en disco, shards e índice»).

**`t` puede faltar:** cuando `s:"slug"` y el título es exactamente el derivable de la URL, se omite para no duplicarlo. Todo lector debe reconstruirlo con `entryTitle()` de `scripts/sitemaps/jsonl.mjs`; nunca leer `e.t` directo. Los `<loc>` relativos se resuelven contra la URL del sitemap que los declara (al ingerir y en `sitemaps-repair`).

> **Handoff:** si cambias `MEDIA` en `scripts/sitemaps/media.mjs`, `CHANNELS` en
> `scripts/sitemaps/channels.mjs`, las rutas en `scripts/sitemaps/paths.mjs`, el formato JSONL o
> `scripts/sitemaps/{sync,index,backup,watchlist,youtube}.mjs`, actualiza este skill en la misma sesión.

### Regla clave: el catálogo NO se commitea

`sitemaps/*.jsonl`, `sitemaps/.cache/`, `sitemaps/sitemaps.gvault*` están en `.gitignore`
(un solo medio puede pesar cientos de MB). Lo que **sí** se commitea: los scripts de `scripts/sitemaps/`,
`package.json`, `sitemaps/_manifest.json` (estado de sync), `sitemaps/README.md`
(resumen + tabla completa por medio y canales) y la sección de stats de `README.md`.
Si clonás el repo, regenerá con `pnpm run sitemaps-sync -- <medio>`.

Excepción opcional: el snapshot público `.gvault` comprimido con Brotli se puede
publicar partido con `--chunk-size 45` (bajo el límite blando de 50MB de
GitHub) y restaurarse con `sitemaps-backup --restore`.

Ojo si trabajás en un clon o worktree: como los JSONL no están en git, los generadores
leen **lo que hay en disco** y producen resultados engañosos sin error —
`sitemaps-index` arma el `sitemaps/README.md` con el total de los medios presentes (casi
cero) y `sitemaps-watchlist` degrada filas que deberían quedar ✅ a 🟡. No es un bug, pero
no dejes ninguno de los dos commiteado desde un clon sin catálogo.

---

## Dar de alta un medio nuevo

Es la operación más frecuente. El orden importa: los pasos 1 y 6 son los que evitan el
trabajo que cuesta caro repetir.

1. **Elegir candidatos de las filas `⬜` de `TAREAS/tareas_sitemap.md`.** Un dominio que no
   aparece ahí ya está catalogado (✅) o ya se descartó (🔒). Es lo que evita dar de
   alta un medio dos veces.
2. **Sondear** con el script, que además cruza contra `MEDIA` y `SIN_SITEMAP`:
   ```bash
   pnpm run sitemaps-probe -- cahuquenesnet.cl tehuelchenoticias.cl
   ```
   Salida con código ≠ 0 si algún dominio ya está catalogado o ya fue descartado (y en ese
   caso imprime el slug o el motivo). Sale con `CANDIDATO` si algo responde, junto con la
   firma del CMS.
3. **Confirmar que hay artículos, no páginas**: abrir un sub-sitemap hijo y mirar que las
   URLs llevan fecha y slug (`/2026/09/26/titular/`), no `/categoria/…`. Un `urlset` de
   20-200 URLs sin fechas es páginas estáticas: se descarta. Además, **que el sitemap sea
   del dominio**: en hosting compartido el `/sitemap.xml` responde con el de otro medio (el
   conglomerado Estrella/Mercurio sirve `estrellaarica.cl` + `estrellaiquique.cl` desde
   `mercuriovalpo.cl`, `cronicachillan.cl`, `australvaldivia.cl`…), y un CMS con páginas
   autogeneradas devuelve miles de URLs tipo `/quality/version/<id>.shtml` sin un solo
   artículo. Si los `<loc>` no son del dominio sondeado, es un descarte, no un medio.
   Y al revés, **un sitemap enorme tampoco alcanza**: si las URLs son opacas
   (`/article/<uuid>`) y el urlset plano está topado (típico 5.000 locs) cubriendo
   uno o dos meses, es un agregador sin archivo — se descarta con la medición a la
   Dos sabores más que se confunden con un medio real: el **dominio estacionado**,
   que responde 200 con el sitemap de otro sitio (`radionueveveinte.com` → 2 locs de
   `foriamking.nl`), y el **fundo de contenido traducido**, un .cl con slugs en
   inglés y temas globales (`radiodelmar.cl` →
   `take-precautions-when-shopping-at-huge-malls-to-prevent-viruses`). En los dos
   casos el descarte se apoya en leer los locs, no en el código de respuesta.
   vista (Periodismo2: 5.000 locs = jun-sep 2026, el 66% en junio y casi todo
   deportes y mundo).
   Ojo también con los `alias`: dos dominios de la misma nota (p. ej. `eha.cl` y
   `elheraldoaustral.cl`) sirven el mismo sitemap → uno solo al catálogo.
4. **Agregar la entrada a `MEDIA`** en `scripts/sitemaps/media.mjs`, eligiendo la config
   según la receta de abajo, y comentando **por qué** esa config y no otra.
5. **Sincronizar**: `pnpm run sitemaps-sync -- <slug>`.
6. **Anotar en `SIN_SITEMAP` (`scripts/sitemaps/watchlist.mjs`) todo lo que se descartó**,
   con el motivo de lo que se verificó. Sin esta entrada la fila vuelve a `⬜` en la
   siguiente regeneración y el próximo agente re-sondea lo mismo. Escribí *qué
   comprobaste*, no "no sirve": `'/sitemap.xml responde 0 locs'`, `'wp-sitemap.xml solo
   declara posts-page, sin posts'`, `'DNS ENOTFOUND'`.
   Nunca anotes ahí un dominio que ya esté en `MEDIA`: sobra y da una nota contradictoria.
   **La clave es el dominio tal como aparece en la fila, no el que sondeaste**: sondear
   `pensiones.cl` y anotar `'pensiones.cl'` no marca la fila, que se llama `spensiones.cl`
   (mismo sitio, otro nombre de dominio). Pasa con alias y con erratas
   (`elmatutino.cl` vs `elmartutino.cl`, `ariamia.cl` vs `aricamia.cl`). Desde que existe
   el aviso, `sitemaps-watchlist` lista al final las claves de `SIN_SITEMAP` que no
   corresponden a ninguna fila: si aparece una, el descarte no se está aplicando
   —corrige la clave (con el motivo recién verificado, no el heredado) o bórrala si la fila
   ya no existe en el repo fuente.
7. **Regenerar índices**: `sitemaps-index` (README + MEDIOS), `sitemaps-watchlist`
   (filas ⬜→✅) y `generate-index` (EVENTS_INDEX + stats del README).
   Después, `node .agents/skills/sitemaps/scripts/check-markdown.mjs`: la bitácora se
   abre en el VS Code con markdownlint, y el markdown que genera `watchlist.mjs` tiene
   que salir limpio. Dos reglas del generador que hay que respetar al tocarlo: **toda
   tabla y todo encabezado necesitan línea en blanco arriba y abajo** (las fronteras de
   categoría se pegaban entre sí), y **el texto libre de las notas va envuelto en
   backticks si trae `<lastmod>` o una URL** — o se vuelve HTML inline y URL desnuda.
8. **Actualizar este skill** si el medio trajo una trampa que no está en la receta.

### Cruce con awesome-chilean-rss y reporte de faltantes

`sitemaps-watchlist` ya descarga el repo fuente por defecto, así que la bitácora se
mantiene sola. Para saber **qué hay de nuevo** y **qué le falta al repo**:

```bash
node .agents/skills/sitemaps/scripts/report-awesome.mjs --verificar --out TAREAS/reporte_awesome_chilean_rss.md
```

Dos trampas al leer ese reporte, ambas ya resueltas en el script:

- **"Sitios nuevos" solo cuenta los de prensa.** El repo también publica deportes,
  gaming, empleos, entretenimiento, tecnología y blogs personales, que el vault
  excluye por diseño: contarlos como "nuevos" infla el número y sugiere trabajo que
  no existe. El script separa `nuevos de prensa` de `fuera de alcance` en el
  resumen de stderr. Un 0 en el primero es la respuesta sana.
- **"Nuestros medios ausentes" necesita filtro de verdad.** El vault cita como
  `medio:` a X, Reddit, YouTube, Presidencia, Senado, INE, BCN, Diario Oficial y
  prensa internacional: ~420 dominios que no son objeto de un repo de RSS chileno.
  Sin filtrar, el reporte es inservible. El script aplica filtro de dominio
  (descarta redes sociales, organismos del Estado y TLDs del exterior: `.ec`,
  `.bo`, `.ar`…) y además clasifica cada candidato en `prensa` / `institución` /
  `internacional-otros`, porque un `.cl` no basta: un archivo nacional con feed
  tampoco es prensa.

El aporte al repo es la **sección 3 del reporte** (solo tipo `prensa` con feed
verificado), que es texto listo para issue. Los nombres salen de `MEDIA` y del
campo `medio:` de las fuentes, así que hay que revisar que coincidan con el nombre
editorial del repo antes de enviar. El reporte se commitea; el script no toca nada.

### Anti-duplicados

El alta es por **slug**, no por dominio: nada impide crear `lahora` junto a `la_hora`, y el

Cuando el dominio de la fila ⬜ es un **alias** del sitio real, el alta se hace con el
dominio verdadero y la fila del alias se cierra en `SIN_SITEMAP` con ese motivo.
Pasó con `radiosantiago.cl`, cuyo `robots.txt` declara el `wp-sitemap.xml` de
`eldiariodesantiago.cl`: al catálogo entró el segundo. Y con las estaciones de una
red, que sirven el sitemap de la casa madre (`fmstylo.cl` y `radiosregionales.cl` →
`patagoniaradio.cl`, cuyo índice mensual da ~7 locs por shard).

catálogo queda con el doble de archivos y dos fuentes de verdad. Si el dominio ya existe,
**mejorá el `includeRe` del slug existente y resincronizá** en vez de crear otro. Cuando el
run nuevo es un superconjunto del viejo (lo normal cuando el `includeRe` solo agregaba
shards), los JSONL nuevos se copian al directorio canónico y se actualiza `_manifest.json`.

**Al borrar un slug duplicado, revisá también `CATALOG_HOST_OVERRIDES` en
`scripts/extract/add-source.mjs`.** Ese mapa fija qué slug gana cuando dos slugs comparten
dominio; si la entrada sobrevive apuntando al slug borrado, `lookupCatalogUrl()` devuelve
`null` para **todas** las URLs de ese medio, en silencio: no hay error ni aviso, solo que el
catálogo parece vacío para ese medio. Si tras la consolidación el dominio queda con un solo
slug, la entrada sobra y hay que borrarla.

---

## Receta por CMS

| Firma | Endpoint | Config que funciona |
| --- | --- | --- |
| Yoast | `sitemap_index.xml` → `post-sitemap*.xml` | `articleOnly: true` |
| WP 5.5+ nativo | `/wp-sitemap.xml` | `includeRe: /wp-sitemap-posts-post-\d+\.xml$/i` + `articleOnly` |
| Wix | `/sitemap.xml` | `includeRe: /blog-posts-sitemap\.xml$/i` — **`articleOnly` NO sirve**: los artículos están en un CPT propio |
| Tema WP con sitemap paginado propio | `robots` → `/sitemap.xml` → `sitemap-index-1.xml` → `sitemap-N.xml` | `includeRe: /\/(?:sitemap-(?:index-)?\d+\|news-sitemap)\.xml$/i` (ver trampa 1) |
| Tema WP mensual | `/sitemap/YYYY/MM/sitemap-pt-post.xml` | `includeRe: /\/sitemap\/\d{4}\/\d{2}\/sitemap-pt-post\.xml$/i` |
| Arc XP | `sitemap-index` → `?from=N` | solo reciente; el `latest` no tiene historia |
| Prontus | `extra: …/sitemap_pags.xml` | `includeRe: /sitemap_pags_\d{6}\.xml\.gz$/i`; el `<lastmod>` es timestamp Unix |
| CMS propio por año | `sitemap{N}_{YYYY}.xml` | `includeRe: /sitemap\d+_\d{4}\.xml$/i`; `forceHttps: true` si el index trae `http://` |
| CMS propio mensual | `…/YYYY/MM.xml` | `dateFromSitemapPath: /…\/(\d{4})\/(\d{2})\.xml$/` (ver trampa 3) |
| Índice paginado de 100 | `news/{0,100,…}/sitemap.xml` | `includeRe` con sufijo del padre **opcional** (trampa 1) |
| El sitemap que declara el `robots.txt` es un stub | `/sitemap.xml` con 5-20 locs (la home y sus anclas) | apuntar al `/wp-sitemap.xml` aunque el robots no lo mencione: el probe prueba los 3 endpoints, y el stub no quiere decir que no haya artículos (Esperanza FM: 5 locs declaradas, 1.387 artículos en el wp-sitemap) |
| Urlset plano con páginas estáticas mezcladas | `/sitemap.xml` | `urlRe: /\/20\d{2}\/\d{2}\/\d{2}\//` + `locDateRe` (trampa 4) |
| WP 5.5+ **sin guiones bajos** | `/wp-sitemap.xml` | `includeRe: /wp_sitemap_posts_post_\d+\.xml$/i` — `articleOnly` no lo reconoce, y su índice cuelga 7 shards de `post_tag` de 1.000 locs cada uno |
| Índice propio de radio (`/sitemap/news/N/`) | el shard de noticias | sin `includeRe` si el `index` ya es el de noticias; ojo al `<lastmod>undefined</lastmod>` (trampa 15) |
| Sin fecha en el sitemap, fecha en el path del artículo | — | `locDateRe` con grupos YYYY/MM/DD (el día es opcional: si el path solo trae YYYY/MM queda día 01). Rango `(19\|20)\d{2}` si hay historia pre-2000 |
| Publica en hora local y el `lastmod` es el instante UTC | — | `preferLocDate: true` + `locDateRe`, y reconstruir con `--replace` (trampa 5) |

Las **trampas por medio ya catalogado** (bloqueos, fechas falsas, duplicados, volumen) están
en `references/medios.md` — cargalo al trabajar con un medio concreto.

---

## Trampas recurrentes

1. **El `includeRe` tiene que dejar entrar el índice padre, no solo sus hijos.** El filtro se
   aplica también a los sub-sitemaps que declara el índice raíz; si el patrón no matchea el
   padre, el sync lo descarta y baja 0 (o solo el news-sitemap) sin error visible. De ahí el
   grupo `(?:\/index)?` o `(?:\/\d+)?` opcional.
2. **Un patrón que permite un sub-sitemap no lo descubre: hace falta que algo lo declare.**
   El sync solo baja lo que aparece en `robots.txt` o en el índice raíz. Si el news-sitemap
   cuelga de otra ruta que el índice no lista, el `includeRe` lo permite pero nadie lo pide:
   hay que declararlo en `extra`. Y al revés, cambiar `index` por `robots` no siempre
   sirve: si la línea `Sitemap:` del robots apunta al índice raíz, el `includeRe` lo
   descarta por no ser un shard (trampa 1) y el medio baja 0.
3. **Ancla el patrón con `\/`.** Sin ella, `video-sitemap-1.xml` matchea `sitemap-1\.xml` y
   mete URLs de video en el catálogo.
4. **`<lastmod>` no siempre es la fecha del artículo.** Cuando el sitio regenera sus shards,
   el `lastmod` es uniforme y falso: se resuelve con `dateFromSitemapPath` (fecha del nombre
   del sub-sitemap) o `locDateRe` (fecha en el path del artículo). Precedencia de la fecha
   final: `newsDate` > `locDate` > `pathDate` > `lastmod`.
   **Cómo se comprueba en vez de suponerlo:** abrir 4-6 artículos del shard más grande y
   comparar su `datePublished` con el `<lastmod>` del sitemap. Si coinciden, el `lastmod`
   sirve; si el `datePublished` es anterior, el `lastmod` es `dateModified` y una oleada de
   retoques está falseando el archivo. Si además el path no trae fecha, **no hay arreglo
   posible**: mejor descartar el medio que catalogarlo con fechas corridas (pasó con
   `portalnacional.cl`, ~7.900 entradas de 2025 fechadas en 2026).
5. **`<lastmod>` en UTC vs. fecha local: el D+1.** Si el medio publica en hora local y su
   `lastmod`/`news:publication_date` es el instante en UTC, todo lo publicado después de las
   20:00 cae al día siguiente: ~12% de las entradas quedan fechadas D+1 y **el síntoma es
   invisible** (no hay error, solo fechas corridas). La fecha buena es la del path, que es la
   que declara el sitio en su `datePublished`. Para esos medios, `preferLocDate: true`
   invierte `newsDate` y `locDate`; después hay que reconstruir con `--replace`, porque un
   merge normal no corrige las fechas ya guardadas. El offset del `<lastmod>` dice si el
   medio cae en el caso: `2015-09-29T23:16:44-03:00` es la hora local declarada y no se
   corre; `2014-11-27T23:16:10+00:00` es el instante UTC y sí. Cuando el path no trae
    Verificado en Radio Comunicativa (Ovalle): un artículo con `datePublished`
    2014-01-01T22:08 quedó fechado 2014-01-02, y no hay arreglo porque su path solo
    trae `/YYYY/MM/`. Anota el caso en la config para que no se lea como bug.
   fecha no hay con qué corregirlo, y eso hay que dejarlo anotado en la config.
6. **`locDateRe` con `20\d{2}` pierde la prensa pre-2000.** Si el medio tiene historia
   anterior a 2000, el rango tiene que ser `(19|20)\d{2}`: con el patrón acotado al siglo
   XXI se descartan en silencio las décadas previas.
   Además, **los grupos 1 y 2 son el año y el mes, obligatorios**: `extractPairs` arma la
   fecha como `` `${g1}-${g2}-${g3 ?? '01'}` ``, así que un patrón que solo capture el año
   (`(20\d{2})\/\d{2}\/\d{2}`) no da error y guarda `"2019-undefined-01"` en todas las
   entradas, y uno con la alternancia dentro del grupo (`(19|20)\d{2}`) guarda `"19-04-01"`.
   El año completo va en el grupo 1: `((?:19|20)\d{2})`. Con el grupo 3 ausente el día cae a
   `01` a propósito (meses, no días). Chequeo rápido tras el sync: `rg -c 'undefined|^\{"u"[^\n]*"d":"[0-9]{2}-' sitemaps/websites/<slug>/` debe dar 0.
   **Y `--replace` no limpia las fechas corruptas**: reescribe los años presentes en el run
   y vacía los `YYYY.jsonl` sin entradas, pero solo vacía archivos que matchean `^\d{4}\.jsonl$`
   — y una fecha malformada genera justamente un `19-0.jsonl`, que sobrevive al rebuild (pasó
   con `lyd`: el `--replace` dejó las 15.415 entradas corruptas junto a las 15.415 buenas).
   Para reconstruir de verdad hay que **borrar `sitemaps/websites/<slug>/` primero** y resincar.
7. **Un urlset plano suele mezclar páginas y artículos.** `urlRe` filtra por patrón de URL;
   `articleOnly` y `includeRe` filtran por *nombre de sub-sitemap*, así que no ayudan en un
   urlset plano.
8. **`sitemapUrlDate` reconoce 3 patrones** en el nombre del sub-sitemap: `YYYY-MM-DD`,
   `DD-MM-YYYY` y `YYYY/MM`. Si tu medio los usa, el resync `--since` descarta los shards
   antiguos **por URL, sin descargarlos** — es lo que hace barato el resync incremental.
9. **El dedupe del run no bloquea el upgrade de títulos**: si una URL aparece primero sin
   título y después con título real, la segunda pasada mejora la entrada (`news` > `slug`).
   Por eso `+N nuevos` puede quedar muy por debajo del total.
10. **Un shard declarado que no existe** (por el tope de 2.000 posts de WordPress) responde
    con el HTML de la home → 0 locs. Es inofensivo, pero topa el catálogo.
11. **Un sync cortado se relanza con el mismo comando**: el caché en `.cache/` y el modo merge
    retoman sin pérdida.
12. **Un shard con fecha de regeneración** no rompe el sync, pero deja todas las entradas de
    ese shard con la misma fecha: para eventos históricos, buscar por slug.
13. **`robots.txt` o el índice pueden declarar el sitemap con `http://`** aunque el sitio
    sirva perfecto por https. Ocurre en WP/Yoast con plugin de seguridad mal configurado
    (visto en `partidoigualdad.cl`, cuyo `Sitemap:` y cuyo `sitemap_index.xml` apuntan a
    `http://` y los `<loc>` del shard salen ya en https). Síntoma: el sync baja 0 locs o
    errores de mixed content/redirect **sin** mensaje de descarte. Se arregla con
    `forceHttps: true`, no con cambiar el `index` a mano. Verificá antes con un
    `Invoke-WebRequest` al shard por https.
14. **El repo es mixto LF/CRLF, y eso rompe las ediciones por script**: un script que quite
    o agregue líneas con literales `\n` contra un archivo en CRLF no matchea nada y
    **no falla** — parece que trabajó y el cambio no existe (pasó al remediar 9 claves
    huérfanas de `SIN_SITEMAP` en `watchlist.mjs`). Antes de armar los literales,
    detectá el salto de línea: aquí `watchlist.mjs` está en CRLF y `SKILL.md` en LF.
    Lo mismo pasa con las tools de edición: su `oldString` tiene que traer el `\r\n`.
    Es el mismo motivo por el que el corpus de contenido es mixto y toda regex de
    frontmatter lleva `\r?`.
15. **`<lastmod>undefined</lastmod>` no rompe el sync: lo pierde en silencio.**
    `isoDate()` no matchea `"undefined"`, devuelve `null` y la entrada se salta
    (`if (!fecha) continue`). El medio entra al catálogo "con éxito" pero sin esas
    entradas, y no sale ningún aviso. Radio Polar anunciaba ~10.000 locs y dejó
    8.118: el 15% venía con el `lastmod` literal `undefined` y sin fecha en el path.
    **Compará siempre los locs que anuncia el sitemap con las entradas que
    quedaron escritas** (el resumen del sync y el conteo por año lo delatan): un
    No es un caso único: Futura FM (Talca) perdió 1.199 de ~9.400 locs por lo mismo.
    medio puede quedar con un tercio menos de lo prometido.
16. **Un `urlRe` también sirve para tirar las fechas falsas, no solo para elegir
    artículos.** El Marino (Pichilemu) tiene 422 locs con fecha anterior a 2000
    (`/1913/02/02/nuestros-propositos/`): son páginas institucionales con la fecha de
    fundación del diario, no artículos. Con un `urlRe` que exige `/20\d{2}/` quedan
    las 17.976 reales y el archivo arranca en 2000 en vez de 1907.
17. **Si `check-fechas` dice "el locDateRe no matchea ninguna URL", el arreglo no
    es relajar el patrón: es decidir qué fecha manda.** Con el path `/YYYY/MM/`
    (sin día) un patrón de 3 grupos nunca matchea, y cambiarlo a 2 grupos no
    arregla nada: baja **todas** las fechas a día 01. Si el `<lastmod>` es de
    publicación y trae el día real (Alto La Dehesa), lo correcto es quitar
    `preferLocDate` y `locDateRe` y quedarse con el `lastmod`.
18. **Mide shards del principio y del final, no solo los primeros.** Los shards de
    1.000 locs de un mismo tipo no vienen en orden de fecha, y medir solo los
    primeros 25 dio una lectura falsa de dos medios del lote Radio:
    radiocomunicativa parecía arrancar en 2025 con ~15.600 artículos y en realidad
    tiene 11.739 con archivo **2013→2026**; y radioactiva parecía un archivo de
    2009-2021 con un único artículo de 2026, cuando son 47 shards que cubren
    2009→2026. La profundidad real solo aparece mirando el último shard.
19. **Un 403 uniforme en los 4 endpoints suele ser el User-Agent, no el sitio.**
    `probe-sitemap.mjs` manda un UA largo de Chrome y hay WAFs que lo bloquean de
    forma reproducible: `www.fjguzman.cl` devolvía 403 en robots, sitemap.xml,
    sitemap_index.xml y wp-sitemap.xml, pero el mismo `/sitemap_index.xml` —el que
    el propio robots declara— responde **200 con 8 locs** con un UA corto
    (`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36`). El veredicto
    del probe era "sin sitemap útil" y el medio queda ⬜ para siempre. **Antes de
    anotar un descarte por 403, repetí la petición con un UA corto**: si el 403
    desaparece, el medio es catalogable y lo que se bloquea es el fingerprint.

---

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm run sitemaps-sync -- <medio>...` | robots → sitemap_index → sub-sitemaps → dedupe → JSONL por medio/año. Acepta varios medios en una llamada (evita el throttle y deja un solo `manifest.actualizado`) |
| `pnpm run sitemaps-resync` | Resync diario: merge incremental desde la `ultima_sync` de cada medio, más README y backup. Solo los medios ya presentes en `_manifest.json`; omite con aviso los slugs que ya no están en `MEDIA`. Flags: `--youtube` suma los canales YT guardados (segunda pasada sin ventana, que en canales se ignora), `--youtube-only` solo ellos |
| `pnpm run sitemaps-index` | Regenera `sitemaps/README.md` (resumen + tablas) e `INDEX.jsonl` |
| `pnpm run sitemaps-watchlist` | Regenera `TAREAS/tareas_sitemap.md` con el estado de cada sitio (✅ catálogo / 🟡 en uso / 🔒 sin sitemap / ⬜ pendiente) |
| `pnpm run sitemaps-probe -- <dominio>...` | Sondea candidatos y avisa si el dominio ya está catalogado o ya fue descartado (ver alta de medio) |
| `pnpm run sitemaps-backup` | Empaqueta el catálogo en `.gvault` (Brotli, compacto lossless) |
| `pnpm run sitemaps-cache` | Estadísticas del caché XML; `--prune --days N [--max-mb N] [--apply]` poda lo viejo (dry-run por defecto) |
| `pnpm run sitemaps-shard -- --medio <slug> [--min-mb N] [--apply]` | Parte un `AAAA.jsonl` grande en shards mensuales `AAAA-MM.jsonl` (verificado; dry-run por defecto) |
| `pnpm run sitemaps-repair -- [--medio <slug>...\|--all] [--relative-urls] [--drop-slug-titles] [--apply]` | Normaliza URL relativas y omite títulos derivables; idempotente, dry-run por defecto |
| `pnpm run news-search -- "<query>"` | RSS de Google News: resuelve IDs cifrados por batchexecute, luego título contra catálogo/vault; `--window` rompe el techo de 100 |

Flags de `sitemaps-sync`: `--all`, `--list`, `--fresh`, `--no-cache`, `--limit N`,
`--stale N`, `--no-delay`, `--delay N`, `--incremental`, `--replace`, `--since-last-sync`,
`--since YYYY-MM-DD` / `--days N`.

`--since`/`--since-last-sync` filtran los sub-sitemaps históricos por la URL y, si no llevan
fecha, por el rango del XML cacheado: no tocan entradas antiguas. Son incompatibles con
`--replace`, que sí reconstruye desde cero (úsalo solo para corregir fechas degradadas).

`--incremental` omite **sin leer** el XML cacheado capturado antes del inicio del run (solo
se re-parsea lo que expiró o se descargó en el run; un shard escrito por `expandIndex` en el
mismo run se parsea igual). El `robots.txt` se cachea con piso de 7 días aunque `--stale` sea
menor: cambia rara vez y el índice se revisa siempre.

`sitemaps-backup`: `--compact` (default, lossless verificado por SHA-256), `--bin`/`--text`,
`--chunk-size <MB>`, `--no-compact`, y para restaurar `--restore [src]` (auto-une las partes)
o `--join [src]`. La cabecera usa rutas portables, nunca absolutas (filtrarían el nombre de
usuario); `.gitattributes` marca los `.gvault` como binarios porque con `core.autocrlf` git
convertía LF→CRLF el payload y rompía el hash.

**Syncs en paralelo**: `main()` actualiza `_manifest.json` con lock entre procesos y
read-modify-write (escritura a temporal + rename atómico), así que dos syncos simultáneos no
pisan el manifest.

**Al agregar un medio a `MEDIA` no hay que tocar nada más**: los mapas `CATALOG_MEDIO_BY_DOMAIN`
/ `CATALOG_MEDIO_NAMES` de `scripts/extract/add-source.mjs` derivan solos de `MEDIA` vía
`mediaHosts()`. Si un dominio queda compartido con otro slug, fijar preferencia en
`CATALOG_HOST_OVERRIDES`; si el slug reemplaza a uno con datos, el viejo va a `*_LEGACY`.

---

## Espacio en disco, shards e índice

- **Caché XML (`.cache/`)**: es la carpeta más pesada y crece sin límite. No entra al `.gvault` y el JSONL ya guarda lo parseado, así que podar no pierde evidencia: solo obliga a re-descargar esos XML en un resync histórico. `pnpm run sitemaps-cache` muestra el desglose por antigüedad; `-- --prune --days 30` es dry-run y `--apply` borra. Conservar 30 días deja solo lo reciente y libera varios GB.
- **Shards mensuales**: `AAAA-MM.jsonl` para años gigantes. Todo lector usa `scripts/sitemaps/jsonl.mjs` (`listJsonlFiles`, `shardedYears`, `bucketKeyFor`) y **nunca** hardcodea `${año}.jsonl`. Un año está en un formato o en el otro, nunca en ambos: `sitemaps-shard` escribe temporales, verifica el total de líneas y solo entonces renombra y borra el anual. Con los tamaños actuales ningún archivo supera el umbral (default 50 MB), así que está disponible pero inactivo; `rg` no necesita cambios porque busca por contenido.
- **Escritura atómica**: `sync`/`youtube` escriben los JSONL con `writeFileAtomic()` (temporal + rename). Un corte a mitad ya no deja un archivo truncado. El append-only del merge (solo URLs nuevas al final) sigue siendo una escritura de líneas, no un reemplazo.
- **Reparación y títulos**: `pnpm run sitemaps-repair -- --all --relative-urls --drop-slug-titles` (dry-run) normaliza las `u` relativas y borra los `t` derivables. Es idempotente y escribe atómico. Tras correrlo, regenerar con `sitemaps-index`.
- **`sitemaps/INDEX.jsonl`** (gitignored, lo genera `sitemaps-index`): una línea por archivo con `{p,m,k,n,b,min,max,nt}` (ruta, medio, prensa/yt, líneas, bytes, fecha mínima/máxima, títulos almacenados). Lo consumen `add-source --search`, `news-search` y `coverage-audit` como prefiltro por fecha/medio; si un archivo no está en el índice se escanea igual (el índice puede estar atrasado).
- **Formato de URL**: el JSONL vivo guarda la URL completa a propósito (la interfaz de búsqueda es `rg`). Guardar solo el path tras una base por archivo ahorra ~25 bytes/línea, pero rompe la autosuficiencia de cada línea; el backup `.gvault` ya aplica esa compactación. Lo que sí se omite en vivo es el título derivable del slug (ver arriba).
- **Backup**: `sitemaps-backup` comprime por streaming (no concatena el catálogo en memoria) y excluye `.cache/`, los `.gvault*` y `INDEX.jsonl` (este último no es un JSONL de entradas y compactarlo lo vaciaría). El restore es byte-idéntico, incluido el formato sin `t`.

---

## Buscar en el catálogo (antes de buscar en la web)

```bash
rg -i --no-heading -uu 'secreto bancario' sitemaps/websites/theclinic/   # un medio
rg -i --no-heading -uu -g '*.jsonl' 'cerimedo' sitemaps        # todos
```

Dos flags no negociables: **`-uu`** porque los JSONL están gitignoreados y rg los respeta
(sin `-uu` devuelve 0 resultados *en silencio*), y **`-g '*.jsonl'`** al buscar en todo
`sitemaps/`, que excluye `.cache/` (XML crudo, varios GB).

`rg` no cambia con el formato actual: aunque `t` falte, las palabras del slug siguen en la
URL. Para acotar por fecha antes de escanear, `sitemaps/INDEX.jsonl` trae `min`/`max` por
archivo, y ya lo usan `add-source --search`, `news-search` y `coverage-audit`.

Medio real: `rg` ≈ 114 ms contra 37 s de `Get-ChildItem | Select-String` (~320×). Sin rg:
`grep -ih 'término' sitemaps/websites/<medio>/*.jsonl`.

**Trampas que dan falsos negativos** (caso estafa a joyería del 30-oct-2026, invisible para
los tres métodos iniciales y recuperada con búsqueda de navegador/Firecrawl):

- **Nunca truncar la salida del `rg`** (`| Select-Object -First N`, `| head`): `rg` emite por
  archivo y el corte deja fuera medios completos que van al final de la lista de paths.
  Para barridos por fecha, recorrer todos los `2026.jsonl` con un script que filtre por
  ventana y no corte la salida.
- **La fecha `d` del JSONL no siempre es la de publicación**: hay medios con fecha de shard
  mensual (Meganoticias: `d` = día 01 del mes) y medios con URL sin fecha (24horas.cl,
  latercera.com); filtrar solo por `d` o solo por fecha en la URL pierde notas. Cruzar
  ambas fuentes y, ante un medio con slug opaco, buscar por término sin exigir fecha.
- **Verificar que el directorio del slug exista** antes de buscar en él (`rg --files` o
  leer el directorio): un slug guessed mal con `2>$null` devuelve 0 hits en silencio.
- **`news-search` sin ventana solo ve ~2 días** (el RSS concentra ~84 de 100 ítems en los
  últimos 2 días): para hechos de semanas atrás usar siempre `--since/--to` o `--window`,
  y consultar por monto/modus/lugar, no por el nombre propio del imputado (los titulares
  policiales casi nunca lo nombran; la query por nombre devuelve 0 aunque la nota exista).
- **El websearch genérico no respeta `site:` ni `OR`** (devuelve ruido semántico, p. ej.
  «Santiago» de República Dominicana): escalar a `pnpm run search -- "<titular>" --site <dominio>`
  (o Firecrawl search con `includeDomains`, o DuckDuckGo HTML/lite con `site:`) antes de
  declarar «sin cobertura» y dejar un hecho en `TAREAS/` por falta de fuentes.

El catálogo da URL + fecha (+ título real en los news-sitemaps recientes), **no el cuerpo**:
después del match hay que leer la URL. Si el término no aparece o el medio no está, recién
ahí pasar a búsqueda online.

`sitemaps/README.md` es la lista de medios con su volumen y años; no la reproduzcas acá, se
desincroniza sola.

---

## `news-search` y la escalera para resolver una URL

Cuando el catálogo no cubre lo buscado (tema muy reciente, medio sin sitemap, JSONL
atrasado), el paso siguiente no es el websearch genérico sino
`pnpm run news-search -- "<query>"`: consulta el RSS de Google News (`hl=es-419&gl=CL`, sin
API key). **El feed entrega 100 ítems por query y `start`/`count` se ignoran**; de esos 100
solo ~54 son medios distintos y ~84 suelen concentrarse en los últimos 2 días.

Orden de resolución de la URL original (nunca se guarda la URL de Google):

1. `via:"google"` — ID `CBMi…`: GET al article page para `data-n-a-sg`/`data-n-a-ts`
   (copiando `hl`/`gl`/`ceid` del item) y un POST de `batchexecute` por lote de 10.
   Es por ID, no por título: en una query de 100 ítems resolvió 99/99.
2. `via:"catalogo"` — coincidencia de título contra `sitemaps/*.jsonl`.
3. `via:"vault"` — título contra `src/content/sources/*.md`.

Flags: `--since YYYY-MM-DD`, `--from YYYY-MM-DD`, `--to YYYY-MM-DD`,
`--window Nd|Nw|Nm`, `--medio <subcadena>`, `--limit N`, `--all`, `--json`,
`--no-resolve` (salta el paso 1). `--window` lanza una query por ventana con
`after:`/`before:` y dedupe por título+medio+fecha: es la forma de pasar del techo de 100
sin API key (3 ventanas ≈ 300 títulos). El resumen va a stderr con nº de resultados,
medios únicos, desglose de `via` y medios más repetidos; `--json` sigue siendo un array
limpio con el campo `via` añadido. Los `[SIN RESOLVER]` traen el comando sugerido.
Lo ya presente en el vault se oculta salvo con `--all`.

Escalera cuando eso no basta, en orden:

1. **`via:"catalogo"` / `via:"vault"` pueden apuntar al artículo equivocado**: la resolución
   es por título, así que un titular reutilizado devuelve la URL de otro mes. `via:"google"`
   viene del ID y no tiene ese problema. En los dos primeros casos, contrastar la fecha del
   ítem con la del slug y con el `Published Time` del fetch. No calza → tratar como no resuelto.
2. **News-sitemap en vivo del medio** (cuando el JSONL local va atrasado): leer el endpoint
   que declara `robots.txt` y buscar el `<loc>` cuyo `<news:title>` coincida. Funciona
   aunque el slug no sea adivinable. Los sub-sitemaps suelen ordenar por fecha, así que las
   2-3 primeras páginas cubren lo reciente. Ojo: un slug adivinado que da 301 a la home no
   es evidencia de nada.
   **BioBioChile: el news-sitemap que declara el robots está congelado en 2025 — el vivo es static/google-news-sitemap.xml** (~376 locs con la URL exacta de cada nota del día, incluidas las especiales bbcl-investiga). Fue la vía para localizar las notas del aluvión de Las Condes del 8-9-oct-2026 cuando el JSONL del catálogo apenas llegaba al 30-sep. Otros endpoints vivos verificados oct-2026 para esa misma cobertura (todos salen del `robots.txt` de cada medio): **Meganoticias** `sitemaps/sitemap-news.xml` más el mensual `sitemaps/content-noticias/sitemap-YYYY-MM.xml` (~660 URLs de oct-2026 con `<lastmod>`); **CNN Chile** `/_files/sitemaps/sitemap_news.xml` (200 locs con `<news:publication_date>` en UTC — restar 3 h para la fecha local); **Cooperativa** `noticias/sitemap_news.xml` (301 locs con título y fecha `-03:00`); **El Mostrador** `sitemap.xml` plano (~100 locs con fecha en el path). **Universidad de Chile** (`radio.uchile.cl`) no tiene `sitemap-news.xml`, pero su índice Yoast sí lista el último `post-sitemapNNN.xml` con las notas del día (oct-2026: `post-sitemap110.xml`); El Desconcierto y El Dínamo no exponen sitemap útil y su URL exacta solo sale por `websearch` del titular.
3. **`websearch` con el titular entre comillas** (y `site:` si hace falta). Es el sustituto
   cuando DDG bloquea: `html.duckduckgo.com` respondió 403 en sep-2026, pero `websearch`
   recuperó las URL exactas de T13, El País, Mala Espina y Chilevisión. Sin DDG, la forma
   HTML (`<https://html.duckduckgo.com/html/?q=>`) trae los resultados en `uddg=<URL
   codificada>`; `lite.duckduckgo.com` no resuelve DNS desde esta red.
4. **Sharding de sitemap en vivo**, cuando el news-sitemap ya rotó pero el mes sigue
   disponible: shards mensuales o de archivo (`Perfil` `sitemap/archive/YYYY/MM`,
   `Infodefensa` `sitemap/month/YYYYMM`, Meganoticias `…/content-noticias/sitemap-YYYY-MM.xml`).
   El video-sitemap de Meganoticitas sirve para encontrar la nota *de video* de una
   entrevista, que suele tener versión artículo con IDs contiguos.
5. **`sitemap.xml` plano del medio**, cuando todo lo anterior falla y el día es muy
   reciente: varios medios y El Mostrador exponen un `sitemap.xml` con las ~200-300 URLs
   del día y la fecha ya en el path (`/noticias/pais/AAAA/MM/DD/slug/`). Oct-2026: con
   `news-search` devolviendo `[SIN RESOLVER]` para cuatro notas del 02-oct (BioBioChile,
   Canal 9, La Tercera), el `sitemap.xml` de El Mostrador entregó el slug exacto de una de
   ellas en un solo fetch; el de The Clinic responde 403 en `sitemap.xml`, pero su
   `sitemap_index.xml` lista los shards y hay que abrir los `post-sitemapN.xml`. Conviene
   filtrar por `/AAAA/MM/DD/` en los `<loc>` porque los shards también traen años anteriores.

Límites conocidos: el doble base64 de `rss/articles/CBMi…` no contiene la URL; se resuelve
con la firma del article page vía `batchexecute`, con el `ceid` del item (si se usa otro,
Google responde `null`). Si el endpoint cambia, `news-search` cae al match por título y deja
`[SIN RESOLVER]`. GDELT no responde desde esta red.

---

## Canales de YouTube

Los canales de YouTube de los medios viven en el mismo catálogo (`sitemaps/youtube_channels/yt_<slug>/`,
mismo JSONL, mismo `rg -uu -g '*.jsonl'`), pero **no son sitemaps XML**: el RSS de
YouTube (`feeds/videos.xml`) devuelve 404 incluso para canales vigentes, así que el sync
va por `yt-dlp --flat-playlist` (`scripts/sitemaps/youtube.mjs`, ya instalado).

Entrada en `CHANNELS` (`scripts/sitemaps/channels.mjs`, ver `yt_t13`) — viven ahí y
no en `MEDIA`, porque los mapas de dominios (`mediaHosts()`, watchlist, probe,
news-search) asumen sitemaps XML y un canal no es un dominio:

```js
yt_t13: {
  nombre: 'Teletrece (YouTube)',
  tipo: 'youtube',  // sync.mjs delega en youtube.mjs; mediaHosts() los excluye
  channel: '@T13_cl',  // handle real (NO @teletrece: sin tab de videos; NO @t13: 404)
  channelId: 'UCsRnhjcUCR78Q3Ud6OXCTNg',  // cacheado
  tab: 'videos',  // string o array: 'videos' | 'streams' | 'shorts'
},
```

`tab` acepta **array** para recorrer varios: `tab: ['videos', 'streams']` (el caso de
`@Presidencia_cl`, donde `/videos` tiene 11 y `/streams` 186). Cada tab se sincroniza
en secuencia con la doble pasada habitual.

Comandos (mismo `sitemaps-sync`, flags propios):

```bash
pnpm run sitemaps-sync -- yt_t13                    # sync completo (merge, nunca borra)
pnpm run sitemaps-sync -- yt_t13 --playlist-end 200 # prueba acotada (no avanza ultima_sync)
pnpm run sitemaps-sync -- yt_t13 --exact 50         # fecha real de los 50 más antiguos
pnpm run sitemaps-sync -- yt_t13 --exact-id a1b2c3,d4e5f6  # videos puntuales a citar (solo si YA están en el catálogo: si no, el sync avisa "no está en el catálogo" y hay que sincronizar el canal antes)
pnpm run sitemaps-sync -- yt_t13 --no-date-fetch          # no rescata fechas faltantes
```

`pnpm run sitemaps-resync` los salta salvo `--youtube` / `--youtube-only` (refresh bajo demanda, no diario), y
`pnpm run sitemaps-sync -- --all` cubre solo la prensa (los canales van explícitos).
En `sitemaps/README.md` salen en tabla propia, no mezclados con la prensa.

Marcadores de fecha: `s:"yt"` = estimada del tab, `s:"yt-exact"` = real verificada.

- **La fecha del tab es una estimación** (texto relativo "hace N meses" vía
  `youtubetab:approximate_date`): exacta en lo reciente, error creciente en profundidad
  (1 día a 20 videos, 5 a 100, 11 a 500, 28 a 2.500). Para citar un video viejo, `--exact`
  primero (~1.25 s por video).
- **Probe siempre con el mismo extractor-arg del sync.** Sin
  `youtubetab:approximate_date`, `/streams` devuelve `timestamp: null` y parece un tab
  sin fecha; con él, trae fecha. Antes de concluir "este tab no se puede indexar",
  replicar el comando real: `yt-dlp --flat-playlist --extractor-args
  "youtubetab:approximate_date" --playlist-end 2 -J <url>`.
- **Rescate de fechas**: si aun así quedan entradas sin fecha tras la doble pasada
  (tabs raros, shorts, estimaciones que no parsean), el sync las recupera con un fetch
  por video (`--print '%(id)s|%(upload_date)s|...'`, lotes de 100) y las marca
  `s:"yt-exact"` porque la fecha ya es real. Cuesta ~1.25 s por video, así que solo
  corre en un sync completo y solo sobre los que faltaban; `--playlist-end` y
  `--no-date-fetch` lo saltan.
- **Sin `youtube:lang=es` los títulos salen auto-traducidos al inglés** y el `rg` en
  español no matchea. Pero con `lang=es` el tab pierde las fechas (las relativas vienen en
  español y no se parsean): por eso el sync hace doble pasada (fechas + títulos, join por
  id). Los dos `--extractor-args` van como flags separados; con `;` en uno solo el segundo
  extractor no lo recibe, sin error visible.
- **La pasada `lang=es` puede fallar sola y es transitoria** (`unable to extract yt
  initial data`). El sync no aborta: sigue y loguea `N con titulo EN (fallback)`, que
  es la señal de que ese canal quedó con títulos inglés y por tanto **no sirve para
  `rg` en español**. Se corrige re-sincronizando: el merge actualiza el título en
  sitio cuando la pasada ES trae uno distinto, sin tocar la fecha (una `yt-exact` no
  vuelve a ser estimada). El log distingue el tipo: `177 mejorados (177 solo de título)`.
- **Anti-bot**: si yt-dlp devuelve 429 o "sign in to confirm", el run aborta sin escribir
  nada (nunca un parcial silencioso) y `ultima_sync` no avanza.
- **Progreso**: cada pasada del tab loguea inicio/fin con conteo y tiempo, más heartbeat
  cada 45 s (`en curso, X transcurridos`) mientras yt-dlp descarga; ver esa línea es
  espera normal, no cuelgue. En corridas batch `sync.mjs` marca `[i/N]` por medio.

### Cómo encontrar canales: IDs curados, nunca handles adivinados

**No deduzcas el handle del nombre del medio.** Sondeo de 41 candidatos sobre los medios
más citados del vault: la mayoría no existe, varios existen pero **sin tab de videos**
(`@Emol`, `@cooperativa`, `@senadochile` — mismo error que `@teletrece`), y cuatro resuelven
a **canales de personas**: `@telesur` → "Carlos Javier San Juan Pagola", `@el_ciudadano` →
"Carlos Esparza", `@elmerino` → un canal con un video ("De fiesta Con mis amigos"). Otros dos
tienen el nombre correcto y el contenido equivocado: `@Camaradediputados` son `.avi` de 1979,
`@diputadoschile` son trabajos de colegios.

La fuente que sí funciona es la **curaduría comunitaria** de canales
[Alplox/json-teles](https://github.com/Alplox/json-teles) — directorio IPTV, ~199 canales
chilenos con su `channel_id` por país. **No la copies al repo**: se desactualiza en silencio
respecto del upstream. Se consulta directo y ya:

```bash
curl -sL https://raw.githubusercontent.com/Alplox/json-teles/main/countries/cl.json -o tmp/cl.json
# filtrar por categoría: news | legislative | general
node -e "const c=require('./tmp/cl.json').channels.filter(x=>x.youtube&&['legislative','news'].includes(x.category));c.forEach(x=>console.log(x.name,x.youtube))"
```

Trae las categorías que importan al vault: `legislative` (Senado, Cámara, Poder Judicial,
Tribunal Constitucional, Servel), `news` y `general` (regionales y TVs nacionales).

Por eso el registro acepta **`channelId` sin `channel`**: el ID es lo estable y es lo que dan
las curadurías. Igual hay que **verificar el canal real, no solo que el ID resuelva** — mirar
`channel` y 2-3 títulos con `yt-dlp --flat-playlist -J`, porque un ID válido puede apuntar a
otro emisor. Casos donde el nombre difiere del medio: la Cámara es "Diputadas y Diputados de
Chile" (24.651 videos) y el Senado "TVSenado Chile" (14.316).

---

## Sitios sin sitemap: fetch directo bajo demanda

No se pueden agregar al catálogo; se leen con fetch/defuddle cuando hacen falta.

| Sitio | Estado |
| --- | --- |
| `bomberos.cl` | Joomla sin sitemap XML (todas las variantes OSMap/JMap/XMap dan 404). Su `/mapa-del-sitio` es HTML y solo lista estructura institucional, no los artículos (que viven en `/contenidos/<slug>`) |
| `camara.cl` | `sitemap.xml` responde 403 (WAF) incluso con User-Agent de navegador |
| `t13.cl` | Drupal `simple_sitemap` con una sola URL: la home |
| `chvnoticias.cl` | Todos los endpoints devuelven el HTML de la home |
| `pjud.cl`, `ssff.cl` | `robots.txt` 404, sin variantes |
| `bcn.cl` | Tiene sitemap, pero de portal: ~70k sub-sitemaps de normas LeyChile, no prensa |
| `puntofinal.cl`, `lediplomatique.cl`, `indh.cl`, `interferencia.cl` | Inaccesibles o bloqueados desde esta red al momento de verificar |

Los descartes de sitios de la watchlist están en `SIN_SITEMAP`
(`scripts/sitemaps/watchlist.mjs`) con su motivo, que es lo que produce la fila 🔒.

## Cobertura histórica

- **emol** es el más profundo: ~1999 en adelante (27 años). Lo sigue **La Segunda**:
  2000→hoy con hueco 2017-2021 (~903k artículos, fecha a nivel de mes).
- **elciudadano** llega a ~2004; biobiochile, radio_uchile y el_periodista a ~2008.
- **senado** tiene URLs desde ~2013 pero `lastmod` de migración (masa en 2024): buscar por slug.
- **Los medios grandes no llegan a pre-2009, pero algunos regionales sí**, porque su sitemap
  incluye el archivo digitalizado. `diarioelmarino` (Pichilemu) llega a **1907** con
  artículos de 1907, 1917 y 1944. Ojo con esos años antiguos: el slug viene de una
  digitalización con typos (`/1907/09/18/a-llico/`), así que sirve para **buscar por año o
  tema, no para citar textualmente**. Chequeá `sitemaps/README.md` (columna Años) antes de
  asumir que una fecha es huérfana.
- **Para lo que sigue faltando**, usar Memoria Chilena / BND (hemeroteca digitalizada desde
  1811), Diario Oficial (PDFs desde 1875), BCN Historia Política Legislativa y LeyChile
  (normas desde 1739), todos fetch-on-demand como fuente institucional.

---

## Archivos relacionados

| Archivo | Qué buscar ahí |
| --- | --- |
| `sitemaps/README.md` | Resumen + lista completa de medios con slug, sitemap, filtro, artículos y años, y canales de YouTube (generada) |
| `sitemaps/README.md` | Resumen del catálogo por medio (generada) |
| `sitemaps/_manifest.json` | `ultima_sync`, artículos y años por medio (generada) |
| `TAREAS/tareas_sitemap.md` | Estado de cada sitio de la watchlist: ✅ / 🟡 / 🔒 / ⬜ (generada) |
| `scripts/sitemaps/jsonl.mjs` | Formato JSONL: `JSONL_RE`, `listJsonlFiles`, `shardedYears`, `bucketKeyFor`, `entryTitle`, `writeFileAtomic`, `readCatalogIndex` |
| `scripts/sitemaps/media.mjs` | Config de cada medio, con el porqué de cada `includeRe` |
| `scripts/sitemaps/channels.mjs` | Registro `CHANNELS` de canales YouTube (no van en `MEDIA`) |
| `scripts/sitemaps/paths.mjs` | `medioDir(slug)`: resuelve `websites/` vs `youtube_channels/` |
| `scripts/sitemaps/watchlist.mjs` | `SIN_SITEMAP`: descartes con su motivo |
| `references/medios.md` | Trampas por medio (bloqueos, fechas falsas, duplicados) |

## Scripts propios del skill

| Comando | Qué hace |
| --- | --- |
| `pnpm run sitemaps-probe -- <dominio>...` | Sondea candidatos: parsea el `robots.txt`, prueba los endpoints estándar, cuenta `<loc>`, reconoce el CMS y **avisa si el dominio ya está en `MEDIA` o ya fue descartado**, con el slug o el motivo. Sale con código ≠ 0 si hay conflicto |
| `node .agents/skills/sitemaps/scripts/check-fechas.mjs [slug...]` | Audita que la fecha guardada de cada artículo sea la de su URL, en todos los medios con `locDateRe` (o los slugs indicados). Es la forma objetiva de detectar las dos fallas de fecha silenciosas: `lastmod` de migración y desfase D+1 por huso horario. 100% de coincidencia es lo esperado; si falla, el arreglo casi siempre es `locDateRe` o `preferLocDate` + `--replace` |
| `node .agents/skills/sitemaps/scripts/check-markdown.mjs [<archivo.md>...]` | Revisa los markdown **generados** contra las reglas de markdownlint que marca el VS Code: MD058/MD022 (tablas y encabezados sin línea en blanco alrededor), MD033 (el `<lastmod>` de un motivo de `SIN_SITEMAP` se interpreta como etiqueta HTML), MD034 (URL desnuda), MD012. Sin argumentos revisa `TAREAS/tareas_sitemap.md` y `sitemaps/README.md` |
| `node .agents/skills/sitemaps/scripts/report-awesome.mjs --verificar` | Cruce en las **dos direcciones** con awesome-chilean-rss: qué sitios del repo la bitácora todavía no evaluó, y qué medios del catálogo o citados en `src/content/sources/*.md` el repo no lista. Con `--verificar` busca `/feed/`, `/rss/`, `/rss.xml`, `/feed/atom.xml`… en cada candidato y separa los que responden con un feed real de los que no. Genera el reporte para devolver al repo (`--out`). Usa el clon hermano `../awesome-chilean-rss` o `--fuente <dir>` |

Los tres son de solo lectura: no escriben nada en el repo.

Los evals de este skill viven en `.agents/skills/sitemaps-workspace/` (gitignoreado):
`setup.mjs` crea un worktree por config con la versión nueva y la anterior del `SKILL.md`,
`grade.mjs` corre las aserciones objetivas, `restructure.mjs` ordena los informes para el
viewer de `skill-creator`, `aggregate.mjs` arma el benchmark y `cleanup.mjs` borra los
worktrees. Reejecútalos cuando cambie el skill y quieras comprobar que no dejó de cubrir algo.
