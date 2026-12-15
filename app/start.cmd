@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 or newer.
  pause
  exit /b 1
)
set "HOST=127.0.0.1"
set "PORT=3210"
echo 2much competition - http://127.0.0.1:3210
echo Keep this window open. Press Ctrl+C to stop the server.
node server.js --open
if errorlevel 1 pause
