"""
AquaSense AI - Role-Based Access Control & User Profiles
SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
"""

from fastapi import APIRouter, HTTPException, Body
from typing import Dict, Any

router = APIRouter(prefix="/api/auth", tags=["Authentication & Roles"])

USER_PROFILES = {
    "admin": {
        "user_id": "USR-GOV-01",
        "name": "Dr. Rajeshwar Sharma",
        "email": "r.sharma@wrd.mp.gov.in",
        "role": "government_admin",
        "role_title": "State Groundwater Administrator",
        "organization": "Madhya Pradesh Water Resources Department (WRD)",
        "badge_class": "bg-blue-100 text-blue-800 border-blue-300",
        "permissions": [
            "MANAGE_STATIONS",
            "UPLOAD_DATASETS",
            "EDIT_THRESHOLDS",
            "DISPATCH_FIELD_TEAMS",
            "VIEW_ALL_ANALYTICS",
            "EXPORT_STATUTORY_REPORTS"
        ]
    },
    "researcher": {
        "user_id": "USR-RES-02",
        "name": "Dr. Ananya Sen",
        "email": "a.sen@iitbhopal.ac.in",
        "role": "researcher",
        "role_title": "Senior Hydrogeology Researcher",
        "organization": "National Institute of Hydrology / IIT",
        "badge_class": "bg-indigo-100 text-indigo-800 border-indigo-300",
        "permissions": [
            "EXPLORE_RAW_DATASETS",
            "RUN_ML_PREDICTIONS",
            "CUSTOM_RECHARGE_SIMULATION",
            "DOWNLOAD_CSV",
            "GENERATE_RESEARCH_BRIEFS"
        ]
    },
    "farmer": {
        "user_id": "USR-PUB-03",
        "name": "Suresh Patel",
        "email": "suresh.patel@gram.mp.in",
        "role": "farmer_public",
        "role_title": "Agricultural Producer / Citizen",
        "organization": "Sanwer Krishi Vikas Samiti, Indore",
        "badge_class": "bg-emerald-100 text-emerald-800 border-emerald-300",
        "permissions": [
            "VIEW_LOCAL_WATER_STATUS",
            "ACCESS_CROP_WATER_GUIDANCE",
            "VIEW_CONSERVATION_TIPS",
            "SUBMIT_LOCAL_OBSERVATION"
        ]
    }
}

@router.get("/profiles")
def get_available_profiles():
    """Returns available demonstration user personas for one-click switching."""
    return {
        "status": "SUCCESS",
        "profiles": list(USER_PROFILES.values())
    }

@router.post("/login")
def login(payload: Dict[str, str] = Body(...)):
    """Simulates authentication and returns active user role credentials."""
    role = payload.get("role", "admin")
    if role in USER_PROFILES:
        return {
            "status": "SUCCESS",
            "token": f"jwt-mock-aquasense-{role}-2026",
            "user": USER_PROFILES[role]
        }
    raise HTTPException(status_code=400, detail="Invalid role specified. Choose admin, researcher, or farmer.")
