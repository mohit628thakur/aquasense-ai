"""
AquaSense AI - Reports & Data Export Engine
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, Query, HTTPException, Response
from typing import Optional
import pandas as pd
from datetime import datetime

import os
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api", tags=["Reports & Export"])

@router.get("/docs/pdf")
def download_complete_pdf_manual():
    """Provides the complete compiled Technical Architecture & User Manual PDF."""
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    pdf_path = os.path.join(base_dir, "docs", "AquaSense_AI_Complete_Manual_and_Technical_Guide.pdf")
    if os.path.exists(pdf_path):
        return FileResponse(
            pdf_path,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=AquaSense_AI_Complete_Manual_and_Technical_Guide.pdf"}
        )
    raise HTTPException(status_code=404, detail="PDF manual not found.")

def get_db():
    from app.main import telemetry_df, stations_meta
    return telemetry_df, stations_meta

@router.get("/reports/export/csv")
def export_telemetry_csv(
    district: Optional[str] = Query(None),
    station_id: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None)
):
    """Streams a filtered CSV dataset for researchers and authorities."""
    df, _ = get_db()
    filtered = df.copy()
    
    if station_id:
        filtered = filtered[filtered["station_id"].str.lower() == station_id.lower()]
    if district:
        filtered = filtered[filtered["district"].str.lower() == district.lower()]
    if start_date:
        filtered = filtered[filtered["observation_date"] >= start_date]
    if end_date:
        filtered = filtered[filtered["observation_date"] <= end_date]
        
    csv_buffer = filtered.to_csv(index=False)
    filename = f"aquasense_dwlr_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    
    return Response(
        content=csv_buffer,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.get("/reports/district/{district}")
def generate_district_hydrogeology_report(district: str):
    """
    Generates a structured comprehensive hydrogeological status report for a given district.
    Includes baseline statistics, trend slope, recharge estimates, and stress indicators.
    """
    df, stations = get_db()
    
    dist_stations = [s for s in stations if s["district"].lower() == district.lower()]
    if not dist_stations:
        raise HTTPException(status_code=404, detail=f"No monitoring stations found for district: {district}")
        
    dist_df = df[df["district"].str.lower() == district.lower()]
    
    # Key calculations
    avg_depth = round(float(dist_df["water_level_mbgl"].mean()), 2)
    min_depth = round(float(dist_df["water_level_mbgl"].min()), 2)
    max_depth = round(float(dist_df["water_level_mbgl"].max()), 2)
    avg_annual_trend = round(float(np.mean([s["annual_trend"] for s in dist_stations])), 3)
    
    # Official status distribution
    status_counts = {}
    for s in dist_stations:
        status_counts[s["cgwb_status"]] = status_counts.get(s["cgwb_status"], 0) + 1
        
    return {
        "status": "SUCCESS",
        "report_id": f"REP-MP-{district.upper()}-{datetime.now().strftime('%Y%m%d')}",
        "district": district,
        "state": "Madhya Pradesh",
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "data_source": "AquaSense AI DWLR Telemetry Platform (Synthetic Demonstration Dataset)",
        "observation_period": {
            "start": dist_df["observation_date"].min(),
            "end": dist_df["observation_date"].max(),
            "total_records": len(dist_df)
        },
        "station_summary": {
            "total_stations": len(dist_stations),
            "active_telemetry_stations": sum(1 for s in dist_stations if s["is_active"]),
            "dominant_aquifers": list(set(s["aquifer_type"] for s in dist_stations)),
            "cgwb_classification_breakdown": status_counts
        },
        "hydrogeological_indicators": {
            "average_depth_mbgl": avg_depth,
            "min_recorded_depth_mbgl": min_depth,
            "max_recorded_depth_mbgl": max_depth,
            "annual_drawdown_trend_m_per_year": avg_annual_trend,
            "trend_direction": "Declining" if avg_annual_trend > 0.1 else ("Stable" if avg_annual_trend >= -0.05 else "Recharging")
        },
        "scientific_assessment_summary": (
            f"Groundwater conditions in {district} district exhibit an average depth of {avg_depth} m bgl with an annual trend "
            f"slope of {avg_annual_trend} m/year across {len(dist_stations)} DWLR monitoring stations. "
            f"{'High stress observed in localized agricultural/industrial blocks.' if avg_annual_trend > 0.3 else 'Hydrological conditions remain within semi-critical or safe thresholds.'}"
        ),
        "limitations": [
            "Observations are derived from unconfined DWLR piezometers; deeper semi-confined aquifers may exhibit distinct pressure heads.",
            "Synthetic demonstration telemetry mirrors empirical CGWB Madhya Pradesh hydrographs for Smart India Hackathon testing.",
            "Recharge estimations assume normal seasonal monsoon distribution."
        ]
    }
