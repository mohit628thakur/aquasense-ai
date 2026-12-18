"""
AquaSense AI - Main FastAPI Application
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
Backend: Python FastAPI + SQLite + WebSockets + Pandas
"""

import os
import sys
import io
import time
import json
import asyncio
from typing import Optional, List, Dict, Any
from datetime import datetime, timedelta

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, UploadFile, File, Query, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
import pandas as pd

from app.db import (
    init_db,
    get_all_stations,
    get_station,
    get_readings,
    get_station_readings,
    insert_reading,
    get_alerts,
    get_system_status,
    bulk_insert_readings
)

# Initialize database
init_db()

app = FastAPI(
    title="AquaSense AI - Real-Time Groundwater Resource Evaluation",
    description="SIH25068: DWLR Telemetry Processing & Sensor Simulator Integration",
    version="1.0.0"
)

# Enable CORS for local development and cross-origin access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------------------------------------------
# WebSocket Connection Manager
# -------------------------------------------------------------
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.simulator_last_seen: float = 0.0

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    def mark_simulator_active(self):
        self.simulator_last_seen = time.time()

    def is_simulator_online(self) -> bool:
        # Simulator is considered online if a reading or heartbeat arrived in last 12 seconds
        # Or if internal simulator is actively streaming
        return (time.time() - self.simulator_last_seen) < 12.0

    async def broadcast(self, message: dict):
        payload = json.dumps(message)
        dead_connections = []
        for connection in self.active_connections:
            try:
                await connection.send_text(payload)
            except Exception:
                dead_connections.append(connection)
        for dead in dead_connections:
            self.disconnect(dead)

ws_manager = ConnectionManager()

# Internal simulator state (for web UI convenience)
internal_simulator = {
    "running": False,
    "task": None,
    "interval": 3.0,
    "counter": 0
}

# -------------------------------------------------------------
# Pydantic Models
# -------------------------------------------------------------
class ReadingInput(BaseModel):
    station_id: str = Field(..., description="Unique Station Identifier e.g. DWLR-MP-BHP-01")
    water_depth_mbgl: float = Field(..., description="Groundwater depth in metres below ground level (m bgl)")
    timestamp: Optional[str] = Field(None, description="ISO timestamp of observation")
    data_source: Optional[str] = Field("SIMULATED", description="Data source: REAL or SIMULATED")
    battery_v: Optional[float] = Field(3.6, description="Sensor battery voltage")
    temperature_c: Optional[float] = Field(24.5, description="Sensor water temperature in Celsius")
    signal_rssi: Optional[int] = Field(-75, description="GSM/GPRS Telemetry RSSI")
    station_name: Optional[str] = None
    district: Optional[str] = None

class SimulatorToggleInput(BaseModel):
    action: str = Field(..., description="'start', 'stop', or 'step'")
    interval: Optional[float] = Field(3.0, description="Simulation interval in seconds")

# -------------------------------------------------------------
# API Endpoints
# -------------------------------------------------------------

@app.get("/api/status")
def get_status_endpoint():
    """
    Returns current platform status, active stations, latest observation,
    and whether the DWLR simulator is actively connected.
    """
    sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
    status_data = get_system_status(simulator_connected=sim_online)
    status_data["internal_simulator_running"] = internal_simulator["running"]
    return status_data

@app.get("/api/stations")
def get_stations_endpoint():
    """
    Returns all DWLR monitoring stations in Madhya Pradesh with:
    - Station ID & Name
    - District & Coordinates
    - Latest groundwater depth (m bgl)
    - Last updated timestamp
    - Current trend ('improving', 'declining', 'stable')
    - Data source ('REAL' or 'SIMULATED')
    """
    stations = get_all_stations()
    return {
        "status": "SUCCESS",
        "count": len(stations),
        "stations": stations
    }

@app.get("/api/stations/{station_id}/readings")
def get_station_readings_endpoint(
    station_id: str,
    limit: int = Query(200, ge=1, le=1000, description="Max observations to return")
):
    """
    Returns time-series groundwater observations for a specific DWLR station.
    """
    station = get_station(station_id)
    if not station:
        raise HTTPException(status_code=404, detail=f"DWLR Station '{station_id}' not found.")
    
    readings = get_station_readings(station_id, limit=limit)
    return {
        "status": "SUCCESS",
        "station": station,
        "count": len(readings),
        "readings": readings
    }

@app.get("/api/readings")
def get_readings_endpoint(
    station_id: Optional[str] = Query(None, description="Filter by Station ID"),
    district: Optional[str] = Query(None, description="Filter by District"),
    data_source: Optional[str] = Query(None, description="Filter by Data Source: REAL or SIMULATED"),
    limit: int = Query(100, ge=1, le=500, description="Number of recent readings (default 100)")
):
    """
    Returns recent groundwater observations across stations.
    Always includes the data_source tag ('REAL' or 'SIMULATED').
    """
    readings = get_readings(
        station_id=station_id,
        district=district,
        data_source=data_source,
        limit=limit
    )
    return {
        "status": "SUCCESS",
        "returned": len(readings),
        "readings": readings
    }

@app.post("/api/readings")
async def post_reading_endpoint(reading: ReadingInput):
    """
    Receives live groundwater readings from the AquaSense AI DWLR Sensor Simulator
    or external telemetry edge nodes:
    1. Validates the reading (physical bounds 0.1 - 150.0 m bgl, valid station)
    2. Persists to SQLite database
    3. Re-evaluates trend and alert conditions
    4. Broadcasts new reading immediately via WebSocket to all connected dashboards
    """
    # Mark simulator active if data_source is SIMULATED
    if reading.data_source and reading.data_source.upper() == "SIMULATED":
        ws_manager.mark_simulator_active()

    try:
        data_dict = reading.model_dump()
        persisted = insert_reading(data_dict)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")

    # Prepare broadcast payload
    sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
    system_stats = get_system_status(simulator_connected=sim_online)

    broadcast_msg = {
        "type": "NEW_READING",
        "data": persisted,
        "system_status": system_stats
    }
    await ws_manager.broadcast(broadcast_msg)

    return {
        "status": "SUCCESS",
        "message": "Groundwater reading successfully processed and broadcast.",
        "reading": persisted
    }

@app.get("/api/alerts")
def get_alerts_endpoint(limit: int = Query(20, ge=1, le=100)):
    """
    Returns active groundwater alerts (declining trends, unusual observations, improving recharges).
    """
    alerts = get_alerts(limit=limit)
    return {
        "status": "SUCCESS",
        "count": len(alerts),
        "alerts": alerts
    }

# -------------------------------------------------------------
# Data Upload Endpoint
# -------------------------------------------------------------
@app.post("/api/upload-csv")
async def upload_csv_endpoint(file: UploadFile = File(...)):
    """
    Ingests and validates historical DWLR CSV files:
    - Required columns: station_id, water_depth_mbgl (or water_level_mbgl), timestamp (or observation_date)
    - Missing value detection
    - Range / physical bounds check (0.1 - 150 m bgl)
    - Duplicate detection
    - Automatically updates database and broadcasts to dashboard
    """
    filename = file.filename.lower()
    if not (filename.endswith(".csv") or filename.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Only CSV files are supported.")

    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV file: {str(e)}")

    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    # Standardize column headers
    df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]

    # Map column synonyms
    col_mapping = {
        "station": "station_id",
        "stationid": "station_id",
        "dwlr_id": "station_id",
        "water_level": "water_depth_mbgl",
        "water_depth": "water_depth_mbgl",
        "water_level_mbgl": "water_depth_mbgl",
        "depth": "water_depth_mbgl",
        "depth_mbgl": "water_depth_mbgl",
        "date": "timestamp",
        "datetime": "timestamp",
        "observation_date": "timestamp",
        "source": "data_source"
    }
    for old_col, new_col in col_mapping.items():
        if old_col in df.columns and new_col not in df.columns:
            df.rename(columns={old_col: new_col}, inplace=True)

    required_cols = ["station_id", "water_depth_mbgl"]
    missing = [c for c in required_cols if c not in df.columns]
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"Missing required columns in CSV: {', '.join(missing)}. Expected columns: station_id, water_depth_mbgl, timestamp."
        )

    # Validation stats
    total_rows = len(df)
    valid_records = []
    issues = []
    seen_keys = set()
    duplicates_count = 0

    stations_map = {s["station_id"]: s for s in get_all_stations()}

    for idx, row in df.iterrows():
        row_num = idx + 2 # accounting for header
        s_id = str(row["station_id"]).strip()
        if not s_id or s_id == "nan":
            issues.append(f"Row {row_num}: Missing station_id.")
            continue

        raw_depth = row["water_depth_mbgl"]
        try:
            depth = float(raw_depth)
            if pd.isna(depth):
                raise ValueError()
        except Exception:
            issues.append(f"Row {row_num}: Invalid water depth '{raw_depth}'. Must be a valid numeric value.")
            continue

        if depth < 0.1 or depth > 150.0:
            issues.append(f"Row {row_num}: Water depth {depth} m bgl is outside physical bounds (0.1 - 150.0 m bgl).")
            continue

        # Timestamp
        ts = str(row.get("timestamp", "")).strip()
        if not ts or ts == "nan":
            ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        # Duplicate check
        key = (s_id, ts)
        if key in seen_keys:
            duplicates_count += 1
            continue
        seen_keys.add(key)

        st_info = stations_map.get(s_id)
        station_name = row.get("station_name", st_info["station_name"] if st_info else f"Station {s_id}")
        district = row.get("district", st_info["district"] if st_info else "Demonstration Zone")
        data_source = str(row.get("data_source", "REAL")).upper()
        if data_source not in ["REAL", "SIMULATED"]:
            data_source = "REAL"

        valid_records.append({
            "station_id": s_id,
            "station_name": station_name,
            "district": district,
            "water_depth_mbgl": round(depth, 2),
            "timestamp": ts,
            "data_source": data_source,
            "trend": "stable"
        })

    # Bulk insert valid records
    inserted_count = 0
    if valid_records:
        inserted_count = bulk_insert_readings(valid_records)
        # Notify connected dashboard via WebSocket
        sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
        await ws_manager.broadcast({
            "type": "BULK_DATA_UPLOADED",
            "count": inserted_count,
            "system_status": get_system_status(simulator_connected=sim_online)
        })

    return {
        "status": "SUCCESS",
        "total_rows_processed": total_rows,
        "valid_inserted": inserted_count,
        "duplicates_skipped": duplicates_count,
        "errors_count": len(issues),
        "validation_issues_sample": issues[:10],
        "message": f"Successfully processed {total_rows} records. {inserted_count} valid readings added to database."
    }

# -------------------------------------------------------------
# WebSocket Endpoint: /ws/readings
# -------------------------------------------------------------
@app.websocket("/ws/readings")
async def websocket_readings_endpoint(websocket: WebSocket):
    """
    Live WebSocket stream for real-time DWLR observations.
    Emits events:
    - 'CONNECTED': initial connection with current status and stations
    - 'NEW_READING': emitted on every simulator or API observation
    - 'SIMULATOR_HEARTBEAT': heartbeat acknowledgment
    """
    await ws_manager.connect(websocket)
    try:
        # Send initial state on connection
        sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
        status_data = get_system_status(simulator_connected=sim_online)
        await websocket.send_text(json.dumps({
            "type": "CONNECTED",
            "message": "Connected to AquaSense AI DWLR Live Telemetry Stream",
            "system_status": status_data
        }))

        while True:
            # Keep listening for client messages (heartbeat or ping)
            data_text = await websocket.receive_text()
            try:
                msg = json.loads(data_text)
                if msg.get("type") == "SIMULATOR_HEARTBEAT":
                    ws_manager.mark_simulator_active()
                    await websocket.send_text(json.dumps({"type": "HEARTBEAT_ACK", "status": "ONLINE"}))
            except Exception:
                pass
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)

# -------------------------------------------------------------
# Internal Simulator Runner (Convenience for Browser Demonstration)
# -------------------------------------------------------------
async def simulator_loop():
    import random
    print("[Internal Simulator] Background DWLR simulator started.")
    simulated_stations = [s for s in get_all_stations() if s["data_source"] == "SIMULATED"]
    if not simulated_stations:
        simulated_stations = get_all_stations()[:8]

    try:
        while internal_simulator["running"]:
            ws_manager.mark_simulator_active()
            st = random.choice(simulated_stations)
            current_depth = st["latest_depth_mbgl"]
            
            # Hydrogeological random walk: small perturbation with slight trend drift
            step = random.uniform(-0.08, 0.12)
            new_depth = round(max(1.5, min(75.0, current_depth + step)), 2)
            
            reading_data = {
                "station_id": st["station_id"],
                "station_name": st["station_name"],
                "district": st["district"],
                "water_depth_mbgl": new_depth,
                "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "data_source": "SIMULATED",
                "battery_v": round(random.uniform(3.58, 3.68), 2),
                "temperature_c": round(random.uniform(23.8, 25.8), 1),
                "signal_rssi": random.randint(-80, -68)
            }
            
            persisted = insert_reading(reading_data)
            sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
            status_data = get_system_status(simulator_connected=sim_online)
            
            await ws_manager.broadcast({
                "type": "NEW_READING",
                "data": persisted,
                "system_status": status_data
            })
            
            internal_simulator["counter"] += 1
            await asyncio.sleep(internal_simulator["interval"])
    except asyncio.CancelledError:
        print("[Internal Simulator] Simulator loop stopped.")
    except Exception as e:
        print(f"[Internal Simulator Error] {e}")
    finally:
        internal_simulator["running"] = False

@app.post("/api/simulator/toggle")
async def toggle_simulator_endpoint(cmd: SimulatorToggleInput):
    """
    Allows starting, stopping, or stepping the internal DWLR simulator.
    """
    action = cmd.action.lower()
    if action == "start":
        if not internal_simulator["running"]:
            internal_simulator["running"] = True
            internal_simulator["interval"] = max(0.5, float(cmd.interval or 3.0))
            internal_simulator["task"] = asyncio.create_task(simulator_loop())
            ws_manager.mark_simulator_active()
        return {"status": "SUCCESS", "running": True, "interval": internal_simulator["interval"]}
    elif action == "stop":
        internal_simulator["running"] = False
        if internal_simulator["task"]:
            internal_simulator["task"].cancel()
            internal_simulator["task"] = None
        return {"status": "SUCCESS", "running": False}
    elif action == "step":
        # Trigger single simulated reading
        import random
        sim_stations = [s for s in get_all_stations() if s["data_source"] == "SIMULATED"]
        if not sim_stations:
            sim_stations = get_all_stations()[:8]
        st = random.choice(sim_stations)
        current_depth = st["latest_depth_mbgl"]
        step = random.uniform(-0.08, 0.12)
        new_depth = round(max(1.5, min(75.0, current_depth + step)), 2)
        
        reading_data = {
            "station_id": st["station_id"],
            "station_name": st["station_name"],
            "district": st["district"],
            "water_depth_mbgl": new_depth,
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "data_source": "SIMULATED"
        }
        persisted = insert_reading(reading_data)
        ws_manager.mark_simulator_active()
        sim_online = ws_manager.is_simulator_online() or internal_simulator["running"]
        status_data = get_system_status(simulator_connected=sim_online)
        await ws_manager.broadcast({
            "type": "NEW_READING",
            "data": persisted,
            "system_status": status_data
        })
        return {"status": "SUCCESS", "reading": persisted}
    else:
        raise HTTPException(status_code=400, detail="Invalid action. Choose 'start', 'stop', or 'step'.")

# -------------------------------------------------------------
# Static Frontend Serving
# -------------------------------------------------------------
static_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "static")
if os.path.exists(static_dir):
    assets_dir = os.path.join(static_dir, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa_endpoint(full_path: str):
        # Don't hijack /api or /ws routes
        if full_path.startswith("api/") or full_path.startswith("ws"):
            raise HTTPException(status_code=404, detail="Not Found")
        file_path = os.path.join(static_dir, full_path)
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        index_file = os.path.join(static_dir, "index.html")
        if os.path.exists(index_file):
            return FileResponse(index_file)
        return JSONResponse({"status": "AquaSense AI API Online", "docs": "/docs"})
