@echo off
setlocal
title Duel Atlas - Home Wi-Fi
cd /d "%~dp0"
if not exist "dist\index.html" goto extract
if not exist "local-host.mjs" goto extract
if not exist "qr.mjs" goto extract
if exist "runtime\node.exe" (
  "runtime\node.exe" "local-host.mjs" --open
  goto done
)
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo The Windows runtime is missing. Extract the entire release ZIP or install Node.js 22 or newer.
  goto done
)
node.exe "local-host.mjs" --open
goto done
:extract
echo Right-click Duel-Atlas-LAN.zip, choose Extract All, then open Start Duel Atlas in the extracted folder.
:done
pause
