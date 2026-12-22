---
name: event-rules
description: Reglas de creación y validación de eventos, checklist de 16 reglas, enforcement de wikilinks en prosa y ciclo TAREAS. Usa esta skill SIEMPRE al crear o editar eventos, tocar src/content/people|organizations|sources|cifras|topics, registrar TAREAS/PENDIENTES o cuando validate.mjs falle por wikilink/URL, incluso si no mencionan 'reglas'.
---

# Reglas para crear/modificar eventos

> Cuándo cargar: vas a crear o editar eventos, tocar `src/content/people|organizations|sources|cifras|topics/*.md` o `src/data/colectivos.yaml|sectores.yaml`, o registrar/retomar tareas en `TAREAS/`. Para frontmatter y wikilinks ver `content-model.md` (plantilla copiable en `.agents/skills/content-model/SKILL.md#plantilla-copiable`).
> **Handoff:** si cambias las reglas de creación/validación, TAREAS o el enforcement de `validate.mjs`, actualiza este skill en la misma sesión.

## Checklist de 16 reglas

1. **Archivos:** `src/content/events/YYYY/MM/YYYYMMDD-N.md` — `N` secuencial del día. Asignación: `pnpm run new-event -- "<titulo>" --tema ...` (mira `origin/main` + working tree + `TAREAS/`). Colisión entre ramas: `pnpm run renumber-event -- <viejo> <nuevo>` renombra y actualiza todas las referencias.
2. **Frontmatter:** todos requeridos excepto `etiquetas`, `impacto`, `relaciones`.
3. **`tema`:** IDs de `src/content/topics/*.md`; si falta, agregarlo.
4. **`etiquetas`:** strings libres.
5. **`impacto.colectivos`:** IDs de `src/data/colectivos.yaml` (excepción YAML).
6. **`impacto.sectores`:** IDs de `src/data/sectores.yaml` (excepción YAML).
7. **`relaciones`:** `tipo: id` sin extensión (ej. `20260720-1`). No duplicar bidireccional.
8. **Wikilinks en body:** siempre que menciones persona/org/fuente/cifra, usa wikilink `[[people/]]`/`[[organizations/]]`/`[[sources/]]`/`[[cifras/]]`/`[[events/]]`. Ver detalle abajo.
9. **Fuentes:** agregar a `src/content/sources/<id>.md` si es nueva. ID `medio-YYYY-MM-DD-slug`. **Siempre inline**, nunca `## Referencias`.
10. **URLs de fuentes:** nunca raíz/dominio; siempre URL completa del artículo. Si paywall sin URL exacta, usa secundaria que cite original + `notas` en YAML. Para paywall usar mirrors de `tools.md`. **Prioriza fuente gubernamental directa antes que prensa** — ver `.agents/skills/fuentes-gubernamentales/SKILL.md` (skill) para reducir sesgo.
11. **Personas/orgs nuevas:** agregar a `src/content/people/*.md` o `src/content/organizations/*.md`.
12. **Cifras nuevas:** agregar a `src/content/cifras/*.md` **solo si son de carácter nacional/pais** (series INE/BCN/gobierno, presupuesto nacional, votaciones del Congreso). Cifras regionales/municipales/locales van como valor en prosa con su fuente inline, nunca `[[cifras/...]]` ni a `src/content/cifras/`.
13. **Prohibido notas de editor en body:** no dejar `Nota de verificación`, `ver TAREAS*`, `para seguimiento`, `pendiente de validación`, `pendiente el desenlace`, `la transcripción dice X pero el nombre es Y` (si un insumo traía un error de transcripción, OCR o audio y se corrigió, se escribe el dato correcto y se omite el error del insumo), **ni contenido meta-editorial sobre decisiones de edición** (`Matiz sobre sesgo`, `No se agregan como fuentes`, `complementarios por definición`, `reduce el riesgo de reinterpretación`, `medio con línea editorial... para contrastar sesgo`, `ilustran polarización pero no aportan dato`, `Validación cruzada` como sección que justifica selección de fuentes) como justificación en body). El body solo contiene hechos; cross-refs `[[events/ID]]` sí válidos (wikilink explícito, no `(ver evento X)`). Lo pendiente o la justificación de por qué se incluyó/excluyó una fuente va a `TAREAS/` con `⬜`/`🟡` o al resumen que se entrega al usuario (él redacta el commit — el agente nunca commitea), nunca al evento. `scripts/validate/validate.mjs` hace fallar el build si detecta el patrón (ver `content-model.md` → Prohibido contenido meta-editorial). Excepción: eventos-tracker diseñados (ej. `20250822-1`).
14. **Consultar catálogo sitemaps ANTES de buscar en web** para medios con sitemap local (ver `sitemaps.md`). Buscar con `rg -i --no-heading -uu '<términos>' sitemaps/<slug>/` o `rg -i -uu -g '*.jsonl' '<términos>' sitemaps`. Entrega URL+fecha (+título si news-sitemap). Luego leer URL con `read_url`/mirrors. El catálogo no trae el cuerpo.
15. **Cifras en disputa:** párrafo + tabla comparativa (ver `content-model.md`).
16. **Votaciones:** conteos con fuente oficial Senado/Cámara + `[[cifras/...]]` (ver `content-model.md`).

## Detalle regla 8 — enforcement de wikilinks en prosa

`scripts/validate/validate.mjs` falla si:
- (a) el **nombre completo** de una persona en `src/content/people/*.md` aparece en prosa sin `[[people/id]]`, o
- (b) una persona **ya enlazada** en el evento se menciona luego por apellido distintivo (“Kast” tras el primer enlace).

El checker casa el **nombre completo** de la persona; la pasada por **apellido** sólo se activa para los ids que `proseNames.mjs` registra como enlazados, y su regex lee la forma singular `[[person/…]]`, así que con el uso vigente en plural `[[people/…]]` no dispara: enlaza a mano cada repetición por apellido (el nombre completo sí se detecta siempre). Detección compartida con el fixer `scripts/lib/proseNames.mjs` — omite: apellidos ambiguos (dos personas con mismo apellido enlazadas), apellidos precedidos por nombre de pila (“Fernando Matthei” ≠ Evelyn), prefijos de org (“Fundación Kast”), apellidos de 3 letras que son palabras comunes (“del”, “san”, “mas”) y **líneas de cita (`>` blockquote): la cita exacta prevalece — un nombre completo dentro de un quote no se enlaza ni se altera**.

**Trampa: topónimos bautizados con nombre de persona.** El checker no distingue institución de persona: el Parque Inundable Víctor Jara, el Centro Cultural Gabriela Mistral (usar “centro cultural GAM”) o un estadio con nombre propio disparan el error `[[people/victor_jara]]` / `[[people/gabriela_mistral]]` igual que una mención de la persona. La cita literal (`>`) queda exenta: mueve el fragmento a blockquote con atribución, o reformula sin el nombre completo (“el parque del Zanjón de la Aguada”).

Fixer: `node scripts/validate/fix-prose-wikilinks.mjs` (itera hasta punto fijo; `--dry-run` para revisar). Las regex de validate/fixer y `generate-index` son tolerantes a CRLF (`\r?\n`) por `core.autocrlf=true`.

### Sin duplicar lo que el wikilink ya renderiza (regla 8b)

El wikilink de org muestra su `nombre` canónico, así que el texto pegado no debe repetirlo — renderizaría duplicado ("Ministerio de Ministerio de Salud"). Prohibido:
- `Ministerio de [[organizations/ministerio_salud]]`, `la Dirección Nacional del [[organizations/servicio_civil]]` (la cabeza ya está en el nombre) → solo `[[organizations/...]]` (conserva artículo/preposición previos: `la [[organizations/servicio_civil]]`).
- `Instituto Nacional de Derechos Humanos ([[organizations/indh]])`, `El [[organizations/elciudadano]]`, `[[organizations/carabineros]] de Chile`, `[[organizations/american_jewish_committee]] (AJC)` (nombre/sigla ya incluidos) → solo `[[organizations/...]]`.

Sí válido: preposición o cargo que NO está en el nombre (`del [[organizations/ministerio_interior]]`, `ministro del [[organizations/ministerio_justicia]]`, `la [[organizations/contraloria]]`), sigla en prosa cuyo nombre la expande (`la UDI ([[organizations/udi]])`, `la CCU ([[organizations/ccu]])`), y repetición encabezado→cuerpo en oraciones distintas. Fixer: `node scripts/validate/fix-redundant-wikilinks.mjs` (`--dry-run` para revisar; reglas A–E en su encabezado).

## URLs y fuentes — ampliado (regla 10)

- NUNCA `<https://lasegunda.com/>` raíz. Siempre artículo específico.
- Mirrors para paywall (guardar SIEMPRE URL original en `src/content/sources/<id>.md`, nunca la del mirror): `paywallskip.com`, `r.jina.ai`, `defuddle.md`, `markdown.new`, `archive.ph` + cadena `pnpm run fetch-content` (ver `tools.md`).
- **Fuente directa primero:** antes de prensa privada, intenta la fuente gubernamental que genera el dato (Presidencia, ministerio, BCN, Cámara/Senado, servicio). Ver `.agents/skills/fuentes-gubernamentales/SKILL.md` — tablas por ministerio/servicio/legislativo con URLs y notas de uso.
- **URLs bare (MD034):** en prosa Markdown los URLs sueltos van envueltos `<https://...>` (los de `[](...)` y `<...>` quedan como están). En frontmatter YAML **sin** `<>` (`fuente: <https://...>` — rompe `validate`). Fix en lote idempotente: `node scripts/validate/fix-md034.mjs` (salta frontmatter y code blocks).

## Barrido antes de cerrar la búsqueda (regla de parada)

"5 fuentes de medios distintos" es piso, no meta. Antes de dar por cerrada la búsqueda de un evento, correr este barrido y reportar en el resumen al usuario qué devolvió cada paso (el evento no lleva meta-notas, regla 13):

1. **Catálogo de sitemaps** (prensa ya catalogada): `rg -i --no-heading -uu -g '*.jsonl' '<términos>' sitemaps` o `sitemaps/websites/<medio>/`. Sin `-uu` devuelve 0 en silencio.
2. **`news-search`** (prensa no catalogada o reciente): `pnpm run news-search -- "<query>" --from AAAA-MM-DD --to AAAA-MM-DD --window 3d`. Sin ventana solo ve ~2 días; un `[SIN RESOLVER]` no es ausencia de cobertura.
3. **Buscador general**: `pnpm run search -- "<titular o términos>" --limit 15`, y `--site <medio>` cuando el medio no tiene sitemap. Es el escalón cuando el `websearch` del agente no respeta `site:`/`OR`.
4. **Redes**: `pnpm run search -- "<tema>" --platform reddit,x,instagram,tiktok,threads,facebook,telegram --limit 30` para descubrir; `pnpm run social-search -- "<tema>"` para Reddit/X/YouTube si last30days está instalado; `pnpm run social-fetch -- <URL>` para leer el post. Un post de red social nunca es fuente única de un hecho.
5. **Fuente gubernamental directa** (si el hecho la tiene): Presidencia, ministerio, BCN, Cámara/Senado, servicio. Ver `fuentes-gubernamentales`.

Cierre: cada candidato descartado del barrido debe tener un motivo de la lista cerrada de abajo, verificado con fetch del cuerpo. `pnpm run validate` avisa (⚠, no error) cuántos eventos citan <5 fuentes distintas: es una señal para revisar, no un bloqueo.

## Máximo de fuentes — agotar antes de descartar

5 fuentes de medios distintos es el **mínimo, no el techo**. Ante un evento con cobertura amplia, agregar TODAS las que coincidan con el body. La redundancia NO es motivo de descarte: cada fuente extra es (1) una opción más para validar datos y (2) un punto de vista más para el carácter objetivo del hecho. **El estado por defecto de todo candidato del catálogo es INCLUIR**; se excluye solo por un motivo de la lista cerrada de abajo, verificado con fetch previo. Llegar a 5 no cierra la búsqueda.

- **Verificar body antes de decidir:** fetch completo (`read_url`/mirrors/`fetch-content`) o snippet sustantivo con título+autor+fecha+texto; metadata obligatoria (`medio`, `titulo`, `autor`, `fecha`, `url`, `notas` sin `: ` interno). **Prohibido descartar un candidato sin haber fetcheado su cuerpo**: el titular del catálogo no basta para saber si sirve. Si el fetch falla, el motivo es ese fallo verificado, no el medio.
- **Citar inline** donde respalda la afirmación, aunque duplique citas existentes; si aporta dato nuevo (ej. calificación jurídica, cautelar desestimada), agregarlo al body con su cita.
- **Lista cerrada de descarte** — solo estos motivos, siempre comprobados:
  - **sin cuerpo verificable:** solo navegación, paywall sin mirror, soft-404 o texto generado por IA (ej. `nuevopoder.cl`);
  - **agregador sin página propia:** MSN y similares que solo reenvían contenido, sin URL de artículo ni metadata verificable. **Un medio que publica el mismo cable o la misma declaración bajo su propia URL y con metadata NO es agregador**: se agrega aunque repita palabra por palabra a otro medio y aunque ya haya 5;
  - **video sin transcripción verificable**, o dato contradictorio no confirmable;
  - **URL no localizable:** existe la mención pero no se recupera la URL del artículo;
  - **otro evento:** el artículo cubre un hecho distinto del evento (ej. una felicitación presidencial dentro del evento de una declaración de candidato).
- **Motivos NO válidos** (son error de edición): "no aporta dato nuevo", "ya tenemos 5", "es réplica de otro medio", "es un medio chico o regional", "no cambia el ángulo". La redundancia es aporte, no ruido.
- **Chequeo antes del resumen:** por cada fuente que vayas a reportar como descartada, contrasta el motivo con la lista cerrada. Si el motivo no está ahí o no lo verificaste con fetch, agrégala al evento. Lo descartado y su motivo van al **resumen entregado al usuario**, nunca al body (regla 13).
- **Origen en red social nunca se descarta:** si el hecho noticioso ES una declaración publicada en red social (post, video, hilo) y la prensa solo la reproduce, el post original se agrega SIEMPRE como fuente complementaria (`tipo: redes`, ej. `20260910-3` con `twitter-2026-09-10-...`) citada junto a la prensa en la afirmación. Solo la fuente original fija el texto acreditado; la transcripción de prensa puede ser incorrecta. Si el post no es fetcheable (login wall), se consigna en `notas` contra qué medios se verificó la transcripción.

## Eventos internacionales y reacciones

- Un episodio internacional sin acción, política o efecto chileno sustantivo no se registra como evento independiente por cada ataque, anuncio o escalada. Integra su cronología, hechos y límites en el evento chileno de contexto que explique la relación (por ejemplo, energía, comercio exterior o navegación); evita una cascada de eventos internacionales sin valor añadido para Chile.
- Un hilo o post que formula una opinión, tesis o pronóstico no constituye por sí solo una noticia ni una tarea de seguimiento. Puede aparecer como reacción o referencia en un evento cercano, con sus afirmaciones separadas de los hechos verificados; no crear un evento independiente sólo para alojarlo.

### Formato de reacciones en eventos

Al sumar reacciones de redes a un evento, abrir primero su sección `## Reacciones comunitarias` y copiar el formato que ya usa (blockquote o lista), en vez de crear uno nuevo.

- **Una reacción es una cita textual**, no una paráfrasis. Prohibido resumir el hilo en una frase con las citas metidas entre paréntesis: cada comentario va en su propio blockquote o ítem.
- **Atribución obligatoria** en la misma entrada: Reddit `(u/usuario, N puntos)`; X y YouTube `(@usuario, N me gusta)`. Si no hay puntaje visible, decirlo.
- El lead-in nombra la plataforma o subreddit (`r/chile`, `r/RepublicadeChile`, X) y cita `[[sources/...]]` con la URL del hilo o post. **Cada entrada conserva además su propio permalink** cuando la plataforma lo expone (Reddit: URL del comentario; X: URL de la respuesta; YouTube: URL del video con marca de tiempo si aplica), para que la reacción siga siendo recuperable aunque el hilo original se borre o cambie: la URL del hilo en `sources/` no reemplaza el permalink individual. Si no hay permalink, anotar la fecha y el contexto exacto para poder buscarla en caché o en páginas que la repliquen.
- Ordenar por puntaje cuando la sección existente lo hace, y conservar su mezcla de negritas, comillas y saltos.
- Si solo se necesita la idea y no la cita, no es una reacción: va como contexto en prosa fuera de la sección.

Incorrecto: `un comentario lamentó la impunidad y preguntó si la multa cubrirá el daño (u/ibmtlx, 80 puntos); otro ironizó sobre el reciclaje (u/PinguinoTek26, 159 puntos)`.

Correcto:

```markdown
En el hilo del meme [[sources/reddit-...]]:

- «Yo botando el aceite en los puntos de recolección. Una minera random» ([u/PinguinoTek26](https://www.reddit.com/r/chile/comments/1yq87x5/comment/19ugmbjtvqt1h/), 159 puntos).
- «lo que más molesta de esto es la impunidad con la cual funciona todo» ([u/ibmtlx](https://www.reddit.com/r/chile/comments/1yq87x5/comment/19ugo983fp9qa/), 80 puntos).
```

## TAREAS — bitácora de pendientes anti recency bias

Vive en `TAREAS/`. No hay `TAREAS.md` raíz ni archivo de completadas — lo hecho queda en `EVENTS_INDEX.md` + `git log`.

- `TAREAS/PENDIENTES/YYYY.md` — `⬜ pendiente`/`🟡 parcial` por año (2016, 2019-2026)
- `TAREAS/PENDIENTES/TRANSVERSALES.md` — sin año único
- `TAREAS/SEGUIMIENTO/YYYY.md` — seguimiento activo por año con IDs `S/A/V-YYYY-NNN` (Cuentas Públicas, desenlaces judiciales, tandas de fuentes) + catálogo `TAREAS/SEGUIMIENTO_INDEX.md`

**Al detectar un pendiente que no se implementará ahora:** registrar en `TAREAS/PENDIENTES/YYYY.md` o `TAREAS/SEGUIMIENTO/YYYY.md` con fecha, tipo sugerido, estado `⬜`, y **origen obligatorio `Origen: <url>`** (si es red social, además URL de prensa que lo valida).

### Leads provenientes de reacciones o videos

Un hallazgo social se integra **de inmediato al evento existente** solo cuando documenta el mismo hecho y aporta una fuente original recuperable, una cita, una cifra o un antecedente pertinente. Si revela un proyecto, medida, denuncia, peritaje, identificación o desenlace posterior, se trata como hecho nuevo: crear un evento cuando tenga fecha, fuentes y validación suficientes; mientras tanto, va a `TAREAS/PENDIENTES/YYYY.md`. Un resultado de investigación abierta que aún no puede documentarse va a `TAREAS/SEGUIMIENTO/YYYY.md`. Las acusaciones no verificadas nunca pasan al body como hechos: se citan como declaraciones o quedan como leads. Ver la matriz completa en `.agents/skills/social-media/SKILL.md` → **Decidir si el hallazgo se integra ahora o queda como lead**.

**Al completarse:** la fila **se ELIMINA** del archivo de pendientes — no queda con `✅`. Si un seguimiento conserva pendientes activos, reescribir conservando solo `⬜`/`🟡` y descartando lo hecho.

**Fecha exacta o nada propio:** si tras agotar transcript/catálogo/fetch no se verifica el día exacto del hecho (caso 2026: visita Cruz Roja a Pisagua, solo mes tras ~17 métodos), NO crear evento con día inventado — se pliegan los datos como ampliación en un evento preexistente afín (precedente: Plan Z y Pisagua en `19730911-1`) y el episodio queda en `TAREAS/` como `🟡` con el log de métodos y leads abiertos. Una fecha inventada es peor que un pendiente documentado.

**Para retomar una tarea:**
1. Crear evento siguiendo `.agents/skills/content-model/SKILL.md#plantilla-copiable` (plantilla copiable)
2. Mínimo 5 fuentes de medios distintos, nunca red social como fuente única
3. Eventos 2019-2021 (era Piñera) necesitan entidades nuevas en `src/content/people|organizations/*.md`
4. Tras cada tanda: `pnpm run generate-index` + verificar 0 fuentes huérfanas
5. Eliminar fila de `TAREAS/` (queda documentado por ID del evento creado)

Usuario valida con `pnpm run build`.
