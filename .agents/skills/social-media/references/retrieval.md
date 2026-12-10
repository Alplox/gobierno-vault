# Recuperación y preservación de publicaciones sociales

> Última revisión de métodos y disponibilidad: 2026-12-09. Los mirrors de terceros son servicios de lectura, no evidencia de archivo ni sustitutos de la URL original. La cascada operativa vive en `pnpm run social-fetch` (`scripts/social/fetch-social.mjs`): esta matriz es su referencia y se actualiza cuando cambian los peldaños.

## Reglas comunes

- Trabajar solo con publicaciones y comentarios públicos. No usar cuentas personales, cookies del navegador ni modos Private/Protected.
- Guardar siempre la URL original en `src/content/sources/*.md`; mirrors, APIs y proxies solo sirven para recuperar.
- Registrar la fecha/hora de captura cuando importan puntajes o comentarios. Los contadores cambian y los mirrors pueden servir cachés distintas.
- No citar texto que termine en `…`, `See more`, `Ver más` o que haya sido recortado. Expandirlo con un navegador y comprobarlo contra la página original.
- No afirmar que “no hay comentarios” cuando la extracción falló, devolvió HTML de login, quedó vacía o fue bloqueada.
- No recuperar material eliminado mediante undelete, PullPush/Pushshift u otros servicios equivalentes.
- No persistir en el vault cookies, tokens, `sec_uid`, identificadores internos, avatares, firmas de usuario ni otros campos que no aporten al hecho documentado.
- Tratar mirrors como pistas de lectura: verificar autor, fecha, texto, permalink y presencia de comentarios antes de usarlos.
- Los proxies públicos de red no se usan para tráfico con sesión, credenciales ni datos personales. Nunca para saltarse un login, un paywall duro o un límite de acceso.

## Orden de preferencia

1. **Endpoint oficial o público de la plataforma**, cuando entrega el dato y su uso lo permite.
2. **Extractor mantenido o formato limpio**: FxTwitter, `yt-dlp`, `embed.reddit.com`, Defuddle o `markdown.new`.
3. **Frontend alternativo** como Nitter/teapawt, Invidious o Piped, solo para búsqueda, timeline o cuando falta un campo.
4. **Reader/proxy de lectura** que renderiza JS desde su propia infraestructura (`r.jina.ai`, `defuddle.md`, `markdown.new`).
5. **Captura interactiva** con navegador/Browsertrix, especialmente para comentarios de Facebook, Instagram y Reddit.
6. **Clipping entregado por el usuario** si la plataforma oculta o recorta el contenido.

## Matriz por red (estado 2026-12-09)

| Red | Lectura sin cuenta | Comentarios sin cuenta | Fallback y límite |
| --- | --- | --- | --- |
| X | ✅ FxTwitter v2 · oEmbed · HTML `og:description` · nitter.cf | ✅ FxTwitter `conversation` · nitter.cf status | Wayback; búsqueda solo por timeline de FxTwitter o motor de búsqueda |
| Reddit | ⚠️ `embed.reddit.com` + Defuddle/markdown.new (post, sin comentarios) | ⚠️ solo navegador real resolviendo el challenge JS | Wayback del hilo; buscador `site:reddit.com` |
| Instagram | ✅ `markdown.new` · `r.jina.ai` · `defuddle.md` | ✅ comentarios visibles en esos mirrors | Navegador/Browsertrix para cargar más; perfil exige login |
| Facebook | ✅ `r.jina.ai` · `markdown.new` · oEmbed sin token | ⚠️ Jina parcial; navegador público para todo | Auto Archiver/Browsertrix |
| Threads | ✅ HTML directo · `markdown.new` · `/embed` | ✅ HTML SSR incluye respuestas | Navegador |
| TikTok | ✅ oEmbed · TikWM · `yt-dlp` | ✅ TikWM `comment/list` | Navegador; ProxiTok sin instancias útiles |
| YouTube | ✅ `yt-dlp` · oEmbed · RSS · Invidious · Piped | ✅ Invidious/Piped API · `yt-dlp` | API oficial solo con credenciales y cuota |
| Telegram | ✅ `t.me/<canal>/<id>` (`og:description`) · `t.me/s/<canal>` · `?embed=1` | ⚠️ depende del canal | Navegador |
| Bluesky | ✅ `public.api.bsky.app`: `getPostThread`, `getAuthorFeed`, `getProfile` | ✅ `getPostThread` con `depth=2` | `searchPosts` responde 403 sin autenticación desde esta red |
| Mastodon | ✅ HTML · `/api/v1/statuses/<id>` · `/api/v1/accounts/lookup` · `/api/v1/timelines/tag/<tag>` | ✅ si el status es público | `/api/v1/timelines/public` exige autenticación (422) |

## X

### Lectura de un post

1. FxTwitter v2, el peldaño más completo (texto, autor, fecha, métricas, media):

   - Post: `<https://api.fxtwitter.com/2/status/<ID>>`
   - Hilo: `<https://api.fxtwitter.com/2/thread/<ID>>`
   - Conversación: `<https://api.fxtwitter.com/2/conversation/<ID>?ranking_mode=likes>`
   - Timeline: `<https://api.fxtwitter.com/2/profile/<HANDLE>/statuses>`

2. oEmbed oficial para texto/autor cuando FxTwitter falle:

   `<https://publish.x.com/oembed?url=<URL_X_URL_ENCODEADA>>`

3. HTML directo del post: `og:description` trae el texto completo del tweet y `og:title` el autor. Sirve cuando los mirrors bloquean; no entrega respuestas ni métricas.

4. `nitter.cf` (teapawt) para perfil, RSS, post y búsqueda cuando responda:

   - `<https://nitter.cf/<HANDLE>>`
   - `<https://nitter.cf/<HANDLE>/rss>`
   - `<https://nitter.cf/<HANDLE>/status/<ID>>`
   - `<https://nitter.cf/search?f=tweets&q=<CONSULTA>>` (la interfaz de búsqueda puede responder 503)

5. Wayback del post cuando exista snapshot.

### Límites y servicios caídos

- El endpoint de sindicación `<https://cdn.syndication.twimg.com/tweet-result?id=<ID>&lang=es>` devuelve `{}` sin el `token` derivado del ID: no es un peldaño utilizable por sí solo.
- `xcancel.com` responde 451; `nitter.net` no presta servicio; `vxtwitter` queda tras Cloudflare; `sotwe.com`, `twstalker` y `xTwitterViewer` responden muro/bloqueo.
- Nitter/teapawt está sujeto a caídas, límites y acciones legales. Usar poco volumen, rotar y volver a FxTwitter.

## Reddit

### Lectura de un post

1. `embed.reddit.com` + mirror de limpieza. Entrega título, autor, media y enlace a comentarios; **no entrega el texto de los comentarios**:

   `<https://defuddle.md/https://embed.reddit.com/r/<SUB>/comments/<ID>/>`

   `markdown.new` es el segundo mirror. El listado del subreddit (`/r/<SUB>/`) también funciona como descubrimiento.

2. oEmbed oficial para metadata mínima (autor/título):

   `<https://www.reddit.com/oembed?url=<URL_REDDIT_ENCODEADA>>`

3. Wayback del hilo si existe snapshot.

### Comentarios

- La única vía sin cuenta es un **navegador real** que resuelva el challenge JS de Reddit y espere la navegación. Puppeteer puede fallar por timing; usar Chrome/Firefox vía MCP o un navegador interactivo.
- `www.reddit.com/....json` responde 403; `old.reddit.com` deriva a login; RSS responde 404/429.
- Redlib es volátil: varias instancias exigen proof-of-work (Anubis) o devuelven 429/403. No mantener una lista fija; consultar `redlib-org/redlib-instances`.
- `reddit-stream.com` exige login; `redditp` cesó su servicio en 2026.
- No usar mirrors undelete para completar comentarios eliminados o removidos.

### Búsqueda

Buscador con `site:reddit.com` o el listado `embed.reddit.com/r/<SUB>/`. La búsqueda del embed responde 403.

## Instagram

### Método primario

1. `<https://markdown.new/<https://www.instagram.com/p/<SHORTCODE>/>`
2. `<https://r.jina.ai/<https://www.instagram.com/p/<SHORTCODE>/>` (más contenido, incluida la fecha del pie)
3. `<https://defuddle.md/<https://www.instagram.com/p/<SHORTCODE>/>`

La salida puede incluir caption, fecha, likes, cantidad de comentarios, usuarios, texto y permalinks como:

`<https://www.instagram.com/p/<SHORTCODE>/c/<COMMENT_ID>/>`

Usar `<https://instagram.com/reel/<SHORTCODE>/>` cuando el post sea un reel. Para cargar más comentarios, usar un navegador público o Browsertrix; no asumir que la primera tanda es representativa.

### Límites

- El perfil (`instagram.com/<usuario>/`) cae en login en los mirrors; el embed de perfil devuelve HTML de la app sin texto útil.
- `gallery-dl` responde 401 en posts sin sesión. `instaloader` puede leer perfiles públicos sin login, pero no es una dependencia del vault y requiere autorización explícita si toca comentarios.
- Dumpor funciona como viewer humano, pero no está verificado como extractor de texto; Imginn quedó detrás de CAPTCHA; Proxigram y Kittygram no tienen instancias útiles.
- `web_profile_info` responde 429 sin sesión.
- El oEmbed de Meta es para embeber, no para extraer captions o comentarios.

## Facebook

### Método primario

1. `<https://r.jina.ai/<URL_DEL_POST>>` entrega el cuerpo y parte de los comentarios visibles.
2. `<https://markdown.new/<URL_DEL_POST>>` entrega el cuerpo.
3. oEmbed público (sin token desde el cambio de Meta de 2026):

   `<https://graph.facebook.com/v26.0/oembed_post?url=<URL_ENCODEADA>>`

   Devuelve metadata y HTML de embed; sirve para confirmar existencia, no para comentarios.

4. Navegador público sin cookies, expandiendo `Ver más`/`View more` en cada comentario que se vaya a citar. Comprobar que desaparecieron `See more`, `…` y el botón de expansión.

### Límites

- La URL directa puede responder 400 y `plugins/post.php` puede responder 400 según el formato del post.
- Graph API requiere tokens y permisos de Página; no es una ruta general para posts ajenos.
- Meta Content Library requiere acceso de investigador y no es el método predeterminado del vault.
- No iniciar sesión con la cuenta personal del agente para saltarse una restricción.

## Threads

1. HTML directo del post: la página pública trae el texto y las respuestas en SSR.
2. `<https://markdown.new/<URL_DEL_POST>>` para una versión limpia.
3. `<URL_DEL_POST>/embed` como variante de embed.
4. Navegador si se necesita cargar más respuestas.

No confundir con Instagram: Threads público se lee sin login; el perfil de Instagram no.

## TikTok

### Metadatos del video

- oEmbed oficial: `<https://www.tiktok.com/oembed?url=<URL_TIKTOK>>`
- `yt-dlp --skip-download --no-warnings --print "%(id)s | %(timestamp)s | %(uploader)s | %(view_count)s | %(like_count)s | %(comment_count)s | %(share_count)s | %(webpage_url)s" <URL>`

### Comentarios

El wrapper público de TikWM acepta URLs de TikTok y no requiere clave para esta prueba de lectura:

- Video: `<https://www.tikwm.com/api/?url=<URL_TIKTOK_URL_ENCODADA>&hd=1>`
- Comentarios: `<https://www.tikwm.com/api/comment/list?url=<URL_TIKTOK_URL_ENCODADA>&count=20&cursor=0>`
- Replies: `<https://www.tikwm.com/api/comment/reply?comment_id=<COMMENT_ID>&video_id=<VIDEO_ID>&count=20&cursor=0>`

Los comentarios incluyen `id`, `text`, `create_time`, `digg_count`, `reply_total` y `user.unique_id`. Usar el ID para el permalink:

`<URL_VIDEO_ORIGINAL>?comment_id=<COMMENT_ID>`

Si la respuesta está vacía o falla, no convertirlo en “no hay comentarios”. TikWM es un intermediario no oficial, sin SLA; hacer pocas consultas, mantener el original como fuente y no guardar `sec_uid`, firmas, avatares ni URLs firmadas. El endpoint `user/posts` de TikWM responde 403 (Cloudflare) y las instancias de ProxiTok no están operativas.

## YouTube

### Lectura y comentarios

1. `yt-dlp` para metadata, subtítulos y comentarios:

   ```bash
   yt-dlp --skip-download --no-warnings \
     --write-comments \
     --extractor-args "youtube:max_comments=50" \
     "<URL>"
   ```

2. oEmbed oficial: `<https://www.youtube.com/oembed?url=<URL>&format=json>`.
3. RSS del canal (sin cuenta): `<https://www.youtube.com/feeds/videos.xml?channel_id=<ID>>`.
4. Invidious API (instancias en `<https://api.invidious.io/instances.json?sort_by=health>`):

   - Comentarios: `<https://<HOST>/api/v1/comments/<VIDEO_ID>?sort_by=top>`
   - Búsqueda: `<https://<HOST>/api/v1/search?q=<CONSULTA>&type=video>`

5. Piped API para comentarios cuando Invidious falle: `<https://api.piped.private.coffee/comments/<VIDEO_ID>>`.
6. API oficial `commentThreads.list`/`comments.list` solo con credenciales y cuota.
7. Para el contenido hablado del video: `pnpm run video-transcript -- <URL>` (subtítulos o Whisper).

El permalink canónico de un comentario es `<https://www.youtube.com/watch?v=<VIDEO_ID>&lc=<COMMENT_ID>>`.

## Telegram

1. Post público: `https://t.me/<canal>/<id>` entrega `og:title` y `og:description` con el texto.
2. Canal: `https://t.me/s/<canal>` lista mensajes con texto y vistas, sin login.
3. Widget: `https://t.me/<canal>/<id>?embed=1`.

## Bluesky

API pública AT Protocol en `https://public.api.bsky.app`, sin cuenta:

1. Resolver handle: `xrpc/com.atproto.identity.resolveHandle?handle=<handle>` → `did`.
2. Post e hilo: `xrpc/app.bsky.feed.getPostThread?uri=at://<did>/app.bsky.feed.post/<rkey>&depth=2&parentHeight=0`.
3. Feed del autor: `xrpc/app.bsky.feed.getAuthorFeed?actor=<handle>&limit=50`.
4. Perfil: `xrpc/app.bsky.actor.getProfile?actor=<handle>`.
5. Búsqueda: `xrpc/app.bsky.feed.searchPosts?q=<consulta>` responde 403 desde esta red sin autenticación; no usarla como peldaño.

Si `resolveHandle` devuelve un DID que no es el autor real del post (caso `bsky.app`), buscar el `rkey` en `getAuthorFeed` y reintentar con la URI encontrada.

## Mastodon

1. HTML público del post/perfil.
2. `https://<host>/api/v1/statuses/<id>` para un status público.
3. `https://<host>/api/v1/accounts/lookup?acct=<usuario>` para un perfil.
4. `https://<host>/api/v1/timelines/tag/<tag>` para un hashtag.

`/api/v1/timelines/public` exige autenticación (422). No usar tokens de terceros.

## Proxies y servicios de lectura (verificado 2026-12-09)

| Servicio | Estado | Uso |
| --- | --- | --- |
| `r.jina.ai` | ✅ | Reader con renderizado JS; el más útil en Instagram/Facebook |
| `defuddle.md` | ✅ | Limpieza de boilerplate |
| `markdown.new` | ✅ | Conversión a markdown; funcionó en Instagram, Facebook y Threads |
| `api.allorigins.win/raw?url=` | ✅ | Proxy CORS simple; depende del upstream |
| `api.codetabs.com/v1/proxy?quest=` | ✅ | Proxy CORS simple; depende del upstream |
| Wayback Machine | ⚠️ | La API `available` puede responder 503; la lectura histórica normalmente sí funciona |
| `archive.ph` | ⚠️ | Rate-limit 429 ocasional |
| Ghostarchive | ⚠️ | Cobertura irregular |
| `corsproxy.io` | ❌ | Exige API key |
| `textise`, `urltomarkdown`, `jsonlink`, `urlmeta` | ❌ | Bloqueados o con autenticación |
| Memento Time Travel (`timetravel.mementoweb.org`) | ❌ | Dominio sin resolver |
| Google Cache, Bing Cache, `12ft.io` | ❌ | Retirados |

### Egress de red

- **Tor** (SOCKS5 local, sin cuenta): cambia la IP, pero X/Reddit/Cloudflare bloquean nodos de salida con frecuencia. Útil para mirrors y archivo, no para redes sociales.
- **Cloudflare WARP** (gratis, registro anónimo): cambia la salida cuando la IP propia está rate-limited; no garantiza acceso.
- **Listas de proxies públicos gratuitos**: no recomendadas. Son inestables, pueden inspeccionar TLS y nunca deben transportar credenciales o datos personales.
- **Proxies residenciales**: los que realmente funcionan para scraping, pero son pagados; quedan fuera del alcance sin pago. La IP residencial de esta máquina es, hoy, mejor que Tor/WARP para varios endpoints.

### Frontends e instancias

- Invidious ✅ y Piped ✅ funcionan para YouTube (consultar sus catálogos).
- Nitter/teapawt: solo `nitter.cf` respondió para perfil/RSS/post; búsqueda 503.
- Redlib, ProxiTok, Proxigram y Kittygram: sin instancias útiles o detrás de Anubis/CAPTCHA.
- RSSHub: la instancia pública `rsshub.app` está tras Cloudflare; auto-hospedarlo es la vía libre.
- Catálogo de descubrimiento (no garantía): `<https://raw.githubusercontent.com/libredirect/instances/master/data.json>`.

## Herramientas sin cuenta para adaptar

| Herramienta | Aporte | Nota |
| --- | --- | --- |
| [socialfetch](https://github.com/EdgeAIG/socialfetch) | CLI/MCP en Python stdlib, multi-plataforma | Revisar antes de vendorizar: es joven y sus rutas Reddit/Instagram/Bluesky dependen de la IP |
| [skraper](https://github.com/SokoMishaLov/skraper) | CLI Kotlin, 15 fuentes sin auth, soporta proxies | Requiere JVM |
| `instaloader` | Perfil público de Instagram sin login | Solo con perfil aislado y autorización si se tocan comentarios |
| `gallery-dl` / `yt-dlp` | Media y metadata multi-plataforma | Ya instalados; no reemplazan una cita de texto |
| FxTwitter / TikWM | Extractores X / TikTok | Mantener la URL original como fuente |
| [Camoufox](https://github.com/daijro/camoufox) / patchright | Navegador stealth gratuito | Alternativa cuando Puppeteer/nodriver no pasan un challenge |
| MCP `chrome-devtools` / `firefox-devtools` | Navegador real disponible en este entorno | Único camino a comentarios de Reddit/Facebook/Instagram |

## Preservación: Browsertrix y Auto Archiver

### Browsertrix

[Browsertrix](<https://browsertrix.com/>) usa un navegador real y produce WACZ. Sus comportamientos específicos cubren Bluesky, Facebook, Instagram, Telegram, TikTok, X y YouTube; en Facebook, Instagram, TikTok y YouTube intentan expandir comentarios y medios. Es la opción recomendada para una sola publicación pública cuando se necesita una captura reproducible o un archivo WACZ.

Usar `Single Page` + `smart scoping` cuando corresponda. El WACZ conserva HTML, recursos, capturas y estado de sesión: **no compartir un WACZ creado con cookies**. Si se necesita login, usar una cuenta desechable y un perfil aislado, nunca el perfil personal del agente.

### Bellingcat Auto Archiver

[Auto Archiver](<https://github.com/bellingcat/auto-archiver>) es de código abierto y mantiene extractores para redes, medios, hashes y metadatos. Preferirlo para lotes, eventos de crisis o posts que van a desaparecer; no usarlo como reemplazo de una cita estructurada. Puede producir WACZ, capturas, hashes y un informe de estado.

### Orden de preservación

1. Captura interactiva WACZ si el contenido es frágil o tiene comentarios largos.
2. Auto Archiver para un lote reproducible.
3. Wayback/Archive.today como fallback de página, no como prueba de que se capturó todo el contenido dinámico.

Una captura WACZ sirve como respaldo; el texto citado debe verificarse en la página o en una extracción limpia y conservar siempre la URL original.

## Referencias APIs y extractores

- [X oEmbed API](<https://docs.x.com/x-for-websites/oembed-api>) y [FxEmbed/FxTwitter](<https://github.com/FxEmbed/FxEmbed>)
- [Redlib](<https://github.com/redlib-org/redlib>) y su [catálogo de instancias](<https://github.com/redlib-org/redlib-instances>)
- [Meta oEmbed Post](<https://developers.facebook.com/docs/graph-api/reference/oembed-post>)
- [TikTok Embed Player](<https://developers.tiktok.com/docs/en/embed-player>)
- [YouTube Data API: comments.list](<https://developers.google.com/youtube/v3/docs/comments/list>)
- [Invidious API](<https://docs.invidious.io/api/>) y [Piped API](<https://github.com/TeamPiped/Piped>)
- [Bluesky AT Protocol](<https://docs.bsky.app/>)
- [Mastodon API](<https://docs.joinmastodon.org/api/>)
- [LibRedirect instancias](<https://github.com/libredirect/instances>)
