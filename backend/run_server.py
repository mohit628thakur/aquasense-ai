"""
AquaSense AI - Server Starter Script
Runs Uvicorn server on port 8000
"""

import uvicorn
import os
import sys

# Ensure backend root is in PYTHONPATH
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

if __name__ == "__main__":
    print("=" * 70)
    print("  AquaSense AI - Smart Groundwater Monitoring and Prediction Platform")
    print("  SIH Problem Statement: SIH25068")
    print("  Focus: Madhya Pradesh (DWLR Telemetry & AI Forecasting)")
    print("=" * 70)
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)
