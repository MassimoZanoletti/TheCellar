@echo off

if exist dist rmdir /S /Q dist

echo Compilazione...
call ng build -c production
if errorlevel 1 (
  echo Compilazione fallita: nessun file caricato sul server.
  exit /b 1
)

echo Pubblicazione sul server...
node .bin\deploy.js
if errorlevel 1 exit /b 1

echo FINE!
