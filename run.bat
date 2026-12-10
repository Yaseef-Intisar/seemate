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

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8080"
java -cp out Main
pause
