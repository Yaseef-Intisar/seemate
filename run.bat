@echo off
title SeeMate
cd /d "%~dp0"

where javac >nul 2>nul
if errorlevel 1 (
    echo Java JDK 11 or newer is needed to run SeeMate.
    echo Download it from https://adoptium.net and try again.
    pause
    exit /b 1
)

echo Compiling SeeMate...
if not exist out mkdir out
javac -encoding UTF-8 -d out src\*.java
if errorlevel 1 (
    echo Compiling failed.
    pause
    exit /b 1
)

echo.
echo On this computer: http://localhost:8080
echo On a phone connected to the same Wi-Fi, open:
powershell -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } | ForEach-Object { $_.IPv4Address[0].IPAddress } | Where-Object { $_ -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } | ForEach-Object { '    http://' + $_ + ':8080' }"
echo If Windows asks about the firewall, tick Private networks and click Allow.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8080"
java -cp out Main
pause
