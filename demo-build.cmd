@echo off
cd /d "%~dp0apps\uniapp"
if exist node_modules goto :build
echo [demo] installing miniprogram dependencies...
call npm install
:build
echo [demo] building miniprogram, output: dist\build\mp-weixin
call npm run build:mp-weixin
echo.
echo [demo] done. Import this folder in WeChat DevTools:
echo        %~dp0apps\uniapp\dist\build\mp-weixin
pause
