# Stats visual redesign

Objective: one visual language and a clear hierarchy for Resumen, Rankings and Mi estilo (web only, no backend changes).
Branch `feat/stats-visual-redesign`. Delivery: exception-ok (solo developer). Runner: `npx ng test --watch=false`, then `npx ng lint` and `npx ng build`.

## Specs

The user's brief is quoted whole in L1; each spec is the named section of it, verbatim there.

- S1: "Reglas visuales globales (aplican a todo)".
- S2: "Fase 1 — Componentes base".
- S3: "Fase 2 — Navegación y cabecera". Period (`?year=`) only where the API takes a year: activity, by-platform, completion, ratings (L2).
- S4: "Fase 3 — Resumen". Decision (L3): the period selector is hidden on Resumen (all time).
- S5: "Fase 4 — Rankings".
- S6: "Fase 5 — Mi estilo".
- S7: "Fase 6 — i18n, limpieza y tests" and "Criterios de aceptación".

## Tasks

- [x] T1 (S1, S2) base components: KPI tile and strip, list row, bar list restyled. Inline. 5ff613e
- [x] T2 (S3) tabs, shared header, period selector in the URL. Inline. 786f3e0
- [x] T3 (S4) summary. Inline. 3f9bd03
- [x] T4 (S5) rankings: control bar, table. Delegated (writer trigger a: parallel with T5, disjoint surfaces; parent owns i18n). 39aa5a4
- [x] T5 (S6) my style. Delegated (writer trigger a: parallel with T4). 15b7ca0
- [x] T6 (S7) i18n, removal of orphans, tests, lint, build, visual check. Inline. (this commit)

## Log

- L1 (2026-12-10), user brief: "Rediseño de la sección Estadísticas de Pytra (pytra-web)" — the full text pasted in the session (context, global visual rules, phases 1–6, acceptance criteria). Key fragments: "NO cambiar la lógica de datos ni los endpoints salvo lo que se indique"; "Donde no lo acepten, no inventes backend: deshabilita o oculta el selector en esa página y avísame en el resumen final."
- L2: API check (`StatsController`): `year` is accepted only by /activity, /by-platform, /completion, /ratings (plus /years/{year}). Not by summary, by-year, by-saga, by-genre, by-developer, by-publisher, by-release-era, game-rankings, top-rated, most-played.
- L3 (2026-12-10), user on hiding vs partial selector on Resumen: "lo que tu mejor veas" → hidden (all time).
- L4: app-stat-card / app-stat-strip are used outside stats (dashboard, years, sagas, game detail, sync): kept.
- L5: baseline 141 files / 1419 tests. After T1–T2: 143 / 1432 pass, build ok. No lint configured; prettier is not the repo's format (not run).
- L6: seam check after T4+T5: 147 files / 1462 tests, build ok. Key clash fixed: stats.rankings.games is the chip label, so the online ranking label is stats.rankings.mostPlayedOnline.
- L7: T6 removed stats-hub-card, stats-spotlight, stats-hero-games, stats-eyebrow, stats-pill, stats-donut, stats-column-chart and the helpers shareSlices, donutArcs, recentDays, leaderCovers; kept stats-callout + stats-cover-stack (library sagas page), stats-hero (years activity view), app-stat-card/strip (outside stats). 147 files / 1453 tests, build ok (two budget warnings, initial bundle 443.8 kB, smaller than before). Visual check: 9 routes x 360/390/768/1280 x dark/light, no overflow or ellipsis. No lint configured.
- L8: Data the API does not give: year filter only on /by-platform, /completion, /ratings, /activity; FinishedRun has no platform; rankings have no URL param for rating order ("Ver todos" opens the ranking by hours).
