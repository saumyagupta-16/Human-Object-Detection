#!/bin/bash
echo "==================================================="
echo "  LAUNCHING INDUSTRIAL CAMERA AI MONITORING PLATFORM"
echo "==================================================="
echo ""

echo "[0/2] Running automated environment setup..."
# Run setup using system python3
python3 setup_environment.py
if [ $? -ne 0 ]; then
    echo ""
    echo "ERROR: Environment setup failed. Please fix the errors above and try again."
    exit 1
fi
echo ""

# Function to clean up background processes on exit (Ctrl+C)
cleanup() {
    echo ""
    echo "Shutting down servers..."
    kill $(jobs -p) 2>/dev/null
    exit
}
trap cleanup EXIT INT TERM

echo "[1/2] Starting Python FastAPI Backend on port 8000 (DEV profile)..."
cd backend

# Detect local virtual environment directory structure on Unix
if [ -d "../.venv" ]; then
    PYTHON_EXE="../.venv/bin/python"
else
    PYTHON_EXE="python3"
fi

ENV_PROFILE=development $PYTHON_EXE -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app &
BACKEND_PID=$!
cd ..

echo "[2/2] Starting React Vite Frontend on port 3000..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "==================================================="
echo "  SYSTEM SERVERS LAUNCHED SUCCESSFULLY"
echo "==================================================="
echo "  Backend Telemetry API  : http://127.0.0.1:8000"
echo "  React Dashboard UI     : http://localhost:3000"
echo "==================================================="
echo "Press [Ctrl+C] to stop all servers."
echo ""

# Keep shell script alive to monitor background processes
wait $BACKEND_PID $FRONTEND_PID
