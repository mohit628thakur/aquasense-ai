"""
AquaSense AI – DWLR Sensor Simulator (SIH25068)
Standalone virtual DWLR sensor client that streams SIMULATED groundwater readings
to the shared AquaSense AI FastAPI backend.

Supports:
  - Automatic streaming mode (default)
  - Manual interactive mode (--interactive) to enter custom readings on demand
"""

import argparse
import random
import time
from datetime import datetime, timezone

import requests

DEFAULT_STATIONS = [
    ("DWLR-MP-BPL-01", "Bhopal Central DWLR", "Bhopal", 12.25, 0.08),
    ("DWLR-MP-IDR-02", "Indore Vijay Nagar DWLR", "Indore", 15.90, 0.10),
    ("DWLR-MP-JBP-03", "Jabalpur Narmada Basin DWLR", "Jabalpur", 7.90, -0.07),
    ("DWLR-MP-GWL-04", "Gwalior Fort Aquifer DWLR", "Gwalior", 17.41, 0.01),
    ("DWLR-MP-UJN-05", "Ujjain Kshipra Basin DWLR", "Ujjain", 14.18, 0.09),
    ("DWLR-MP-SGR-06", "Sagar Bundelkhand DWLR", "Sagar", 15.20, -0.08),
]


def send_reading(api_url: str, sid: str, name: str, district: str, depth: float) -> None:
    payload = {
        "station_id": sid,
        "station_name": name,
        "district": district,
        "depth_m_bgl": round(depth, 3),
        "observed_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "data_source": "SIMULATED",
    }
    try:
        resp = requests.post(f"{api_url}/api/readings", json=payload, timeout=5)
        if resp.status_code in (200, 201):
            data = resp.json()
            trend = data["reading"]["trend"]
            print(f"Sent [SIMULATED] {sid} ({name}) | {depth:.2f} m bgl | Trend: {trend}")
        else:
            print(f"[ERROR {resp.status_code}] {resp.text}")
    except Exception as exc:
        print(f"[CONNECTION ERROR] {exc}")


def run_interactive(api_url: str) -> None:
    print(f"AquaSense AI DWLR Manual Simulator -> {api_url}")
    print("Available stations:")
    for idx, (sid, name, district, _, _) in enumerate(DEFAULT_STATIONS, start=1):
        print(f"  {idx}. {sid} - {name} ({district})")
    print("Type 'q' at any prompt to quit.\n")

    while True:
        choice = input("Select station number (1-6) or enter Station ID: ").strip()
        if choice.lower() in ("q", "quit", "exit"):
            print("Manual simulator stopped.")
            break

        if choice.isdigit() and 1 <= int(choice) <= len(DEFAULT_STATIONS):
            sid, name, district, _, _ = DEFAULT_STATIONS[int(choice) - 1]
        elif choice:
            sid = choice
            name = input("Station Name (leave blank to keep existing): ").strip() or f"DWLR Station {sid}"
            district = input("District (default Bhopal): ").strip() or "Bhopal"
        else:
            print("Invalid selection.\n")
            continue

        depth_raw = input(f"Enter groundwater depth in m bgl for {sid} (0 - 500): ").strip()
        if depth_raw.lower() in ("q", "quit", "exit"):
            print("Manual simulator stopped.")
            break

        try:
            depth = float(depth_raw)
            if depth < 0 or depth > 500:
                print("Depth must be between 0 and 500 m bgl.\n")
                continue
        except ValueError:
            print("Please enter a valid number.\n")
            continue

        send_reading(api_url, sid, name, district, depth)
        print()


def run_automatic(api_url: str, interval: float, count: int) -> None:
    depths = {sid: base for sid, _, _, base, _ in DEFAULT_STATIONS}
    sent = 0

    print(f"AquaSense AI DWLR Simulator started -> {api_url}")
    print("Press Ctrl+C to stop.\n")

    try:
        while count == 0 or sent < count:
            sid, name, district, _, drift = random.choice(DEFAULT_STATIONS)
            delta = drift + random.uniform(-0.04, 0.06)
            depths[sid] = round(max(1.0, min(100.0, depths[sid] + delta)), 3)
            send_reading(api_url, sid, name, district, depths[sid])

            sent += 1
            if count == 0 or sent < count:
                time.sleep(interval)
    except KeyboardInterrupt:
        print("\nSimulator stopped.")


def main() -> None:
    parser = argparse.ArgumentParser(description="AquaSense AI – DWLR Sensor Simulator")
    parser.add_argument("--api", default="http://127.0.0.1:8000", help="Backend base URL")
    parser.add_argument("--interval", type=float, default=4.0, help="Seconds between readings")
    parser.add_argument("--count", type=int, default=0, help="Number of readings to send (0 = infinite)")
    parser.add_argument("--interactive", action="store_true", help="Enter readings manually in the terminal")
    args = parser.parse_args()

    if args.interactive:
        run_interactive(args.api)
    else:
        run_automatic(args.api, args.interval, args.count)


if __name__ == "__main__":
    main()
