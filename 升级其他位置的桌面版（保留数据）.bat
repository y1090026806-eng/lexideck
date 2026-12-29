@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 试题工坊 — 无损升级其他位置的桌面版（如 D 盘或 U 盘）

if not exist "release\试题工坊-Windows\试题工坊.exe" (
    echo 尚未生成最新桌面版产物，正在先自动打包最新版…
    call npm run build:desktop
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

node scripts/upgrade-desktop-cli.mjs %*
if errorlevel 1 (
    echo.
    echo 升级过程中出现错误（请先关闭正在运行的旧版 试题工坊.exe 再试）。
    pause
    exit /b 1
)
echo.
pause
