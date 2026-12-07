---
name: fuentes-gubernamentales
description: Fuentes gubernamentales directas antes que prensa reinterpretada (Presidencia, ministerios, servicios, BCN/LeyChile, Cámara/Senado, INE/CPLT). Usa esta skill SIEMPRE al investigar eventos del Estado, buscar cifras oficiales, votaciones, normativa, remuneraciones o reducir sesgo, incluso si solo dice 'buscar fuente oficial' o 'verificar cifra'.
---

# Fuentes gubernamentales — fuente directa antes que prensa

> Cuándo cargar: vas a investigar un evento que involucra al Estado, necesitas cifras, votaciones, normativa, remuneraciones, transparencia o quieres reducir sesgo con fuente primaria antes que reinterpretación de prensa.
> **Handoff:** si descubres una nueva fuente oficial, cambia una URL, agregas un ministerio/servicio o calibras el uso (WAF, paywall, caída), actualiza este skill en la misma sesión.

> **Principio anti-sesgo:** **fuente directa primero**. El vault prioriza el dato en su fuente generadora (Presidencia, ministerio, BCN/LeyChile, Cámara/Senado, servicio, INE, CPLT, SAI) y deja la prensa como segunda fuente que confirma, contextualiza o aporta reacciones. Esto reduce el sesgo de reinterpretación y hace los eventos verificables contra el registro oficial. Ver `event-rules.md:10` y `content-model.md` (votaciones, cifras).

## Cómo usar esta skill (flujo para agentes)

1. **Identifica el dominio** del evento (Presidencia, ministerio sectorial, servicio, legislativo, remuneraciones, normativa). Ubica la fila en las tablas de abajo.
2. **Intenta la fuente oficial primero** con `read_url` o `defuddle`/`pnpm run fetch-content` (ver `tools.md`). Si falla por WAF/JS (ej. `camara.cl` 403, `consultatransparencia.cl` caído), usa el mirror o la alternativa documentada en la fila.
3. **Cita la URL oficial como fuente primaria** en `src/content/sources/*.md` con `medio:` exacto (ej. `Presidencia de la República`, `Biblioteca del Congreso`, `Senado de Chile`, `Cámara de Diputados`, `Ministerio de Salud`). Agrega la prensa como fuente secundaria (mínimo 5 fuentes totales, nunca red social sola).
4. **Si la fuente oficial está caída o no tiene sitemap**, no la agregues al catálogo `sitemaps/` — es `fetch-on-demand` (ver `sitemaps.md` → “Sitios institucionales SIN sitemap”).
5. **Para votaciones** (`tipo: votacion`) siempre cita la URL nominal concreta de Cámara/Senado además de prensa (ver “Poder Legislativo” abajo y `content-model.md`).

Si la fuente directa contradice la prensa, documenta la desincronización con párrafo + tabla (ver `content-model.md` → Cifras en disputa) y deja lo no conciliado en `TAREAS/` con `Origen:`.

## Presidencia

| Institución | URL | Notas |
| --- | --- | --- |
| Presidencia de la República (Prensa) | <https://prensa.presidencia.cl> | Comunicados — validado 2026-08-27: `fetch` falla desde esta red (transport error); probar `fetch-impersonate` o `<https://www.gob.cl/noticias/>` como fallback |
| Gobierno de Chile (Noticias) | <https://www.gob.cl/noticias/> | Noticias del Ejecutivo — OK 2026-08-27 |
| Sec. Gral. de la Presidencia (Segpres) | <https://www.minsegpres.gob.cl/noticias/> | OK 2026-08-27 |
| Sec. Gral. de Gobierno (Segegob) | <https://www.msgg.gob.cl/noticias/> | Validado 2026-08-27: `fetch` falla desde esta red; probar `fetch-impersonate` |
| Prensa Presidencia Comunicados | <https://prensa.presidencia.cl/comunicados.aspx> | Listado histórico — mismo `fetch` que arriba |

## Ministerios — Economía y Hacienda

| Institución | URL |
| --- | --- |
| Ministerio de Hacienda | <https://www.hacienda.cl/noticias-y-eventos/noticias> |
| Ministerio de Economía, Fomento y Turismo | <https://www.economia.gob.cl/category/noticias> |
| Ministerio de Minería | <https://www.minmineria.gob.cl/> | Noticias en `?cat-noticias=noticias` (validado 2026-08-27; dominio `.cl` obsoleto) |
| Ministerio de Energía | <https://energia.gob.cl/noticias> |

## Ministerios — Interior y Seguridad

| Institución | URL |
| --- | --- |
| Ministerio del Interior | <https://www.interior.gob.cl/noticias/> |
| Ministerio de Justicia y Derechos Humanos | <https://www.minjusticia.gob.cl/category/noticias/> |

## Ministerios — Social y Salud

| Institución | URL |
| --- | --- |
| Ministerio de Salud | <https://www.minsal.cl/category/noticias/> |
| Ministerio del Trabajo y Previsión Social | <https://www.mintrab.gob.cl/category/noticias/> |
| Ministerio de Desarrollo Social y Familia | <https://www.desarrollosocialyfamilia.gob.cl/noticias> |
| Ministerio de la Mujer y la Equidad de Género | <https://minmujeryeg.gob.cl/?cat=noticias> |
| Ministerio de Educación | <https://www.mineduc.cl/noticias/> |
| Ministerio de las Culturas, las Artes y el Patrimonio | <https://www.cultura.gob.cl/noticias/> |
| Ministerio del Deporte | <https://www.mindep.cl/noticias> |

## Ministerios — Infraestructura y Territorio

| Institución | URL |
| --- | --- |
| Ministerio de Obras Públicas | <https://www.mop.gob.cl/noticias/> (`/prensa/` da 404) |
| Ministerio de Vivienda y Urbanismo | <https://www.minvu.gob.cl/noticias/> |
| Ministerio de Transportes y Telecomunicaciones | <https://www.mtt.gob.cl/noticias> |
| Ministerio de Bienes Nacionales | <https://www.bienesnacionales.cl/noticias/> |

## Ministerios — Otros

| Institución | URL |
| --- | --- |
| Ministerio de Relaciones Exteriores | <https://www.minrel.gob.cl/noticias> |
| Ministerio de Agricultura | <https://www.minagri.gob.cl/noticias/> |
| Ministerio del Medio Ambiente | <https://mma.gob.cl/noticias/> |
| Ministerio de Ciencia, Tecnología, Conocimiento e Innovación | <https://www.minciencia.gob.cl/noticias/> |

## Servicios Públicos

| Institución | URL | Notas |
| --- | --- | --- |
| SENAPRED | <https://www.senapred.cl/noticias/> | Prevención y Respuesta ante Desastres |
| Servicio Nacional de Migraciones (SERMIG) | <https://serviciomigraciones.cl/> | Portal oficial; el Balance Migratorio 2026 se consulta en <https://datastudio.google.com/reporting/c45a1db4-25a1-4afb-9a56-d19425f8a6d5/page/EiD0F> y actualiza mensualmente expulsiones, salidas, reconducciones e ingresos por pasos no habilitados |
| Unidad de Análisis Financiero (UAF) | <https://www.uaf.cl/es-cl/> | Portal oficial; las notas se consultan en `noticia-detalle?id=<n>`. Fuente primaria para cifras de alertas, carga y propuestas de la UAF ante comisionesParlamentarias |
| SII | <https://www.sii.cl/noticias/> | Servicio de Impuestos Internos. **Resoluciones exentas**: el índice del año (`<https://www.sii.cl/normativa_legislacion/resoluciones/2026/res_ind2026.htm>`) enlaza cada una como `resoNN.pdf` con comillas simples, sin link visible en el listado; la URL se compone directo (`.../2026/reso69.pdf`) y se lee con `pnpm run pdf-extract`. **Noticias**: `sii.cl/noticias/AAAAMMDDnotiNN<slug>.htm` (el nombre codifica la fecha, p. ej. `2026/030626noti01smn.htm`); traen la postura oficial y las nóminas, pero sin `<p>` con texto legible para `fetch` (el contenido va en tablas). Los comunicados de las comparecencias ante comisiones del Senado tienen su propia nota en `senado.cl/comunicaciones/noticias/` |
| SERNAC | <https://www.sernac.cl/> | Portal principal (validado 2026-08-27: `/portal/noticias/` → 404) |
| Servel — resultados por mesa (2ª votación 2025) | <https://www.servel.cl/resultados-preliminares-segunda-votacion/> → ZIP <https://www.servel.cl/wp-content/uploads/2025/12/Datos_SegundaVotacion.zip> | XLSX `PRELIMINARES_PRESIDENTE_DE_LA_REPUBLICA_En_Chile.xlsx`: voto por candidato y mesa; base oficial para cifras comunales (Ñuñoa 87.770/83.961 = 51,109%/48,891%). Wayback lo respalda |
| Tesorería General de la República | <https://www.tgr.cl/noticias/> | Redirige a `tgr.gob.cl` |
| Servicio Nacional de Aduanas | <https://www.aduana.cl/> | Portal principal (validado 2026-08-27: `/noticias/aduana/site/...` → 404) |
| Comisión Nacional de Energía (CNE) | <https://www.cne.cl/noticias/> | Redirige a `/nuestros-servicios/.../noticias/` |
| Instituto de Salud Pública (ISP) | <https://www.ispch.cl/> | Portal principal (validado 2026-08-27: `/noticias/` no responde desde esta red; verificar con `fetch-impersonate`) |
| Servicio Agrícola y Ganadero (SAG) | <https://www.sag.gob.cl/noticias> | |
| U. de Chile — Revalidación de títulos extranjeros | <https://revalidaciones.uchile.cl/> | Sitio de consulta de títulos revalidados (excluye países con tratado, cuyo registro lleva Minrel). Búsqueda por nombres/paterno/materno contra `GET /api/revalidaciones/revalidados`; 204 = sin resultados. Verificado sep-2026 (caso Rubio: tres combinaciones sin resultados). Solo referencial, no sustituye certificados oficiales |

## Combustibles y energía — ENAP, CNE y normativa

| Institución | URL | Notas |
| --- | --- | --- |
| ENAP — Informe semanal de precios de combustibles | Índice vigente <https://www.enap.cl/informacion-comercial/informe-semanal-de-precios> · histórico <https://www.enap.cl/informe-semanal-de-precios> | **Fuente primaria de toda variación de combustibles.** Se publica **todos los miércoles** y cubre la semana siguiente (jueves a miércoles). Cada informe es un PDF de 1 página en `<https://www.enap.cl/files/get/<i>d>`, firmado "Santiago, <fecha>" al pie, con la variación estimada por litro de gasolina 93/97, diésel, kerosene y GLP vehicular, y el aviso de que ENAP no fija el precio final. El histórico ordena los PDFs por rótulo ("INFORME DE PRECIOS ESTIMADOS PARA COMBUSTIBLES-<DD> AL <DD> DE <MES> DE <AÑO>"), así que el del día se localiza por el rango de fechas y no por fecha de subida. El índice solo muestra los ~8 más recientes: los informes de meses anteriores están en las páginas `?year=<AAAA>&page=<N>` (5 páginas por año), y el PDF viejo se localiza por el rótulo, no por su número de archivo. `fetch-content` cae en `archive.ph` con "No results" en estas páginas de índice (soft-404 que la escalera no siempre detecta): leer el índice con `Invoke-WebRequest` + regex `href="(<https://www\.enap\.cl/files/get/\d+>)"` y luego `pnpm run pdf-extract -- <URL del PDF>` |
| Diario Oficial de la República de Chile | Edición electrónica <https://www.diariooficial.interior.gob.cl/edicionelectronica/index.php?date=DD-MM-AAAA&edition=NNNNN> · PDF por documento | **Fuente primaria de decretos y normas.** El listado por directorio (`/publicaciones/<AAAA>/<MM>/<DD>/<edición>/01/`) responde **403**, así que no se pueden enumerar los documentos: hay que llegar con el `CVE` impreso dentro del propio documento, que da la URL directa `<https://www.diariooficial.interior.gob.cl/publicaciones/<AAAA>/<MM>/<DD>/<edición>/01/<CVE>.pdf>` (p. ej. CVE 2787030 = edición 44.407 del 23-mar-2026, DS 103 exento del MEPCO). El `CVE` se obtiene del encabezado de la norma cuando el recorte reproduce la primera página, o del enlace `edicionelectronica` que citan los medios. Leer con `pnpm run pdf-extract` |
| ENAP — capacidad de refinación | <https://www.enap.cl/nuestras-operaciones/refinacion-y-comercializacion-rc/enap-refinerias/bio-bio> | Fichas por refinería (capacidad de destilación, dotación); sin fecha de publicación, la fecha de la fuente es la de consulta |
| CNE — informes y estudios | <https://www.cne.cl/noticias/> | Además del Reporte Mensual del Sector Energético, la CNE publica estudios en `cne.cl/wp-content/uploads/<AAAA>/<MM>/<archivo>.pdf` (p. ej. el informe de combustibles carbono neutral elaborado por DEUMAN, subido en marzo de 2026 y de 204 páginas). Son la fuente primaria para el marco regulatorio de biocombustibles y mezclas: su sección 6.4 analiza bioetanol y su capítulo de normativa cita el D.S. N°11/2008, que limita la mezcla con gasolina a 2% o 5% |
| LeyChile vía MCP `leychile` → URL oficial | `<https://www.bcn.cl/leychile/navegar?idNorma=<idNorm>a>` | El `idNorma` que devuelve el MCP es **el mismo** de BCN/LeyChile, así que la URL oficial se compone sin buscar: `search_laws` para localizar, `get_article`/`get_modifications`/`list_versions` para leer articulado, vigencia y cadena de modificaciones, y `<https://www.bcn.cl/leychile/navegar?idNorma=<idNorma>>` como `url` de la fuente con `medio: Biblioteca del Congreso Nacional (LeyChile)`. Citar el articulado literal (ej. D.S. N°11/2008 art. 11 sobre mezcla de bioetanol) permite contrastar lo que afirma la prensa sin tener que abrir bcn.cl |

**Normas de licencias médicas (idNorma verificados):** Ley 19.799 = `196640` (art. 2 letra g, firma electrónica avanzada creada con medios bajo control exclusivo del titular) · Código Sanitario DFL 725/1967 = `5595` (art. 115, cirujano-dentistas sólo atenciones odonto-estomatológicas) · DS 3/1984 MINSAL = `7281` (arts. 1, 5 y 7: definición de licencia médica, acto médico administrativo y responsabilidad del profesional certificador). SUSESO Circular 3931 del 23-oct-2026: <https://www.suseso.gob.cl/612/w3-article-792753.html> y PDF `www.suseso.gob.cl/612/articles-792753_archivo_01.pdf` (leer con `pdf-extract`); delimita a los dentistas a patologías odontoestomatológicas y a los especialistas en Cirugía y Traumatología Bucomaxilofacial al territorio craneomaxilofacial.

**Lectura de LeyChile:** las páginas `navegar?idNorma=` renderizan con JS (`fetch` devuelve sólo el shell) y el MCP `leychile` puede fallar (`search_laws` → `search_articulos_deep` no existe; `get_article` → `column nombres_uso_comun does not exist`). Con el `idNorma` ya conocido, leer el texto con `r.jina.ai/<URL de bcn.cl>` y un artículo puntual con `pnpm run browser-extract -- <URL con idParte>` (el índice de la norma entrega los `idParte`).

## Mercado de capitales

| Institución | URL | Uso |
| --- | --- | --- |
| Bolsa de Comercio de Santiago — Estadísticas Anuales | <https://servicioscms.bolsadesantiago.com/Sintesis%20y%20Estadisticas/Estad%C3%ADsticas%20Anuales%202006.pdf> | PDF oficial histórico; la página de ranking separa capitalización bursátil, montos transados y rentabilidad. Para años recientes el nombre/acento del archivo cambia (por ejemplo, `Sintesis%20y%20Estadistica%20Anual%202025.pdf`); localizar el PDF y citar la URL exacta, con `medio: Bolsa de Comercio de Santiago` en la lista blanca. |

## Compras públicas — licitaciones y órdenes de compra

| Institución | URL | Uso |
| --- | --- | --- |
| Mercado Público — ficha de licitación | <https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?idlicitacion=NNNNNN-N-LE26> | Bases, cronograma, estimado, descripción oficial y estado (adjudicada/desierta); fetch-legible con `fetch-content` (relega a `fetch-impersonate`, ~355K chars). Citar como fuente `tipo: documento`, `medio: Mercado Público` (valida por la ficha org `mercado_publico`) |
| Mercado Público — orden de compra | <https://www.mercadopublico.cl/PurchaseOrder/Modules/PO/DetailsPurchaseOrder.aspx?codigoOC=776-670-SE26> | Ficha de la OC: estado, fecha de envío, comprador/proveedor con RUT, total neto + IVA + TOTAL OC, folio SIGFE y demandas ante el Tribunal de Contratación Pública. Es la evidencia primaria del monto realmente cursado (el parámetro `?qs=` cifrado no es reutilizable). `fetch-content` la lee con `fetch-impersonate`; el parámetro `idlicitacion=` con el número de OC NO muestra la orden |
| Poder Judicial — consulta de causas | <https://oficinajudicialvirtual.pjud.cl/home/index.php> | Sin endpoint público sin sesión: la consulta unificada de causas exige ClaveÚnica o Clave Poder Judicial, y `opt.pjud.com` no resuelve desde esta red. Una "acogida a trámite" o admisibilidad solo se puede confirmar con el número de rol/RIT y acceso autenticado; sin eso, el documento presentado acredita la interposición, no la admisión |
| Poder Judicial — estadísticas de recursos | `pjud.cl/prensa-y-comunicaciones/noticias` → 404 | **No publica tasa de acogida de amparos por materia** (ni por rebaja de condena): el máximo tribunal informa fallos caso a caso, no series agregadas consultables. Cuando un evento necesite "qué porcentaje de amparos se acogen", el registro verificable es el informe que el ministerio respectivo entrega al Congreso (con desglose por año y por vía, judicial vs administrativa) y los recuentos de prensa se citan como tales, nunca como dato del Poder Judicial. Los conteos de amparos caso a caso se reconstruyen por revisión de decretos y causas, como hizo CIPER |
| TodoLicitaciones (espejo) | <https://www.todolicitaciones.cl/licitacion/NNNNNN-N-LE26/slug> | Adjudicatario y monto adjudicado cuando la ficha oficial no los renderiza; agregador sin reportería, solo como espejo con `medio: TodoLicitaciones` (ya en whitelist) y org `tipo: medio_comunicacion` con nota de espejo |

## Poder Legislativo — Historia política, normativa y votaciones

| Institución | URL | Uso |
| --- | --- | --- |
| BCN — LeyChile (normas) | <https://www.bcn.cl/leychile> | Texto vigente de leyes, historia de la ley |
| BCN — Historia Política | <https://www.bcn.cl/historiapolitica> | Biografías oficiales 1823–presente (presidentes, ministros, parlamentarios, gobernadores, constituyentes) |
| Cámara — Sesiones | <https://www.camara.cl/legislacion/sesiones/> | |
| Cámara — Noticias y prensa | <https://www.camara.cl/cms/AAAA/MM/DD/slug/> | Comunicados por sesión y comisión, fetchables sin WAF (a diferencia de las votaciones); traen conteo oficial, quórum y acuerdos, útiles como fuente primaria para eventos legislativos históricos |
| Cámara — Votaciones (sesión) | <https://www.camara.cl/legislacion/sala_sesiones/votaciones.aspx> | Detalle nominal por votación (a favor/en contra/abstención); `web.archive.org/save` sobre `camara.cl` devuelve HTTP 520, así que estas fuentes quedan sin `respaldos[]` y la ausencia se anota en `notas` |
| Cámara — Votaciones por proyecto | <https://www.camara.cl/legislacion/ProyectosDeLey/votaciones.aspx?prmBOLETIN=18216-05&prmID=18872> | Todas las votaciones de un boletín |
| Senado — Tramitación | <https://www.senado.cl/tramitacion-de-proyectos> | |
| Senado — Votaciones en Sala | <https://www.senado.cl/actividad-legislativa/sala/votaciones> | |

**Cámara (votaciones):** el listado por sesión permite ver el detalle nominal de cada votación; el listado por proyecto rastrea un boletín `NNNNN-NN` a lo largo de su tramitación. Para `tipo: votacion` cita la URL concreta como fuente oficial (`medio: Cámara de Diputados` / `Senado de Chile`) además de prensa y registra conteos como `[[cifras/...]]` (ej. vetos megarreforma `20260810-10`).

**BCN — Historia Política:** base de datos gubernamental, no prensa. Usar como hecho primario y citar `medio: Biblioteca del Congreso`. Es la fuente para verificar `cargos[]` históricos (gabinetes, `TAREAS/GABINETES-VERIFICACION.md`) y biografías.

## Remuneraciones del Presidente y transparencia

Referencia para sueldos de autoridades, reajuste legal y actualización IPC.

| Institución | URL | Notas |
| --- | --- | --- |
| Presidencia — TA vigente (PortalPDdT) | <https://www.portaltransparencia.cl/PortalPdT/pdtta?codOrganismo=AA001> | Dato vivo: Personal y remuneraciones (Planta, Contrata, Honorarios, Escala), Adquisiciones, Info Presupuestaria. Detalle por JSF — fetch trae categorías, tablas requieren navegador |
| Presidencia — Transparencia histórica | <https://transparenciaactiva.presidencia.cl/> | Congelado al 12/10/2018 (solo Boric I hacia atrás); el index deriva al PortalPdT. Causa del fallo `fetch`: cadena TLS incompleta (curl_cffi: unable to get local issuer); `fetch-impersonate` también falla — solo `NODE_TLS_REJECT_UNAUTHORIZED=0` para diagnóstico |
| Presidencia — Dotación de Planta 2014 | <https://transparenciaactiva.presidencia.cl/2014/per_planta.html> | fetch directo y fetch-impersonate fallan, pero r.jina.ai/ la trae completa (verificado oct-2026 con la tabla de autoridades) |
| Presidencia — Dotación de Planta 2018 | <https://transparenciaactiva.presidencia.cl/2018/per_planta.html> | Mismo |
| Presidencia — Remuneraciones 2018 | <https://transparenciaactiva.presidencia.cl/2018/per_remuneraciones.html> | Mismo |
| Senado — Informe de Transparencia | <https://tramitacion.senado.cl/appsenado/index.php?ac=informeTransparencia&anno=2023&mesid=0&mo=transparencia&tipo=10> | |
| CFR — Registro Público (Comisión 38 bis) | <https://comision38bis.gob.cl/registro-publico> | La consulta por mes usa `?mes=YYYY-MM` (por ejemplo, <https://comision38bis.gob.cl/registro-publico?mes=2026-07>); el registro declara que los montos son reportados por cada institución |
| BCN — Ley 21.830 | <https://www.bcn.cl/leychile/navegar?idNorma=1225354> | Texto oficial; fija $553.553 (18–65), $412.938 (menores de 18/mayores de 65) y $356.815 (no remuneracionales) desde mayo de 2026 |
| INE — BDE IPC serie empalmada | <https://si3.bcentral.cl/Siete/ES/Siete/Cuadro/CAP_PRECIOS/MN_CAP_PRECIOS/IPC_EMP_2023/638415285164039007> | Serie base diciembre de 2023=100; para agosto de 2026 muestra 113,15 |
| Observatorio Social — CBA y líneas | <https://observatorio.ministeriodesarrollosocial.gob.cl/nueva-serie-cba-2026> | Informes mensuales; para agosto de 2026, CBA $92.327 y líneas por persona equivalente según condición de arrendatario |
| Observatorio Social — CASEN ingresos | <https://observatorio.ministeriodesarrollosocial.gob.cl/storage/docs/casen/2024/Resultados_ingresos_Casen_2024.pdf> | Ingresos monetarios de hogar y per cápita; no mezclar con remuneración individual |
| INE — ESI 2025 | <https://www.ine.gob.cl/sala-de-prensa/prensa/general/noticia/2026/07/14/la-mitad-de-las-personas-ocupadas-en-chile-percibieron-ingresos-menores-o-iguales-a-$680.000-en-2025> | Ingreso laboral neto por persona ocupada; no confundir con ingreso de hogar |
| INE — Calculadora IPC | <https://calculadoraipc.ine.gob.cl/> | |
| INE — Manual IPC (PDF) | <https://www.ine.gob.cl/docs/default-source/%C3%ADndice-de-precios-al-consumidor/metodologias/base-anual-2018-100/metodolog%C3%ADa.pdf> | PDF metodología |

## Verificación de montos de autoridades (régimen 38 bis)

Cadena: Resolución N°5/2024 → adecuación IPC **+7,8%** (Oficio N°26/2025 Anexo 1) → registro mensual. **El "exceso" de ~$220–285 mil en los cargos de confianza ya está explicado: es el gasto de representación**, equivalente al 30% del sueldo base de la EUS del grado, beneficio que el numeral 36 de la Resolución N°5/2024 mantiene vigente. Dieta legal + gasto de representación = monto reportado, y cuadra al peso para Presidente, ministros, subsecretarios y Director Administrativo de Presidencia. Parlamentarios y SEREMIs base no lo llevan porque su tope no lo incluye.

| Fuente | URL | Uso para verificar montos |
| --- | --- | --- |
| CFR — Registro Público | <https://comision38bis.gob.cl/registro-publico?reportes_publicos%5Bperiodo%5D=AAAA-MM> | Serie mensual completa. El período va **URL-encoded** entre corchetes; sin él devuelve el mes más reciente (no hay botón de descarga: parsear el HTML por `<thead class="registro-publico">`, que agrupa en secciones Autoridades y Asesores) |
| CFR — Oficio I N°1 de 2026 (3-mar-2026) | <https://comision38bis.gob.cl/resoluciones-y-publicaciones/oficio-i-n-1-de-la-comision-para-la-fijacion-de-remuneraciones-que> | **Clave del exceso**: gasto de representación = 30% del sueldo base EUS, con ejemplo oficial `$870.325 x 0,3 = $261.098`; viáticos al 12% del grado 1A; asignación de zona con el +40% de la Ley N°19.354; zonas extremas en 4 cuotas; prohíbe compensar horas extra |
| CFR — Base jurisprudencial | <https://comision38bis.gob.cl/base-jurisprudencial> | Oficios D interpretativos. El listado trae el **título completo** en el `<a>` aunque el slug esté truncado; cada slug sirve el PDF directo (leer con `pdf-extract`). El D N°46 (11-jun-2026) reajusta +1,4% la base de esos beneficios (Ley N°21.806); D N°04 y D N°09 delimitan qué emolumentos quedan fuera |
| CFR — Resoluciones exentas (monto adicional SEREMIs) | <https://comision38bis.gob.cl/resoluciones-y-publicaciones> | N°5/2026 (Salud, +20%), N°7 y N°8/2026 (Medio Ambiente y Obras Públicas): aplican el 10% o el 20% del resuelvo N°9 de la Resolución N°5/2024 |
| CFR — Informes periódicos | <https://comision38bis.gob.cl/resoluciones-y-publicaciones> | "Informe sobre el Registro Público" (jun-2025) e "Informe sobre la implementación y alcances del nuevo sistema" (jul-2025–mar-2026); el segundo documenta el esquema de carga doble de marzo 2026 y lista los oficios emitidos |
| CFR — Actas de sesiones | <https://comision38bis.gob.cl/actas-de-sesiones> | Criterio de "renta bruta única y total", cálculo del IPC |
| CPLT — Jurisprudencia (amparos) | <https://jurisprudencia.cplt.cl/> | Amparos sobre remuneraciones (reemplaza dictámenes CGR — contralor.cl es stub) |
| Plataforma SAI (Ley 20.285) | <https://www.consejotransparencia.cl/solicitud-informacionpublica/> | Pedir desglose a Presidencia/CFR/DIPRES (vía decisiva; `consultatransparencia.cl` caído) |
| Portales de transparencia estatal | <https://tp.cplt.cl/> · <https://www.infotransparencia.cl/> | Agregadores por organismo |
| Transparencia activa por servicio | dominio `transparencia` de cada servicio (ej. SII, SAG, Junaeb, SEA, DT) | Planillas propias. Cuentan **más** cargos por sobre la renta presidencial que el Registro CFR (los "46 funcionarios" frente a 12 en jun-2026) porque la planilla incluye personal ajeno al artículo 38 bis: son poblaciones distintas, no cifras contradictorias |
| GOREs — transparencia regional | sitio de cada GORE | Remuneración del gobernador/a (dispersión por zona extrema) |
| Cámara — Transparencia activa | <https://www.camara.cl/transparencia/transparencia_activa.aspx> | Dietas + asignaciones (WAF 403 a curl; verificar en menú) |
| Empresas estatales — memorias | BancoEstado, TVN, CNTV, Banco Central | Únicos sobre Presidente ($16–17M): honorarios de directorio |
| Prensa/fact-checking locales | catálogo `sitemaps/` (`rg -i -uu '11\.308\|9\.371\|17\.370' sitemaps/websites/<medio>/`) | Cobertura mensual del registro |

**Gasto de representación medido contra el Registro (jun-2026)**: Presidente $237.970 · ministros $261.098 · subsecretarios $251.171 · Director Administrativo de Presidencia $284.489. SEREMI con monto autorizado: +10% = $5.014.707 y +20% = $5.464.934, sobre la base de $4.554.112.

Pendientes conocidos: (a) los topes de los asesores se fijan como porcentaje de la remuneración de la autoridad asesorada (Coordinador de Asesores 85%, Asesor Estratégico 90%), pero la **autorización del cupo de excepción que exige DIPRES + visación CFR no se publica** — es lo que hay que pedir por SAI; (b) el Registro marca "NO APLICA" en cargos con cartera dupla (p. ej. el biministro de Minería, cuya renta se imputa en Economía) y no explica los meses atípicos puntuales.

## Referencias de investigación (no prensa)

| Herramienta | URL | Uso |
| --- | --- | --- |
| GDELT Project | <https://www.gdeltproject.org/> | Base global de eventos (100+ idiomas, cada 15 min), API abierta para cruzar contexto internacional |
| Meganoticias — Hemeroteca | <https://www.meganoticias.cl/hemeroteca/> | Archivo por año/trimestre/día (2026+); útil cuando sitemap no entrega URL |
| ley-chile (repo + MCP) | <https://github.com/pisanvs/ley-chile> | DB leyes chilenas + MCP `<https://leyes.pisanvs.cl/api/mcp>` (8 tools: search_laws, get_law, get_article, …) — NO es fuente oficial, citar siempre `BCN/LeyChile` |
| Embajada de Estados Unidos en Chile | <https://cl.usembassy.gov/> | Comunicados y textos primarios de la misión estadounidense en Chile; útil para contrastar documentos de seguridad y cooperación con la posición de Cancillería |
| WIPO — Global Innovation Index | <https://www.wipo.int/gii-ranking/en/chile> | Perfil oficial de innovación de Chile; reporta ranking general, insumos y resultados, con advertencias metodológicas del GII |
| ONU DESA — Comité Negociador (Convención Marco de Cooperación Fiscal Internacional) | <https://financing.desa.un.org/unfcitc> | Fuente primaria del proceso multilateral. El `fetch` directo devuelve solo navegación: leer con `r.jina.ai` (trae "Key Dates" y los "Latest Updates" con los PDF de cada sesión). Los borradores de los co-presidentes se citan como `tipo: documento` con `medio: Naciones Unidas` y fecha propia del documento, p. ej. `A/AC.298/CRP.32` del 21-jul-2026 (Zero Draft de la Convención), que se lee con `pnpm run pdf-extract` sobre el `.pdf` en `sites/default/files/AAAA-MM/`. Contiene el articulado citado en los eventos del vault sobre soberanía fiscal |
| OCDE — estudios económicos de Chile | <https://www.oecd.org/en/countries/chile.html> | Informes oficiales sobre productividad, I+D, innovación digital y proyecciones; preferir la página del informe o capítulo concreto |

- **GDELT:** no es prensa ni gubernamental; útil para validar escala/contexto internacional antes de fijar expectativa en `TAREAS.md`. No reemplaza fuente primaria.
- **Hemeroteca Meganoticias:** catálogo ya indexa sitemap (desde 2011); hemeroteca es interfaz por fecha para hallar URL exacta.
- **ley-chile MCP:** útil para consultas programáticas (texto vigente, historia, diff). Si `search_laws` falla (Meilisearch caído), usar acceso directo por `idNorma` o `leychile.cl` web. Citar siempre BCN.

## Historia económica de la dictadura (1973-1990)

El catálogo de `sitemaps/` **no cubre esta época** (los medios grandes llegan a ~2004-2009; emol a 1999), así que los eventos de 1970-1980 salen por fetch bajo demanda. Fuentes primarias que sí resuelven la fecha exacta:

| Fuente | URL | Uso |
| --- | --- | --- |
| LeyChile (normas de la Junta) | `<https://www.bcn.cl/leychile/navegar?idNorma=N>` | Fecha y articulado literal de los decretos leyes. El MCP `leychile` **no indexa el período 1973-1990** (las búsquedas devuelven normas de otros organismos y de otra época): llegar por `idNorma` directo o por el `idNorma` que cita un artículo académico. Ej. DL 966 de 1975 = `idNorma=6423`; el texto lleva la fecha de firma en el encabezado y el día de publicación en el `Published Time` |
| BCN — Asesoría Técnica Parlamentaria | `<https://www.bcn.cl/obtienearchivo?id=repositorio/.../archivo.pdf>` | Informes que compilan series históricas (desempleo, precios). **El endpoint da 503 intermitente por WAF** con `fetch` simple: reintentar o usar `pdf-extract`, que sí lo baja completo. `medio: Biblioteca del Congreso Nacional de Chile` |
| Memoria Chilena (Biblioteca Nacional) | `<https://www.memoriachilena.gob.cl/602/w3-article-NNNNN.html>` | Fichas de documentos primarios con la fecha del hecho en la descripción, no en el `<meta>`: el `fecha:` de la fuente es el día en que se consulta y eso va anotado en `notas`. Aquí están el texto del Programa de Recuperación Económica, la carta de Friedman a Pinochet y *El Ladrillo* |
| Economía y Sociedad | `<https://www.economiaysociedad.cl/...>` | Dossier Revolución Liberal: reproduce discursos y cartas completos con la fecha en el subtítulo. `r.jina.ai` y `defuddle.md` los leen bien |
| FPP Chile / Fundación de Estudios Económicos BHC | `<https://www.fppchile.org/wp-content/uploads/...>` | PDF de las publicaciones de los ciclos de 1975 (conferencia de Friedman). Solo por `pdf-extract`: `fetch` devuelve el binario crudo |

**Datación de hitos económicos:** el patrón que funcionó para 1975 fue anclar cada anuncio en un documento con fecha propia (el decreto ley que lo obliga, la hemeroteca que lo transcribe) y no en un artículo de prensa que lo retrospectiva. La diferencia importa: el 24-abr-1975 sale de la transcripción DIPRES y del rótulo del discurso, con el DL 966 de 10-abr como contexto legal; no de un "50 años después" de prensa.

## Estado de validación (última revisión: 2026-08-27)

Validado con `node scripts/validate/validate-fuentes.mjs` (60 URLs, timeout 12s, UA Mozilla, `fetch` Node + `webfetch` cruzado):

- **OK 46** — `gob.cl`, `hacienda.cl`, `economia.gob.cl`, `energia.gob.cl`, `interior.gob.cl`, `minjusticia.gob.cl`, `minsal.cl`, `mintrab.gob.cl`, `desarrollosocialyfamilia.gob.cl`, `minmujeryeg.gob.cl`, `mineduc.cl`, `cultura.gob.cl`, `mindep.cl`, `mop.gob.cl/noticias/`, `minvu.gob.cl`, `mtt.gob.cl`, `bienesnacionales.cl`, `minrel.gob.cl`, `minagri.gob.cl`, `mma.gob.cl`, `minciencia.gob.cl`, `senapred.cl`, `sii.cl`, `sernac.cl/`, `tgr.cl`, `aduana.cl/`, `cne.cl`, `sag.gob.cl`, `bcn.cl/*`, `senado.cl/*`, `portaltransparencia.cl/`, `comision38bis.gob.cl/*`, `calculadoraipc.ine.gob.cl`, `ine.gob.cl/.../metodología.pdf`, `jurisprudencia.cplt.cl`, `consejotransparencia.cl/*`, `tp.cplt.cl`, `infotransparencia.cl`, `gdeltproject.org`, `meganoticias.cl/hemeroteca`, `github.com/pisanvs/ley-chile`.
- **WAF 403 esperado 4** — `camara.cl/*` (sesiones, votaciones, transparencia) bloquea `fetch` Node/curl; usar `fetch-impersonate` o verificar en menú (documentado).
- **Reemplazos 3** — `mop.gob.cl/prensa/` → `noticias/`, `sernac.cl/portal/noticias/` → `sernac.cl/`, `aduana.cl/.../taxport_1___1.html` → `aduana.cl/` (arriba). `leyes.pisanvs.cl/api/mcp` da 404 por `fetch` GET — es endpoint MCP, no página; usar tool MCP (no es fallo).
- **Errores de red 9** — `prensa.presidencia.cl*`, `msgg.gob.cl`, `minmineria.gob.cl` (webfetch OK, `fetch` Node falla — usar `fetch-impersonate`), `ispch.cl`, `transparenciaactiva.presidencia.cl*` (4, salvo dotacion 2014 via r.jina.ai) — no responden a `fetch` Node desde esta red; pueden requerir `fetch-impersonate` o red chilena. Se mantienen con nota y fallback (`gob.cl`, `portaltransparencia.cl`).

Para re-validar: `node scripts/validate/validate-fuentes.mjs` (repite el chequeo; actualiza notas y handoff si cambias URLs).
