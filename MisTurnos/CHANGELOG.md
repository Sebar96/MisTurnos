# CHANGELOG — MisTurnos

## v2.3.5 - 2026-12-16 - sw v24
- feat: Sincronización e importación/exportación de contactos con la agenda del celular / WhatsApp (`js/contacts.js`, `index.html`, `js/patients.js`):
  - **Android (Chrome/Edge PWA):** integración nativa con **Contact Picker API** (`navigator.contacts.select`) para elegir directo desde la agenda del teléfono solo a los pacientes deseados.
  - **iPhone, Android y PC (universal):** importador de archivos **`.vcf` (vCard 2.1/3.0/4.0, con soporte QUOTED-PRINTABLE UTF-8)** y **`.csv` (Google Contacts)**.
  - **Selección segura y control de cuota:** vista previa con buscador, detección automática de duplicados por teléfono (normalizando prefijos/símbolos y limpiando caracteres invisibles de WhatsApp), respeto estricto al límite de pacientes del plan (`Billing.getCurrentPlan`) y compatibilidad con **Modo Demo**.
  - **Sincronización inversa (`.vcf`):** botón **"Agendar en celu"** en la ficha de cada paciente y descarga masiva de pacientes en `.vcf` para guardarlos en el teléfono y ver sus nombres en WhatsApp.
  - **Cero impacto para usuarias actuales (Bárbara):** botón opcional **Contactos** en Pacientes (y en el estado vacío).
- chore: bump a `APP_VERSION 2.3.5`, `sw.js` `misturnos-v24` (incluye `./js/contacts.js`) y scripts actualizados en `index.html`.

## v2.3.4 - 2026-12-13 - sw v23
- feat: Sistema de avisos de conexión, caída de servidor y mantenimiento global (`monitor.js`, `admin.js`, `index.html`, `styles.css`, `firestore.rules`):
  - **Sin internet (`offline` / `online`):** aviso automático cuando el dispositivo pierde conexión y confirmación automática al recuperarla con refresco de datos (`App.refreshCurrentView`).
  - **Caída o demora del servidor:** detección automática en Firestore (`patients.js`, `appointments.js` con timeout 6s, `auth.js`) y `MisTurnos-API` (`billing.js`), mostrando banner con botón **Reintentar** (`Monitor.retryConnection`).
  - **Aviso Global / Modo Mantenimiento en vivo (`systemConfig/publicNotice`):** desde **Admin → Controles** podés publicar o apagar en 1 clic un cartel en tiempo real (`onSnapshot`) para todos los usuarios (incluso en el Login), con 3 niveles (`info`, `warning`, `danger` fijo) y plantillas rápidas.
- chore: bump a `APP_VERSION 2.3.4`, `sw.js` `misturnos-v23` y assets actualizados en `index.html`.

## v2.3.3 - 2026-12-06 - sw v22
- feat: Suite completa de control reversible en Panel Admin (`admin.js`, `index.html`, `billing.js`, `auth.js`, `firestore.rules`):
  - **Buscador y filtros** en Admin → Usuarios (todos, cortesía, prueba activa/vencida, pagos, suspendidos).
  - **Botón "Deshacer último cambio"** (`_undoStack`) para revertir cambios de plan, cortesía, prueba, límite o suspensión en 1 clic.
  - **Control total de acceso (`showManageAccessModal`):** alternar libremente entre **Cortesía / Amigo**, **Prueba gratuita** (con días exactos editables, incluyendo `0` para simular vencimiento) y **Plan activo manual**, elegir plan, definir **límite personalizado de pacientes** (`customMaxPatients`) y guardar **nota interna** (`adminNote`).
  - **Suspender / Reactivar** cuentas sin perder datos (`accountDisabled`, validado al iniciar sesión en `auth.js`).
  - **Ficha rápida del usuario (`👁️`)** con descarga de respaldo JSON (`exportUserBackup`) y reinicio de tutorial (`resetUserOnboarding`).
  - **Auditoría en Admin → Actividad:** historial de acciones Admin (`activityLog`) y pagos verificados (`payments`).
- chore: bump a `APP_VERSION 2.3.3`, `sw.js` `misturnos-v22` y scripts actualizados en `index.html`.

## v2.3.2 - 2026-12-06 - sw v21
- feat: Acceso de cortesía / Amigos desde el Panel Admin (`admin.js`, `billing.js`, `firestore.rules`):
  - En Admin → Usuarios aparece columna **Plan / Acceso** con badges de plan, días de prueba o **Cortesía**.
  - Nuevo modal **Gestionar plan / cortesía** (`bi-gift`) para marcar a un usuario como **Cortesía / Amigo** (sin vencimiento del trial ni cartel de cobro) y elegir su plan asignado (`Básico`, `Profesional` o `Consultorio`), o reiniciar su prueba de 30 días.
  - `billing.js` respeta `isCourtesy` en `isTrialExpired`, `canAddPatient` y `showCurrentPlan`.
  - `firestore.rules` y `app.js` (`importData`) protegen el campo `isCourtesy` contra escritura desde navegador.
- chore: bump a `APP_VERSION 2.3.2`, `sw.js` `misturnos-v21` y `admin.js?v=6`, `billing.js?v=11`, `app.js?v=18`.

## v2.3.1 - 2026-12-05 - sw v20
- docs: Tutorial guiado (`js/tour.js`) actualizado con las novedades de `v2.1.8`–`v2.3.0`:
  - Explicación de duración configurable en minutos y control de superposiciones por rango horario.
  - Nuevo paso destacando el selector de vistas **Lista / Día / Semana** en Turnos.
  - Paso de Perfil actualizado con **Preferencias de la Práctica**, horarios/días de atención y opción **Instalar App** en el menú.
  - Evita escribir en Firestore si el tutorial se ejecuta en Modo Demo (`_markDone`).
- chore: bump a `APP_VERSION 2.3.1`, `sw.js` `misturnos-v20` y `tour.js?v=2`.

## v2.3.0 - 2026-12-05 - sw v19
- feat: Duración y horarios configurables por profesional (`profile.js`, `index.html`):
  - Nueva sección **"Duración y Horarios de Atención"** en Mi Perfil → Preferencias de la Práctica.
  - Duración habitual por cita (`15` a `120` min o valor numérico personalizado `5`–`480` min), horario de inicio/cierre y días habituales de atención.
- feat: Duración por turno, detección real de solapamientos y agenda visual Día / Semana (`appointments.js`, `styles.css`, `app.js`, `demo.js`):
  - Cada turno permite ajustar su duración individual (con accesos rápidos `15m / 30m / 45m / 60m / 90m` o cualquier valor en minutos) y muestra su rango horario (`HH:MM – HH:MM`).
  - Detección de superposición por rango horario completo (`findOverlap`) en lugar de comparar solo la hora exacta de inicio.
  - Selector de vista **Lista / Día / Semana** en Turnos, con franjas horarias disponibles clicables para agendar directo en la fecha/hora elegida y navegación rápida (`◀ Hoy ▶` / `◀ Semana ▶`).
  - Aviso no bloqueante si un turno se agenda fuera de los días u horarios habituales configurados.
- chore: bump a `APP_VERSION 2.3.0`, `sw.js` `misturnos-v19` y assets actualizados en `index.html`.

## v2.2.0 - 2026-12-05 - sw v18
- sec: Blindaje completo del circuito de pagos con Mercado Pago (`MisTurnos-API` + `MisTurnos`):
  - `MisTurnos-API`: agregado `firebase-admin` a `package.json`, precios fijos en servidor (`lib/config.js`), validación de Firebase ID Token (`lib/firebase.js`), `back_urls` con query params según origen permitido, `notification_url` al webhook, validación de monto/moneda en `webhook.js` y nuevo endpoint `POST /api/verify-payment`.
  - `MisTurnos`: `billing.js`, `app.js` y `auth.js` ya no activan planes leyendo parámetros de URL ni escriben suscripciones desde el navegador; al regresar de Mercado Pago verifican el `payment_id` contra `/api/verify-payment`.
  - `firestore.rules`: protección de campos de suscripción (`planId`, `planTrial`, `planTrialExpiry`, `subscriptionStatus`, `paidAt`, `lastPaymentId`) y colección `payments` cerrada a escritura desde cliente.
- feat: Modo Demo interactivo sin registro (`js/demo.js`, `index.html`, `landing.html`, `i18n.js`):
  - Botón **"Probar Demo interactiva"** en login y **"Probar Demo"** (`index.html?demo=1`) en la landing.
  - Precarga en memoria un consultorio de ejemplo (4 pacientes, 5 turnos con fechas dinámicas, modalidad online/presencial, plantillas WhatsApp) sin escribir en Firestore ni requerir cuenta.
  - Banner superior `#demoBanner` con acceso directo a **"Crear cuenta gratis"** o **"Salir"**.
- chore: bump a `APP_VERSION 2.2.0`, `sw.js` `misturnos-v18` (incluye `./js/demo.js`) y scripts actualizados en `index.html`.

## v2.1.9 - 2026-12-05 - sw v17
- feat: Asistente de instalación PWA (`index.html`, `js/app.js`, `js/i18n.js`):
  - Captura de `beforeinstallprompt` para ofrecer instalación en 1 toque desde el login (`#pwaInstallCard`) y el menú de usuario (`#navInstallAppItem`) en Android/Chrome/Edge.
  - Detección de Safari iOS (cuando no corre en modo `standalone`) con guía rápida de 2 pasos (`Compartir → Agregar a inicio`) y modal informativo desde el menú.
  - Recuerda si el usuario cerró la tarjeta inicial (`localStorage: pwa_install_dismissed`) y se oculta automáticamente cuando la app ya está instalada.
- fix: Corrección de textos en `landing.html` y `js/i18n.js` (`"planillas de Google"`, `"modificá"`, y eliminación de clave duplicada `'common.loading'`).
- chore: bump a `APP_VERSION 2.1.9`, `sw.js` `misturnos-v17` y scripts `app.js?v=14` / `i18n.js?v=4`.

## v2.1.8 - 2026-11-12 - sw v16
- feat: Sección "Preferencias de la Práctica" en Mi Perfil (`profile.js`, `index.html`):
  - Selector de término de cita (`turno`, `sesión`, `consulta`) para adaptar la app y los mensajes por profesional.
  - Selector de tono de WhatsApp (`formal` de usted vs `cercano` de vos/tú).
  - Modalidad de atención online (`allowsOnline`): switch opcional para habilitar sesiones por videollamada y guardar enlace fijo (Meet/Zoom).
  - Wizard de turnos adaptativo: si el profesional atiende online, permite elegir entre `📍 Presencial` u `💻 Online` y precargar el link de la sesión. En caso contrario, se mantiene el flujo clásico 100% presencial.
  - Tarjetas de turnos con indicador `Online` y botón de un clic para abrir la videollamada.
  - Mensajes de WhatsApp dinámicos (`messages.js`) que incorporan automáticamente el término preferido, el tono elegido y el enlace de conexión en citas virtuales.
  - Garantía de retrocompatibilidad: valores predeterminados idénticos al flujo original para Bárbara y profesionales existentes.

## v2.1.7 - 2026-11-11 - sw v15
- feat: Bottom Navigation Bar móvil (`#bottomNav` en `index.html:764`, `css/styles.css:1037`):
  - Barra de navegación inferior nativa para celulares (< 768px) con accesos a Inicio, Turnos, Pacientes y Perfil.
  - Botón flotante central `+ Turno` con gradiente elevado para crear citas rápidamente con el pulgar.
  - Sincronización automática de estado activo mediante `App.navigate` y compatibilidad con modo oscuro y safe areas (iOS).
- sec: `firestore.rules` restricción estricta de lectura/escritura en colecciones `patients` y `appointments` (solo el profesional dueño o admin pueden leer; se elimina `allow read: if request.auth != null;` que exponía datos médicos entre profesionales).
- sec: `errors`, `activityLog` y `systemChecks` ahora solo son legibles por Admin.
- feat: `css/styles.css` mejoras responsivas móviles para PWA:
  - Botonera ergonómica en tarjetas de turnos (`.appointment-item`) con área táctil cómoda (mínimo 38x38px) y separación visual limpia.
  - Modales adaptativos estilo Bottom-Sheet (`#appModal`) en pantallas `< 576px` para interacción fluida con el pulgar.
  - Tarjetas de estadísticas y botones rápidos optimizados para pantallas angostas.
  - Prevención de zoom forzado en iOS Safari estableciendo `font-size: 16px` en inputs y selects en móviles.
- chore: bump a `APP_VERSION 2.1.7`, `sw.js` `misturnos-v15` y `styles.css?v=4`.

## v2.1.6 - 2026-10-01 - sw v14
- feat: tour guiado con spotlight `js/tour.js` (12 pasos, resalta elemento real + tarjeta) reemplaza al onboarding de 4 slides `js/app.js:662`.
- feat: auto-al-registrarse (`App.checkOnboarding` → `Tour.start()`) + ítem "Ver Tutorial" en menú usuario (`index.html:94`, i18n `nav.tutorial`).
- feat: `css/styles.css` estilos `.tour-*` (tema claro/oscuro, bottom-sheet <768px) + `index.html:19` `styles.css?v=2` para bustear caché.
- chore: `sw.js:6` `CACHE_NAME/CACHE_STATIC v14` + `./js/tour.js` en `STATIC_ASSETS`; `js/app.js:74` `APP_VERSION 2.1.6` + footer `index.html:756` + `sw.js?v=2.1.6`.

## v2.1.5 - 2026-08-30 - sw v13
- perf: `js/patients.js:38` `getAll` `Promise.race 6s` evita skeletons eternos en móvil (reporte 19:46).
- feat: `js/app.js:78` `sw.js?v` + `firebase.json:14` `sw.js no-cache` fuerza actualización sin borrar caché.

## v2.1.4 - 2026-08-30 - sw v12
- fix: `js/app.js:78` `updateViaCache:'none'` + `firebase.json:14` `sw.js no-cache` para PWA instalada en GH Pages (`sebar96.github.io/MisTurnos`).

## v2.1.3 - 2026-08-30 - sw v11
- feat: auto-update transparente `sw.js:71` `networkFirst` index + `js/app.js:94` `controllerchange` + banner 3s `js/app.js:99`.
- fix: GH Pages `Source: gh-pages branch` (antes `Actions` fallaba `Páginas-Construcción`).

## v2.1.2 - 2026-08-30 - sw v10
- fix: anti-cuelgue `js/patients.js:335` `canAddPatient` timeout 8s + spinner + `js/patients.js:387` modal safe `getInstance || new Modal`.

## v2.1.1 - 2026-08-30 - sw v9
- fix: `js/patients.js:316` null-check total en prefill (`_set` helper) corrige `Cannot set properties of null (setting 'value')` 30/08 12:44.
- feat: PWA `manifest.json:5-6` `start_url/scope "./"` para Firebase `cleanUrls:true` `firebase.json:35`.
- fix: CSP `index.html:8` agrega `https://cdn.jsdelivr.net` a `connect-src` (bloqueaba sourcemap bootstrap).
- footer: `index.html:756` badge `v2.1.1` visible + `js/app.js:74` `APP_VERSION`.

## v2.1.0 - 2026-08-30 - sw v8
- feat: banner actualización visible `js/app.js:92` degradado + `css/styles.css:864` `slideUp` + check periódico 5min `js/app.js:84`.
- fix: footer versión `index.html:756` + `js/app.js:49`.
- chore: `jsconfig.json:1` + `.vscode/settings.json:1` silencia TS en JS.

## v2.0.1 - 2026-08-30 - sw v7
- fix: `js/app.js:107` banner duplicado `</button>` causaba 107 errores TS.
- fix: `js/patients.js:323` null-check `pCardiac`/`pCardiacDetail`/`pDiseases`/`pAllergies`/`pMedication` para `needsMedicalData=false`.
- fix: `js/appointments.js:244` `filter()` duplicado que sobreescribía `filter:217`.
- fix: `firebase.json:12` excluye `deploy.bat` (Spark prohíbe ejecutables).
- deploy: Firebase + GH Pages `df5f4e5`, `e87055c`.

## v2.0.0 - 2026-08-28
- Base estable con 2 profesionales, 8 pacientes, 0 errores tras fixes. Dashboard `Admin:388`.
