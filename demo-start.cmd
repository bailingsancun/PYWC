@echo off
cd /d "%~dp0"
if exist ".env.local" goto :run
echo [demo] missing .env.local in workspace root.
echo [demo] copy server\.env.example to .env.local, then fill DB_PASSWORD and AI_API_KEY.
pause
exit /b 1
:run
if exist "server\node_modules" goto :start
echo [demo] installing server dependencies...
pushd server
call npm install --omit=dev
popd
:start
echo [demo] starting server on port 8788 in a new window...
start "Piying Yunmu Server" /D "%~dp0server" cmd /k node src\ai-server.js
echo [demo] wait for the listen log, then run demo-verify.cmd
pause
