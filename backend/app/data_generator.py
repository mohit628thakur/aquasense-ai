"""
AquaSense AI - DWLR Dataset Generator & Manager
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data

Generates scientifically realistic historical and current DWLR observations for Madhya Pradesh.
Includes realistic hydrogeological seasonality:
 - Summer peak drawdown (May-June)
 - Monsoon recharge rise (July-September)
 - Post-monsoon recession during Rabi crop irrigation (October-April)
"""

import os
import math
import random
from datetime import datetime, timedelta
import pandas as pd
import numpy as np

# Real District coordinates and hydrogeological properties in Madhya Pradesh
MP_STATIONS_METADATA = [
    {
        "station_id": "MP-BHP-001",
        "station_name": "Bhopal - Kolar Reservoir Basin DWLR",
        "district": "Bhopal",
        "latitude": 23.1812,
        "longitude": 77.4289,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.025,
        "baseline_depth": 8.4,
        "annual_trend": 0.18, # slight decline (m/yr)
        "cgwb_status": "Semi-Critical",
        "battery_pct": 94,
        "signal_rssi": -72,
        "is_active": True
    },
    {
        "station_id": "MP-BHP-002",
        "station_name": "Bhopal - Berasia Rural Watershed",
        "district": "Bhopal",
        "latitude": 23.6345,
        "longitude": 77.4321,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.022,
        "baseline_depth": 11.2,
        "annual_trend": 0.32,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 88,
        "signal_rssi": -81,
        "is_active": True
    },
    {
        "station_id": "MP-IND-001",
        "station_name": "Indore - Sanwer Road Industrial Zone",
        "district": "Indore",
        "latitude": 22.7812,
        "longitude": 75.8341,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.020,
        "baseline_depth": 22.8,
        "annual_trend": 0.65, # Heavy decline
        "cgwb_status": "Over-Exploited",
        "battery_pct": 91,
        "signal_rssi": -69,
        "is_active": True
    },
    {
        "station_id": "MP-IND-002",
        "station_name": "Indore - Depalpur Intensive Agri Belt",
        "district": "Indore",
        "latitude": 22.8532,
        "longitude": 75.5492,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.018,
        "baseline_depth": 19.4,
        "annual_trend": 0.58,
        "cgwb_status": "Critical",
        "battery_pct": 82,
        "signal_rssi": -84,
        "is_active": True
    },
    {
        "station_id": "MP-IND-003",
        "station_name": "Indore - Mhow Cantonment Hills",
        "district": "Indore",
        "latitude": 22.5541,
        "longitude": 75.7645,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.024,
        "baseline_depth": 14.1,
        "annual_trend": 0.22,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 96,
        "signal_rssi": -76,
        "is_active": True
    },
    {
        "station_id": "MP-UJN-001",
        "station_name": "Ujjain - Shipra River Basin Piezometer",
        "district": "Ujjain",
        "latitude": 23.1823,
        "longitude": 75.7765,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.020,
        "baseline_depth": 18.2,
        "annual_trend": 0.52,
        "cgwb_status": "Critical",
        "battery_pct": 79,
        "signal_rssi": -88,
        "is_active": True
    },
    {
        "station_id": "MP-UJN-002",
        "station_name": "Ujjain - Mahidpur Agricultural Block",
        "district": "Ujjain",
        "latitude": 23.4912,
        "longitude": 75.6541,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.019,
        "baseline_depth": 21.6,
        "annual_trend": 0.61,
        "cgwb_status": "Over-Exploited",
        "battery_pct": 85,
        "signal_rssi": -82,
        "is_active": True
    },
    {
        "station_id": "MP-JBL-001",
        "station_name": "Jabalpur - Tilwara Narmada Floodplain",
        "district": "Jabalpur",
        "latitude": 23.1345,
        "longitude": 79.8821,
        "aquifer_type": "Narmada Valley Alluvium",
        "specific_yield": 0.075,
        "baseline_depth": 5.8,
        "annual_trend": -0.05, # Stable / Recharging
        "cgwb_status": "Safe",
        "battery_pct": 98,
        "signal_rssi": -65,
        "is_active": True
    },
    {
        "station_id": "MP-JBL-002",
        "station_name": "Jabalpur - Sihora Iron-Ore Mining Belt",
        "district": "Jabalpur",
        "latitude": 23.4911,
        "longitude": 80.1124,
        "aquifer_type": "Archaean Schist/Basalt",
        "specific_yield": 0.028,
        "baseline_depth": 9.6,
        "annual_trend": 0.15,
        "cgwb_status": "Safe",
        "battery_pct": 90,
        "signal_rssi": -79,
        "is_active": True
    },
    {
        "station_id": "MP-GWL-001",
        "station_name": "Gwalior - Morar Cantonment Basin",
        "district": "Gwalior",
        "latitude": 26.2289,
        "longitude": 78.2145,
        "aquifer_type": "Vindhyan Sandstone",
        "specific_yield": 0.035,
        "baseline_depth": 16.5,
        "annual_trend": 0.45,
        "cgwb_status": "Critical",
        "battery_pct": 87,
        "signal_rssi": -78,
        "is_active": True
    },
    {
        "station_id": "MP-GWL-002",
        "station_name": "Gwalior - Dabra Chambal Canal Block",
        "district": "Gwalior",
        "latitude": 25.8892,
        "longitude": 78.3341,
        "aquifer_type": "Alluvium / Sandstone",
        "specific_yield": 0.050,
        "baseline_depth": 11.3,
        "annual_trend": 0.12,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 92,
        "signal_rssi": -73,
        "is_active": True
    },
    {
        "station_id": "MP-NRM-001",
        "station_name": "Narmadapuram - Babai Alluvial Aquifer",
        "district": "Narmadapuram",
        "latitude": 22.6841,
        "longitude": 77.9341,
        "aquifer_type": "Narmada Valley Alluvium",
        "specific_yield": 0.085,
        "baseline_depth": 4.6,
        "annual_trend": -0.08, # Highly safe / rapid recharge
        "cgwb_status": "Safe",
        "battery_pct": 99,
        "signal_rssi": -63,
        "is_active": True
    },
    {
        "station_id": "MP-NRM-002",
        "station_name": "Narmadapuram - Pipariya Tawa Irrigation DWLR",
        "district": "Narmadapuram",
        "latitude": 22.7612,
        "longitude": 78.3512,
        "aquifer_type": "Narmada Valley Alluvium",
        "specific_yield": 0.080,
        "baseline_depth": 5.2,
        "annual_trend": -0.02,
        "cgwb_status": "Safe",
        "battery_pct": 93,
        "signal_rssi": -71,
        "is_active": True
    },
    {
        "station_id": "MP-SGR-001",
        "station_name": "Sagar - Bina Refinery Corridor",
        "district": "Sagar",
        "latitude": 24.1812,
        "longitude": 78.1945,
        "aquifer_type": "Vindhyan Sandstone",
        "specific_yield": 0.032,
        "baseline_depth": 12.9,
        "annual_trend": 0.28,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 89,
        "signal_rssi": -80,
        "is_active": True
    },
    {
        "station_id": "MP-SGR-002",
        "station_name": "Sagar - Rahatgarh Waterfall Basin",
        "district": "Sagar",
        "latitude": 23.7845,
        "longitude": 78.3912,
        "aquifer_type": "Deccan Basalt / Sandstone",
        "specific_yield": 0.028,
        "baseline_depth": 9.1,
        "annual_trend": 0.10,
        "cgwb_status": "Safe",
        "battery_pct": 95,
        "signal_rssi": -75,
        "is_active": True
    },
    {
        "station_id": "MP-REW-001",
        "station_name": "Rewa - Tons River Hydro Basin",
        "district": "Rewa",
        "latitude": 24.5362,
        "longitude": 81.3037,
        "aquifer_type": "Vindhyan Limestone",
        "specific_yield": 0.030,
        "baseline_depth": 10.8,
        "annual_trend": 0.20,
        "cgwb_status": "Safe",
        "battery_pct": 86,
        "signal_rssi": -83,
        "is_active": True
    },
    {
        "station_id": "MP-DHR-001",
        "station_name": "Dhar - Pithampur Industrial Smart Well",
        "district": "Dhar",
        "latitude": 22.6145,
        "longitude": 75.6812,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.019,
        "baseline_depth": 24.5,
        "annual_trend": 0.72, # severe stress
        "cgwb_status": "Over-Exploited",
        "battery_pct": 74,
        "signal_rssi": -90,
        "is_active": True
    },
    {
        "station_id": "MP-DHR-002",
        "station_name": "Dhar - Badnawar Potato Cultivation Zone",
        "district": "Dhar",
        "latitude": 23.0189,
        "longitude": 75.2512,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.021,
        "baseline_depth": 20.3,
        "annual_trend": 0.63,
        "cgwb_status": "Over-Exploited",
        "battery_pct": 81,
        "signal_rssi": -85,
        "is_active": True
    },
    {
        "station_id": "MP-DWS-001",
        "station_name": "Dewas - Industrial Micro-Basin DWLR",
        "district": "Dewas",
        "latitude": 22.9676,
        "longitude": 76.0534,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.022,
        "baseline_depth": 17.6,
        "annual_trend": 0.48,
        "cgwb_status": "Critical",
        "battery_pct": 84,
        "signal_rssi": -86,
        "is_active": True
    },
    {
        "station_id": "MP-KHG-001",
        "station_name": "Khargone - Nimar Cotton Intensive Belt",
        "district": "Khargone",
        "latitude": 21.8234,
        "longitude": 75.6179,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.023,
        "baseline_depth": 15.2,
        "annual_trend": 0.38,
        "cgwb_status": "Critical",
        "battery_pct": 87,
        "signal_rssi": -80,
        "is_active": True
    },
    {
        "station_id": "MP-VID-001",
        "station_name": "Vidisha - Betwa River Basin Monitoring",
        "district": "Vidisha",
        "latitude": 23.5251,
        "longitude": 77.8081,
        "aquifer_type": "Deccan Basalt / Sandstone",
        "specific_yield": 0.030,
        "baseline_depth": 11.9,
        "annual_trend": 0.25,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 91,
        "signal_rssi": -74,
        "is_active": True
    },
    {
        "station_id": "MP-SEH-001",
        "station_name": "Sehore - Ashta Agricultural Plateau",
        "district": "Sehore",
        "latitude": 23.0182,
        "longitude": 76.7192,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.021,
        "baseline_depth": 13.8,
        "annual_trend": 0.35,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 93,
        "signal_rssi": -76,
        "is_active": True
    },
    {
        "station_id": "MP-CHH-001",
        "station_name": "Chhindwara - Satpura Highland Aquifer",
        "district": "Chhindwara",
        "latitude": 22.0574,
        "longitude": 78.9382,
        "aquifer_type": "Gondwana Sandstone / Basalt",
        "specific_yield": 0.038,
        "baseline_depth": 8.1,
        "annual_trend": 0.08,
        "cgwb_status": "Safe",
        "battery_pct": 96,
        "signal_rssi": -72,
        "is_active": True
    },
    {
        "station_id": "MP-SHI-001",
        "station_name": "Shivpuri - Madhav National Park Border",
        "district": "Shivpuri",
        "latitude": 25.4238,
        "longitude": 77.6593,
        "aquifer_type": "Vindhyan Sandstone",
        "specific_yield": 0.032,
        "baseline_depth": 14.8,
        "annual_trend": 0.31,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 68, # Low battery
        "signal_rssi": -92,
        "is_active": True
    },
    {
        "station_id": "MP-RTL-001",
        "station_name": "Ratlam - Jaora Commercial Spice Corridor",
        "district": "Ratlam",
        "latitude": 23.6391,
        "longitude": 75.1289,
        "aquifer_type": "Deccan Traps Basalt",
        "specific_yield": 0.019,
        "baseline_depth": 21.9,
        "annual_trend": 0.68, # heavy stress
        "cgwb_status": "Over-Exploited",
        "battery_pct": 80,
        "signal_rssi": -84,
        "is_active": True
    },
    {
        "station_id": "MP-BLG-001",
        "station_name": "Balaghat - Wainganga Heavy Rainfall Belt",
        "district": "Balaghat",
        "latitude": 21.8129,
        "longitude": 80.1837,
        "aquifer_type": "Archaean Granite/Gneiss",
        "specific_yield": 0.018,
        "baseline_depth": 4.1,
        "annual_trend": -0.04, # High rainfall recharge
        "cgwb_status": "Safe",
        "battery_pct": 95,
        "signal_rssi": -70,
        "is_active": True
    },
    {
        "station_id": "MP-SAT-001",
        "station_name": "Satna - Maihar Limestone Mining Zone",
        "district": "Satna",
        "latitude": 24.2678,
        "longitude": 80.7582,
        "aquifer_type": "Vindhyan Limestone",
        "specific_yield": 0.029,
        "baseline_depth": 13.5,
        "annual_trend": 0.22,
        "cgwb_status": "Semi-Critical",
        "battery_pct": 22, # Warning battery
        "signal_rssi": -94, # Low signal
        "is_active": False # Telemetry silent for demonstration
    }
]

def generate_telemetry_series(days=730):
    """
    Generates realistic daily telemetry data for all stations over the last `days` days.
    Simulates seasonal water-level fluctuation:
      - Rainfall monsoon peaks in July-September (days 180-270)
      - Water levels recharge (drop in m bgl, meaning closer to surface)
      - Post-monsoon pumping increases depth (m bgl rises)
    """
    random.seed(42)
    np.random.seed(42)
    end_date = datetime.now()
    start_date = end_date - timedelta(days=days)

    records = []
    
    for station in MP_STATIONS_METADATA:
        sid = station["station_id"]
        base = station["baseline_depth"]
        trend = station["annual_trend"]
        is_active = station["is_active"]
        
        # Calculate for each day
        current_date = start_date
        current_water_level = base
        
        while current_date <= end_date:
            day_of_year = current_date.timetuple().tm_yday
            year_fraction = (current_date - start_date).days / 365.25
            
            # Monsoon seasonal component (Rainfall high between June 15 (day 166) and Sept 30 (day 273))
            is_monsoon = 165 <= day_of_year <= 275
            rainfall = 0.0
            if is_monsoon:
                # Rainfall probability and intensity
                if random.random() < 0.45:
                    rainfall = round(random.uniform(5.0, 75.0), 1)
                    if random.random() < 0.1: # torrential downpour
                        rainfall += round(random.uniform(30.0, 60.0), 1)
            elif day_of_year > 340 or day_of_year < 40: # Winter rain occasionally
                if random.random() < 0.08:
                    rainfall = round(random.uniform(2.0, 18.0), 1)
            
            # Seasonal natural variation (Sinusoidal curve)
            # Peak depth in late May (day 145), minimum depth (highest water) in October (day 285)
            # angle: day 145 is maximum positive offset, day 285 is maximum negative offset
            seasonal_swing = 3.5 * math.cos(2 * math.pi * (day_of_year - 145) / 365.25)
            
            # Trend component
            trend_offset = trend * year_fraction
            
            # Recharge impact from rainfall
            rain_recharge = -(rainfall * 0.04 * (0.05 / max(0.015, station["specific_yield"])))
            
            # Daily noise / local pumping
            daily_noise = np.random.normal(0, 0.08)
            
            # Total water level (m bgl)
            level = base + seasonal_swing + trend_offset + rain_recharge + daily_noise
            level = max(1.2, round(level, 2)) # Cannot be above 1.2m bgl or negative
            
            # If station is inactive, drop packets for the last 5 days
            if not is_active and (end_date - current_date).days < 5:
                current_date += timedelta(days=1)
                continue
                
            records.append({
                "station_id": sid,
                "station_name": station["station_name"],
                "state": "Madhya Pradesh",
                "district": station["district"],
                "latitude": station["latitude"],
                "longitude": station["longitude"],
                "aquifer_type": station["aquifer_type"],
                "specific_yield": station["specific_yield"],
                "observation_date": current_date.strftime("%Y-%m-%d"),
                "observation_time": "08:00:00",
                "water_level_mbgl": level,
                "rainfall_mm": rainfall,
                "battery_voltage": round(12.0 + random.uniform(0.1, 1.8), 2),
                "signal_strength_rssi": station["signal_rssi"] + random.randint(-4, 4),
                "data_quality_flag": "VALID"
            })
            
            current_date += timedelta(days=1)
            
    df = pd.DataFrame(records)
    return df

def save_initial_datasets(data_dir):
    """Generates and writes CSV files to the data directory."""
    os.makedirs(data_dir, exist_ok=True)
    csv_path = os.path.join(data_dir, "dwlr_madhya_pradesh.csv")
    template_path = os.path.join(data_dir, "sample_upload_template.csv")
    
    print(f"Generating realistic DWLR dataset at {csv_path}...")
    df = generate_telemetry_series(days=730)
    df.to_csv(csv_path, index=False)
    print(f"Generated {len(df)} telemetry records across {len(MP_STATIONS_METADATA)} stations.")
    
    # Save a clean 10-row template for demonstration uploads
    sample_df = df.head(10)[["station_id", "station_name", "state", "district", 
                             "latitude", "longitude", "observation_date", "observation_time", 
                             "water_level_mbgl", "rainfall_mm"]]
    sample_df.to_csv(template_path, index=False)
    print(f"Saved upload template at {template_path}")
    return csv_path

if __name__ == "__main__":
    current_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(current_dir, "..", "data")
    save_initial_datasets(data_dir)
