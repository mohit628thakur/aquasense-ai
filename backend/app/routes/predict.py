"""
AquaSense AI - Groundwater AI Forecasting Route
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, Query, HTTPException
from typing import Optional
from app.ml_engine import GroundwaterPredictor

router = APIRouter(prefix="/api", tags=["AI Prediction"])

def get_db():
    from app.main import telemetry_df, stations_meta
    return telemetry_df, stations_meta

# Cache predictors per station and model type for fast response
MODEL_CACHE = {}

@router.get("/predict")
def generate_groundwater_forecast(
    station_id: str = Query("MP-BHP-001", description="DWLR Station ID"),
    model_type: str = Query("gradient_boosting", pattern="^(gradient_boosting|random_forest|linear_baseline)$"),
    horizon_days: int = Query(30)
):
    """
    Executes AI groundwater forecasting for 7, 30, or 90 days.
    Returns:
     - Historical observations
     - Recursive forecasts with 95% uncertainty envelope
     - Model validation metrics (R2, RMSE, MAE, MAPE)
     - Hydrological feature importance
     - Scientific disclaimers and limitations
    """
    df, stations = get_db()
    
    station_df = df[df["station_id"].str.lower() == station_id.lower()].sort_values("observation_date")
    if station_df.empty:
        raise HTTPException(status_code=404, detail=f"Station {station_id} not found in historical telemetry.")
        
    cache_key = f"{station_id}_{model_type}"
    if cache_key not in MODEL_CACHE:
        predictor = GroundwaterPredictor(model_type=model_type)
        predictor.train_and_evaluate(station_df)
        MODEL_CACHE[cache_key] = predictor
    else:
        predictor = MODEL_CACHE[cache_key]
        
    forecast_result = predictor.forecast_trend(station_df, horizon_days=int(horizon_days))
    return {
        "status": "SUCCESS",
        **forecast_result
    }
