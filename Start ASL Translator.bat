@echo off
title ASL Signal Translator
cd /d "%~dp0"

rem Node.js runs the small local server. It is installed at C:\Program Files\nodejs.
set "PATH=C:\Program Files\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install it once from https://nodejs.org, then run this again.
  pause
  exit /b 1
)

rem The built app lives in "dist". Build it only if it is missing (needs node_modules).
if not exist "dist\index.html" if not exist "node_modules" (
  echo The built app folder "dist" is missing. To rebuild it, connect to the internet once and run:
  echo     npm install --ignore-scripts
  echo then run this file again.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Building the app for the first time...
  call npx vite build
  if errorlevel 1 (
    echo Build failed. See the messages above.
    pause
    exit /b 1
  )
)

rem Pick Chrome or Edge (USB glove access needs one of these), else the default browser.
rem The server opens it only once it is ready, so the page never says "refused to connect".
set "ASL_BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "ASL_BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined ASL_BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "ASL_BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined ASL_BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "ASL_BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined ASL_BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "ASL_BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined ASL_BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "ASL_BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

node offline-server.mjs --open
pause
