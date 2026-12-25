@echo off
cd /d "%~dp0"
if not exist node_modules goto :install
goto :envcheck
:install
echo [ai] installing dependencies...
call npm install --omit=dev
if errorlevel 1 goto :npmfail
:envcheck
if not exist "..\.env.local" goto :noenv
node src\ai-server.js
pause
exit /b 0
:npmfail
echo [ai] npm install failed. Check Node.js and npm.
pause
exit /b 1
:noenv
echo [ai] missing .env.local in workspace root.
echo [ai] copy server\.env.example to workspace root .env.local, fill DB_PASSWORD and AI_API_KEY.
pause
exit /b 1
