@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo 正在构建单文件版本，请稍候...
  call npm run build
  if errorlevel 1 (
    echo 构建失败：请检查是否已安装 Node.js
    pause
    exit /b 1
  )
)
start "" "%~dp0dist\index.html"
