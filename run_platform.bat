@echo off
title Camera AI Platform Launcher
echo ===================================================
echo   LAUNCHING INDUSTRIAL CAMERA AI MONITORING PLATFORM
echo ===================================================
echo.

echo [0/2] Running automated environment setup...
python setup_environment.py
if %ERRORLEVEL% neq 0 (
    echo.
    echo ERROR: Environment setup failed. Please fix the errors above and try again.
    pause
    exit /b %ERRORLEVEL%
)
echo.

echo [1/2] Starting Python FastAPI Backend on port 8000 (DEV profile)...
start "Camera Backend API" cmd /k "cd backend && set ENV_PROFILE=development && ..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app --reload-dir ../python_detection"

echo [2/2] Starting React Vite Frontend on port 3000...
start "Camera Frontend UI" cmd /k "cd frontend && npm run dev"

echo.
echo ===================================================
echo   SYSTEM SERVERS LAUNCHED SUCCESSFULLY
echo ===================================================
echo   Backend Telemetry API  : http://127.0.0.1:8000
echo   React Dashboard UI     : http://localhost:3000
echo ===================================================
echo.
pause
