@echo off
rem Serve the repository root on http://localhost:8000 and open the Gamma World game.
rem   gw.bat       the game, online play against the live server once it is deployed
rem   gw.bat emu   the game against the local emulators (start gamma-world\functions\emulators.bat first)
rem Port 8000, not 8080: the Firestore emulator needs 8080.
rem Close this window (or press Ctrl+C) to stop the server.
cd /d "%~dp0"
set PAGE=http://localhost:8000/gamma-world/
if /i "%~1"=="emu" set PAGE=http://localhost:8000/gamma-world/index.html?emu=1
start "" cmd /c "timeout /t 2 /nobreak >nul & start %PAGE%"
where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server 8000
) else (
    py -m http.server 8000
)
