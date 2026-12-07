@echo off
setlocal EnableExtensions
echo Stopping MG's Eve Online Tool on port 17421...

curl.exe -s -m 8 -X POST -H "Sec-Fetch-Site: same-origin" http://127.0.0.1:17421/__desk/shutdown >nul 2>&1
timeout /t 2 /nobreak >nul

for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":17421 .*LISTENING"') do (
    echo Killing leftover PID %%A on port 17421
    taskkill /PID %%A >nul 2>&1
)
timeout /t 2 /nobreak >nul
for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":17421 .*LISTENING"') do (
    taskkill /PID %%A /F >nul 2>&1
)

echo MG's Eve Online Tool shutdown requested.
endlocal
