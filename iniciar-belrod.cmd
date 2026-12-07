@echo off
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
set PORT=3001
echo BELROD se abrira en http://127.0.0.1:3001
echo Mantener esta ventana abierta mientras se utiliza la aplicacion.
node --env-file=.env src/server.js
pause
