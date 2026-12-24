---
name: social-media
description: Reacciones comunitarias y verificación de imágenes/audios virales en Reddit, X, Facebook, Instagram, Threads, TikTok, YouTube, Telegram, Bluesky y Mastodon. Usa esta skill SIEMPRE al documentar reacciones ciudadanas, extraer comentarios o verificar imagen/audio viral, incluso si solo dice 'agregar reacciones'.
---

## Fuentes de redes sociales: metodologia para "reacciones comunitarias"

> **Handoff:** si descubres un nuevo método de búsqueda, cambias la extracción de comentarios, o calibras verificación de imágenes/audios virales, actualiza este skill en la misma sesión.

**Un solo tweet/post de un usuario NO es una "reaccion comunitaria".** Las redes sociales (X, Reddit, Facebook, Instagram, TikTok, YouTube) son **siempre complementarias o punto de partida**, nunca fuente unica de un dato (regla general del vault). Cuando un evento documenta reacciones ciudadanas, el segmento debe reflejar el debate real: **opiniones variadas, de usuarios distintos y de plataformas distintas, con puntos de vista de distinto signo** (criticos y defensores). Si solo existe la opinion de un usuario, NO titular el segmento "Reacciones comunitarias": se registra como opinion de ese usuario (ej. "El hilo de Usuario Jose"), con sus datos verificados contra fuentes oficiales/prensa y marcando como interpretacion no verificada lo que no se pueda confirmar.

### Reglas para documentar reacciones de redes sociales

1. **Reunir 2+ plataformas cuando existan** (X + Reddit r/chile + Facebook + Instagram): cada plataforma se registra como fuente propia en `src/content/sources/*.md` (`tipo: red_social`/`redes`, `medio: Reddit r/chile` / `Facebook` / etc.).
2. **Citar comentarios con su texto literal, usuario y puntaje/reacciones** cuando esten disponibles (ej. "'Gobierno de KidZania' (Motamatulg, 188 puntos)"), para que el lector vea la representatividad relativa de cada opinion. Extraer los comentarios mas votados y tambien voces de la vereda opuesta (los de bajo puntaje negativo tambien documentan el disenso). **Prohibido parafrasear sin mostrar la cita**: resumir lo que dicen sin transcribir cómo lo dijeron incorpora el sesgo del editor. Cada postura reseñada lleva su entrecomillado literal, **siempre textual exacto y completo: prohibido `[...]`** (corrección del usuario sep-2026: recortar con `[...]` filtra el mensaje y deja una versión manipulada). Si un comentario es muy largo, se cita íntegro o se elige otro comentario completo — nunca una versión cortada. Las marcas propias del medio citado (ej. el `(…)` con que la prensa indica un segmento omitido del discurso) sí se reproducen tal cual, porque son parte del texto fuente, no edición del agente. La misma regla rige para citas de prensa y autoridades en cualquier evento.
3. **Verificar los datos que plantean los usuarios** contra fuentes oficiales o prensa (BCN, SUSESO, tribunales, medios) y marcar explicitamente lo que no fue verificado (ej. "acusacion de IA no verificada por prensa, se registra como complementaria").
4. **No mezclar la opinion del autor del hilo con la reaccion comunitaria**: el post original del usuario es el punto de partida; los comentarios de OTRAS personas son la reaccion. Citar ambos por separado.
5. Si una afirmacion viral requiere validacion y no se resuelve, registrarla en `TAREAS/` (⬜ pendiente) en lugar del body.
6. **Toda fuente de redes sociales debe declarar su ROL en el evento**: nunca se agrega "porque si". Al citar un post/hilo/comentario complementario, la nota de `src/content/sources/*.md` debe explicar que aporta y el body lo muestra con el contenido mismo (voces, puntaje, framing). Roles validos como criterio de evaluación —no como etiqueta literal en prosa (no escribir `(rol c)` ni `como complemento (rol X)` en el evento): (a) **permite verificar/validar un dato** que el post plantea (verificado contra BCN/SUSESO/tribunales/prensa — ej. los datos historicos del hilo de niñez); (b) **plantea un punto que la prensa no cubre** (ej. la cita del articulo 1° de la Constitucion en el debate del plan de seguridad, que los noticieros no mencionaron); (c) **documenta la reaccion ciudadana / opinion publica** con voces variadas de plataformas distintas; (d) **muestra la viralizacion de un tema** y su framing; (e) **aporta un desglose/analisis que la cobertura de prensa no detallaba** (ej. el desglose de cuenta propia de CLAPES UC difundido por Merken). Si un post no cumple ninguno de estos roles —o repite exactamente lo que ya cubre la prensa sin anadir nada—, NO agregarlo como fuente, **pero nunca justificar la exclusión con un párrafo meta-editorial en el body** (`No se agregan como fuentes...`, `complementarios por definición`, `Matiz sobre sesgo`). La justificación va al resumen entregado al usuario (él redacta el commit — el agente nunca commitea), no al evento (ver `content-model.md` → Prohibido contenido meta-editorial y `event-rules.md:13`).

### Formato de reacciones comunitarias: lista de citas, sin síntesis

Cada comentario se registra como un ítem de lista con su texto literal y su atribución:

```markdown
- «texto exacto del comentario» (u/usuario, 31 puntos).
  - «respuesta exacta» (u/otro, 9 puntos, respuesta).
```

- **Sin narrativa entre comentarios.** No intercalar frases que interpreten, agrupen o reformulen el conjunto («los comentarios se burlaron de…», «en general rechazaron…», «discutieron la apatía más que la emergencia»). La frase de entrada, si existe, solo identifica plataforma, hilo o post y entrega la fuente; nunca caracteriza las opiniones.
- **Sin resumen conjunto.** No reemplazar varios comentarios por una paráfrasis ni presentar una síntesis propia como si fuera el contenido del hilo. Si se quiere reducir, se eligen menos comentarios completos, nunca se recortan ni se funden.
- **Texto intacto.** Se conservan ortografía, mayúsculas, puntuación, errores y emojis. No se corrigen ni se normalizan.
- **Íntegros.** Nada de `[...]`, elipsis agregadas o cortes. Si el comentario es largo o multilínea, va completo como blockquote bajo su ítem; si no cabe, se elige otro comentario completo.
- **Jerarquía real.** Las respuestas se anidan bajo el comentario al que responden y se marcan como respuesta; no se mezclan en una sola cita ni se atribuyen al autor del post.
- **Autor del post separado.** La opinión del autor del hilo se registra aparte de los comentarios.
- **Métricas tal cual.** Puntos, me gusta o vistas se copian de la captura con su fecha o momento de captura; no se estiman ni se omiten si estaban disponibles.
- **Criterio de orden explícito.** Si se ordena, se dice (por puntaje, por fecha) y se aplica uniforme; no se reordena para construir un arco.

### Qué hacer cuando el usuario entrega clippings de Reddit/X/Facebook para verificar

Si la tarea trae clippings de redes (ej. hilos de r/chile/r/RepublicadeChile con comentarios y puntajes) para "verificar y agregar a eventos", no basta con decir "ya cubierto por prensa, no se agrega":

- **Evalúa el rol (c) en primer lugar**: ¿los comentarios aportan voces variadas con puntajes que documentan la reacción ciudadana / polarización / framing que la prensa no cubre con ese detalle? Si sí —aunque el dato factual ya esté en prensa—, **sí cumple rol (c)** y debe documentarse con sección `## Reacciones comunitarias` (variadas, distinto signo, con usuario y puntaje) y fuentes `tipo: redes` en `src/content/sources/*.md`. Es el caso típico de hilos con 100+ comentarios que viralizan una nota: la reacción misma es el dato complementario.
- Solo si el hilo no aporta voces distintas, ni framing, ni dato adicional —repite literal el titular sin comentarios sustantivos— se puede omitir, **sin dejar rastro en el body**. Registra la decisión en el resumen entregado al usuario para su commit (`"Reddit X omitido: repite titular sin reacción sustantiva"`).
- Nunca usar el body para explicar por qué se omitió una red social.
- Verificar texto y fecha contra la URL real antes de citar (FxTwitter en X, yt-dlp en YouTube): un clipping puede pegar el texto o el autor de otro post en la URL equivocada (incluidas transcripciones de video) o adelantar la fecha de subida. Citar el texto y la fecha verificados y anotar el desajuste en `notas` de la fuente. Las leyendas sueltas al final de un clipping también pueden pertenecer a otro post del lote: verificar el medio y atribuirlas a su URL real antes de registrar un lead.

### Backend opcional de búsqueda ampliada: `last30days`

Cuando los clippings entregados, los mirrors y la búsqueda directa no basten para reconstruir una reacción, `last30days` puede ampliar la búsqueda a **Reddit, X y YouTube**. Es un backend de captura, no una autoridad editorial: no reemplaza las reglas de este archivo, la verificación oficial ni la selección de voces.

```bash
# Instala una copia fijada y aislada de last30days v3.25.0 bajo .tools/ (gitignored).
pnpm run social-search -- --setup

# Preflight: confirma Python, fuentes disponibles y cookies desactivadas.
pnpm run social-search -- --check

# Búsqueda normal; stdout es JSON y no escribe eventos/fuentes en el vault.
pnpm run social-search -- "reacciones a la declaración" --days 30

# Reddit/X dirigidos:
pnpm run social-search -- "tema" --subreddits <lista> --x-handle <usuario>
```

El wrapper `scripts/social/last30days-search.mjs` aplica por defecto solo `reddit,x,youtube`, `--no-browser-cookies`, `--web-backend=none`, salida `--emit=json --json-profile=raw`, sin `--store`, sin `--publish` y con `LAST30DAYS_CONFIG_DIR` vacío. X solo aparece si el proceso ya dispone de una credencial/API configurada; no se extraen cookies del navegador. No ejecutes el setup nativo de `last30days`: puede instalar CLIs adicionales, escribir configuración global e introducir credenciales fuera de este wrapper.

**Cuándo usarlo:** después de agotar el material entregado y los métodos directos de este skill, cuando falten comentarios, una segunda plataforma, posts propios de una autoridad o contraste comunitario. **Cuándo omitirlo:** si ya hay clipping verificable, no repetir búsquedas para “aumentar” números ni usar engagement para decidir qué versión del hecho es verdadera.

**Flujo obligatorio:**

1. Define el tema y la ventana; usa primero las palabras exactas del evento y luego sinónimos institucionales.
2. Ejecuta `social-search` y conserva el JSON crudo como **evidencia de búsqueda**, no como fuente del vault.
3. Antes de citar un comentario, revisa `items_by_source[*].metadata.top_comments`/`comment_insights` y recupera autor, texto completo, fecha y permalink. Si el JSON solo ofrece `excerpt`, `summary` o la URL del hilo, no hay base suficiente para una cita literal: recupera el comentario desde su URL o déjalo como lead.
4. Revisa `source_status`/`errors_by_source`: `partial`, `auth-failed`, `rate-limited` o `unreachable` no significan “no hubo reacciones”. Una fuente que no aparece en `source_status` puede haberse omitido por configuración o cobertura cero.
5. Descarta homónimos, subtítulos, bots y comentarios que no tengan relación con el evento.
6. Elige 2+ plataformas y posiciones distintas cuando existan; conserva usuario, texto literal, fecha y URL propia del post/comentario.
7. Verifica cualquier dato factual contra fuente oficial o prensa. Si no se verifica, va a `TAREAS/`, no al body.
8. Solo después crea/actualiza `src/content/sources/*.md` y el evento siguiendo `data-yaml` + `event-rules`; el JSON de `last30days` nunca se copia ciegamente al body.

### Descubrimiento en plataformas sin backend propio

`last30days` cubre Reddit, X y YouTube. Instagram, TikTok, Threads, Facebook, Telegram, Bluesky y Mastodon no tienen buscador nativo en el vault: se descubren con el motor general y se leen con la cascada.

```bash
# Descubrir posts por plataforma (expande a site:<dominio>)
pnpm run search -- "<tema>" --platform instagram,tiktok,threads,facebook,telegram --limit 30

# YouTube nativo (yt-dlp)
pnpm run search -- "<tema>" --engine youtube --limit 15

# Leer el post encontrado (y comentarios cuando la plataforma los expone)
pnpm run social-fetch -- <URL> [--comments] [--replies]
```

Un resultado de búsqueda **no** es una reacción documentada: hay que abrir el post, verificar texto, fecha y métricas, y aplicar las reglas de esta skill. Si el post no se puede leer (login wall), queda como lead en `TAREAS/`, no en el body.

### Decidir si el hallazgo se integra ahora o queda como lead

- **Mismo hecho de un evento existente:** si la fuente es original, recuperable y aporta una cita, cifra, versión o antecedente pertinente, se procesa **de inmediato** en el evento actual. No se aplaza por tener ya cinco fuentes.
- **Hecho nuevo derivado del evento:** una medida, proyecto, renuncia, fiscalización, peritaje, identificación o desenlace posterior no se amontona en el evento original. Si ya cumple fecha, fuentes y reglas, se crea un evento nuevo y se relaciona con `deriva_en`, `provoca` o `responde_a`; si todavía no, queda en `TAREAS/PENDIENTES/YYYY.md` como candidato nuevo.
- **Desenlace de una investigación abierta:** si la fuente entrega un resultado judicial, pericial o administrativo identificable, se crea el evento de resultado o se registra en `TAREAS/SEGUIMIENTO/YYYY.md` hasta poder documentarlo.
- **Acusación o cifra no verificada:** siempre queda como lead en `TAREAS/`; una reacción social no autoriza escribirla en el body.
- **Simple repetición:** si el post o comentario solo reproduce un titular, una frase oficial o una noticia ya representada por fuentes más completas, no se agrega. La decisión se informa en el resumen, nunca en el body.

La regla depende del **estado editorial del hecho**, no de que el lead haya aparecido en una red social. El canal de descubrimiento no decide el destino.

**Límites editoriales:** el ranking por likes/upvotes/views solo sirve para localizar conversación relevante. No demuestra veracidad, representatividad ni alcance nacional. Varias cuentas reproduciendo el mismo comunicado tampoco cuentan como corroboración independiente. Para el vault, las reacciones se documentan según las reglas de las líneas 12-19, aunque el backend entregue una síntesis con su propio tono.

### Recuperación de posts y comentarios

> **Referencia operativa:** cargar `references/retrieval.md` antes de usar mirrors, APIs de terceros o archivers.

- Usar solo contenido público y nunca cookies o credenciales del navegador del agente. Las cuentas de investigación requieren perfil aislado y autorización explícita.
- Guardar siempre la URL original como fuente; mirrors, proxies y extractores son solo capas de lectura.
- Citar únicamente texto completo. Si aparece `…`, `See more` o `Ver más`, expandirlo en navegador o descartar el comentario.
- Registrar la captura de puntajes/reacciones porque pueden cambiar o llegar desde cachés distintas.
- Una extracción vacía, bloqueada o fallida no prueba que no existan comentarios.
- No usar undelete/PullPush/Pushshift para reconstruir contenido eliminado.

**Cascada automatizada:** `pnpm run social-fetch -- <URL> [--json] [--comments] [--replies]` (`scripts/social/fetch-social.mjs`) detecta la plataforma, intenta sus peldaños y se detiene en el primero que devuelve contenido real, descartando muros de login/bloqueo y soft-404. No escribe archivos ni usa cookies. La matriz completa de peldaños vive en `references/retrieval.md`.

#### Cadena recomendada

- **X:** FxTwitter v2 (`/2/status/<ID>`, `/2/conversation/<ID>` para respuestas, `/2/profile/<HANDLE>/statuses` para timeline) y oEmbed oficial; el HTML directo del post trae el texto en `og:description`; `nitter.cf` para perfil/RSS/post cuando responda (su búsqueda puede estar en mantenimiento). El endpoint de sindicación `cdn.syndication.twimg.com` devuelve `{}` sin el token derivado del ID: no usarlo solo.
- **Reddit:** `embed.reddit.com` + Defuddle o `markdown.new` para título/autor/media del post; oEmbed para metadata. El texto de los comentarios solo sale con navegador real que resuelva el challenge JS. JSON responde 403, old.reddit deriva a login y Redlib está detrás de Anubis/429 en la mayoría de instancias.
- **Instagram:** `markdown.new` para caption y comentarios visibles; `r.jina.ai` y Defuddle como alternativas. El perfil exige login; navegador o Browsertrix para cargar más comentarios. `gallery-dl` responde 401 sin sesión.
- **Facebook:** `r.jina.ai` para cuerpo y parte de comentarios; `markdown.new` para el cuerpo; oEmbed público sin token para metadata. Navegador público sin cookies, expandiendo `Ver más`, para los comentarios completos. La URL directa puede responder 400; si cae en `/login`, probar el embed público `https://www.facebook.com/plugins/post.php?href=<URL codificada>` (también puede responder 400 según el formato).
- **Threads:** HTML directo, `markdown.new` o `/embed`; el HTML público ya trae respuestas.
- **TikTok:** `yt-dlp` para metadatos + TikWM para video y comentarios/respuestas; oEmbed oficial como comprobación mínima.
- **YouTube:** `yt-dlp` con comentarios, oEmbed, RSS del canal, e Invidious/Piped para comentarios y búsqueda; la API oficial solo con credenciales y cuota.
- **Telegram:** `t.me/<canal>/<id>` (`og:description`), `t.me/s/<canal>` y `?embed=1`.
- **Bluesky:** API pública `public.api.bsky.app` (`getPostThread`, `getAuthorFeed`, `getProfile`); `searchPosts` requiere autenticación desde esta red.
- **Mastodon:** HTML público y endpoints `/api/v1/statuses/<id>`, `/api/v1/accounts/lookup` y `/api/v1/timelines/tag/<tag>`; la timeline pública exige auth.

#### Mirrors y servicios volátiles

- **X:** FxTwitter es el peldaño estable. `nitter.cf` (teapawt) responde para perfil/RSS/post, pero su búsqueda puede estar en mantenimiento y Nitter está sujeto a caídas y acciones legales. `xcancel.com` responde 451, `nitter.net` no presta servicio y `sotwe.com`/`twstalker`/`xTwitterViewer` quedan tras muro o bloqueo.
- **Reddit:** `embed.reddit.com` es la única lectura de post sin cuenta; los comentarios exigen navegador. Si se prueba Redlib, consultar `redlib-org/redlib-instances` sin mantener hosts fijos.
- **Proxies de lectura:** `r.jina.ai`, `defuddle.md` y `markdown.new` son los que responden; los proxies CORS genéricos dependen del upstream y los públicos de red no se usan para tráfico con sesión. Detalle y estado en `references/retrieval.md`.
- **Archivado:** Browsertrix genera WACZ y expande comentarios en varias redes; Bellingcat Auto Archiver es preferible para lotes. Un WACZ puede contener cookies: nunca compartir una captura creada con sesión autenticada.

### Estado de validación por red social

| Red social | Lectura | Comentarios | Fallback y límite |
| --- | --- | --- | --- |
| Reddit | ⚠️ `embed.reddit.com` + Defuddle: título/autor/media, **no comentarios** | ⚠️ solo navegador real con el challenge JS resuelto | JSON 403, old.reddit login, Redlib con Anubis; si no hay comentarios, dejar el hilo como lead o pedir el clipping |
| Facebook | ✅ `r.jina.ai` / `markdown.new` | ⚠️ Jina parcial; navegador público para el texto completo | oEmbed sin token para metadata; URL directa/plugin puede dar 400 |
| X/Twitter | ✅ FxTwitter + oEmbed + HTML `og:description` | ✅ FxTwitter `conversation` / nitter.cf | nitter.cf para timeline/RSS; búsqueda puede estar en mantenimiento |
| Instagram | ✅ `markdown.new` / `r.jina.ai` / Defuddle | ✅ comentarios visibles; navegador para más | Perfil exige login; `gallery-dl` 401 sin sesión |
| Threads | ✅ HTML directo / `markdown.new` | ✅ incluidas en el HTML público | Navegador si falta paginación |
| TikTok | ✅ oEmbed + TikWM + `yt-dlp` | ✅ TikWM `comment/list` | TikWM no es oficial ni tiene SLA; ProxiTok sin instancias |
| YouTube | ✅ `yt-dlp` + oEmbed + RSS + Invidious/Piped | ✅ Invidious/Piped/`yt-dlp` | API oficial opcional; no usar `0 videos` como prueba de ausencia |
| Telegram | ✅ `t.me/<canal>/<id>` / `t.me/s/<canal>` | ⚠️ según el canal | Widget `?embed=1` |
| Bluesky | ✅ API pública (`getPostThread`, `getAuthorFeed`, `getProfile`) | ✅ respuestas en el hilo | `searchPosts` responde 403 desde esta red |
| Mastodon | ✅ HTML + API de status/cuenta/hashtag | ✅ si el status es público | Timeline pública exige auth (422) |

En TikTok y YouTube, el video por sí solo es fuente complementaria del hecho, no prueba una reacción comunitaria. Para documentar reacciones deben existir varias voces, textos literales verificables y URLs propias.

### Transcripción de video

`pnpm run video-transcript -- <URL> --captions-only` intenta solo pistas de subtítulos (sin descargar el video ni ejecutar Whisper). Estado verificado dic-2026:

| Plataforma | ¿Pista sin descargar video? | Vía |
| --- | --- | --- |
| YouTube | ✅ siempre | yt-dlp → Invidious → Piped |
| Facebook | ✅ a veces | yt-dlp (SRT/VTT) |
| X, TikTok, Instagram, Threads | ❌ normalmente | solo si el video trae pista; si no, Whisper local |
| Telegram | ⚠️ caption de texto | `t.me/<canal>/<id>` |
| Bluesky, Mastodon | ⚠️ solo si existen captions/alt text | API pública |

Sin pista, la transcripción de voz requiere Whisper local o un servicio ASR hospedado (cuenta/pago). Detalle de captions en `.agents/skills/tools/SKILL.md` → «Transcripción de videos».

**Respaldo externo de hilos y posts:** `old.reddit.com` captura `/login` en Save Page Now, así que `archive-sources.mjs` prueba primero `www.reddit.com` y conserva los parámetros `js_challenge` del snapshot (sin ellos Wayback sirve solo el envoltorio). X devuelve 523 y YouTube falla en `save` pero suele tener snapshot en `available`; el detalle y los casos por plataforma están en `.agents/skills/tools/SKILL.md` → «Archivado y recuperación de fuentes». Ningún respaldo reemplaza la URL original citada en la fuente.

### Verificacion de imagenes y audios virales (calibracion 2026)

Cuando un evento documenta una imagen, screenshot o audio viral que circula en redes, verificar
la autenticidad del material ANTES de registrarlo como hecho (la verificacion del dato va contra
fuentes oficiales/prensa; esto es sobre el material mismo):

- **Busqueda inversa de imagen**, en este orden: Yandex Images (el mejor para rostros) → TinEye →
  Google Lens. Objetivo: aparicion MAS ANTIGUA y contexto de primera publicacion.
- **Credenciales de contenido (C2PA) — chequeo NICHO, ecosistema mayormente estadounidense/europeo**: util solo si se consigue el ARCHIVO ORIGINAL sin recomprimir.
  `contentcredentials.org/verify` lee el manifiesto localmente en el navegador (dispositivo, historial de edicion, herramienta de IA; corre lector C2PA real en cliente y reporta "sin manifiesto" correctamente).
  En la practica chilena casi siempre dira "sin credenciales": ningun medio local firma contenido (El Mostrador y La Razón solo
  ADHIRIERON a la iniciativa CAI en 2023, sin implementacion tecnica; la lista de publicantes verificados del IPTC es BBC/AFP/
  France Televisions/etc., cero Latinoamerica), el Estado tampoco firma, y lo viral llega como screenshot o recompresion que ELIMINA
  el manifiesto (X descarta el bloque XMP en ~95% de transcodificaciones de video; Meta/Google Photos preservan ~40% sin exponerlo).
  Caso de uso real: demostrar origen sintetico de un fake generado con DALL-E/Sora/Gemini/Adobe (firman por defecto) si aparece el
  archivo original. Calibraciones: ausencia de credenciales NO significa fake; los screenshots ELIMINAN el manifiesto; un manifiesto
  valido prueba quien FIRMO, no quien presencio.
- **Detectores automaticos**: nunca uno solo — usar al menos 2 y tratar el desacuerdo como
  indicio para escalar. Con tier gratis (estado mayo 2026): Reality Defender (50 escaneos/mes),
  AI or Not (triage rapido), DeepFake-o-Meter (academico, gratis). TrueMedia.org cerro en
  enero 2025.
- **El ojo humano ya NO alcanza**: pelos extra/asimetrias ya no delatan modelos de difusion de
  punta; quedan detalles finos (bordes de cabello/dientes, fisica de sombras, reflejos en ojos,
  desync labio-fonema). Usarlo solo para triage, nunca como veredicto.
- **Clones de voz**: cruzaron el umbral de indistinguibilidad para oyente casual (Fortune, dic
  2025). ASUMIR que la verificacion solo-por-voz FALLA: un audio atribuido a una autoridad exige
  confirmacion por otro canal (video oficial, transcripcion en sitio oficial, cobertura de prensa
  multiple) antes de registrarse como declaracion.
