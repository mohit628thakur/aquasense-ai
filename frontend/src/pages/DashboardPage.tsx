import React from 'react';
import { Station, Reading, Alert, SystemStatus, NavTab } from '../types';
import { StatCards } from '../components/StatCards';
import { LiveChart } from '../components/LiveChart';
import { GroundwaterMap } from '../components/GroundwaterMap';
import { RecentObservationsTable } from '../components/RecentObservationsTable';
import { AlertsPanel } from '../components/AlertsPanel';
import { Clock, ArrowUpRight, Radio, ExternalLink } from 'lucide-react';

interface DashboardPageProps {
  status: SystemStatus | null;
  stations: Station[];
  readings: Reading[];
  alerts: Alert[];
  latestReading: Reading | null;
  onNavigateTab: (tab: NavTab) => void;
  onSelectStationForDetail: (station: Station) => void;
  onOpenSimulator: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  status,
  stations,
  readings,
  alerts,
  latestReading,
  onNavigateTab,
  onSelectStationForDetail,
  onOpenSimulator,
}) => {
  const isSimOnline = Boolean(status?.simulator_connected);
  const serverTime = status?.server_time || new Date().toLocaleString();

  return (
    <div className="space-y-6">
      
      {/* Welcome & System Update Time Banner */}
      <div className="bg-gradient-to-r from-sky-900 via-blue-900 to-cyan-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        {/* Background ambient pattern */}
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute right-32 -top-10 w-48 h-48 bg-sky-400/10 rounded-full blur-2xl pointer-events-none"></div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2 mb-1">
              <span className="px-2.5 py-0.5 bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 rounded-full text-[11px] font-bold tracking-wider">
                SIH25068 • REAL-TIME DWLR EVALUATION
              </span>
              <span className="text-slate-300 text-xs hidden sm:inline">•</span>
              <span className="text-slate-300 text-xs hidden sm:inline">Madhya Pradesh Hydrogeological Grid</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AquaSense AI
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Smart Monitoring for a Sustainable Water Future. Live automated evaluation of Digital Water Level Recorder (DWLR) piezometers.
            </p>
          </div>

          {/* System Update Time & Quick Action */}
          <div className="flex flex-col sm:items-end justify-center shrink-0 space-y-2">
            <div className="flex items-center space-x-2 text-xs bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-cyan-100">
              <Clock className="w-3.5 h-3.5 text-cyan-300" />
              <span>Latest System Update: <strong className="text-white font-mono">{serverTime}</strong></span>
            </div>
            
            <div className="flex items-center space-x-2">
              <button
                onClick={onOpenSimulator}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-900 rounded-xl text-xs font-bold transition shadow-sm"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{isSimOnline ? 'Simulator Connected' : 'Connect Simulator'}</span>
              </button>
              
              <button
                onClick={() => onNavigateTab('trends')}
                className="flex items-center space-x-1 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition border border-white/10"
              >
                <span>Trend Analysis</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Four Main Information Cards */}
      <StatCards
        status={status}
        stations={stations}
        latestReading={latestReading}
      />

      {/* 2. Middle Row: Live Groundwater Graph & Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Live Groundwater Level Graph (7 cols on desktop) */}
        <div className="lg:col-span-7">
          <LiveChart
            readings={readings}
            stationsList={stations.map(s => ({ station_id: s.station_id, station_name: s.station_name }))}
          />
        </div>

        {/* Interactive Groundwater Monitoring Map (5 cols on desktop) */}
        <div className="lg:col-span-5">
          <GroundwaterMap
            stations={stations}
            onSelectStation={(st) => {
              onSelectStationForDetail(st);
              onNavigateTab('monitoring');
            }}
          />
        </div>

      </div>

      {/* 3. Alerts Section (If any active alerts) */}
      {alerts && alerts.length > 0 && (
        <AlertsPanel alerts={alerts} />
      )}

      {/* 4. Recent Groundwater Observations Table */}
      <RecentObservationsTable
        readings={readings}
        latestReadingId={latestReading?.id}
      />

    </div>
  );
};
