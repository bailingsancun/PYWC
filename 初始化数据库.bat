@echo off
chcp 65001 >nul
setlocal EnableExtensions

set "ROOT=%~dp0"
set "SQL=%ROOT%database\release\cloud_shadow_v2_full.sql"

where mysql.exe >nul 2>&1
if errorlevel 1 (
  echo [错误] 找不到 mysql.exe。请安装 MySQL 8.0.12，并把 bin 目录加入 PATH。
  pause
  exit /b 1
)

if not exist "%SQL%" (
  echo [错误] 找不到数据库初始化文件：%SQL%
  pause
  exit /b 1
)

mysql.exe --version
echo.
echo 即将创建 cloud_shadow_v2 和 cloud_shadow_legacy。
echo 如果数据库已经存在，脚本会停止并保留现有数据。
echo 请输入 MySQL root 密码：
mysql.exe --user=root --password < "%SQL%"

if errorlevel 1 (
  echo.
  echo [错误] 数据库初始化失败。请检查 MySQL 版本、密码和数据库是否已经存在。
  pause
  exit /b 1
)

echo.
echo 数据库初始化完成。
pause
exit /b 0
