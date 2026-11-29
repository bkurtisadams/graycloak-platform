@echo off
rem Serve the repository root on http://localhost:8080 and open the Gamma World game.
rem Close this window (or press Ctrl+C) to stop the server.
cd /d "%~dp0"
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8080/gamma-world/"
where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server 8080
) else (
    py -m http.server 8080
)
