@echo off
title AquaSense AI Launcher
echo Starting AquaSense AI (SIH25068)...

cd /d "%~dp0"

echo [1/3] Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "AquaSense Backend" cmd /k "cd /d "%~dp0backend" && .\.venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

timeout /t 3 /nobreak >nul

echo [2/3] Starting React Frontend on http://localhost:5173 ...
start "AquaSense Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 3 /nobreak >nul

echo [3/3] Starting DWLR Sensor Simulator ...
start "AquaSense Simulator" cmd /k "cd /d "%~dp0backend" && .\.venv\Scripts\python ..\simulator\dwlr_simulator.py --interval 4"

timeout /t 2 /nobreak >nul
start "" "http://localhost:5173"

echo AquaSense AI is running!
