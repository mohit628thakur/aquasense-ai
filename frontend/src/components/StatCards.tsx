import React from 'react';
import { Station, Reading, SystemStatus } from '../types';
import { 
  Building2, 
  Activity, 
  Droplet, 
  TrendingDown, 
  ArrowUpRight, 
  ArrowDownRight,
  Clock,
  Sparkles
} from 'lucide-react';

interface StatCardsProps {
  status: SystemStatus | null;
  stations: Station[];
  latestReading: Reading | null;
}

export const StatCards: React.FC<StatCardsProps> = ({
  status,
  stations,
  latestReading
}) => {
  const totalStations = status?.total_stations ?? stations.length;
  const activeStations = status?.active_stations ?? stations.filter(s => s.is_active).length;
  const activePct = totalStations > 0 ? Math.round((activeStations / totalStations) * 100) : 100;
  
  const decliningCount = status?.declining_stations ?? stations.filter(s => s.trend === 'declining').length;
  const decliningPct = totalStations > 0 ? Math.round((decliningCount / totalStations) * 100) : 0;

  const currentReading = latestReading || status?.latest_reading;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      
      {/* 1. Total Monitoring Stations */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-sky-100/50 rounded-bl-full pointer-events-none group-hover:scale-110 transition duration-300"></div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Monitoring Network
          </span>
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-baseline space-x-2">
          <span className="text-3xl font-extrabold text-slate-800">
            {totalStations}
          </span>
          <span className="text-xs font-medium text-slate-500">stations</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-2.5">
          <span className="font-medium text-slate-500">Madhya Pradesh Network</span>
          <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-semibold text-slate-600">
            State-wide
          </span>
        </div>
      </div>

      {/* 2. Active Stations */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-100/50 rounded-bl-full pointer-events-none group-hover:scale-110 transition duration-300"></div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Stations
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
            <Activity className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-baseline space-x-2">
          <span className="text-3xl font-extrabold text-slate-800">
            {activeStations}
          </span>
          <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
            {activePct}% Reporting
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-2.5">
          <span className="flex items-center space-x-1.5 text-slate-500 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            <span>DWLR Telemetry</span>
          </span>
          <span className="text-[11px] text-slate-500 font-semibold">
            {totalStations - activeStations === 0 ? 'All Online' : `${totalStations - activeStations} Offline`}
          </span>
        </div>
      </div>

      {/* 3. Latest Groundwater Reading */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-100/50 rounded-bl-full pointer-events-none group-hover:scale-110 transition duration-300"></div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Latest Groundwater Reading
          </span>
          <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center border border-cyan-100">
            <Droplet className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-baseline space-x-1.5">
          <span className="text-3xl font-extrabold text-cyan-700">
            {currentReading ? currentReading.water_depth_mbgl.toFixed(2) : '--'}
          </span>
          <span className="text-xs font-bold text-cyan-900 bg-cyan-100 px-1.5 py-0.5 rounded">
            m bgl
          </span>
          {currentReading && (
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ml-auto ${
              currentReading.data_source === 'SIMULATED' 
                ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}>
              {currentReading.data_source}
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-2.5 truncate">
          <span className="truncate text-slate-500 text-[11px]" title={currentReading?.station_name || 'Awaiting reading'}>
            {currentReading ? currentReading.station_name.split('-')[0] : 'No reading yet'}
          </span>
          <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-1">
            {currentReading ? currentReading.timestamp.split(' ')[1] || currentReading.timestamp : ''}
          </span>
        </div>
      </div>

      {/* 4. Stations Showing Declining Trends */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-200 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-24 h-24 bg-rose-100/50 rounded-bl-full pointer-events-none group-hover:scale-110 transition duration-300"></div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Declining Trends
          </span>
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
            <TrendingDown className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-baseline space-x-2">
          <span className="text-3xl font-extrabold text-rose-600">
            {decliningCount}
          </span>
          <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
            {decliningPct}% of network
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-2.5">
          <span className="text-rose-600 font-medium text-[11px] flex items-center space-x-1">
            <ArrowDownRight className="w-3.5 h-3.5" />
            <span>Water table deepening</span>
          </span>
          <span className="text-[10px] text-slate-400 font-medium">Attention required</span>
        </div>
      </div>

    </div>
  );
};
