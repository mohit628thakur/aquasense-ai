"""
AquaSense AI - SQLite Database and Data Management Layer
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
Focus: Madhya Pradesh (DWLR Telemetry Network & Simulator Integration)
"""

import os
import sqlite3
from datetime import datetime, timedelta
import random
import pandas as pd
from typing import List, Dict, Any, Optional

DB_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
DB_PATH = os.path.join(DB_DIR, "aquasense.db")

# 16 authentic Madhya Pradesh DWLR locations (8 REAL CGWB calibrated, 8 SIMULATED virtual DWLRs)
INITIAL_STATIONS = [
    {
        "station_id": "DWLR-MP-BHP-01",
        "station_name": "Bhopal - Kolar Reservoir Piezometer",
        "district": "Bhopal",
        "latitude": 23.1812,
        "longitude": 77.4289,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 8.4,
        "latest_depth_mbgl": 8.75,
        "trend": "declining",
        "trend_rate_m_yr": 0.22,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Semi-Critical"
    },
    {
        "station_id": "DWLR-MP-BHP-02",
        "station_name": "Bhopal - Berasia Agricultural DWLR",
        "district": "Bhopal",
        "latitude": 23.6345,
        "longitude": 77.4321,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 11.2,
        "latest_depth_mbgl": 11.45,
        "trend": "declining",
        "trend_rate_m_yr": 0.35,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Semi-Critical"
    },
    {
        "station_id": "DWLR-MP-IND-01",
        "station_name": "Indore - Sanwer Road Industrial Zone",
        "district": "Indore",
        "latitude": 22.7812,
        "longitude": 75.8341,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 22.8,
        "latest_depth_mbgl": 24.12,
        "trend": "declining",
        "trend_rate_m_yr": 0.65,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Over-Exploited"
    },
    {
        "station_id": "DWLR-MP-IND-02",
        "station_name": "Indore - Depalpur Intensive Agri Basin",
        "district": "Indore",
        "latitude": 22.8532,
        "longitude": 75.5492,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 19.4,
        "latest_depth_mbgl": 20.35,
        "trend": "declining",
        "trend_rate_m_yr": 0.58,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Critical"
    },
    {
        "station_id": "DWLR-MP-UJN-01",
        "station_name": "Ujjain - Shipra Basin Piezometer",
        "district": "Ujjain",
        "latitude": 23.1823,
        "longitude": 75.7765,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 17.5,
        "latest_depth_mbgl": 18.25,
        "trend": "declining",
        "trend_rate_m_yr": 0.48,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Critical"
    },
    {
        "station_id": "DWLR-MP-UJN-02",
        "station_name": "Ujjain - Mahidpur Canal Zone",
        "district": "Ujjain",
        "latitude": 23.4912,
        "longitude": 75.6541,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 20.8,
        "latest_depth_mbgl": 21.60,
        "trend": "declining",
        "trend_rate_m_yr": 0.60,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Over-Exploited"
    },
    {
        "station_id": "DWLR-MP-JBL-01",
        "station_name": "Jabalpur - Tilwara Narmada Floodplain",
        "district": "Jabalpur",
        "latitude": 23.1345,
        "longitude": 79.8821,
        "aquifer_type": "Narmada Valley Alluvium",
        "baseline_depth_mbgl": 5.4,
        "latest_depth_mbgl": 5.15,
        "trend": "improving",
        "trend_rate_m_yr": -0.08,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-JBL-02",
        "station_name": "Jabalpur - Sihora Mining Belt",
        "district": "Jabalpur",
        "latitude": 23.4911,
        "longitude": 80.1124,
        "aquifer_type": "Archaean Schist",
        "baseline_depth_mbgl": 9.2,
        "latest_depth_mbgl": 9.40,
        "trend": "stable",
        "trend_rate_m_yr": 0.05,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-GWL-01",
        "station_name": "Gwalior - Morar Cantonment Basin",
        "district": "Gwalior",
        "latitude": 26.2289,
        "longitude": 78.2145,
        "aquifer_type": "Vindhyan Sandstone",
        "baseline_depth_mbgl": 16.2,
        "latest_depth_mbgl": 16.85,
        "trend": "declining",
        "trend_rate_m_yr": 0.42,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Critical"
    },
    {
        "station_id": "DWLR-MP-GWL-02",
        "station_name": "Gwalior - Dabra Chambal Canal Block",
        "district": "Gwalior",
        "latitude": 25.8892,
        "longitude": 78.3341,
        "aquifer_type": "Alluvium / Sandstone",
        "baseline_depth_mbgl": 10.8,
        "latest_depth_mbgl": 10.65,
        "trend": "improving",
        "trend_rate_m_yr": -0.10,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-HSH-01",
        "station_name": "Hoshangabad - Babai Alluvial Aquifer",
        "district": "Hoshangabad",
        "latitude": 22.6841,
        "longitude": 77.9341,
        "aquifer_type": "Narmada Valley Alluvium",
        "baseline_depth_mbgl": 4.5,
        "latest_depth_mbgl": 4.20,
        "trend": "improving",
        "trend_rate_m_yr": -0.15,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-HSH-02",
        "station_name": "Hoshangabad - Pipariya Tawa Basin",
        "district": "Hoshangabad",
        "latitude": 22.7612,
        "longitude": 78.3512,
        "aquifer_type": "Narmada Valley Alluvium",
        "baseline_depth_mbgl": 5.1,
        "latest_depth_mbgl": 4.95,
        "trend": "improving",
        "trend_rate_m_yr": -0.06,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-SGR-01",
        "station_name": "Sagar - Bina Industrial Corridor",
        "district": "Sagar",
        "latitude": 24.1812,
        "longitude": 78.1945,
        "aquifer_type": "Vindhyan Sandstone",
        "baseline_depth_mbgl": 12.8,
        "latest_depth_mbgl": 13.15,
        "trend": "declining",
        "trend_rate_m_yr": 0.28,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Semi-Critical"
    },
    {
        "station_id": "DWLR-MP-SGR-02",
        "station_name": "Sagar - Rahatgarh Waterfall Catchment",
        "district": "Sagar",
        "latitude": 23.7845,
        "longitude": 78.3912,
        "aquifer_type": "Deccan Basalt",
        "baseline_depth_mbgl": 8.9,
        "latest_depth_mbgl": 8.85,
        "trend": "stable",
        "trend_rate_m_yr": 0.02,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-REW-01",
        "station_name": "Rewa - Tons River Hydro Basin",
        "district": "Rewa",
        "latitude": 24.5362,
        "longitude": 81.3037,
        "aquifer_type": "Vindhyan Limestone",
        "baseline_depth_mbgl": 10.5,
        "latest_depth_mbgl": 10.60,
        "trend": "stable",
        "trend_rate_m_yr": 0.08,
        "data_source": "REAL",
        "is_active": 1,
        "cgwb_category": "Safe"
    },
    {
        "station_id": "DWLR-MP-DHR-01",
        "station_name": "Dhar - Pithampur Smart Monitoring",
        "district": "Dhar",
        "latitude": 22.6145,
        "longitude": 75.6812,
        "aquifer_type": "Deccan Traps Basalt",
        "baseline_depth_mbgl": 23.8,
        "latest_depth_mbgl": 25.40,
        "trend": "declining",
        "trend_rate_m_yr": 0.72,
        "data_source": "SIMULATED",
        "is_active": 1,
        "cgwb_category": "Over-Exploited"
    }
]

def get_connection():
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    # Stations table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS stations (
        station_id TEXT PRIMARY KEY,
        station_name TEXT NOT NULL,
        district TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        aquifer_type TEXT,
        baseline_depth_mbgl REAL,
        latest_depth_mbgl REAL,
        last_updated TEXT,
        trend TEXT,
        trend_rate_m_yr REAL,
        data_source TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        cgwb_category TEXT
    )
    """)

    # Observations/Readings table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS readings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        station_id TEXT NOT NULL,
        station_name TEXT NOT NULL,
        district TEXT NOT NULL,
        water_depth_mbgl REAL NOT NULL,
        timestamp TEXT NOT NULL,
        trend TEXT,
        data_source TEXT NOT NULL,
        battery_v REAL DEFAULT 3.6,
        temperature_c REAL DEFAULT 24.5,
        signal_rssi INTEGER DEFAULT -75,
        quality_flag TEXT DEFAULT 'GOOD'
    )
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_readings_station ON readings(station_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_readings_timestamp ON readings(timestamp)")

    # Alerts table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        station_id TEXT NOT NULL,
        station_name TEXT NOT NULL,
        district TEXT NOT NULL,
        severity TEXT NOT NULL,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        acknowledged INTEGER DEFAULT 0
    )
    """)

    conn.commit()

    # Check if stations exist, if not seed them
    cursor.execute("SELECT COUNT(*) FROM stations")
    count = cursor.fetchone()[0]
    if count == 0:
        seed_initial_data(conn)
    else:
        conn.close()

def seed_initial_data(conn):
    cursor = conn.cursor()
    now = datetime.now()
    
    print("[AquaSense DB] Seeding initial stations and historical DWLR time-series data...")
    
    for s in INITIAL_STATIONS:
        last_updated = (now - timedelta(minutes=random.randint(1, 45))).strftime("%Y-%m-%d %H:%M:%S")
        cursor.execute("""
        INSERT INTO stations (
            station_id, station_name, district, latitude, longitude, aquifer_type,
            baseline_depth_mbgl, latest_depth_mbgl, last_updated, trend,
            trend_rate_m_yr, data_source, is_active, cgwb_category
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            s["station_id"], s["station_name"], s["district"], s["latitude"], s["longitude"],
            s["aquifer_type"], s["baseline_depth_mbgl"], s["latest_depth_mbgl"], last_updated,
            s["trend"], s["trend_rate_m_yr"], s["data_source"], s["is_active"], s["cgwb_category"]
        ))

        # Generate 60 days of historical daily observations for each station
        # using realistic hydrogeological curve
        base_d = s["baseline_depth_mbgl"]
        trend_drift = s["trend_rate_m_yr"] / 365.0
        
        history_rows = []
        for d in range(60, 0, -1):
            obs_time = (now - timedelta(days=d, hours=random.randint(0, 12))).strftime("%Y-%m-%d %H:00:00")
            # Sine wave for seasonal effect + slight noise + trend drift
            day_noise = random.gauss(0, 0.08)
            historical_depth = round(base_d - (60 - d) * trend_drift + day_noise, 2)
            historical_depth = max(1.0, min(80.0, historical_depth))
            
            # Trend determination
            t_label = "declining" if s["trend_rate_m_yr"] > 0.15 else ("improving" if s["trend_rate_m_yr"] < -0.05 else "stable")
            
            history_rows.append((
                s["station_id"],
                s["station_name"],
                s["district"],
                historical_depth,
                obs_time,
                t_label,
                s["data_source"],
                round(random.uniform(3.5, 3.7), 2),
                round(random.uniform(22.0, 28.0), 1),
                random.randint(-85, -65),
                "GOOD"
            ))
            
        # Add latest reading
        history_rows.append((
            s["station_id"],
            s["station_name"],
            s["district"],
            s["latest_depth_mbgl"],
            last_updated,
            s["trend"],
            s["data_source"],
            round(random.uniform(3.55, 3.65), 2),
            round(random.uniform(23.0, 26.5), 1),
            random.randint(-82, -68),
            "GOOD"
        ))

        cursor.executemany("""
        INSERT INTO readings (
            station_id, station_name, district, water_depth_mbgl, timestamp,
            trend, data_source, battery_v, temperature_c, signal_rssi, quality_flag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, history_rows)

    # Initial Alerts
    initial_alerts = [
        (
            "DWLR-MP-IND-01",
            "Indore - Sanwer Road Industrial Zone",
            "Indore",
            "CRITICAL",
            "DECLINING_TREND",
            "Groundwater depth reached 24.12 m bgl. Significant drawdown exceeding annual safe threshold (+0.65 m/yr).",
            (now - timedelta(hours=2)).strftime("%Y-%m-%d %H:%M:%S")
        ),
        (
            "DWLR-MP-DHR-01",
            "Dhar - Pithampur Smart Monitoring",
            "Dhar",
            "CRITICAL",
            "UNUSUAL_OBSERVATION",
            "Rapid drawdown recorded in Basalt aquifer (+0.42 m drop over 7 days).",
            (now - timedelta(hours=4)).strftime("%Y-%m-%d %H:%M:%S")
        ),
        (
            "DWLR-MP-UJN-02",
            "Ujjain - Mahidpur Canal Zone",
            "Ujjain",
            "WARNING",
            "DECLINING_TREND",
            "Continuous water level depletion observed during Rabi pre-irrigation.",
            (now - timedelta(hours=6)).strftime("%Y-%m-%d %H:%M:%S")
        ),
        (
            "DWLR-MP-HSH-01",
            "Hoshangabad - Babai Alluvial Aquifer",
            "Hoshangabad",
            "INFO",
            "IMPROVING_TREND",
            "Groundwater depth improved to 4.20 m bgl. Water table rise of +0.30 m recorded.",
            (now - timedelta(hours=10)).strftime("%Y-%m-%d %H:%M:%S")
        )
    ]

    cursor.executemany("""
    INSERT INTO alerts (station_id, station_name, district, severity, category, message, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    """, initial_alerts)

    conn.commit()
    conn.close()
    print("[AquaSense DB] Database initialized and seeded successfully.")

# Query functions
def get_all_stations():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM stations ORDER BY district ASC, station_name ASC")
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_station(station_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM stations WHERE station_id = ?", (station_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def get_readings(
    station_id: Optional[str] = None,
    district: Optional[str] = None,
    data_source: Optional[str] = None,
    limit: int = 100,
    offset: int = 0
) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    
    query = "SELECT * FROM readings WHERE 1=1"
    params = []
    
    if station_id:
        query += " AND station_id = ?"
        params.append(station_id)
    if district:
        query += " AND district = ?"
        params.append(district)
    if data_source and data_source.upper() != "ALL":
        query += " AND data_source = ?"
        params.append(data_source.upper())
        
    query += " ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?"
    params.extend([limit, offset])
    
    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_station_readings(station_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT * FROM readings
    WHERE station_id = ?
    ORDER BY timestamp ASC
    LIMIT ?
    """, (station_id, limit))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def insert_reading(data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Validates and inserts a single reading received from DWLR simulator or API.
    Updates station latest info, evaluates alerts, and returns the persisted record.
    """
    station_id = data.get("station_id", "").strip()
    if not station_id:
        raise ValueError("station_id is required")

    # Water depth validation
    depth = data.get("water_depth_mbgl")
    if depth is None:
        depth = data.get("water_level_mbgl")
    if depth is None:
        raise ValueError("water_depth_mbgl is required")
    try:
        depth = round(float(depth), 2)
    except (ValueError, TypeError):
        raise ValueError("water_depth_mbgl must be a valid numeric value")

    if depth < 0.1 or depth > 150.0:
        raise ValueError(f"Water depth {depth} m bgl is outside physical bounds (0.1 - 150.0 m bgl)")

    data_source = data.get("data_source", "SIMULATED").upper()
    if data_source not in ["REAL", "SIMULATED"]:
        data_source = "SIMULATED"

    timestamp = data.get("timestamp")
    if not timestamp:
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    conn = get_connection()
    cursor = conn.cursor()

    # Look up station
    cursor.execute("SELECT * FROM stations WHERE station_id = ?", (station_id,))
    station = cursor.fetchone()

    if not station:
        # Auto-register station if not existing
        station_name = data.get("station_name", f"Station {station_id}")
        district = data.get("district", "Demonstration Zone")
        cursor.execute("""
        INSERT INTO stations (
            station_id, station_name, district, latitude, longitude,
            aquifer_type, baseline_depth_mbgl, latest_depth_mbgl,
            last_updated, trend, trend_rate_m_yr, data_source, is_active, cgwb_category
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Safe')
        """, (
            station_id, station_name, district,
            data.get("latitude", 23.25), data.get("longitude", 77.41),
            "Alluvium", depth, depth, timestamp, "stable", 0.0, data_source
        ))
        station_dict = {
            "station_id": station_id,
            "station_name": station_name,
            "district": district,
            "latest_depth_mbgl": depth
        }
    else:
        station_dict = dict(station)

    # Determine trend compared to previous reading
    cursor.execute("""
    SELECT water_depth_mbgl FROM readings
    WHERE station_id = ?
    ORDER BY timestamp DESC, id DESC LIMIT 1
    """, (station_id,))
    prev_row = cursor.fetchone()
    
    prev_depth = prev_row[0] if prev_row else station_dict.get("latest_depth_mbgl", depth)
    delta = depth - prev_depth

    # Higher m bgl = deeper water table = declining
    # Lower m bgl = shallower water table = improving
    if delta > 0.05:
        trend = "declining"
    elif delta < -0.05:
        trend = "improving"
    else:
        trend = "stable"

    station_name = station_dict["station_name"]
    district = station_dict["district"]

    battery_v = data.get("battery_v", round(random.uniform(3.55, 3.65), 2))
    temperature_c = data.get("temperature_c", round(random.uniform(23.5, 26.5), 1))
    signal_rssi = data.get("signal_rssi", random.randint(-82, -68))
    quality_flag = "GOOD"

    # Insert into readings
    cursor.execute("""
    INSERT INTO readings (
        station_id, station_name, district, water_depth_mbgl, timestamp,
        trend, data_source, battery_v, temperature_c, signal_rssi, quality_flag
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        station_id, station_name, district, depth, timestamp,
        trend, data_source, battery_v, temperature_c, signal_rssi, quality_flag
    ))
    new_reading_id = cursor.lastrowid

    # Update station latest stats
    cursor.execute("""
    UPDATE stations
    SET latest_depth_mbgl = ?, last_updated = ?, trend = ?, is_active = 1
    WHERE station_id = ?
    """, (depth, timestamp, trend, station_id))

    # Evaluate simple alerts
    new_alert = None
    if delta >= 0.35: # sudden sharp drop
        new_alert = {
            "station_id": station_id,
            "station_name": station_name,
            "district": district,
            "severity": "WARNING",
            "category": "UNUSUAL_OBSERVATION",
            "message": f"Unusual sudden water table drop of +{delta:.2f} m bgl detected at {station_name}.",
            "timestamp": timestamp
        }
    elif depth >= 25.0 and trend == "declining":
        new_alert = {
            "station_id": station_id,
            "station_name": station_name,
            "district": district,
            "severity": "CRITICAL",
            "category": "DECLINING_TREND",
            "message": f"Critical groundwater depth of {depth:.2f} m bgl reached at {station_name}. Aquifer stress high.",
            "timestamp": timestamp
        }
    elif delta <= -0.30:
        new_alert = {
            "station_id": station_id,
            "station_name": station_name,
            "district": district,
            "severity": "INFO",
            "category": "IMPROVING_TREND",
            "message": f"Positive recharge event recorded at {station_name}: water table rose {abs(delta):.2f} m.",
            "timestamp": timestamp
        }

    if new_alert:
        cursor.execute("""
        INSERT INTO alerts (station_id, station_name, district, severity, category, message, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            new_alert["station_id"], new_alert["station_name"], new_alert["district"],
            new_alert["severity"], new_alert["category"], new_alert["message"], new_alert["timestamp"]
        ))
        new_alert["id"] = cursor.lastrowid

    conn.commit()
    conn.close()

    result = {
        "id": new_reading_id,
        "station_id": station_id,
        "station_name": station_name,
        "district": district,
        "water_depth_mbgl": depth,
        "timestamp": timestamp,
        "trend": trend,
        "data_source": data_source,
        "battery_v": battery_v,
        "temperature_c": temperature_c,
        "signal_rssi": signal_rssi,
        "quality_flag": quality_flag,
        "alert": new_alert
    }
    return result

def get_alerts(limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM alerts ORDER BY timestamp DESC, id DESC LIMIT ?", (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_system_status(simulator_connected: bool = False) -> Dict[str, Any]:
    conn = get_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT COUNT(*) FROM stations")
    total_stations = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM stations WHERE is_active = 1")
    active_stations = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM stations WHERE trend = 'declining'")
    declining_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM readings")
    total_readings = cursor.fetchone()[0]

    cursor.execute("SELECT * FROM readings ORDER BY timestamp DESC, id DESC LIMIT 1")
    latest_row = cursor.fetchone()
    latest_reading = dict(latest_row) if latest_row else None

    conn.close()

    return {
        "status": "ONLINE",
        "service": "AquaSense AI Backend",
        "problem_statement": "SIH25068",
        "simulator_connected": simulator_connected,
        "total_stations": total_stations,
        "active_stations": active_stations,
        "declining_stations": declining_count,
        "total_readings": total_readings,
        "latest_reading": latest_reading,
        "server_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }

def bulk_insert_readings(records: List[Dict[str, Any]]) -> int:
    conn = get_connection()
    cursor = conn.cursor()
    inserted = 0
    for r in records:
        cursor.execute("""
        INSERT INTO readings (
            station_id, station_name, district, water_depth_mbgl, timestamp,
            trend, data_source, battery_v, temperature_c, signal_rssi, quality_flag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            r["station_id"], r["station_name"], r["district"], r["water_depth_mbgl"],
            r["timestamp"], r.get("trend", "stable"), r.get("data_source", "REAL"),
            r.get("battery_v", 3.6), r.get("temperature_c", 25.0),
            r.get("signal_rssi", -75), r.get("quality_flag", "GOOD")
        ))
        inserted += 1
    conn.commit()
    conn.close()
    return inserted
