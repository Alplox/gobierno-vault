## Qué cambia

<!-- Un evento, una entidad o una fuente. Descríbelo en una línea. -->

## Checklist

- [ ] Un solo cambio por PR (un evento, o una entidad/fuente relacionada).
- [ ] `pnpm run validate` pasa.
- [ ] `pnpm run build` pasa antes de marcar el PR como ready (~4 min).
- [ ] Rebase sobre `main` antes de marcar ready.
- [ ] No incluyo índices regenerados (`EVENTS_INDEX.md`, `sitemaps/README.md`, `TAREAS/tareas_sitemap.md`, `TAREAS/SEGUIMIENTO_INDEX.md`).
- [ ] Si es un evento nuevo: el ID es único (`pnpm run new-event`; si chocó con otra rama, `pnpm run renumber-event -- <viejo> <nuevo>`).
