---
description: Reglas operativas y continuidad de sesiones para MisTurnos (AppAgenda)
---

# Reglas del Proyecto — AppAgenda / MisTurnos

1. **Leer estado al iniciar:** Antes de hacer cambios en este repositorio, leer `HANDOVER.md` (en la raíz `AppAgenda/`) para verificar la versión activa, arquitectura real y el último punto donde quedó el proyecto.
2. **Ubicación del código activo:** El repositorio Git está en `AppAgenda/`, pero el código activo en producción vive dentro de `MisTurnos/`. No editar archivos sueltos viejos de la raíz salvo pedido explícito.
3. **Stack real:** HTML5 + Bootstrap 5.3.3 (CDN) + JavaScript Vanilla (ES Modules) + Firebase v12 + Service Worker nativo (`MisTurnos/sw.js`). No introducir React, Redux ni Axios.
4. **Guardar siempre el avance (Checkpoint):** Al cerrar una tarea importante, release o sesión, actualizar `HANDOVER.md` (sección *Último Checkpoint* y *Tareas Completadas/Pendientes*) con:
   - Versión actual (`APP_VERSION` y `CACHE_NAME` de `sw.js`).
   - Último commit / estado de deploy (Firebase Hosting y `gh-pages`).
   - Qué se terminó y cuál es el próximo paso exacto para poder retomar sin repetir explicaciones.
5. **Versionado coordinado:** Cuando cambie código en `MisTurnos/`, recordar actualizar juntos `APP_VERSION` en `MisTurnos/js/app.js`, el badge `#appVersion` en `MisTurnos/index.html`, `CACHE_NAME`/`CACHE_STATIC` en `MisTurnos/sw.js` y el registro en `MisTurnos/CHANGELOG.md`.
