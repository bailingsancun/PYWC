@echo off
setlocal
set BASE=http://127.0.0.1:8788
echo ============================================
echo  Cloud Shadow server self-check
echo  Start server first: server\start-ai.cmd
echo ============================================
echo.
echo [1/5] GET /healthz
curl.exe -s --max-time 5 %BASE%/healthz
echo.
echo.
echo [2/5] GET /api/app/config
curl.exe -s --max-time 5 %BASE%/api/app/config
echo.
echo.
echo [3/5] GET /api/ai/health
curl.exe -s --max-time 5 %BASE%/api/ai/health
echo.
echo.
echo [4/5] GET /api/v1/daily-appreciations/random
curl.exe -s --max-time 5 "%BASE%/api/v1/daily-appreciations/random"
echo.
echo.
echo [5/5] GET /api/v1/regions/by-name
curl.exe -s --max-time 5 "%BASE%/api/v1/regions/by-name?name=%%E9%%99%%95%%E8%%A5%%BF"
echo.
echo.
echo --------------------------------------------
echo  health : status=ok
echo  app    : mock=true means AppID not configured (normal)
echo  ai     : configured=true and model=qwen-plus means key works
echo  data   : title/description means DB and v1 work
echo  region : provinceName means region lookup works
echo --------------------------------------------
pause
