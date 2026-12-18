"""
AquaSense AI - Alerts & Notification Engine
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, HTTPException, Query
from typing import Optional, List
from datetime import datetime

router = APIRouter(prefix="/api", tags=["Alerts & Notifications"])

# Dynamic in-memory alerts state
ACTIVE_ALERTS = [
    {
        "id": "ALT-2026-001",
        "severity": "CRITICAL",
        "category": "TELEMETRY_FAILURE",
        "station_id": "MP-SAT-001",
        "station_name": "Satna - Maihar Limestone Mining Zone",
        "district": "Satna",
        "timestamp": "2026-11-15 08:00:00 IST",
        "rule_triggered": "RULE_SILENCE_48H: Station silent for > 48 hours without telemetry packet transmission",
        "details": "Last signal received 96 hours ago. Battery depleted to 22%. Physical inspection needed.",
        "acknowledged": False,
        "recommended_action": "Dispatch telecommunication field engineer to replace solar battery pack."
    },
    {
        "id": "ALT-2026-002",
        "severity": "CRITICAL",
        "category": "PERSISTENT_DECLINE",
        "station_id": "MP-DHR-001",
        "station_name": "Dhar - Pithampur Industrial Smart Well",
        "district": "Dhar",
        "timestamp": "2026-11-14 08:00:00 IST",
        "rule_triggered": "RULE_CRITICAL_DEPTH_EXCEEDED: Groundwater level dropped below 24.0 m bgl threshold",
        "details": "Water table recorded at 24.5 m bgl. Multi-year drawdown rate is 0.72 m/year.",
        "acknowledged": False,
        "recommended_action": "Issue high-stress advisory to Pithampur industrial water supply board."
    },
    {
        "id": "ALT-2026-003",
        "severity": "WARNING",
        "category": "RAPID_DEPLETION",
        "station_id": "MP-IND-001",
        "station_name": "Indore - Sanwer Road Industrial Zone",
        "district": "Indore",
        "timestamp": "2026-11-13 08:00:00 IST",
        "rule_triggered": "RULE_RAPID_DRAWDOWN: Water level dropped > 0.45m over 7 consecutive days",
        "details": "Weekly drop of 0.48m observed post-Kharif harvest. Intensive industrial borewell pumping suspected.",
        "acknowledged": False,
        "recommended_action": "Review groundwater extraction metering logs and verify local industrial extraction."
    },
    {
        "id": "ALT-2026-004",
        "severity": "WARNING",
        "category": "BATTERY_WARNING",
        "station_id": "MP-SHI-001",
        "station_name": "Shivpuri - Madhav National Park Border",
        "district": "Shivpuri",
        "timestamp": "2026-11-12 08:00:00 IST",
        "rule_triggered": "RULE_LOW_BATTERY: Station battery voltage dropped below 11.8V (68%)",
        "details": "Solar panel dust accumulation or overcast winter weather reducing photovoltaic charging efficiency.",
        "acknowledged": True,
        "recommended_action": "Schedule routine maintenance and solar panel cleaning during next block visit."
    },
    {
        "id": "ALT-2026-005",
        "severity": "INFO",
        "category": "DATA_QUALITY",
        "station_id": "MP-UJN-001",
        "station_name": "Ujjain - Shipra River Basin Piezometer",
        "district": "Ujjain",
        "timestamp": "2026-11-11 08:00:00 IST",
        "rule_triggered": "RULE_TELEMETRY_NOISE: High RSSI signal jitter detected (-88 dBm)",
        "details": "GSM telemetry packet retransmissions observed. Data recovered through automatic retry queue.",
        "acknowledged": True,
        "recommended_action": "Monitor cellular signal quality; consider directional high-gain antenna."
    }
]

@router.get("/alerts")
def list_alerts(
    severity: Optional[str] = Query(None, pattern="^(CRITICAL|WARNING|INFO)$"),
    district: Optional[str] = Query(None),
    acknowledged: Optional[bool] = Query(None)
):
    """Lists system alerts with configurable status and severity filters."""
    results = ACTIVE_ALERTS
    if severity:
        results = [a for a in results if a["severity"] == severity]
    if district:
        results = [a for a in results if a["district"].lower() == district.lower()]
    if acknowledged is not None:
        results = [a for a in results if a["acknowledged"] == acknowledged]
        
    return {
        "status": "SUCCESS",
        "total_alerts": len(results),
        "unacknowledged_critical": sum(1 for a in results if a["severity"] == "CRITICAL" and not a["acknowledged"]),
        "alerts": results,
        "alert_rules_documentation": [
            {"rule_id": "RULE_SILENCE_48H", "condition": "No telemetry packet for >= 48 hours", "severity": "CRITICAL"},
            {"rule_id": "RULE_CRITICAL_DEPTH", "condition": "Water level > 24.0 m bgl", "severity": "CRITICAL"},
            {"rule_id": "RULE_RAPID_DRAWDOWN", "condition": "7-day continuous drop > 0.45m", "severity": "WARNING"},
            {"rule_id": "RULE_LOW_BATTERY", "condition": "Battery voltage < 11.8V or charge < 30%", "severity": "WARNING"},
            {"rule_id": "RULE_OUT_OF_BOUNDS", "condition": "Instantaneous delta > 5m in 24 hours", "severity": "INFO"}
        ]
    }

@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: str):
    """Marks an alert as acknowledged by an operator or administrator."""
    for alert in ACTIVE_ALERTS:
        if alert["id"].lower() == alert_id.lower():
            alert["acknowledged"] = True
            return {"status": "SUCCESS", "message": f"Alert {alert_id} acknowledged successfully.", "alert": alert}
            
    raise HTTPException(status_code=404, detail="Alert ID not found")
