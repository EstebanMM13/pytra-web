# library-diary-polish

Objective: Library (/games) and Diary (/diary) UI improvements in pytra-web, no API changes.
Branch: feat/library-diary-polish (from master). Delivery: two commits (A Library, then B Diary), no push/PR.
Test runner: `npx ng test --watch=false` (Vitest via Angular), build `npm run build`.

## Specs

Each spec is the section of the same name in L1, verbatim (L1 holds the full request text).

- S1 = A1 «Online» deja de ser una pestaña de estado
- S2 = A2 Esconder pestañas vacías
- S3 = A3 El orden, a la vista
- S4 = A4 Tarjetas de la cuadrícula: estado en color, tipo solo cuando aporta
- S5 = A5 Un solo nombre para «sin jugar»
- S6 = B1 Días futuros distintos de días de otro mes
- S7 = B2 Celdas con a qué jugaste
- S8 = B3 Resumen del mes
- S9 = B4 Lista de días sin scroll propio
- S10 = B5 Editor del día más compacto
- S11 = Criterios de aceptación + Cómo trabajar

i18n files (`public/i18n/es.json`, `public/i18n/en.json`) are owned by the parent: writers report the keys and texts, the parent adds them.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1-S5 (Library) | delegated (parallel writer, disjoint surface `src/app/features/games/**`) | done (A5 action omitted, see L3) | 5d50252 |
| T2 | S6-S10 (Diary) | delegated (parallel writer, disjoint surface `src/app/features/diary/**`) | done (B5 title/footer deviation, see L3) | d43504f |
| T3 | S11 i18n + build + full suite + commits | inline (parent) | done; visual 375/1280 check pending | 5d50252, d43504f |

Route evidence: two independent units of behaviour, each several files and well over 100 changed lines, disjoint edit surfaces; launched together (Writer trigger a). Shared i18n file owned by the parent.

## Log

L1 (2026-12-22, user request, verbatim):

# Tarea: mejoras de Biblioteca (/games) y Diario (/diary) en pytra-web

## Contexto
Revisión hecha sobre la app publicada (demo) a 1280 px y 375 px, y sobre el código. La estructura de las dos páginas está bien; son ajustes concretos. No toques la API. Dos bloques independientes: hazlos en commits separados (primero Biblioteca, luego Diario).

---

## A. Biblioteca
Archivos: `features/games/games.{html,ts}`, `library.logic.ts`, `library-filters.ts`, `library-status-picker.ts`, `public/i18n/{es,en}.json`.

### A1. «Online» deja de ser una pestaña de estado
- Hoy `LibraryStatusFilter` incluye `'ONLINE'`, que en `matchesStatus` devuelve todos los juegos `ONLINE` o `HYBRID`: es un tipo de juego, no un estado, y repite el filtro «Tipo» del panel (`GAME_CATEGORIES`).
- Quita `'ONLINE'` de las pestañas de estado (web y el `app-library-status-picker` de móvil). Las pestañas quedan: Todos · En curso · Completados · Probados · Abandonados · Pendientes.
- Los juegos solo online sin partidas (`isOnlineOnly`) ahora salen en **Todos** y con el filtro Tipo = Online. Comprueba que no caigan en Pendientes (no deben: ya lo evita `matchesStatus`).
- Una URL antigua con `status=ONLINE` se convierte en `status=ALL` + filtro de tipo Online/Híbrido (no debe dar error ni lista vacía). Test.
- Mueve también el orden de las pestañas a ese orden lógico: primero lo que estás jugando.

### A2. Esconder pestañas vacías
- Una pestaña de estado con 0 juegos no se muestra (ni en web ni en el picker de móvil), salvo «Todos» o la pestaña activa (si llegas por URL a una vacía, se ve con su 0 y el estado vacío de siempre).

### A3. El orden, a la vista
- Al lado del botón «Filtrar y ordenar» (o dentro de la barra, en web) un botón compacto «Ordenar: Última partida ↓» que abre un menú con las 4 opciones (Última partida, Nombre, Nota, Horas) y la dirección. Usa la misma lógica de orden que el panel; el panel puede quedarse solo con los filtros o mantener el orden, pero que ambos estén sincronizados.
- En la vista de **lista**, las cabeceras de Nombre (columna Juego), Horas, Nota y Año ordenan al pulsarlas: primer clic en el orden por defecto de esa columna, segundo lo invierte. La columna activa lleva ↑/↓ y `aria-sort`. Saga, Partidas y Estado no ordenan (o sí, si es trivial; tu decisión).

### A4. Tarjetas de la cuadrícula: estado en color, tipo solo cuando aporta
- Quita la pastilla de tipo («Un jugador») cuando el juego es `SINGLEPLAYER`: es la gran mayoría y no distingue nada. Muéstrala solo para Online e Híbrido.
- El estado pasa de un iconito a una línea con su color (los mismos que la vista de lista: En curso morado, Completado verde, Abandonado rojo, Probado azul, Pendiente neutro, Postgame con su pastilla): «● En curso · 31 h». Reutiliza las clases de estado que ya usa la lista (`STATUS_TEXT` o equivalente), no inventes colores.
- Lo mismo en las filas de móvil: sin la pastilla de «Un jugador», la línea «Completado · 1 partida · 84 h» cabe en una sola línea a 375 px. Comprueba que no se parte.

### A5. Un solo nombre para «sin jugar»
- Hoy `noRunsLabel` da «Pendiente» (si `backlog`) o «Sin partidas» (si no), y los dos caen en la pestaña Pendientes. Para el usuario es la misma situación.
- Cambia «Sin partidas» por **«Sin empezar»** y añade en las dos (tarjeta y fila) una acción secundaria: en «Sin empezar», «Añadir a pendientes» (pone `backlog = true` con el endpoint que ya use la ficha del juego; si no hay uno simple, omite la acción y deja solo el texto). Revisa las claves `library.noRuns` y `library.backlog`.

---

## B. Diario
Archivos: `features/diary/diary.{html,ts}`, `diary.logic.ts` (`buildMonthGrid`, `CalendarCell`), `diary-day-editor.ts`, i18n.

### B1. Días futuros distintos de días de otro mes
- Hoy un día futuro (`disabled`) y un día de otro mes (`!inMonth`) se ven igual de apagados. Diferéncialos:
  - Fuera del mes: número muy tenue, sin fondo de celda (como ahora).
  - Futuro dentro del mes: fondo de celda con borde discontinuo `border-dashed border-border`, número en `text-text-3`, sin hover. Debe leerse «todavía no ha llegado».
- `buildMonthGrid` genera siempre 6 semanas. Genera solo las semanas que necesita el mes (4–6), con test (febrero que empieza en lunes = 4 semanas; mes que empieza en domingo con 31 días = 6). Ajusta `monthRange`/el rango que se pide a la API si depende de las 6 semanas.

### B2. Celdas con a qué jugaste
- Cada celda con horas muestra, además de las horas, hasta 2 miniportadas (o 3 puntos de color si no caben) de los juegos de ese día, en una esquina. En móvil (celdas ~44 px), solo puntos. El dato ya está en las entradas del mes (cada entrada tiene sus juegos); no añadas peticiones.
- El `aria-label` de la celda pasa a incluir los juegos: «domingo, 18 de octubre: 6 h · Marvel Rivals, Hades II, Resident Evil 2».

### B3. Resumen del mes
- Sustituye el «51 h · Total del mes» por una franja: **horas del mes**, **días jugados** («15 de 31»), **juego más jugado** del mes (con portada pequeña y sus horas) y una barra apilada con el reparto de horas por juego (los 5 primeros con su color, el resto «Otros»). Cálculo puro en `diary.logic.ts` con tests.
- Si el mes está vacío: en lugar del calendario vacío sin más, un bloque «Este mes aún no has apuntado nada» con dos acciones: «Apuntar hoy» (solo si es el mes actual) y «Ir a tu último día apuntado: {fecha} ›» (si existe; búscalo con la lista de días que ya se carga o con una petición ligera al mes anterior; si no hay ninguno, no se muestra). El calendario se sigue viendo debajo.

### B4. Lista de días sin scroll propio
- Quita el `max-h-[424px]` / `scroll-list` de la lista «Días de este mes» (`diary.html` ~línea 160): en web, la columna de la derecha crece con la página (o el calendario se hace sticky a la izquierda mientras la lista baja); en móvil, la lista va en el flujo normal.
- En móvil, pon la lista **antes** del calendario si el mes tiene días apuntados (es lo que más se consulta), o añade un control «Calendario / Lista» arriba. Elige uno y justifícalo.

### B5. Editor del día más compacto
- Quita el campo «Fecha» suelto: el título del modal («dom, 18 oct») pasa a ser un botón que abre el selector de fecha (mismo `input type="date"` por detrás). La funcionalidad de cambiar de día se mantiene.
- El **total del día** pasa del final de la lista al pie fijo del modal, junto a Cancelar / Guardar día: «Total: 6 h · Cancelar · Guardar día». Siempre visible.
- Cada juego del día, más compacto: portada, nombre y horas/minutos con +30 min / +1 h en una fila (dos en móvil). La **plataforma** y la **nota** se pliegan detrás de un enlace «Plataforma · Nota» que se despliega; se despliega solo si falta la plataforma y es obligatoria, o si ya hay nota.
- Bug a revisar: en un día ya guardado (demo, 18 oct), la línea de Marvel Rivals pide «Elige la plataforma». Si la plataforma es obligatoria para juegos online, al cargar un día guardado debe venir rellena con la que se guardó; si no se guardó ninguna, preselecciona la única plataforma del juego cuando solo tiene una. Test.

---

## Criterios de aceptación
- Biblioteca: no hay pestaña «Online»; no hay pestañas a 0 (salvo la activa); el orden actual se ve sin abrir el panel; la lista ordena por cabeceras; ninguna tarjeta dice «Un jugador»; el estado se ve en color en cuadrícula y en móvil; «Sin partidas» ya no aparece.
- Diario: un día futuro se distingue de uno de otro mes; el calendario tiene solo las semanas del mes; las celdas dicen a qué jugaste; hay resumen del mes; un mes vacío ofrece salida; ninguna lista tiene scroll interno; el editor no repite la fecha y el total está siempre visible.
- A 375 px y 1280 px nada se corta. Revisa con la demo: `/games` (cuadrícula y lista, cada pestaña), `/games?status=ONLINE`, `/diary` en diciembre y en octubre de 2026, y el editor de `/diary?date=2026-10-18`.
- `npm run build` y `ng test --watch=false` en verde; tests nuevos para A1 (migración de URL), A2, B1 (semanas), B3 (resumen) y el bug de la plataforma.

## Cómo trabajar
Rama nueva desde master, commits A y B separados. No hagas push ni PR salvo que te lo pida. Al terminar, resume qué ha cambiado y qué URLs probar.

L2 (2026-12-22): branch feat/library-diary-polish created from master d9a496c; T1 and T2 launched in parallel.

L3 (2026-12-22): build OK (bundle budget warnings: initial 452.81 kB > 430 kB, experience-detail.css 5 kB > 4 kB; not compared against master). Full suite 155 files / 1629 tests passed. Deviations: A1 legacy status=ONLINE maps to category=ONLINE only (Type filter is single-value, hybrids not included); A5 «Añadir a pendientes» omitted (only full PUT /games/{id} exists, which clears saga/base game/genres); A3 Saga/Partidas/Estado headers do not sort, panel keeps its sort section; desktop table still shows Single player badge; B5 title is not a button and total is not inside the modal footer, because ModalSheet (shared) takes a string title and a fixed footer: a «Cambiar día» button under the title and a sticky total bar instead; B5 platform bug: API stores no platformId on uncounted online lines (DiaryServiceImpl ~485), games with 2+ platforms and nothing saved still ask. Visual check at 375/1280 px not done (no browser).

L4 (2026-12-22): user approved adapting ModalSheet ("si"). ModalSheet got optional `#sheetTitle` / `#sheetFooter` template slots (defaults unchanged, pinned by tests); the day editor title is now the date-picker button and the total sits in the footer next to Cancel / Save (bottom bar on mobile). Build OK, 1631 tests passed.
