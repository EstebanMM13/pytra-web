# sync-settings-redesign

Objective: redesign Sync (/sync) and turn Profile into Settings (/settings) with its own /achievements page. Frontend only.
Branch: feat/sync-settings-redesign (from master). Delivery: two commits (Sync, then Settings), no push/PR.
Test runner: `npx ng test --watch=false`; build `npm run build`.

## Specs

Each spec is the section of the same name in L1, verbatim (L1 holds the full request text).

- S1 = REGLAS GENERALES
- S2 = PARTE 1, 1 Cabecera and «Sincronizar todo»
- S3 = PARTE 1, 2 Cuentas
- S4 = PARTE 1, 3 «Por revisar N»
- S5 = PARTE 1, 4 «Otras conexiones»
- S6 = PARTE 2, names, routes and redirects
- S7 = PARTE 2, Logros on /achievements
- S8 = PARTE 2, header, groups on web, rows and sheets on phones
- S9 = ARREGLO DE TEXTO
- S10 = COMPROBACIÓN

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1-S5 (Sync) | inline (no writer reason) | done | 191b9bd |
| T2 | S1, S6-S9 (Settings, Achievements) | inline (shares files with T1) | done | this commit |
| T3 | S10 (checks) | inline | done, see Log | |

## Log

### L1 (2026-12-24) Original request

> Rediseña las pantallas Sincronizar (/sync) y Perfil, que pasa a llamarse Ajustes. Es solo frontend: no cambies la API. Antes de escribir código, lee src/app/features/sync, src/app/features/profile, src/app/shared/ui y src/styles.css, y dame un plan corto.
>
> Diseño de referencia (página «Sincronizar y Ajustes»):
> https://claude.ai/artifact/LUQTXQqw2kaJ4wbHhEK4cF#page-ajustes
> Si no puedes abrirlo, guíate por este texto y por las capturas que adjunte. Los juegos, cuentas y cifras del diseño son de ejemplo: no los copies al código.
>
> REGLAS GENERALES
> - Reutiliza lo que hay: tokens --pt-*, clases btn, card-glass y scroll-list, y app-segmented, app-modal-sheet, app-dropdown, app-game-cover, app-avatar y app-skeleton.
> - Tiene que funcionar en tema claro y oscuro, en web y en móvil.
> - Todos los textos nuevos van en public/i18n/es.json y en.json.
> - Mantén el modo demo (blockWrite), los estados de carga y error, y la accesibilidad: foco, aria y zonas táctiles de 44 px en móvil.
> - Haz dos commits separados: primero Sincronizar, luego Ajustes. Actualiza los tests y añade los que falten.
>
> PARTE 1: SINCRONIZAR
> Hoy cada panel (steam-panel, psn-panel) pinta su cuenta, su resultado, sus pendientes y sus ignorados, así que PlayStation queda debajo de todos los juegos de Steam. Saca el estado de cada plataforma del panel para que la página pueda combinarlos.
>
> Orden de la página:
> 1. Cabecera con el título y el botón principal «Sincronizar todo». Lanza las cuentas vinculadas una detrás de otra, no en paralelo. Si una falla, sigue con la otra y muestra el error en su cuenta.
> 2. Cuentas: Steam y PlayStation en dos tarjetas en una fila; en móvil, dos filas dentro de una sola tarjeta.
>    - Logo, nombre de la cuenta, estado y «hace X».
>    - Botón Sincronizar (solo icono en móvil) y menú «···» con «Ver ignorados · N» y «Desvincular». Desvincular conserva su confirmación.
>    - Ignorados se abre en un modal-sheet con las acciones actuales: Vincular y Restaurar.
>    - El resultado de la última sincronización pasa a una línea en la tarjeta (nuevos, con horas actualizadas). Sin cambiar la API, solo se conoce tras sincronizar: si no hay resultado, muestra solo los juegos vinculados. Los omitidos y los errores deben seguir viéndose cuando los haya.
>    - Sin vincular: tarjeta compacta con «Conectar» (Steam) o el campo del ID online y «Vincular» (PSN). Conserva la nota de privacidad y los pasos de perfil privado.
>    - Conserva los avisos de servidor no configurado y de cuenta de servicio de PSN.
> 3. «Por revisar N»: una sola lista con los pendientes de las dos plataformas.
>    - Filtro segmentado: Todos, Steam, PlayStation, cada uno con su número. Mantén el buscador y el orden (Más horas, Más reciente, Nombre).
>    - Cambia la cuadrícula de portadas por filas: portada pequeña, nombre, plataforma, categoría, última sesión y horas.
>    - Acciones visibles: «Crear partida» y «Ya lo tengo», que abre el diálogo actual de Vincular. En el menú «···»: «Solo añadir» e «Ignorar».
>    - En juegos ONLINE, en vez de «Crear partida» desactivado, el botón es «Añadir juego» y hace lo mismo que «Solo añadir».
>    - Alto fijo con scroll dentro de la tarjeta, usando scroll-list como en los días del diario. Unas 5,5 filas en web y 3,5 en móvil, para que la última salga cortada y se note que hay más. Usa max-height: con pocos juegos la tarjeta se encoge.
>    - La cabecera, los filtros y la barra de selección quedan fuera del scroll.
>    - Quita «Mostrar más»: carga los siguientes 24 al acercarse al final del scroll.
>    - Selección múltiple: casillas en web; en móvil, un botón «Seleccionar» que las muestra. Con algo seleccionado aparece una barra con «N seleccionados», «Cancelar» e «Ignorar N». Ignorar varios usa el endpoint actual, uno a uno. Si alguno falla, se queda en la lista y se avisa.
>    - Mantén el progreso de IGDB («Preparando tus juegos», «Ver ya») y el estado vacío «Nada por revisar».
> 4. «Otras conexiones», dos filas:
>    - Android: dentro de la app Android, abre el panel actual (permiso, apps vinculadas, rehacer importación). En la web, explica que se configura desde la app y enlaza a la descarga.
>    - Obsidian: trae aquí app-access-tokens desde Perfil, con «Gestionar tokens».
>
> PARTE 2: AJUSTES (antes Perfil)
> - Cambia «Perfil» por «Ajustes» (en inglés, «Settings») en el título, el menú del avatar y la búsqueda global.
> - Ruta nueva /settings. Redirige /profile conservando los query params, porque ?delete=1 se usa al volver de Google para borrar la cuenta.
> - Logros sale a su propia página /achievements con todo lo actual: progreso, filtros, categorías y fechas. /profile?section=achievements debe llevar ahí. Actualiza el enlace del Inicio y revisa que los desbloqueos se sigan guardando igual.
> - Quita el índice lateral, el índice de filas de móvil y los chevrones de plegar secciones.
>
> Cabecera: avatar que se toca para cambiarlo, nombre, «En Pytra desde…» y una tarjeta de Logros con «X de Y» y barra de progreso, que enlaza a /achievements.
>
> Grupos en web, en este orden, con el título a la izquierda y las filas a la derecha:
> 1. Cuenta: nombre, email (con la etiqueta de Google si toca) y contraseña.
> 2. Notas y partidas: escala, decimales, plataforma por defecto y recordatorio diario (solo en Android). Arriba, un ejemplo en vivo «Una nota de 8,75 se verá así», calculado con formatScaledRating, que cambia al elegir escala o decimales.
> 3. Aspecto: tema, animaciones e idioma.
> 4. App y datos: app de Android, acceso directo (con sus condiciones actuales), exportar todo (CSV y Markdown) y un enlace a Sincronizar.
> Al final, aparte: «Cerrar sesión» y «Borrar cuenta…». Cada uno aparece una sola vez.
>
> En móvil, el orden es Notas y partidas, Aspecto, Cuenta, App y datos. Cada fila muestra su valor actual («Tema · Oscuro») y abre un modal-sheet para cambiarlo. Escala y decimales van juntos en una hoja «Notas» con el ejemplo en vivo. La fila Sincronizar muestra «N por revisar» si hay pendientes.
>
> Indica que las notas, la plataforma y el aspecto se guardan en este dispositivo.
>
> ARREGLO DE TEXTO
> El aviso de borrar la cuenta (profile.delete.warning) solo menciona la vinculación con Steam. Añade PlayStation en es.json y en.json.
>
> COMPROBACIÓN
> - Pasa ng test y npm run build.
> - Revisa las dos pantallas a 1280 px y a 375 px, en claro y oscuro.
> - Prueba sin cuentas, con una, con dos, con 0 pendientes y con más de 24.
> - Prueba que los enlaces antiguos /steam, /profile y /profile?delete=1 siguen funcionando.
> - Al terminar, resume qué has cambiado y qué no has podido probar.

### L2 (2026-12-24) Plan approved

User: "si si hazlo todo". Approved with the plan: one store per platform, one shared review list, a small
`app-action-menu` for the "···" menus (`app-dropdown` is a value picker), access tokens moved to Sync, a shared
achievements source so unlocks are still saved from Settings, two local commits and no push.

**Evidence (2026-12-24)**: `ng test` 159 files, 1674 tests passing; `npm run build` completes. Checked in Edge
against a mock API on localhost at 1280 and 375 px, dark and light: no accounts, one, two, 0 pending, 30 pending,
IGDB progress, server not configured, private PSN profile, one failed ignore, and the old links `/steam`,
`/profile`, `/profile?delete=1`, `/profile?section=achievements`.

**Not tested**: the Android app (usage permission, reminder, playtime panel), the iOS shortcut hint on a device, the
real Steam / PSN / Google round trips and a screen reader.
