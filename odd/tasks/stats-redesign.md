# Stats redesign

Objective: reorganise Estadísticas into four always-visible tabs. Branch `feat/stats-redesign`, web only.
Delivery: exception-ok (solo developer, straight to master after the user confirms). Runner: `npx ng test --watch=false`.

## Specs

- S1: "4 pestañas siempre visibles": Resumen, Años, Rankings, Mi estilo.
- S2: "lo de un año concreto está en Años y el resto es siempre todo el historial"; no loose period pickers.
- S3: Resumen: "Horas totales, racha, horas por año y tus números uno".
- S4: Años: "La pantalla actual, más el calendario de actividad y las plataformas, notas y hábitos de ese año", split into "Lo mejor", "Actividad" and "Detalle".
- S5: Rankings: "Un selector (Juegos, Sagas, Géneros, Plataformas, Estudios, Épocas) y una sola lista, por horas o por nota". Games also keeps its other rankings as one picked list.
- S6: Mi estilo: "Hábitos y Notas juntos: qué terminas, qué abandonas, cuánto tardas y cómo puntúas".
- S7: "La gestión de sagas y los pendientes pasarían a Biblioteca"; the saga ranking stays in stats.
- S8: "Los enlaces antiguos seguirían funcionando".
- S9: "conservando los gráficos y el estilo visual"; "mantendría todo lo que tienes hoy".

## Tasks

- [x] T1 (S1, S2, S5, S6, S8) tabs, rankings and style pages, redirects. Inline. 145e04e
- [x] T2 (S4) years views. Inline. c4aba88
- [x] T3 (S3) summary. Inline. d8e0583
- [x] T4 (S7) library: sagas and pending. Inline. d8e0583

## Log

- L1 (2026-12-07), user: "vale hay una cosa que me chirria un poco y es toda la sección de Estadisticas y sus pantallas, me gustaria que lo analizaras todo y le dieras una vuelta porque incluso para mi me cuesta a veces encontrar lo que quiero, no se muy bien como explicarlo pero siento que hay cosas en pantallas que no deberia y me gustaria que hicieras una reorganizacion o incluso remoderlarlo entero. Como lo ves?"
- L2 (2026-12-07), user, after the four-tab proposal and its mock-up: "venga va me mola hazlo".
- L3: baseline 138 test files, 1385 tests passing.
- 2026-12-07: 141 test files / 1407 tests pass, production build ok, 13 pages checked in a browser with sample data at 360 and 1280 px (no overflow, redirects ok). Native assess: medium, review not due (under_budget). Next: the user decides merge and deploy.
