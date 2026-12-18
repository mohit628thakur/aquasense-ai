"""
AquaSense AI - DWLR Sensor Simulator (Standalone Application)
SIH Problem Statement: SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data

This is the independent DWLR Sensor Simulator application that transmits simulated
groundwater depth telemetry to the AquaSense AI shared backend via HTTP POST /api/readings.

Usage:
  python simulator.py
  python simulator.py --interval 2.5
  python simulator.py --anomaly
  python simulator.py --station DWLR-MP-BHP-02
"""

import sys
import time
import random
import argparse
from datetime import datetime
import requests

# Terminal ANSI colors for realistic telemetry dashboard display
CYAN = "\033[96m"
GREEN = "\033[92m"
YELLOW = "\033[93m"
RED = "\033[91m"
BLUE = "\033[94m"
MAGENTA = "\033[95m"
BOLD = "\033[1m"
RESET = "\033[0m"

# Default Virtual DWLR Stations in Madhya Pradesh (Fallback if backend unreachable initially)
DEFAULT_VIRTUAL_STATIONS = [
    {
        "station_id": "DWLR-MP-BHP-02",
        "station_name": "Bhopal - Berasia Agricultural DWLR",
        "district": "Bhopal",
        "baseline_depth_mbgl": 11.2,
        "latest_depth_mbgl": 11.45,
        "drift": 0.04
    },
    {
        "station_id": "DWLR-MP-IND-02",
        "station_name": "Indore - Depalpur Intensive Agri Basin",
        "district": "Indore",
        "baseline_depth_mbgl": 19.4,
        "latest_depth_mbgl": 20.35,
        "drift": 0.08
    },
    {
        "station_id": "DWLR-MP-UJN-02",
        "station_name": "Ujjain - Mahidpur Canal Zone",
        "district": "Ujjain",
        "baseline_depth_mbgl": 20.8,
        "latest_depth_mbgl": 21.60,
        "drift": 0.06
    },
    {
        "station_id": "DWLR-MP-JBL-02",
        "station_name": "Jabalpur - Sihora Mining Belt",
        "district": "Jabalpur",
        "baseline_depth_mbgl": 9.2,
        "latest_depth_mbgl": 9.40,
        "drift": 0.01
    },
    {
        "station_id": "DWLR-MP-GWL-02",
        "station_name": "Gwalior - Dabra Chambal Canal Block",
        "district": "Gwalior",
        "baseline_depth_mbgl": 10.8,
        "latest_depth_mbgl": 10.65,
        "drift": -0.02
    },
    {
        "station_id": "DWLR-MP-HSH-02",
        "station_name": "Hoshangabad - Pipariya Tawa Basin",
        "district": "Hoshangabad",
        "baseline_depth_mbgl": 5.1,
        "latest_depth_mbgl": 4.95,
        "drift": -0.03
    },
    {
        "station_id": "DWLR-MP-SGR-02",
        "station_name": "Sagar - Rahatgarh Waterfall Catchment",
        "district": "Sagar",
        "baseline_depth_mbgl": 8.9,
        "latest_depth_mbgl": 8.85,
        "drift": 0.01
    },
    {
        "station_id": "DWLR-MP-DHR-01",
        "station_name": "Dhar - Pithampur Smart Monitoring",
        "district": "Dhar",
        "baseline_depth_mbgl": 23.8,
        "latest_depth_mbgl": 25.40,
        "drift": 0.10
    }
]

def print_banner(backend_url: str, interval: float):
    print(f"{CYAN}{'=' * 75}{RESET}")
    print(f"{BOLD}{BLUE}   AquaSense AI – DWLR Sensor Simulator{RESET}")
    print(f"   Smart Monitoring for a Sustainable Water Future")
    print(f"   SIH Problem Statement: SIH25068 (Real-Time Groundwater Evaluation)")
    print(f"{CYAN}{'=' * 75}{RESET}")
    print(f"   {BOLD}Target Backend:{RESET}    {GREEN}{backend_url}{RESET}")
    print(f"   {BOLD}Telemetry Rate:{RESET}    Every {YELLOW}{interval}{RESET} seconds")
    print(f"   {BOLD}Data Source:{RESET}       {MAGENTA}SIMULATED (Virtual DWLR Network){RESET}")
    print(f"   {BOLD}Protocol:{RESET}          HTTP POST -> /api/readings -> WebSocket Broadcast")
    print(f"{CYAN}{'-' * 75}{RESET}")
    print(f"Press {BOLD}Ctrl+C{RESET} at any time to pause or disconnect the simulator.\n")

def fetch_simulated_stations(backend_url: str):
    """Fetches list of simulated stations dynamically from the backend."""
    try:
        resp = requests.get(f"{backend_url}/api/stations", timeout=4)
        if resp.status_code == 200:
            data = resp.json()
            stations = data.get("stations", [])
            simulated = [s for s in stations if s.get("data_source") == "SIMULATED"]
            if simulated:
                return simulated
    except Exception:
        pass
    return DEFAULT_VIRTUAL_STATIONS

def run_simulator(backend_url: str, interval: float, target_station: str = None, inject_anomaly: bool = False, count: int = None):
    print_banner(backend_url, interval)

    # Verify backend connection
    print(f"Connecting to AquaSense AI Backend at {backend_url}...")
    connected = False
    for attempt in range(1, 4):
        try:
            status_resp = requests.get(f"{backend_url}/api/status", timeout=3)
            if status_resp.status_code == 200:
                connected = True
                status_info = status_resp.json()
                print(f"{GREEN}[CONNECTED]{RESET} Backend is ONLINE! Total stations: {status_info.get('total_stations', 0)}")
                break
        except Exception as e:
            print(f"{YELLOW}[WAITING]{RESET} Attempt {attempt}/3 - Backend not ready ({e}). Retrying in 2s...")
            time.sleep(2)

    if not connected:
        print(f"{YELLOW}[NOTICE]{RESET} Backend not responding at {backend_url}. Will continue attempting transmissions...")

    stations = fetch_simulated_stations(backend_url)
    if target_station:
        matched = [s for s in stations if s["station_id"].lower() == target_station.lower()]
        if matched:
            stations = matched
            print(f"Filtering telemetry exclusively to station: {target_station}")

    # Track station state for smooth hydrogeological random walks
    state = {}
    for s in stations:
        state[s["station_id"]] = {
            "depth": float(s.get("latest_depth_mbgl", s.get("baseline_depth_mbgl", 12.0))),
            "name": s.get("station_name", s["station_id"]),
            "district": s.get("district", "Madhya Pradesh"),
            "drift": s.get("drift", 0.02)
        }

    sent_count = 0
    try:
        while True:
            # Select next station (round-robin with random jitter)
            station_id = list(state.keys())[sent_count % len(state)]
            st_data = state[station_id]

            # Hydrogeological walk: small step with random diurnal variation
            step = random.uniform(-0.06, 0.09) + st_data["drift"] * 0.1
            
            # Anomaly injection check
            if inject_anomaly and sent_count % 8 == 7:
                # Sudden severe drawdown
                anomaly_drop = round(random.uniform(0.6, 1.2), 2)
                st_data["depth"] += anomaly_drop
                print(f"  {RED}[ANOMALY INJECTED]{RESET} Simulating sudden drop of +{anomaly_drop} m bgl at {station_id}!")
            else:
                st_data["depth"] = round(max(1.5, min(75.0, st_data["depth"] + step)), 2)

            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

            payload = {
                "station_id": station_id,
                "station_name": st_data["name"],
                "district": st_data["district"],
                "water_depth_mbgl": st_data["depth"],
                "timestamp": now_str,
                "data_source": "SIMULATED",
                "battery_v": round(random.uniform(3.56, 3.68), 2),
                "temperature_c": round(random.uniform(23.5, 26.2), 1),
                "signal_rssi": random.randint(-82, -67)
            }

            try:
                post_resp = requests.post(f"{backend_url}/api/readings", json=payload, timeout=4)
                if post_resp.status_code == 200:
                    resp_data = post_resp.json()
                    r_info = resp_data.get("reading", {})
                    trend = r_info.get("trend", "stable")
                    trend_color = RED if trend == "declining" else (GREEN if trend == "improving" else BLUE)

                    alert_str = ""
                    if r_info.get("alert"):
                        alert_str = f" {YELLOW}⚠ ALERT: {r_info['alert']['severity']}{RESET}"

                    print(
                        f"{CYAN}[{now_str}]{RESET} "
                        f"{BOLD}{station_id}{RESET} ({st_data['district']}) -> "
                        f"Depth: {BOLD}{payload['water_depth_mbgl']:6.2f} m bgl{RESET} | "
                        f"Trend: {trend_color}{trend.upper():9}{RESET} | "
                        f"Src: {MAGENTA}SIMULATED{RESET} | "
                        f"Batt: {payload['battery_v']}V | "
                        f"{GREEN}✓ 200 OK{RESET}{alert_str}"
                    )
                else:
                    print(f"{YELLOW}[{now_str}] Transmission error {post_resp.status_code}: {post_resp.text}{RESET}")
            except Exception as e:
                print(f"{RED}[{now_str}] Backend unreachable ({e}){RESET}")

            sent_count += 1
            if count and sent_count >= count:
                print(f"\n{GREEN}Completed transmission of {sent_count} readings.{RESET}")
                break

            time.sleep(interval)

    except KeyboardInterrupt:
        print(f"\n{YELLOW}[AquaSense Simulator Stopped]{RESET} Transmitted {sent_count} simulated readings.")
        print("Backend simulator status will transition to '⚪ SIMULATOR OFFLINE'.\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="AquaSense AI - DWLR Sensor Simulator")
    parser.add_argument("--url", default="http://localhost:8000", help="AquaSense AI Backend URL (default: http://localhost:8000)")
    parser.add_argument("--interval", type=float, default=3.0, help="Transmission interval in seconds (default: 3.0)")
    parser.add_argument("--station", default=None, help="Filter to specific DWLR station ID")
    parser.add_argument("--anomaly", action="store_true", help="Periodically inject sudden drawdown anomalies to test alerts")
    parser.add_argument("--count", type=int, default=None, help="Stop after sending N readings")
    args = parser.parse_args()

    run_simulator(
        backend_url=args.url.rstrip("/"),
        interval=args.interval,
        target_station=args.station,
        inject_anomaly=args.anomaly,
        count=args.count
    )
