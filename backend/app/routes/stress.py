"""
AquaSense AI - Groundwater Stress & Risk Assessment Route
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from app.hydrogeology import HydrogeologyEngine

router = APIRouter(prefix="/api", tags=["Stress & Risk Assessment"])

def get_db():
    from app.main import telemetry_df, stations_meta
    return telemetry_df, stations_meta

@router.get("/stress")
def get_stress_and_risk_analysis(
    district: Optional[str] = Query(None, description="Filter by district")
):
    """
    Computes station-level and district-level stress profiles:
     - Locations with declining groundwater trends
     - Locations with improving / stable trends
     - Areas requiring further investigation
     - Clear distinction between AI GVI score and official CGWB categories
    """
    df, stations = get_db()
    latest_date = df["observation_date"].max()
    latest_df = df[df["observation_date"] == latest_date].set_index("station_id")
    
    declining_locations = []
    improving_locations = []
    investigation_needed = []
    insufficient_data_locations = []
    all_station_evaluations = []
    
    for st in stations:
        sid = st["station_id"]
        
        if district and st["district"].lower() != district.lower():
            continue
            
        curr_level = float(latest_df.loc[sid, "water_level_mbgl"]) if sid in latest_df.index else st["baseline_depth"]
        annual_trend = st["annual_trend"]
        is_active = st["is_active"]
        
        # Calculate seasonal monsoon recovery
        st_history = df[df["station_id"] == sid]
        if st_history.empty:
            insufficient_data_locations.append({
                "station_id": sid,
                "station_name": st["station_name"],
                "district": st["district"],
                "reason": "No historical time series found"
            })
            continue

        recovery_estimate = max(0.5, 4.0 - (annual_trend * 3.0))
        
        stress_eval = HydrogeologyEngine.calculate_station_stress_index(
            current_mbgl=curr_level,
            annual_trend_m_per_year=annual_trend,
            pre_monsoon_baseline=st["baseline_depth"],
            monsoon_recovery_m=recovery_estimate,
            battery_pct=st["battery_pct"],
            sensor_active=is_active
        )
        
        record = {
            "station_id": sid,
            "station_name": st["station_name"],
            "district": st["district"],
            "aquifer_type": st["aquifer_type"],
            "latitude": st["latitude"],
            "longitude": st["longitude"],
            "latest_level_mbgl": round(curr_level, 2),
            "annual_trend_m_per_year": annual_trend,
            "official_cgwb_category": st["cgwb_status"],
            "ai_vulnerability_evaluation": stress_eval,
            "telemetry_active": is_active
        }
        all_station_evaluations.append(record)
        
        # Categorize
        if annual_trend > 0.35:
            declining_locations.append(record)
        elif annual_trend <= 0.05:
            improving_locations.append(record)
            
        if not is_active or st["battery_pct"] < 30 or stress_eval["gvi_score"] >= 75:
            investigation_needed.append(record)

    # Sort all evaluations by GVI stress score descending
    all_station_evaluations.sort(key=lambda x: x["ai_vulnerability_evaluation"]["gvi_score"], reverse=True)

    return {
        "status": "SUCCESS",
        "total_stations_evaluated": len(all_station_evaluations),
        "categorized_counts": {
            "declining_trends_count": len(declining_locations),
            "improving_stable_count": len(improving_locations),
            "investigation_needed_count": len(investigation_needed),
            "insufficient_data_count": len(insufficient_data_locations)
        },
        "critical_investigation_areas": investigation_needed,
        "declining_trend_locations": declining_locations,
        "improving_trend_locations": improving_locations,
        "all_evaluations": all_station_evaluations,
        "transparency_notice": (
            "IMPORTANT DISTINCTION: The AI Groundwater Vulnerability Index (GVI) is an automated operational risk score "
            "derived from DWLR rate-of-decline, threshold depth, and seasonal recharge. It is displayed alongside official "
            "CGWB block-level assessment categories (Safe, Semi-Critical, Critical, Over-Exploited) for reference."
        )
    }
