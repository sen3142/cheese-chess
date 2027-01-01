@echo off
setlocal
cd /d "%~dp0"
node --experimental-strip-types server/index.ts
if errorlevel 1 (
  echo.
  echo Check that Node.js 24 is installed and port 8787 is free.
  pause
)
endlocal
