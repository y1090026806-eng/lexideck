chcp 65001 >nul
@echo off
cd /d "%~dp0"
title LexiDeck 课堂服务（上课期间请最小化，勿关闭）

netstat -ano | findstr /C:":5173 " | findstr /C:"LISTENING" >nul
if not errorlevel 1 (
    start "" "http://localhost:5173/"
    exit /b 0
)

if not exist "node_modules" (
    call npm install
)

start /b "" cmd /c "timeout /t 2 /nobreak >nul && start \"\" \"http://localhost:5173/\""
call npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
if errorlevel 1 pause
