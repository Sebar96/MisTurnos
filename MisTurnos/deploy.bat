@echo off
echo Subiendo cambios y reglas de seguridad a Firebase...
firebase deploy --only firestore:rules,hosting
echo.
echo Listo! Presiona cualquier tecla para cerrar.
pause > nul
