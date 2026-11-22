@echo off
setlocal
cd /d "%~dp0"

set "PORT=8788"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

echo Starting WaningOath balance client on http://127.0.0.1:%PORT% ...
start "WaningOath Balance Server" /min cmd /c "node server.mjs > server.log 2>&1"
timeout /t 1 /nobreak >nul

if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:%PORT% --window-size=1480,1000 --no-first-run --disable-features=msEdgeSidebarV2
) else (
  echo Edge not found; opening the default browser.
  start "" "http://127.0.0.1:%PORT%"
)

endlocal
