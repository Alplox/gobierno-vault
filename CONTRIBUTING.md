# Contribuir

Vault estático de eventos de gobierno de Chile (Astro + markdown). Las reglas completas viven en `AGENTS.md` y `.agents/skills/`.

## Flujo

1. Rama corta desde `main`.
2. Evento nuevo: `pnpm run new-event -- "Título" --tema ...` asigna el ID mirando `origin/main`, el working tree y `TAREAS/`.
3. Completa el evento con fuentes inline y el barrido de búsqueda que pide `.agents/skills/event-rules/`.
4. `pnpm run validate` y `pnpm run build`.
5. PR pequeño. Antes de marcarlo ready: `git fetch origin && git rebase origin/main`.

## Conflictos concurrentes

- **Mismo ID de evento** (`YYYYMMDD-N` en dos ramas): `pnpm run renumber-event -- <viejo> <nuevo>` renombra y actualiza todas las referencias.
- **Índices regenerados**: descarta tu copia (`git checkout -- <archivo>`) y se regeneran en `main` tras el merge.
- **Mismo evento editado por dos ramas**: resuelve a mano conservando ambos hechos; en `actualizado:` deja la fecha mayor.
- **Relaciones recíprocas** (A→B y B→A): deja una sola dirección. `pnpm run validate` avisa.

## No commitear en un PR de contenido

- Índices regenerados: `EVENTS_INDEX.md`, `sitemaps/README.md`, `TAREAS/tareas_sitemap.md`, `TAREAS/SEGUIMIENTO_INDEX.md`.
- Catálogo local: `sitemaps/*.jsonl`, `sitemaps/.cache/`, `sitemaps/*.gvault*` (ya gitignoreados).

`pnpm run check-generated -- --base origin/main` lista los índices que tu cambio incluiría.
