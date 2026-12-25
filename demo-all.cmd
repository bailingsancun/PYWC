@echo off
cd /d "%~dp0"
echo ============================================
echo  Piying Yunmu - one click demo
echo ============================================
echo.
if exist ".env.local" goto :step1
echo [1/5] MISSING .env.local
echo       copy server\.env.example to .env.local
echo       fill DB_PASSWORD, DB_NAME, AI_API_KEY
pause
exit /b 1
:step1
echo [1/5] config found: .env.local
if exist "server\node_modules" goto :step2
echo [2/5] installing server dependencies...
pushd server
call npm install --omit=dev
popd
:step2
echo [2/5] server dependencies ready
if exist "apps\uniapp\node_modules" goto :step3
echo [3/5] installing miniprogram dependencies...
cd apps\uniapp
call npm install
cd /d "%~dp0"
:step3
echo [3/5] miniprogram dependencies ready
echo [4/5] building miniprogram...
cd apps\uniapp
call npm run build:mp-weixin
cd /d "%~dp0"
echo.
echo [5/5] starting server...
start "Piying Yunmu Server" /D "%~dp0server" cmd /k node src\ai-server.js
timeout /t 4 /nobreak >nul
echo [demo] running self-check...
call "%~dp0server\verify-server.cmd"
echo.
echo ============================================
echo  Import in WeChat DevTools:
echo  %~dp0apps\uniapp\dist\build\mp-weixin
echo  (Details - Local Settings - uncheck domain check)
echo ============================================
pause
