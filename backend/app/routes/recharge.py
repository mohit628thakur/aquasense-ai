"""
AquaSense AI - Groundwater Recharge Assessment Route
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, Query, HTTPException, Body
from typing import Optional, Dict, Any
from app.hydrogeology import HydrogeologyEngine, AQUIFER_SY_NORMS

router = APIRouter(prefix="/api", tags=["Recharge Assessment"])

def get_db():
    from app.main import telemetry_df, stations_meta
    return telemetry_df, stations_meta

@router.get("/recharge")
def get_station_recharge_assessments(
    district: Optional[str] = Query(None, description="Filter by district"),
    station_id: Optional[str] = Query(None, description="Filter by station")
):
    """
    Computes scientific groundwater recharge across MP monitoring stations using the
    Water Table Fluctuation (WTF) method (CGWB GEC-2015 Norms).
    """
    df, stations = get_db()
    
    results = []
    
    # We find pre-monsoon (May/June average) and post-monsoon (Oct/Nov average)
    df["obs_date"] = df["observation_date"]
    
    # Pre-monsoon: May-June
    df_pre = df[df["obs_date"].str.slice(5, 7).isin(["05", "06"])]
    # Post-monsoon: October-November
    df_post = df[df["obs_date"].str.slice(5, 7).isin(["10", "11"])]

    for st in stations:
        sid = st["station_id"]
        
        if district and st["district"].lower() != district.lower():
            continue
        if station_id and sid.lower() != station_id.lower():
            continue
            
        st_pre = df_pre[df_pre["station_id"] == sid]
        st_post = df_post[df_post["station_id"] == sid]
        
        if st_pre.empty or st_post.empty:
            results.append({
                "station_id": sid,
                "station_name": st["station_name"],
                "district": st["district"],
                "aquifer_type": st["aquifer_type"],
                "recharge_evaluation": {
                    "status": "INSUFFICIENT_DATA",
                    "message": "Insufficient data for reliable recharge estimation. Seasonal observation coverage incomplete for this station."
                }
            })
            continue

        pre_val = float(st_pre["water_level_mbgl"].mean())
        post_val = float(st_post["water_level_mbgl"].mean())
        sy = st["specific_yield"]
        
        assessment = HydrogeologyEngine.calculate_water_table_fluctuation(
            pre_monsoon_mbgl=pre_val,
            post_monsoon_mbgl=post_val,
            specific_yield=sy,
            assessment_area_sq_km=100.0,
            monsoon_draft_mcm=2.5
        )
        
        results.append({
            "station_id": sid,
            "station_name": st["station_name"],
            "district": st["district"],
            "aquifer_type": st["aquifer_type"],
            "recharge_evaluation": assessment
        })

    return {
        "status": "SUCCESS",
        "methodology": "Water Table Fluctuation (WTF) Method - GEC 2015 Norms",
        "sy_reference_matrix": AQUIFER_SY_NORMS,
        "assessments": results
    }

@router.post("/recharge/simulate")
def simulate_custom_recharge(payload: Dict[str, Any] = Body(...)):
    """
    Interactive recharge simulator allowing researchers to test varying specific yields,
    watershed areas, and seasonal draft scenarios.
    """
    pre_mbgl = payload.get("pre_monsoon_mbgl")
    post_mbgl = payload.get("post_monsoon_mbgl")
    sy = payload.get("specific_yield")
    area_sqkm = payload.get("area_sqkm", 100.0)
    draft_mcm = payload.get("monsoon_draft_mcm", 2.0)
    
    if pre_mbgl is None or post_mbgl is None or sy is None:
        raise HTTPException(
            status_code=422,
            detail="Fields 'pre_monsoon_mbgl', 'post_monsoon_mbgl', and 'specific_yield' are required."
        )
        
    res = HydrogeologyEngine.calculate_water_table_fluctuation(
        pre_monsoon_mbgl=float(pre_mbgl),
        post_monsoon_mbgl=float(post_mbgl),
        specific_yield=float(sy),
        assessment_area_sq_km=float(area_sqkm),
        monsoon_draft_mcm=float(draft_mcm)
    )
    return {"status": "SUCCESS", "simulation_result": res}
