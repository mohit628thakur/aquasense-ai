/**
 * AquaSense AI - Data Models and Type Definitions
 * SIH25068: Real-Time Groundwater Resource Evaluation Using DWLR Data
 */

export type DataSource = 'REAL' | 'SIMULATED';
export type TrendType = 'improving' | 'declining' | 'stable';

export interface Station {
  station_id: string;
  station_name: string;
  district: string;
  latitude: number;
  longitude: number;
  aquifer_type: string;
  baseline_depth_mbgl: number;
  latest_depth_mbgl: number;
  last_updated: string;
  trend: TrendType;
  trend_rate_m_yr: number;
  data_source: DataSource;
  is_active: number;
  cgwb_category?: string;
}

export interface Reading {
  id: number;
  station_id: string;
  station_name: string;
  district: string;
  water_depth_mbgl: number;
  timestamp: string;
  trend: TrendType;
  data_source: DataSource;
  battery_v?: number;
  temperature_c?: number;
  signal_rssi?: number;
  quality_flag?: string;
}

export interface Alert {
  id: number;
  station_id: string;
  station_name: string;
  district: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  category: 'DECLINING_TREND' | 'UNREPORTING_STATION' | 'UNUSUAL_OBSERVATION' | 'IMPROVING_TREND';
  message: string;
  timestamp: string;
  acknowledged?: number;
}

export interface SystemStatus {
  status: string;
  service: string;
  problem_statement: string;
  simulator_connected: boolean;
  total_stations: number;
  active_stations: number;
  declining_stations: number;
  total_readings: number;
  latest_reading: Reading | null;
  server_time: string;
  internal_simulator_running?: boolean;
}

export type NavTab = 'dashboard' | 'map' | 'monitoring' | 'trends' | 'upload';
