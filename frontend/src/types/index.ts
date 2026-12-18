/**
 * AquaSense AI - TypeScript Type Definitions
 * SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
 */

export interface StationMetadata {
  station_id: string;
  station_name: string;
  district: string;
  latitude: number;
  longitude: number;
  aquifer_type: string;
  specific_yield: number;
  baseline_depth: number;
  annual_trend: number;
  cgwb_status: 'Safe' | 'Semi-Critical' | 'Critical' | 'Over-Exploited';
  battery_pct: number;
  signal_rssi: number;
  is_active: boolean;
  latest_level_mbgl?: number;
  latest_date?: string;
  status_label?: string;
}

export interface TelemetryRecord {
  station_id: string;
  station_name: string;
  state: string;
  district: string;
  latitude: number;
  longitude: number;
  aquifer_type: string;
  specific_yield: number;
  observation_date: string;
  observation_time: string;
  water_level_mbgl: number;
  rainfall_mm: number;
  battery_voltage?: number;
  signal_strength_rssi?: number;
  data_quality_flag: string;
}

export interface SummaryCard {
  label: string;
  value: number | string;
  unit?: string;
  change?: string;
  percentage?: number;
  status: 'normal' | 'positive' | 'warning' | 'danger' | 'info';
  districts?: string[];
  interpretation?: string;
}

export interface DashboardSummary {
  status: string;
  latest_observation_timestamp: string;
  telemetry_source: string;
  cards: {
    total_stations: SummaryCard;
    active_stations: SummaryCard;
    latest_level_mbgl: SummaryCard;
    average_level_mbgl: SummaryCard;
    declining_stations: SummaryCard;
    attention_areas: SummaryCard;
  };
  district_averages: Record<string, number>;
  recent_trend_history: Array<{
    date: string;
    avg_level_mbgl: number;
    rainfall_sum_mm: number;
  }>;
}

export interface ForecastPoint {
  forecast_date: string;
  day_ahead: number;
  predicted_mbgl: number;
  upper_bound_mbgl: number;
  lower_bound_mbgl: number;
  uncertainty_margin: number;
}

export interface ModelPerformance {
  r2_score: number;
  rmse_m: number;
  mae_m: number;
  mape_pct: number;
  sample_size: number;
  test_sample_size: number;
}

export interface ForecastResponse {
  status: string;
  station_id: string;
  station_name: string;
  district: string;
  model_type: string;
  forecast_horizon_days: number;
  generated_at: string;
  model_performance: ModelPerformance;
  feature_importance: Record<string, number>;
  historical_observations: Array<{
    observation_date: string;
    water_level_mbgl: number;
    rainfall_mm: number;
  }>;
  forecast: ForecastPoint[];
  scientific_disclaimer: string;
}

export interface RechargeAssessment {
  station_id: string;
  station_name: string;
  district: string;
  aquifer_type: string;
  recharge_evaluation: {
    status: 'VALID_ESTIMATION' | 'INSUFFICIENT_DATA';
    methodology?: string;
    pre_monsoon_mbgl?: number;
    post_monsoon_mbgl?: number;
    net_water_table_rise_m?: number;
    specific_yield_used?: number;
    assessment_area_sq_km?: number;
    monsoon_draft_mcm?: number;
    subsurface_storage_change_mcm?: number;
    gross_monsoon_recharge_mcm?: number;
    unit?: string;
    scientific_assumptions?: string[];
    message?: string;
  };
}

export interface StressEvaluation {
  station_id: string;
  station_name: string;
  district: string;
  aquifer_type: string;
  latitude: number;
  longitude: number;
  latest_level_mbgl: number;
  annual_trend_m_per_year: number;
  official_cgwb_category: string;
  ai_vulnerability_evaluation: {
    gvi_score: number;
    ai_stress_category: 'Safe' | 'Semi-Critical' | 'Critical' | 'Over-Exploited';
    badge_color: string;
    badge_class: string;
    urgency_level: string;
    component_breakdown: {
      depth_severity: number;
      trend_depletion_rate: number;
      recharge_recovery_deficit: number;
      monitoring_integrity: number;
    };
  };
  telemetry_active: boolean;
}

export interface AlertItem {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  category: string;
  station_id: string;
  station_name: string;
  district: string;
  timestamp: string;
  rule_triggered: string;
  details: string;
  acknowledged: boolean;
  recommended_action: string;
}

export interface UserProfile {
  user_id: string;
  name: string;
  email: string;
  role: 'government_admin' | 'researcher' | 'farmer_public';
  role_title: string;
  organization: string;
  badge_class: string;
  permissions: string[];
}
