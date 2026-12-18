# AquaSense AI (SIH25068)

**Smart Monitoring for a Sustainable Water Future.**  
Real-Time Groundwater Resource Evaluation Using Digital Water Level Recorder (DWLR) Data.

## Architecture
- **Frontend:** React.js (Vite), Recharts, Leaflet (`frontend/`)
- **Backend:** Python FastAPI, SQLite, WebSockets, Pandas (`backend/`)
- **Simulator:** Standalone Virtual DWLR Sensor Simulator (`simulator/dwlr_simulator.py`)

## Running Locally

### 1. Start the Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Start the Frontend (React + Vite)
```powershell
cd frontend
npm run dev
```
Open http://localhost:5173 in your browser.

### 3. Run the Separate DWLR Sensor Simulator
```powershell
cd backend
.\.venv\Scripts\python ..\simulator\dwlr_simulator.py --interval 4
```
The dashboard navbar indicator will automatically switch to `LIVE SIMULATION CONNECTED` and stream live `SIMULATED` readings into the graphs, map, stations list, and recent observations table.
