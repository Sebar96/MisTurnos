# HANDOVER — AppAgenda / MisTurnos

## 1. Resumen y Arquitectura Real
**MisTurnos** es una Progressive Web App (PWA) para profesionales de la salud y servicios que gestionan turnos, pacientes y recordatorios en la nube.

> **Aclaración sobre el stack:**  
> La aplicación **NO utiliza React, Redux ni Axios**.  
> Está construida con una arquitectura liviana, de alto rendimiento y bajo overhead:
> - **Frontend:** HTML5 semántico, Bootstrap 5.3.3 (CDN), JavaScript Vanilla (ES Modules / PWA).
> - **Backend & Base de Datos:** Firebase v12 (Firebase Authentication + Cloud Firestore + Firebase Hosting).
> - **Pasarela de Pagos:** Mercado Pago conectado mediante backend serverless en Vercel (`https://mis-turnos-api.vercel.app`).
> - **Sincronización & Caché:** Service Worker nativo (`sw.js`) con auto-actualización y soporte offline.

---

## 2. Estructura de Archivos
El repositorio Git principal (`origin: Sebar96/MisTurnos`) vive en la raíz `AppAgenda/`, pero el código productivo y activo reside en la subcarpeta **`MisTurnos/`**:

```
AppAgenda/
├── MisTurnos/                           <- CÓDIGO ACTIVO DE PRODUCCIÓN (v2.3.5)
│   ├── index.html                       <- SPA principal (Dashboard, Pacientes, Turnos, Perfil)
│   ├── admin.html                       <- Panel de control y métricas del administrador
│   ├── landing.html                     <- Landing page comercial
│   ├── sw.js                            <- Service Worker (versión de caché y offline)
│   ├── manifest.json                    <- Manifiesto PWA para instalación en móvil
│   ├── firestore.rules                  <- Reglas de seguridad de Firestore (RBAC estricto)
│   ├── firebase.json / .firebaserc      <- Configuración de Firebase Hosting
│   ├── RUNBOOK.md                       <- Guía operativa de deploy y resolución de incidentes
│   ├── CHANGELOG.md                     <- Registro cronológico de cambios y versiones
│   ├── PROJECT-INFO.md                  <- Ficha técnica y credenciales de soporte
│   ├── css/
│   │   ├── styles.css                   <- Estilos principales de la PWA
│   │   └── landing.css                  <- Estilos de la landing
│   └── js/
│       ├── app.js                       <- Ciclo de vida, navegación y utilidades generales
│       ├── auth.js                      <- Gestión de sesión con Firebase Auth
│       ├── appointments.js              <- Lógica CRUD y filtros de turnos
│       ├── patients.js                  <- Gestión de pacientes e historial médico
│       ├── contacts.js                  <- Importación/exportación de contactos (Android Picker + .vcf/.csv)
│       ├── tour.js                      <- Tutorial guiado interactivo de bienvenida
│       ├── demo.js                      <- Modo Demo interactivo en memoria (sin registro)
│       ├── billing.js                   <- Planes y suscripciones Mercado Pago
│       ├── messages.js                  <- Plantillas y disparador de WhatsApp
│       ├── profile.js                   <- Perfil del profesional y preferencias de la práctica
│       ├── monitor.js                   <- Registro de telemetría y errores
│       ├── admin.js                     <- Métricas para el rol administrador
│       └── i18n.js                      <- Traducción y textos (ES / EN)
├── HANDOVER.md                          <- Este documento de traspaso y estado
└── package.json                         <- Raíz del workspace
```

---

## 3. Checkpoint Actual y Registro de Cambios

### Último Checkpoint (2026-12-16)
- **Ruta real del proyecto:** `C:\Users\sebal\OneDrive\Desktop\Proyectos y Cursos\AppAgenda` (app en `MisTurnos/`).
- **Backend Mercado Pago:** `C:\Users\sebal\OneDrive\Desktop\Proyectos y Cursos\MisTurnos-API` (repo `Sebar96/MisTurnos-api`, commit `d568313` desplegado en Vercel `https://mis-turnos-api.vercel.app`).
- **Versión en producción:** `v2.3.5` (`sw.js` `misturnos-v24`).
- **Firebase Hosting + Firestore Rules:** https://misturnos-23c46.web.app (actualizado a `v2.3.5`).
- **GitHub Pages (espejo):** https://sebar96.github.io/MisTurnos/ (actualizado a `v2.3.5`).
- **Regla de continuidad:** `AGENTS.md` en la raíz del proyecto.
- **Qué se terminó en esta sesión:**
  - Nuevo módulo `js/contacts.js` para importar pacientes desde contactos del celular/WhatsApp: **Contact Picker API** nativa en Android (Chrome/Edge PWA) + importador universal de archivos **`.vcf` (vCard)** y **`.csv` (Google Contacts)** para iPhone/PC/Android.
  - Vista previa con buscador, detección de duplicados por teléfono, limpieza de caracteres invisibles de WhatsApp, control del límite de pacientes del plan y soporte para Modo Demo.
  - Exportación inversa (`.vcf`): botón **"Agendar en celu"** en la ficha de cada paciente y descarga de agenda completa desde el modal de Contactos.
- **Próximos pasos pendientes:**
  - Probar la Contact Picker API real en Android vía `https://misturnos-23c46.web.app` y la importación/exportación `.vcf` en iPhone.
  - Validar un checkout real de prueba en Mercado Pago y recopilar feedback de amigos sobre la Demo y la nueva agenda Día/Semana.
  - Siguientes mejoras sugeridas: Nivel 1 (modal de recordatorios de mañana compatible con iOS/Android + dirección/mapa en WhatsApp) y Nivel 2 (Caja básica por turno: arancel/seña/estado de pago y notas de evolución).
  - Ver sección *Tareas Pendientes en Desarrollo* (Notificaciones Push / FCM y sincronización offline con IndexedDB).

### Tareas Completadas Recientemente:
- [x] **Sincronización de Contactos Celular / WhatsApp (v2.3.5 - 2026-12-16):** `js/contacts.js` con Contact Picker API nativa para Android, importador universal `.vcf`/`.csv` para iPhone/PC/Android, deduplicación, límite por plan y botón **"Agendar en celu"** (`.vcf`) en la ficha del paciente.
- [x] **Avisos de Caída de Servidor, Offline y Mantenimiento Global (v2.3.4 - 2026-12-13):** Detección automática de dispositivo sin internet (`offline/online`), fallo/timeout de servidor con botón Reintentar, y cartel de Aviso Global / Mantenimiento en vivo desde Admin → Controles (`systemConfig/publicNotice`).
- [x] **Suite Admin Reversible (Hacer/Deshacer) (v2.3.3 - 2026-12-06):** Buscador/filtros, botón Deshacer último cambio, cambio libre entre Cortesía / Prueba (días editables) / Plan activo manual, límite personalizado de pacientes, suspender/reactivar cuentas, respaldo JSON por usuario, reinicio de tutorial y auditoría de acciones/pagos.
- [x] **Acceso de Cortesía para Amigos en Admin (v2.3.2 - 2026-12-06):** Desde Admin → Usuarios podés activar/desactivar cortesía sin vencimiento y asignar plan (Básico/Profesional/Consultorio), protegido en `firestore.rules`.
- [x] **Tutorial Guiado Actualizado (v2.3.1 - 2026-12-05):** `tour.js` actualizado explicando duración, solapamientos, vistas Lista/Día/Semana, Preferencias de la Práctica, Instalar App y compatibilidad con Modo Demo.
- [x] **Duración Personalizable, Solapamientos y Vista Día/Semana (v2.3.0 - 2026-12-05):** Cada usuario configura su duración habitual (incluyendo personalizada), días y horario de atención; cada turno admite duración propia, detecta choques por rango horario y se visualiza en Lista, Día o Semana.
- [x] **Seguridad Mercado Pago + Modo Demo (v2.2.0 - 2026-12-05):** Backend `MisTurnos-API` (`d568313`), verificación de pagos en servidor, `firestore.rules` blindadas y Modo Demo sin registro en memoria.
- [x] **Asistente de Instalación PWA y Landing Polish (v2.1.9 - 2026-12-05):** Botón de instalación en 1 toque (`beforeinstallprompt`) + guía Safari iOS en login y menú de usuario, y corrección de textos en `landing.html` e `i18n.js`.
- [x] **Preferencias de la Práctica (v2.1.8 - 2026-11-12):** Configuración por profesional (Turno/Sesión/Consulta, tono formal/cercano en WhatsApp, switch de consultas online con Google Meet/Zoom). 100% retrocompatible para Bárbara (odontología).
- [x] **Despliegue a Producción (v2.1.7 - 2026-11-11):** Firebase Hosting y reglas estrictas de Firestore compiladas y activas en producción (`https://misturnos-23c46.web.app`).
- [x] **Barra de Navegación Inferior Móvil (v2.1.7 - 2026-11-11):** Bottom Navigation Bar con botón central flotante `+ Turno` para ergonomía táctil en smartphones.
- [x] **Diseño Responsivo Móvil (v2.1.7 - 2026-11-11):** Tarjetas de turnos ergonómicas, modales tipo bottom-sheet, corrección de zoom en iOS.
- [x] **Seguridad Firestore (v2.1.7 - 2026-11-11):** Restricción estricta de lectura/escritura en `patients` y `appointments`.
- [x] **Tour Interactivo (v2.1.6):** Onboarding con spotlight de 12 pasos para nuevos profesionales.
- [x] **Anti-cuelgue en móvil (v2.1.5):** Timeout de 6s en obtención de pacientes para evitar skeletons infinitos con conexiones débiles.

### Tareas Pendientes en Desarrollo:
- [ ] **Notificaciones Push:**
  - Integrar eventos `push` y `notificationclick` en `sw.js`.
  - Configurar Firebase Cloud Messaging (FCM) / Web Push API con claves VAPID para recordatorios automáticos de turnos.
- [ ] **Optimización de Sincronización Offline:**
  - Encolar mutaciones (crear turno/paciente) en IndexedDB cuando se pierde la conexión y reenviar automáticamente al reconectar.

---

## 4. Cómo Levantar la Aplicación Localmente
Para trabajar siempre con la versión correcta:
1. Abrir la terminal y navegar a la carpeta de la app:
   ```powershell
   cd "C:\Users\sebal\OneDrive\Desktop\Proyectos y Cursos\AppAgenda\MisTurnos"
   ```
2. Iniciar el servidor local:
   ```powershell
   npx serve -p 3000
   ```
3. Abrir en el navegador: [http://localhost:3000](http://localhost:3000) (verificar badge de versión en el pie de página).
