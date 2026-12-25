@echo off
cd /d "%~dp0apps\uniapp"
if exist node_modules goto :dev
echo [demo] installing miniprogram dependencies...
call npm install
:dev
echo [demo] starting watch build, output: dist\dev\mp-weixin
echo [demo] keep this window open while developing.
call npm run dev:mp-weixin
pause
