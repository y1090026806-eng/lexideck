@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 试题工坊 桌面版一键打包与更新

if not exist "node_modules" (
    echo 首次运行，正在安装依赖…
    call npm install
    if errorlevel 1 (
        echo 依赖安装失败，请检查网络后重试。
        pause
        exit /b 1
    )
)

echo 正在编译最新代码并无损更新「试题工坊」Windows 桌面版（原有 data 数据会自动保留）…
call npm run build:desktop
if errorlevel 1 (
    echo.
    echo 打包失败，请查看上方报错信息。
    pause
    exit /b 1
)

echo.
echo 正在为你打开产物文件夹 release …
explorer "%~dp0release"
pause
