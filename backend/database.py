import hashlib
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).parent / "aquasense.db"

MP_DISTRICT_COORDS: Dict[str, tuple[float, float]] = {
    "Bhopal": (23.2599, 77.4126),
    "Indore": (22.7196, 75.8577),
    "Jabalpur": (23.1815, 79.9864),
    "Gwalior": (26.2183, 78.1828),
    "Ujjain": (23.1765, 75.7885),
    "Sagar": (23.8388, 78.7378),
    "Rewa": (24.5362, 81.3037),
    "Satna": (24.6005, 80.8322),
    "Hoshangabad": (22.7470, 77.7270),
    "Narmadapuram": (22.7470, 77.7270),
    "Dewas": (22.9676, 76.0534),
    "Vidisha": (23.5251, 77.8081),
    "Sehore": (23.2032, 77.0844),
    "Ratlam": (23.3315, 75.0367),
    "Chhindwara": (22.0574, 78.9382),
    "Khandwa": (21.8257, 76.3526),
    "Shivpuri": (25.4234, 77.6609),
}


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def compute_trend(previous_depth: Optional[float], current_depth: float) -> str:
    """
    Higher m bgl means the water table is deeper (DECLINING).
    Lower m bgl means the water table is shallower (IMPROVING).
    """
    if previous_depth is None:
        return "STABLE"
    diff = current_depth - previous_depth
    if diff >= 0.05:
        return "DECLINING"
    if diff <= -0.05:
        return "IMPROVING"
    return "STABLE"


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS stations (
            station_id TEXT PRIMARY KEY,
            station_name TEXT NOT NULL,
            district TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            latest_depth_m_bgl REAL,
            last_updated TEXT,
            trend TEXT NOT NULL DEFAULT 'STABLE',
            data_source TEXT NOT NULL DEFAULT 'SIMULATED',
            is_active INTEGER NOT NULL DEFAULT 1,
            critical_depth_m_bgl REAL NOT NULL DEFAULT 18.0
        )
        """
    )
    try:
        cur.execute("ALTER TABLE stations ADD COLUMN critical_depth_m_bgl REAL NOT NULL DEFAULT 18.0")
    except sqlite3.OperationalError:
        pass

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            station_id TEXT NOT NULL,
            station_name TEXT NOT NULL,
            district TEXT NOT NULL,
            depth_m_bgl REAL NOT NULL,
            observed_at TEXT NOT NULL,
            trend TEXT NOT NULL,
            data_source TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(station_id, observed_at)
        )
        """
    )

    cur.execute("CREATE INDEX IF NOT EXISTS idx_readings_station_time ON readings(station_id, observed_at DESC)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_readings_observed_at ON readings(observed_at DESC)")

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user',
            full_name TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            role TEXT NOT NULL,
            full_name TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()

    seed_demo_data(conn)

    cur.execute("SELECT COUNT(*) AS cnt FROM users")
    if cur.fetchone()["cnt"] == 0:
        seed_demo_users(conn)

    conn.close()


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, _ = stored_hash.split("$", 1)
        return secrets.compare_digest(hash_password(password, salt), stored_hash)
    except Exception:
        return False


def seed_demo_users(conn: sqlite3.Connection) -> None:
    now_iso = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT OR IGNORE INTO users (username, password_hash, role, full_name, created_at)
        VALUES (?, ?, 'admin', 'AquaSense Administrator', ?)
        """,
        ("admin", hash_password("admin123"), now_iso),
    )
    cur.execute(
        """
        INSERT OR IGNORE INTO users (username, password_hash, role, full_name, created_at)
        VALUES (?, ?, 'user', 'Groundwater Analyst', ?)
        """,
        ("user", hash_password("user123"), now_iso),
    )
    conn.commit()


def seed_demo_data(conn: sqlite3.Connection) -> None:
    now = datetime.now(timezone.utc).replace(microsecond=0)

    demo_stations = [
        ("DWLR-MP-BPL-01", "Bhopal Central DWLR", "Bhopal", 23.2599, 77.4126, [11.2, 11.35, 11.48, 11.62, 11.80, 11.95, 12.10, 12.25]),
        ("DWLR-MP-IDR-02", "Indore Vijay Nagar DWLR", "Indore", 22.7196, 75.8577, [14.8, 14.9, 15.05, 15.20, 15.38, 15.55, 15.72, 15.90]),
        ("DWLR-MP-JBP-03", "Jabalpur Narmada Basin DWLR", "Jabalpur", 23.1815, 79.9864, [8.9, 8.75, 8.60, 8.48, 8.32, 8.15, 8.02, 7.90]),
        ("DWLR-MP-GWL-04", "Gwalior Fort Aquifer DWLR", "Gwalior", 26.2183, 78.1828, [17.4, 17.42, 17.39, 17.41, 17.43, 17.40, 17.42, 17.41]),
        ("DWLR-MP-UJN-05", "Ujjain Kshipra Basin DWLR", "Ujjain", 23.1765, 75.7885, [13.1, 13.25, 13.40, 13.52, 13.70, 13.85, 14.01, 14.18]),
        ("DWLR-MP-SGR-06", "Sagar Bundelkhand DWLR", "Sagar", 23.8388, 78.7378, [16.2, 16.05, 15.90, 15.78, 15.62, 15.48, 15.35, 15.20]),
        ("DWLR-MP-REW-07", "Rewa Vindhya DWLR", "Rewa", 24.5362, 81.3037, [10.4, 10.42, 10.41, 10.44, 10.43, 10.42, 10.45, 10.43]),
        ("DWLR-MP-STN-08", "Satna Limestone Aquifer DWLR", "Satna", 24.6005, 80.8322, [12.6, 12.75, 12.88, 13.02, 13.18, 13.34, 13.50, 13.68]),
        ("DWLR-MP-NMD-09", "Narmadapuram Narmada Bank DWLR", "Narmadapuram", 22.7470, 77.7270, [7.8, 7.65, 7.52, 7.40, 7.28, 7.15, 7.05, 6.95]),
        ("DWLR-MP-DWS-10", "Dewas Malwa Plateau DWLR", "Dewas", 22.9676, 76.0534, [15.1, 15.25, 15.42, 15.60, 15.78, 15.95, 16.12, 16.30]),
        ("DWLR-MP-RTM-11", "Ratlam Chambal Basin DWLR", "Ratlam", 23.3315, 75.0367, [13.9, 14.05, 14.22, 14.38, 14.55, 14.70, 14.88, 15.05]),
        ("DWLR-MP-CWA-12", "Chhindwara Satpura DWLR", "Chhindwara", 22.0574, 78.9382, [11.5, 11.38, 11.25, 11.12, 11.00, 10.88, 10.75, 10.62]),
        ("DWLR-MP-KND-13", "Khandwa Nimar Aquifer DWLR", "Khandwa", 21.8257, 76.3526, [9.8, 9.82, 9.79, 9.81, 9.83, 9.80, 9.82, 9.81]),
        ("DWLR-MP-SHP-14", "Shivpuri Madhav Basin DWLR", "Shivpuri", 25.4234, 77.6609, [16.5, 16.65, 16.82, 16.98, 17.15, 17.32, 17.48, 17.65]),
    ]

    cur = conn.cursor()
    for station_id, name, district, lat, lon, depths in demo_stations:
        cur.execute("SELECT 1 FROM stations WHERE station_id = ?", (station_id,))
        if cur.fetchone():
            continue
        prev_depth: Optional[float] = None
        last_trend = "STABLE"
        last_ts = ""
        for idx, depth in enumerate(depths):
            # Spread over last 7 days
            ts = (now - timedelta(days=7 - idx)).isoformat()
            trend = compute_trend(prev_depth, depth)
            cur.execute(
                """
                INSERT OR IGNORE INTO readings
                (station_id, station_name, district, depth_m_bgl, observed_at, trend, data_source, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'SIMULATED', ?)
                """,
                (station_id, name, district, depth, ts, trend, ts),
            )
            prev_depth = depth
            last_trend = trend
            last_ts = ts

        cur.execute(
            """
            INSERT OR REPLACE INTO stations
            (station_id, station_name, district, latitude, longitude, latest_depth_m_bgl, last_updated, trend, data_source, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED', 1)
            """,
            (station_id, name, district, lat, lon, depths[-1], last_ts, last_trend),
        )

    conn.commit()


def recalculate_station_state(conn: sqlite3.Connection, station_id: str) -> Optional[Dict[str, Any]]:
    cur = conn.cursor()
    cur.execute(
        """
        SELECT * FROM readings
        WHERE station_id = ?
        ORDER BY observed_at DESC, id DESC
        LIMIT 2
        """,
        (station_id,),
    )
    rows = cur.fetchall()
    if not rows:
        return None

    latest = rows[0]
    previous_depth = rows[1]["depth_m_bgl"] if len(rows) > 1 else None
    trend = compute_trend(previous_depth, latest["depth_m_bgl"])

    cur.execute(
        """
        UPDATE stations
        SET latest_depth_m_bgl = ?,
            last_updated = ?,
            trend = ?,
            data_source = ?,
            is_active = 1
        WHERE station_id = ?
        """,
        (latest["depth_m_bgl"], latest["observed_at"], trend, latest["data_source"], station_id),
    )
    conn.commit()

    cur.execute("SELECT * FROM stations WHERE station_id = ?", (station_id,))
    station = cur.fetchone()
    return dict(station) if station else None


def generate_alerts(conn: sqlite3.Connection) -> List[Dict[str, Any]]:
    """
    Generate alerts only when sufficient valid observations (>= 3) are available:
    - Groundwater showing a declining trend
    - Monitoring station not reporting (> 48 hours since last observation)
    - Unusual groundwater observation (sudden jump >= 1.5 m bgl between consecutive readings)
    - Improving groundwater trend
    """
    cur = conn.cursor()
    cur.execute("SELECT * FROM stations ORDER BY station_id")
    stations = [dict(r) for r in cur.fetchall()]
    alerts: List[Dict[str, Any]] = []
    now = datetime.now(timezone.utc)

    for st in stations:
        cur.execute(
            """
            SELECT depth_m_bgl, observed_at, trend, data_source
            FROM readings
            WHERE station_id = ?
            ORDER BY observed_at DESC, id DESC
            LIMIT 5
            """,
            (st["station_id"],),
        )
        recent = [dict(r) for r in cur.fetchall()]
        if len(recent) < 3:
            continue

        latest = recent[0]
        prev = recent[1]
        oldest = recent[-1]
        source = latest["data_source"]

        # Unusual observation check
        jump = abs(latest["depth_m_bgl"] - prev["depth_m_bgl"])
        if jump >= 1.5:
            alerts.append(
                {
                    "id": f"unusual-{st['station_id']}",
                    "type": "UNUSUAL",
                    "severity": "warning",
                    "station_id": st["station_id"],
                    "station_name": st["station_name"],
                    "district": st["district"],
                    "data_source": source,
                    "message": f"Unusual groundwater shift of {jump:.2f} m bgl detected (now {latest['depth_m_bgl']:.2f} m bgl).",
                    "timestamp": latest["observed_at"],
                }
            )

        # Declining vs Improving trend across recent window
        net_change = latest["depth_m_bgl"] - oldest["depth_m_bgl"]
        if st["trend"] == "DECLINING" and net_change >= 0.15:
            alerts.append(
                {
                    "id": f"declining-{st['station_id']}",
                    "type": "DECLINING",
                    "severity": "danger",
                    "station_id": st["station_id"],
                    "station_name": st["station_name"],
                    "district": st["district"],
                    "data_source": source,
                    "message": f"Groundwater showing a declining trend (+{net_change:.2f} m bgl deeper over recent observations).",
                    "timestamp": latest["observed_at"],
                }
            )
        elif st["trend"] == "IMPROVING" and net_change <= -0.15:
            alerts.append(
                {
                    "id": f"improving-{st['station_id']}",
                    "type": "IMPROVING",
                    "severity": "success",
                    "station_id": st["station_id"],
                    "station_name": st["station_name"],
                    "district": st["district"],
                    "data_source": source,
                    "message": f"Improving groundwater trend ({abs(net_change):.2f} m bgl shallower water table).",
                    "timestamp": latest["observed_at"],
                }
            )

        # Not reporting check (> 48 hours stale)
        try:
            obs_dt = datetime.fromisoformat(latest["observed_at"].replace("Z", "+00:00"))
            if obs_dt.tzinfo is None:
                obs_dt = obs_dt.replace(tzinfo=timezone.utc)
            hours_old = (now - obs_dt).total_seconds() / 3600.0
            if hours_old > 48:
                alerts.append(
                    {
                        "id": f"stale-{st['station_id']}",
                        "type": "NOT_REPORTING",
                        "severity": "warning",
                        "station_id": st["station_id"],
                        "station_name": st["station_name"],
                        "district": st["district"],
                        "data_source": source,
                        "message": f"Monitoring station not reporting for {int(hours_old)} hours.",
                        "timestamp": latest["observed_at"],
                    }
                )
        except ValueError:
            pass

    return alerts
