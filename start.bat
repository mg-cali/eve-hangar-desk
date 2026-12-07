@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title MG's Eve Online Tool

echo.
echo  MG's Eve Online Tool
echo  Desk:     http://localhost:17421
echo  Callback: http://localhost:17421/api/eve/callback
echo.

if not exist "package.json" (
    echo ERROR: start.bat must live in the repository root.
    pause
    exit /b 1
)

for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":17421 .*LISTENING"') do (
    echo Already running — opening http://localhost:17421
    start "" http://localhost:17421/
    endlocal
    exit /b 0
)

where node >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or is not on PATH.
    echo Install Node.js 22+ from https://nodejs.org then run this again.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo Installing dependencies ^(first run^)...
    call npm.cmd install
    if errorlevel 1 (
        echo npm install failed.
        pause
        exit /b 1
    )
)

echo Starting the hangar desk on port 17421...
echo Hangar data: %LOCALAPPDATA%\MGs Eve Tool\pglite
echo git pull does not touch that folder or your linked characters.
echo Close this window to stop the app. Use stop.bat for a clean shutdown.
echo.

start "" cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:17421/"
call npm.cmd run desk
set "DESK_EXIT=%ERRORLEVEL%"
if not "%DESK_EXIT%"=="0" pause
endlocal & exit /b %DESK_EXIT%
