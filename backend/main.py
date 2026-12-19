import asyncio
import io
import json
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional, Set

import pandas as pd
from pathlib import Path
from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from database import (
    DB_PATH,
    MP_DISTRICT_COORDS,
    compute_trend,
    generate_alerts,
    get_connection,
    hash_password,
    init_db,
    recalculate_station_state,
    verify_password,
)


class ReadingIn(BaseModel):
    station_id: str = Field(..., min_length=2, max_length=64)
    station_name: Optional[str] = None
    district: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    depth_m_bgl: float = Field(..., ge=0.0, le=500.0)
    observed_at: Optional[str] = None
    data_source: Literal["REAL", "SIMULATED"] = "SIMULATED"

    @field_validator("station_id")
    @classmethod
    def strip_station_id(cls, v: str) -> str:
        return v.strip()


class LoginIn(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=3, max_length=128)
    expected_role: Optional[Literal["user", "admin"]] = None


class RegisterIn(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=100)


class ThresholdIn(BaseModel):
    critical_depth_m_bgl: float = Field(..., ge=1.0, le=500.0)


def get_current_user(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT username, role, full_name FROM sessions WHERE token = ?", (token,))
    row = cur.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    return dict(row)


def require_admin(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin privileges required.")
    return user


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()
        self.simulator_sockets: Set[WebSocket] = set()
        self.last_simulator_activity: Optional[datetime] = None
        self.last_broadcast_sim_state: bool = False

    async def connect(self, websocket: WebSocket, role: str = "dashboard") -> None:
        await websocket.accept()
        self.active_connections.add(websocket)
        if role == "simulator":
            self.simulator_sockets.add(websocket)
            self.last_simulator_activity = datetime.now(timezone.utc)
            await self.broadcast_status()

    def disconnect(self, websocket: WebSocket) -> bool:
        self.active_connections.discard(websocket)
        was_sim = websocket in self.simulator_sockets
        self.simulator_sockets.discard(websocket)
        return was_sim

    def mark_simulator_activity(self) -> None:
        self.last_simulator_activity = datetime.now(timezone.utc)

    def is_simulator_connected(self) -> bool:
        if self.simulator_sockets:
            return True
        if self.last_simulator_activity is None:
            return False
        return (datetime.now(timezone.utc) - self.last_simulator_activity) <= timedelta(seconds=20)

    async def broadcast(self, message: Dict[str, Any]) -> None:
        if not self.active_connections:
            return
        payload = json.dumps(message)
        dead: List[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast_status(self) -> None:
        status = build_status_payload()
        self.last_broadcast_sim_state = status["simulator_connected"]
        await self.broadcast({"type": "status_update", "status": status})


manager = ConnectionManager()


def build_status_payload() -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("SELECT COUNT(*) AS cnt FROM stations")
    total_stations = cur.fetchone()["cnt"]

    cur.execute("SELECT COUNT(*) AS cnt FROM stations WHERE is_active = 1")
    active_stations = cur.fetchone()["cnt"]

    cur.execute("SELECT COUNT(*) AS cnt FROM stations WHERE trend = 'DECLINING'")
    declining_stations = cur.fetchone()["cnt"]

    cur.execute("SELECT * FROM readings ORDER BY observed_at DESC, id DESC LIMIT 1")
    latest_row = cur.fetchone()
    latest_reading = dict(latest_row) if latest_row else None

    alerts = generate_alerts(conn)
    conn.close()

    sim_connected = manager.is_simulator_connected()
    return {
        "total_stations": total_stations,
        "active_stations": active_stations,
        "declining_stations": declining_stations,
        "latest_reading": latest_reading,
        "simulator_connected": sim_connected,
        "last_system_update": latest_reading["observed_at"] if latest_reading else datetime.now(timezone.utc).isoformat(),
        "alerts": alerts,
    }


async def simulator_watchdog() -> None:
    while True:
        await asyncio.sleep(5)
        current_state = manager.is_simulator_connected()
        if current_state != manager.last_broadcast_sim_state:
            await manager.broadcast_status()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    watchdog_task = asyncio.create_task(simulator_watchdog())
    yield
    watchdog_task.cancel()


app = FastAPI(
    title="AquaSense AI API",
    description="SIH25068 – Real-Time Groundwater Resource Evaluation Using DWLR Data",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def parse_iso_timestamp(ts: Optional[str]) -> str:
    if not ts:
        return datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.replace(microsecond=0).isoformat()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid ISO timestamp: {ts}") from exc


@app.post("/api/auth/login")
def login(payload: LoginIn) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "SELECT username, password_hash, role, full_name FROM users WHERE LOWER(username) = LOWER(?)",
        (payload.username.strip(),),
    )
    user = cur.fetchone()
    if not user or not verify_password(payload.password, user["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    if payload.expected_role and user["role"] != payload.expected_role:
        conn.close()
        raise HTTPException(
            status_code=403,
            detail=f"This account has '{user['role']}' access. Please use the {user['role'].title()} Login tab.",
        )

    token = secrets.token_urlsafe(32)
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    cur.execute(
        "INSERT INTO sessions (token, username, role, full_name, created_at) VALUES (?, ?, ?, ?, ?)",
        (token, user["username"], user["role"], user["full_name"], now_iso),
    )
    conn.commit()
    conn.close()
    return {
        "token": token,
        "user": {
            "username": user["username"],
            "role": user["role"],
            "full_name": user["full_name"],
        },
    }


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterIn) -> Dict[str, Any]:
    username = payload.username.strip()
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)", (username,))
    if cur.fetchone():
        conn.close()
        raise HTTPException(status_code=409, detail="Username already exists.")

    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    cur.execute(
        "INSERT INTO users (username, password_hash, role, full_name, created_at) VALUES (?, ?, 'user', ?, ?)",
        (username, hash_password(payload.password), payload.full_name.strip(), now_iso),
    )
    token = secrets.token_urlsafe(32)
    cur.execute(
        "INSERT INTO sessions (token, username, role, full_name, created_at) VALUES (?, ?, 'user', ?, ?)",
        (token, username, payload.full_name.strip(), now_iso),
    )
    conn.commit()
    conn.close()
    return {
        "token": token,
        "user": {"username": username, "role": "user", "full_name": payload.full_name.strip()},
    }


@app.get("/api/auth/me")
def auth_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"user": user}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        conn = get_connection()
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
        conn.close()
    return {"ok": True}


@app.get("/api/status")
def get_status() -> Dict[str, Any]:
    return build_status_payload()


@app.get("/simulator", response_class=HTMLResponse)
def mobile_simulator_page() -> str:
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AquaSense AI – Animated DWLR Well & Sensor Simulator</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 100%); color: #0f172a; margin: 0; padding: 1rem; min-height: 100vh; }
    .wrap { max-width: 1020px; margin: 0 auto; display: grid; gap: 1rem; }
    .card { background: #fff; border-radius: 16px; padding: 1.25rem; box-shadow: 0 6px 20px rgba(2,132,199,0.1); border: 1px solid #bae6fd; }
    .header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
    h1 { font-size: 1.25rem; margin: 0; color: #0369a1; }
    .sub { font-size: 0.84rem; color: #475569; margin-top: 0.2rem; }
    .pill { padding: 0.35rem 0.85rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700; background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
    .pill.live { background: #dcfce7; color: #166534; border-color: #86efac; }
    .main-grid { display: grid; grid-template-columns: 320px 1fr; gap: 1rem; align-items: stretch; }
    @media (max-width: 780px) { .main-grid { grid-template-columns: 1fr; } }

    /* Animated Well Cross-Section */
    .well-panel { display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
    .well-scene { position: relative; width: 240px; height: 340px; border-radius: 14px; overflow: hidden; border: 2px solid #7dd3fc; background: linear-gradient(180deg, #bae6fd 0%, #e0f2fe 72px, #cbd5e1 72px, #94a3b8 100%); margin: 0.5rem auto; }
    .ground-line { position: absolute; top: 72px; left: 0; right: 0; height: 6px; background: #15803d; z-index: 4; }
    .logger-box { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); width: 86px; height: 48px; background: #0f172a; border-radius: 8px; border: 2px solid #38bdf8; z-index: 6; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #fff; font-size: 0.65rem; font-weight: 700; }
    .led { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 8px #22c55e; margin-bottom: 3px; animation: blink 1.4s infinite; }
    .led.tx { background: #38bdf8; box-shadow: 0 0 14px #38bdf8; transform: scale(1.3); }
    .antenna { position: absolute; top: -14px; right: 10px; width: 3px; height: 14px; background: #334155; }
    .tx-wave { position: absolute; top: -22px; right: 2px; width: 18px; height: 18px; border-radius: 50%; border: 2px solid #0284c7; opacity: 0; }
    .tx-wave.active { animation: ripple 0.8s ease-out; }
    @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    @keyframes ripple { 0% { transform: scale(0.4); opacity: 0.95; } 100% { transform: scale(2.2); opacity: 0; } }

    .borehole { position: absolute; top: 72px; left: 50%; transform: translateX(-50%); width: 112px; bottom: 0; background: #1e293b; border-left: 4px solid #64748b; border-right: 4px solid #64748b; overflow: hidden; z-index: 2; }
    .depth-scale { position: absolute; left: 6px; top: 78px; bottom: 8px; display: flex; flex-direction: column; justify-content: space-between; font-size: 0.65rem; font-weight: 700; color: #1e293b; z-index: 5; }
    .water-column { position: absolute; left: 0; right: 0; bottom: 0; height: 55%; background: linear-gradient(180deg, #38bdf8 0%, #0284c7 45%, #0369a1 100%); transition: height 0.85s cubic-bezier(0.22, 1, 0.36, 1); }
    .wave { position: absolute; top: -10px; left: -50%; width: 200%; height: 20px; background: radial-gradient(circle at 25% 10px, rgba(255,255,255,0.55) 12px, transparent 13px), radial-gradient(circle at 75% 10px, rgba(255,255,255,0.45) 12px, transparent 13px); background-size: 44px 20px; animation: waveMove 2.6s linear infinite; }
    @keyframes waveMove { 0% { transform: translateX(0); } 100% { transform: translateX(44px); } }

    .cable { position: absolute; top: 0; left: 50%; width: 2px; height: 78%; background: #facc15; transform: translateX(-50%); z-index: 3; }
    .probe { position: absolute; bottom: 18px; left: 50%; transform: translateX(-50%); width: 22px; height: 34px; border-radius: 6px; background: linear-gradient(180deg, #e2e8f0, #94a3b8); border: 2px solid #facc15; z-index: 4; display: flex; align-items: center; justify-content: center; }
    .probe-dot { width: 6px; height: 6px; border-radius: 50%; background: #06b6d4; box-shadow: 0 0 8px #06b6d4; animation: blink 1s infinite; }

    .well-readout { text-align: center; margin-top: 0.4rem; }
    .well-readout .val { font-size: 1.5rem; font-weight: 800; color: #0284c7; }
    .well-readout .hint { font-size: 0.76rem; color: #64748b; }

    /* Controls */
    .stack { display: grid; gap: 1rem; }
    label { display: block; font-size: 0.8rem; font-weight: 600; color: #334155; margin: 0.55rem 0 0.25rem; }
    select, input[type="number"] { width: 100%; padding: 0.58rem 0.75rem; border-radius: 10px; border: 1px solid #bae6fd; font-size: 0.95rem; background: #fff; }
    input[type="range"] { width: 100%; accent-color: #0284c7; cursor: pointer; margin: 0.4rem 0; }
    .btn-row { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.75rem; }
    button { flex: 1; min-width: 100px; padding: 0.62rem 0.8rem; border: none; border-radius: 10px; font-size: 0.88rem; font-weight: 700; cursor: pointer; transition: transform 0.15s; }
    button:active { transform: scale(0.98); }
    .btn-primary { background: #0284c7; color: #fff; }
    .btn-success { background: #059669; color: #fff; }
    .btn-danger { background: #e11d48; color: #fff; }
    .btn-soft { background: #e0f2fe; color: #0369a1; }
    .btn-back { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.42rem 0.85rem; border-radius: 10px; border: 1px solid #bae6fd; background: #fff; color: #0369a1; font-size: 0.84rem; font-weight: 700; cursor: pointer; text-decoration: none; flex: 0 0 auto; min-width: auto; }
    .btn-back:hover { background: #e0f2fe; }
    .sensors-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 0.75rem; }
    .sensor-tile { padding: 0.8rem; border-radius: 12px; border: 1px solid #e2e8f0; background: #f8fdff; cursor: pointer; transition: all 0.2s; }
    .sensor-tile.pulse { border-color: #06b6d4; box-shadow: 0 0 0 3px rgba(6,182,212,0.2); }
    .sensor-name { font-weight: 700; font-size: 0.85rem; }
    .sensor-id { font-size: 0.72rem; color: #64748b; }
    .sensor-depth { font-size: 1.2rem; font-weight: 800; color: #0284c7; margin: 0.3rem 0; }
    .badge { display: inline-block; padding: 0.15rem 0.45rem; border-radius: 999px; font-size: 0.68rem; font-weight: 700; }
    .DECLINING { background: #ffe4e6; color: #be123c; }
    .IMPROVING { background: #d1fae5; color: #047857; }
    .STABLE { background: #e0f2fe; color: #0369a1; }
    .log { background: #0f172a; color: #e2e8f0; border-radius: 12px; padding: 0.75rem; font-family: ui-monospace, monospace; font-size: 0.78rem; max-height: 150px; overflow-y: auto; line-height: 1.5; }
    .msg { margin-top: 0.65rem; padding: 0.55rem 0.75rem; border-radius: 10px; font-size: 0.83rem; display: none; }
    .ok { display: block; background: #d1fae5; color: #065f46; }
    .err { display: block; background: #ffe4e6; color: #9f1239; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card header">
      <div style="display:flex; align-items:center; gap:0.75rem; flex-wrap:wrap;">
        <button type="button" class="btn-back" onclick="goBackToPrev()" title="Return to previous page">
          ← Back
        </button>
        <div>
          <h1>AquaSense AI – Animated DWLR Well &amp; Sensor Simulator</h1>
          <div class="sub">Adjust depth to watch the well water level &amp; DWLR sensor respond in real time (<strong>SIMULATED</strong>)</div>
        </div>
      </div>
      <div id="streamPill" class="pill">⚪ AUTO-STREAM PAUSED</div>
    </div>
    <script>
      function goBackToPrev() {
        if (window.history.length > 1 && document.referrer) {
          window.history.back();
          return;
        }
        if (window.opener && !window.opener.closed) {
          window.opener.focus();
          window.close();
          return;
        }
        window.location.href = window.location.protocol + '//' + window.location.hostname + ':5173/';
      }
    </script>

    <div class="main-grid">
      <!-- Animated Well & DWLR Sensor -->
      <div class="card well-panel">
        <div style="width:100%;text-align:center;">
          <div id="wellStationTitle" style="font-weight:700;font-size:0.95rem;color:#0369a1;">Select a Station</div>
          <div style="font-size:0.75rem;color:#64748b;">Lower m bgl = Water rises higher in well</div>
        </div>

        <div class="well-scene">
          <div class="logger-box">
            <div class="antenna"></div>
            <div id="txWave" class="tx-wave"></div>
            <div id="loggerLed" class="led"></div>
            DWLR NODE
          </div>
          <div class="ground-line"></div>
          <div class="depth-scale">
            <span>0 m</span>
            <span>15 m</span>
            <span>30 m</span>
            <span>45 m+</span>
          </div>
          <div class="borehole">
            <div class="cable"></div>
            <div id="waterCol" class="water-column" style="height: 60%;">
              <div class="wave"></div>
            </div>
            <div class="probe">
              <div class="probe-dot"></div>
            </div>
          </div>
        </div>

        <div class="well-readout">
          <div id="wellDepthVal" class="val">12.25 m bgl</div>
          <div id="wellTrendBadge" class="badge STABLE">STABLE</div>
          <div class="hint" style="margin-top:4px;">Submerged pressure transducer active</div>
        </div>
      </div>

      <!-- Controls -->
      <div class="stack">
        <div class="card">
          <h2 style="font-size:1rem;margin:0 0 0.25rem;">Manual Depth &amp; Well Control</h2>
          <label for="station">Monitoring Station</label>
          <select id="station"></select>

          <label for="depthSlider">Water Depth Slider (0 – 45 m bgl)</label>
          <input id="depthSlider" type="range" min="1" max="45" step="0.1" value="12.25" />

          <label for="depth">Exact Depth (m bgl)</label>
          <input id="depth" type="number" step="0.01" min="0" max="500" value="12.25" />

          <div class="btn-row">
            <button class="btn-success" type="button" onclick="nudge(-0.5, true)">💧 Water Rise (-0.5m)</button>
            <button class="btn-soft" type="button" onclick="nudge(0.5, true)">⬇ Drop (+0.5m)</button>
            <button class="btn-danger" type="button" onclick="nudge(2.0, true)">⚡ Spike (+2.0m)</button>
          </div>
          <div class="btn-row">
            <button id="sendBtn" class="btn-primary" type="button">Transmit Sensor Reading</button>
          </div>
          <div id="statusMsg" class="msg"></div>
        </div>

        <div class="card">
          <h2 style="font-size:1rem;margin:0 0 0.25rem;">Automatic Sensor Array</h2>
          <div class="sub">Continuously animates and transmits readings across stations</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
            <div>
              <label for="scenario">Scenario</label>
              <select id="scenario">
                <option value="normal">Dry Season Drawdown</option>
                <option value="monsoon">Monsoon Recharge (Rising)</option>
                <option value="mixed">Mixed Regional</option>
                <option value="spike">Stress Test (Spikes)</option>
              </select>
            </div>
            <div>
              <label for="intervalSec">Interval</label>
              <select id="intervalSec">
                <option value="2000">2 seconds</option>
                <option value="4000" selected>4 seconds</option>
                <option value="8000">8 seconds</option>
              </select>
            </div>
          </div>
          <div class="btn-row">
            <button id="toggleAutoBtn" class="btn-success" type="button">▶ Start Live Sensors</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 style="font-size:1rem;margin:0 0 0.75rem;">Virtual DWLR Sensor Nodes (Click any node to inspect in well)</h2>
      <div id="sensorsGrid" class="sensors-grid"></div>
    </div>

    <div class="card">
      <h2 style="font-size:1rem;margin:0 0 0.5rem;">Live Telemetry Log</h2>
      <div id="logBox" class="log">Ready. Move the slider, click Water Rise, or start live sensors...</div>
    </div>
  </div>

  <script>
    const stationSel = document.getElementById('station');
    const depthInput = document.getElementById('depth');
    const depthSlider = document.getElementById('depthSlider');
    const waterCol = document.getElementById('waterCol');
    const wellDepthVal = document.getElementById('wellDepthVal');
    const wellTrendBadge = document.getElementById('wellTrendBadge');
    const wellStationTitle = document.getElementById('wellStationTitle');
    const txWave = document.getElementById('txWave');
    const loggerLed = document.getElementById('loggerLed');
    const statusMsg = document.getElementById('statusMsg');
    const sensorsGrid = document.getElementById('sensorsGrid');
    const logBox = document.getElementById('logBox');
    const toggleAutoBtn = document.getElementById('toggleAutoBtn');
    const streamPill = document.getElementById('streamPill');

    let stations = [];
    let autoTimer = null;

    function updateWellVisual(depth, trend = 'STABLE', name = '') {
      const clamped = Math.max(0, Math.min(45, depth));
      // Lower m bgl -> higher water column in well (10% to 92%)
      const pct = Math.max(10, Math.min(92, 92 - (clamped / 45) * 82));
      waterCol.style.height = pct.toFixed(1) + '%';
      wellDepthVal.textContent = `${Number(depth).toFixed(2)} m bgl`;
      wellTrendBadge.textContent = trend;
      wellTrendBadge.className = `badge ${trend}`;
      if (name) wellStationTitle.textContent = name;
    }

    function flashTelemetry() {
      txWave.classList.remove('active');
      loggerLed.classList.add('tx');
      void txWave.offsetWidth;
      txWave.classList.add('active');
      setTimeout(() => loggerLed.classList.remove('tx'), 450);
    }

    function addLog(text) {
      const ts = new Date().toLocaleTimeString();
      logBox.innerHTML = `[${ts}] ${text}<br>` + logBox.innerHTML;
    }

    function renderStations(flashId = null) {
      sensorsGrid.innerHTML = '';
      stations.forEach(s => {
        const div = document.createElement('div');
        div.className = 'sensor-tile' + (s.station_id === flashId ? ' pulse' : '');
        div.innerHTML = `
          <div class="sensor-name">${s.station_name}</div>
          <div class="sensor-id">${s.station_id} · ${s.district}</div>
          <div class="sensor-depth">${s.latest_depth_m_bgl !== null ? Number(s.latest_depth_m_bgl).toFixed(2) : '—'} m bgl</div>
          <span class="badge ${s.trend}">${s.trend}</span>
        `;
        div.onclick = () => {
          stationSel.value = s.station_id;
          const d = Number(s.latest_depth_m_bgl || 12);
          depthInput.value = d.toFixed(2);
          depthSlider.value = Math.min(45, d);
          updateWellVisual(d, s.trend, s.station_name);
        };
        sensorsGrid.appendChild(div);
      });
    }

    async function loadStations() {
      const res = await fetch('/api/stations');
      stations = await res.json();
      stationSel.innerHTML = '';
      stations.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.station_id;
        opt.textContent = `${s.station_name} (${s.district}) — ${Number(s.latest_depth_m_bgl || 0).toFixed(2)} m`;
        stationSel.appendChild(opt);
      });
      if (stations.length) {
        const first = stations[0];
        const d = Number(first.latest_depth_m_bgl || 12.25);
        depthInput.value = d.toFixed(2);
        depthSlider.value = Math.min(45, d);
        updateWellVisual(d, first.trend, first.station_name);
      }
      renderStations();
    }

    stationSel.addEventListener('change', () => {
      const st = stations.find(s => s.station_id === stationSel.value);
      if (st) {
        const d = Number(st.latest_depth_m_bgl || 12);
        depthInput.value = d.toFixed(2);
        depthSlider.value = Math.min(45, d);
        updateWellVisual(d, st.trend, st.station_name);
      }
    });

    let sliderSendTimer = null;
    let inputSendTimer = null;

    async function sendCurrentDepth(d) {
      if (Number.isNaN(d) || d < 0 || d > 500) return;
      try {
        const data = await transmitReading(stationSel.value, d);
        statusMsg.className = 'msg ok';
        statusMsg.textContent = `Live synced ${data.reading.depth_m_bgl} m bgl (${data.reading.trend}) to ${data.reading.station_name}`;
      } catch (e) {
        statusMsg.className = 'msg err';
        statusMsg.textContent = e.message;
      }
    }

    depthSlider.addEventListener('input', () => {
      const d = parseFloat(depthSlider.value);
      depthInput.value = d.toFixed(2);
      const st = stations.find(s => s.station_id === stationSel.value);
      updateWellVisual(d, st?.trend || 'STABLE', st?.station_name || '');
      clearTimeout(sliderSendTimer);
      sliderSendTimer = setTimeout(() => sendCurrentDepth(d), 350);
    });

    depthSlider.addEventListener('change', () => {
      clearTimeout(sliderSendTimer);
      const d = parseFloat(depthSlider.value);
      sendCurrentDepth(d);
    });

    depthInput.addEventListener('input', () => {
      const d = parseFloat(depthInput.value);
      if (!Number.isNaN(d)) {
        depthSlider.value = Math.max(1, Math.min(45, d));
        const st = stations.find(s => s.station_id === stationSel.value);
        updateWellVisual(d, st?.trend || 'STABLE', st?.station_name || '');
        clearTimeout(inputSendTimer);
        inputSendTimer = setTimeout(() => sendCurrentDepth(d), 500);
      }
    });

    depthInput.addEventListener('change', () => {
      clearTimeout(inputSendTimer);
      const d = parseFloat(depthInput.value);
      sendCurrentDepth(d);
    });

    const liveChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('aquasense_live') : null;

    async function transmitReading(stationId, depth) {
      flashTelemetry();
      const res = await fetch('/api/readings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          station_id: stationId,
          depth_m_bgl: Number(depth.toFixed(3)),
          data_source: 'SIMULATED'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to send');
      if (liveChannel) {
        liveChannel.postMessage({
          type: 'new_reading',
          reading: data.reading,
          station: data.station,
          status: data.status,
          sudden_decline: data.sudden_decline || null,
          threshold_breach: data.threshold_breach || null,
        });
      }
      const idx = stations.findIndex(s => s.station_id === stationId);
      if (idx >= 0 && data.station) stations[idx] = data.station;
      renderStations(stationId);
      if (stationSel.value === stationId) {
        updateWellVisual(data.reading.depth_m_bgl, data.reading.trend, data.reading.station_name);
      }
      addLog(`TX [SIMULATED] ${stationId} -> ${Number(data.reading.depth_m_bgl).toFixed(2)} m bgl (${data.reading.trend})`);
      return data;
    }

    window.nudge = async (delta, autoSend = false) => {
      const current = parseFloat(depthInput.value || '12');
      const next = Math.max(0.5, Math.min(500, current + delta));
      depthInput.value = next.toFixed(2);
      depthSlider.value = Math.max(1, Math.min(45, next));
      const st = stations.find(s => s.station_id === stationSel.value);
      updateWellVisual(next, st?.trend || 'STABLE', st?.station_name || '');
      if (autoSend) {
        try {
          const data = await transmitReading(stationSel.value, next);
          statusMsg.className = 'msg ok';
          statusMsg.textContent = `Sent ${data.reading.depth_m_bgl} m bgl (${data.reading.trend})`;
        } catch (e) {
          statusMsg.className = 'msg err';
          statusMsg.textContent = e.message;
        }
      }
    };

    document.getElementById('sendBtn').addEventListener('click', async () => {
      const depth = parseFloat(depthInput.value);
      if (Number.isNaN(depth) || depth < 0 || depth > 500) {
        statusMsg.className = 'msg err';
        statusMsg.textContent = 'Enter a valid depth between 0 and 500 m bgl.';
        return;
      }
      try {
        const data = await transmitReading(stationSel.value, depth);
        statusMsg.className = 'msg ok';
        statusMsg.textContent = `Sent ${data.reading.depth_m_bgl} m bgl (${data.reading.trend}) to ${data.reading.station_name}`;
      } catch (e) {
        statusMsg.className = 'msg err';
        statusMsg.textContent = e.message;
      }
    });

    function stepAutoSensor() {
      if (!stations.length) return;
      const st = stations[Math.floor(Math.random() * stations.length)];
      const scen = document.getElementById('scenario').value;
      let delta = (Math.random() - 0.5) * 0.08;
      if (scen === 'normal') delta += 0.08;
      else if (scen === 'monsoon') delta -= 0.12;
      else if (scen === 'spike' && Math.random() < 0.25) delta += 1.8;
      const base = Number(st.latest_depth_m_bgl || 12);
      const nextDepth = Math.max(1, Math.min(200, base + delta));
      transmitReading(st.station_id, nextDepth).catch(err => addLog(`ERR: ${err.message}`));
    }

    function stopAuto() {
      if (autoTimer) clearInterval(autoTimer);
      autoTimer = null;
      toggleAutoBtn.textContent = '▶ Start Live Sensors';
      toggleAutoBtn.className = 'btn-success';
      streamPill.textContent = '⚪ AUTO-STREAM PAUSED';
      streamPill.className = 'pill';
    }

    function startAuto() {
      const ms = parseInt(document.getElementById('intervalSec').value, 10);
      stepAutoSensor();
      autoTimer = setInterval(stepAutoSensor, ms);
      toggleAutoBtn.textContent = '⏸ Pause Live Sensors';
      toggleAutoBtn.className = 'btn-danger';
      streamPill.textContent = '🟢 LIVE SENSORS STREAMING';
      streamPill.className = 'pill live';
    }

    toggleAutoBtn.addEventListener('click', () => {
      if (autoTimer) stopAuto();
      else startAuto();
    });

    document.getElementById('intervalSec').addEventListener('change', () => {
      if (autoTimer) { stopAuto(); startAuto(); }
    });

    loadStations();
  </script>
</body>
</html>"""


@app.get("/api/stations")
def get_stations(
    district: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> List[Dict[str, Any]]:
    conn = get_connection()
    cur = conn.cursor()
    query = "SELECT * FROM stations WHERE 1=1"
    params: List[Any] = []

    if district and district != "ALL":
        query += " AND LOWER(district) = LOWER(?)"
        params.append(district)

    if search:
        query += " AND (LOWER(station_id) LIKE ? OR LOWER(station_name) LIKE ? OR LOWER(district) LIKE ?)"
        term = f"%{search.strip().lower()}%"
        params.extend([term, term, term])

    query += " ORDER BY station_id ASC"
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


class StationCreateIn(BaseModel):
    station_id: str = Field(..., min_length=2, max_length=64)
    station_name: str = Field(..., min_length=2, max_length=120)
    district: str = Field(..., min_length=2, max_length=64)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    initial_depth_m_bgl: Optional[float] = Field(default=None, ge=0.0, le=500.0)
    data_source: Literal["REAL", "SIMULATED"] = "SIMULATED"
    critical_depth_m_bgl: float = Field(default=18.0, ge=1.0, le=500.0)


@app.post("/api/stations", status_code=201)
async def create_station(
    payload: StationCreateIn,
    _: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    sid = payload.station_id.strip().upper()
    sname = payload.station_name.strip()
    district = payload.district.strip()
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT station_id FROM stations WHERE station_id = ?", (sid,))
    if cur.fetchone():
        conn.close()
        raise HTTPException(status_code=409, detail=f"Station '{sid}' already exists.")

    init_depth = round(payload.initial_depth_m_bgl, 3) if payload.initial_depth_m_bgl is not None else None
    cur.execute(
        """
        INSERT INTO stations (
            station_id, station_name, district, latitude, longitude,
            latest_depth_m_bgl, last_updated, trend, data_source, is_active, critical_depth_m_bgl
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'STABLE', ?, 1, ?)
        """,
        (
            sid,
            sname,
            district,
            round(payload.latitude, 6),
            round(payload.longitude, 6),
            init_depth,
            now_iso if init_depth is not None else None,
            payload.data_source,
            round(payload.critical_depth_m_bgl, 2),
        ),
    )

    if init_depth is not None:
        cur.execute(
            """
            INSERT INTO readings (
                station_id, station_name, district, depth_m_bgl, observed_at, trend, data_source, created_at
            ) VALUES (?, ?, ?, ?, ?, 'STABLE', ?, ?)
            """,
            (sid, sname, district, init_depth, now_iso, payload.data_source, now_iso),
        )

    conn.commit()
    cur.execute("SELECT * FROM stations WHERE station_id = ?", (sid,))
    station = dict(cur.fetchone())
    conn.close()

    status_payload = build_status_payload()
    await manager.broadcast({"type": "station_updated", "station": station, "status": status_payload})
    return {"station": station, "status": status_payload}


@app.delete("/api/stations/{station_id}")
async def delete_station(
    station_id: str,
    _: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT station_id FROM stations WHERE station_id = ?", (station_id,))
    if not cur.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail=f"Station '{station_id}' not found.")

    cur.execute("DELETE FROM readings WHERE station_id = ?", (station_id,))
    cur.execute("DELETE FROM stations WHERE station_id = ?", (station_id,))
    conn.commit()
    conn.close()

    status_payload = build_status_payload()
    await manager.broadcast({"type": "station_deleted", "station_id": station_id, "status": status_payload})
    return {"deleted_station_id": station_id, "status": status_payload}


@app.get("/api/readings")
def get_readings(
    limit: int = Query(default=100, ge=1, le=500),
    station_id: Optional[str] = Query(default=None),
    data_source: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
) -> List[Dict[str, Any]]:
    conn = get_connection()
    cur = conn.cursor()
    query = "SELECT * FROM readings WHERE 1=1"
    params: List[Any] = []

    if station_id:
        query += " AND station_id = ?"
        params.append(station_id)
    if data_source and data_source in ("REAL", "SIMULATED"):
        query += " AND data_source = ?"
        params.append(data_source)
    if start_date:
        query += " AND observed_at >= ?"
        params.append(start_date)
    if end_date:
        query += " AND observed_at <= ?"
        params.append(f"{end_date}T23:59:59+00:00" if len(end_date) == 10 else end_date)

    query += " ORDER BY observed_at DESC, id DESC LIMIT ?"
    params.append(limit)
    cur.execute(query, params)
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


@app.get("/api/stations/{station_id}/readings")
def get_station_readings(
    station_id: str,
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT * FROM stations WHERE station_id = ?", (station_id,))
    station = cur.fetchone()
    if not station:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Station '{station_id}' not found")

    query = "SELECT * FROM readings WHERE station_id = ?"
    params: List[Any] = [station_id]

    if start_date:
        query += " AND observed_at >= ?"
        params.append(start_date)
    if end_date:
        query += " AND observed_at <= ?"
        params.append(f"{end_date}T23:59:59+00:00" if len(end_date) == 10 else end_date)

    query += " ORDER BY observed_at ASC, id ASC LIMIT ?"
    params.append(limit)
    cur.execute(query, params)
    readings = [dict(r) for r in cur.fetchall()]
    conn.close()
    return {"station": dict(station), "readings": readings}


@app.put("/api/stations/{station_id}/threshold")
async def update_station_threshold(
    station_id: str,
    payload: ThresholdIn,
    _: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "UPDATE stations SET critical_depth_m_bgl = ? WHERE station_id = ?",
        (round(payload.critical_depth_m_bgl, 2), station_id),
    )
    if cur.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Station '{station_id}' not found")
    conn.commit()
    cur.execute("SELECT * FROM stations WHERE station_id = ?", (station_id,))
    updated_station = dict(cur.fetchone())
    conn.close()

    await manager.broadcast({"type": "station_updated", "station": updated_station})
    return {"station": updated_station}


@app.post("/api/readings", status_code=201)
async def create_reading(reading: ReadingIn) -> Dict[str, Any]:
    observed_at = parse_iso_timestamp(reading.observed_at)
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("SELECT * FROM stations WHERE station_id = ?", (reading.station_id,))
    existing_station = cur.fetchone()

    if existing_station:
        station_name = reading.station_name or existing_station["station_name"]
        district = reading.district or existing_station["district"]
        prev_depth = existing_station["latest_depth_m_bgl"]
    else:
        station_name = reading.station_name or f"DWLR Station {reading.station_id}"
        district = reading.district or "Bhopal"
        lat, lon = MP_DISTRICT_COORDS.get(district, (23.2599, 77.4126))
        lat = reading.latitude if reading.latitude is not None else lat
        lon = reading.longitude if reading.longitude is not None else lon
        cur.execute(
            """
            INSERT INTO stations
            (station_id, station_name, district, latitude, longitude, latest_depth_m_bgl, last_updated, trend, data_source, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'STABLE', ?, 1)
            """,
            (reading.station_id, station_name, district, lat, lon, reading.depth_m_bgl, observed_at, reading.data_source),
        )
        prev_depth = None

    trend = compute_trend(prev_depth, round(reading.depth_m_bgl, 3))

    try:
        cur.execute(
            """
            INSERT INTO readings
            (station_id, station_name, district, depth_m_bgl, observed_at, trend, data_source, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                reading.station_id,
                station_name,
                district,
                round(reading.depth_m_bgl, 3),
                observed_at,
                trend,
                reading.data_source,
                now_iso,
            ),
        )
    except Exception as exc:
        conn.close()
        if "UNIQUE constraint failed" in str(exc):
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate observation for {reading.station_id} at {observed_at}",
            ) from exc
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    reading_id = cur.lastrowid
    conn.commit()

    updated_station = recalculate_station_state(conn, reading.station_id)
    cur.execute("SELECT * FROM readings WHERE id = ?", (reading_id,))
    saved_reading = dict(cur.fetchone())
    conn.close()

    if reading.data_source == "SIMULATED":
        manager.mark_simulator_activity()

    status_payload = build_status_payload()
    manager.last_broadcast_sim_state = status_payload["simulator_connected"]

    sudden_decline = None
    if prev_depth is not None and (round(reading.depth_m_bgl, 3) - prev_depth) >= 1.0:
        sudden_decline = {
            "station_id": reading.station_id,
            "station_name": station_name,
            "district": district,
            "previous_depth": round(prev_depth, 2),
            "new_depth": round(reading.depth_m_bgl, 3),
            "drop_m": round(round(reading.depth_m_bgl, 3) - prev_depth, 2),
            "data_source": reading.data_source,
            "observed_at": observed_at,
        }

    threshold_breach = None
    crit = updated_station.get("critical_depth_m_bgl") if updated_station else None
    if crit is not None and round(reading.depth_m_bgl, 3) >= float(crit):
        threshold_breach = {
            "station_id": reading.station_id,
            "station_name": station_name,
            "district": district,
            "new_depth": round(reading.depth_m_bgl, 3),
            "critical_depth": float(crit),
            "data_source": reading.data_source,
            "observed_at": observed_at,
        }

    await manager.broadcast(
        {
            "type": "new_reading",
            "reading": saved_reading,
            "station": updated_station,
            "status": status_payload,
            "sudden_decline": sudden_decline,
            "threshold_breach": threshold_breach,
        }
    )

    return {"reading": saved_reading, "station": updated_station}


@app.post("/api/simulator/heartbeat")
async def simulator_heartbeat() -> Dict[str, Any]:
    manager.mark_simulator_activity()
    await manager.broadcast_status()
    return {"simulator_connected": True, "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/api/upload")
async def upload_csv(
    file: UploadFile = File(...),
    _: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc

    required_cols = {"station_id", "station_name", "district", "depth_m_bgl", "observed_at", "data_source"}
    df.columns = [str(c).strip().lower() for c in df.columns]
    missing_cols = sorted(required_cols - set(df.columns))
    if missing_cols:
        raise HTTPException(
            status_code=422,
            detail=f"Missing required CSV columns: {', '.join(missing_cols)}",
        )

    total_rows = len(df)
    missing_value_rows = 0
    invalid_reading_rows = 0
    duplicate_rows = 0
    inserted_rows = 0
    errors: List[str] = []
    affected_stations: Set[str] = set()

    conn = get_connection()
    cur = conn.cursor()
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    seen_in_file: Set[tuple[str, str]] = set()

    for idx, row in df.iterrows():
        row_num = int(idx) + 2  # header is line 1
        if any(pd.isna(row[col]) or str(row[col]).strip() == "" for col in required_cols):
            missing_value_rows += 1
            if len(errors) < 15:
                errors.append(f"Row {row_num}: Missing required value.")
            continue

        station_id = str(row["station_id"]).strip()
        station_name = str(row["station_name"]).strip()
        district = str(row["district"]).strip()
        source = str(row["data_source"]).strip().upper()

        if source not in ("REAL", "SIMULATED"):
            invalid_reading_rows += 1
            if len(errors) < 15:
                errors.append(f"Row {row_num}: data_source must be REAL or SIMULATED (got '{source}').")
            continue

        try:
            depth = float(row["depth_m_bgl"])
            if pd.isna(depth) or depth < 0 or depth > 500:
                raise ValueError("out of range")
        except Exception:
            invalid_reading_rows += 1
            if len(errors) < 15:
                errors.append(f"Row {row_num}: Invalid depth_m_bgl '{row['depth_m_bgl']}'.")
            continue

        try:
            obs_ts = parse_iso_timestamp(str(row["observed_at"]).strip())
        except HTTPException:
            invalid_reading_rows += 1
            if len(errors) < 15:
                errors.append(f"Row {row_num}: Invalid observed_at '{row['observed_at']}'.")
            continue

        key = (station_id, obs_ts)
        if key in seen_in_file:
            duplicate_rows += 1
            continue
        seen_in_file.add(key)

        cur.execute("SELECT 1 FROM readings WHERE station_id = ? AND observed_at = ?", (station_id, obs_ts))
        if cur.fetchone():
            duplicate_rows += 1
            continue

        # Ensure station exists
        cur.execute("SELECT latest_depth_m_bgl FROM stations WHERE station_id = ?", (station_id,))
        st_row = cur.fetchone()
        if not st_row:
            lat, lon = MP_DISTRICT_COORDS.get(district, (23.2599, 77.4126))
            if "latitude" in df.columns and not pd.isna(row.get("latitude")):
                try:
                    lat = float(row["latitude"])
                except Exception:
                    pass
            if "longitude" in df.columns and not pd.isna(row.get("longitude")):
                try:
                    lon = float(row["longitude"])
                except Exception:
                    pass
            cur.execute(
                """
                INSERT INTO stations
                (station_id, station_name, district, latitude, longitude, latest_depth_m_bgl, last_updated, trend, data_source, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'STABLE', ?, 1)
                """,
                (station_id, station_name, district, lat, lon, round(depth, 3), obs_ts, source),
            )
            prev_depth = None
        else:
            prev_depth = st_row["latest_depth_m_bgl"]

        trend = compute_trend(prev_depth, round(depth, 3))
        cur.execute(
            """
            INSERT INTO readings
            (station_id, station_name, district, depth_m_bgl, observed_at, trend, data_source, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (station_id, station_name, district, round(depth, 3), obs_ts, trend, source, now_iso),
        )
        inserted_rows += 1
        affected_stations.add(station_id)

    conn.commit()
    for sid in affected_stations:
        recalculate_station_state(conn, sid)
    conn.close()

    status_payload = build_status_payload()
    await manager.broadcast({"type": "bulk_upload", "inserted_rows": inserted_rows, "status": status_payload})

    return {
        "filename": file.filename,
        "total_rows": total_rows,
        "inserted_rows": inserted_rows,
        "missing_value_rows": missing_value_rows,
        "invalid_reading_rows": invalid_reading_rows,
        "duplicate_rows": duplicate_rows,
        "errors": errors,
    }


DB_TABLE_COLUMNS: Dict[str, tuple[str, str]] = {
    "stations": (
        "station_id, station_name, district, latitude, longitude, latest_depth_m_bgl, "
        "trend, data_source, is_active, critical_depth_m_bgl, last_updated",
        "station_id ASC",
    ),
    "readings": (
        "id, station_id, station_name, district, depth_m_bgl, observed_at, trend, data_source, created_at",
        "observed_at DESC, id DESC",
    ),
    "users": (
        "id, username, role, full_name, created_at",
        "id ASC",
    ),
}


@app.get("/api/admin/database/overview")
def admin_database_overview(_: Dict[str, Any] = Depends(require_admin)) -> Dict[str, Any]:
    """Return SQLite file metadata and row counts for Admin Database Explorer."""
    conn = get_connection()
    cur = conn.cursor()
    counts: Dict[str, int] = {}
    for tbl in ("stations", "readings", "users", "sessions"):
        cur.execute(f"SELECT COUNT(*) AS cnt FROM {tbl}")
        counts[tbl] = cur.fetchone()["cnt"]
    conn.close()

    size_bytes = DB_PATH.stat().st_size if DB_PATH.exists() else 0
    return {
        "engine": "SQLite",
        "sqlite_version": sqlite3.sqlite_version,
        "db_file": DB_PATH.name,
        "size_bytes": size_bytes,
        "tables": counts,
    }


@app.get("/api/admin/database/table/{table_name}")
def admin_database_table(
    table_name: str,
    limit: int = Query(default=100, ge=1, le=500),
    search: Optional[str] = Query(default=None),
    _: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    """Browse safe columns of whitelisted SQLite tables for Admin inspection."""
    if table_name not in DB_TABLE_COLUMNS:
        raise HTTPException(status_code=404, detail=f"Unknown or restricted table: {table_name}")

    cols, order_by = DB_TABLE_COLUMNS[table_name]
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(f"SELECT {cols} FROM {table_name} ORDER BY {order_by} LIMIT ?", (limit,))
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()

    if search and search.strip():
        q = search.strip().lower()
        rows = [r for r in rows if any(q in str(v).lower() for v in r.values() if v is not None)]

    return {
        "table": table_name,
        "columns": [c.strip() for c in cols.split(",")],
        "rows": rows,
        "count": len(rows),
    }


@app.get("/api/admin/database/export/{table_name}")
def admin_database_export(
    table_name: str,
    _: Dict[str, Any] = Depends(require_admin),
) -> Response:
    """Export stations or readings table as a downloadable CSV file."""
    if table_name not in ("stations", "readings"):
        raise HTTPException(status_code=400, detail="Export is supported for 'stations' and 'readings' only.")

    cols, order_by = DB_TABLE_COLUMNS[table_name]
    conn = get_connection()
    df = pd.read_sql_query(f"SELECT {cols} FROM {table_name} ORDER BY {order_by}", conn)
    conn.close()

    csv_data = df.to_csv(index=False)
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="aquasense_{table_name}.csv"'},
    )


@app.websocket("/ws/readings")
async def websocket_readings(websocket: WebSocket, role: str = Query(default="dashboard")) -> None:
    await manager.connect(websocket, role=role)
    try:
        await websocket.send_text(json.dumps({"type": "status_update", "status": build_status_payload()}))
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
                if isinstance(msg, dict) and msg.get("type") == "simulator_heartbeat":
                    manager.mark_simulator_activity()
                    await manager.broadcast_status()
            except Exception:
                pass
    except WebSocketDisconnect:
        was_sim = manager.disconnect(websocket)
        if was_sim:
            await manager.broadcast_status()


FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
