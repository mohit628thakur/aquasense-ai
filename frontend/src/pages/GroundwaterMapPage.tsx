import React, { useState } from 'react';
import { Station, NavTab } from '../types';
import { GroundwaterMap } from '../components/GroundwaterMap';
import { 
  MapPin, 
  Filter, 
  Search, 
  Radio, 
  Database, 
  TrendingDown, 
  TrendingUp, 
  Minus, 
  Layers,
  ArrowRight,
  Info
} from 'lucide-react';

interface GroundwaterMapPageProps {
  stations: Station[];
  onSelectStationForTrends: (station: Station) => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const GroundwaterMapPage: React.FC<GroundwaterMapPageProps> = ({
  stations,
  onSelectStationForTrends,
  onNavigateTab,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [trendFilter, setTrendFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedStation, setSelectedStation] = useState<Station | null>(stations[0] || null);

  // Extract unique districts
  const districts = Array.from(new Set(stations.map(s => s.district))).filter(Boolean).sort();

  // Filter stations
  const filteredStations = stations.filter(s => {
    const matchesSearch = 
      s.station_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.station_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.district.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesDistrict = !districtFilter || s.district === districtFilter;
    const matchesTrend = !trendFilter || s.trend === trendFilter;
    const matchesSource = !sourceFilter || s.data_source === sourceFilter;

    return matchesSearch && matchesDistrict && matchesTrend && matchesSource;
  });

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800">
            Interactive Groundwater Map
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Geospatial visualization of DWLR piezometric stations across Madhya Pradesh.
          </p>
        </div>

        {/* Legend pills */}
        <div className="flex items-center space-x-2 text-xs">
          <span className="flex items-center space-x-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Improving</span>
          </span>
          <span className="flex items-center space-x-1 px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold">
            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            <span>Declining</span>
          </span>
          <span className="flex items-center space-x-1 px-2.5 py-1 bg-sky-50 text-sky-700 border border-sky-200 rounded-lg font-bold">
            <span className="w-2 h-2 rounded-full bg-sky-600"></span>
            <span>Stable</span>
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
        
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search station or district..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {/* District Filter */}
        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">All Districts</option>
          {districts.map(d => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        {/* Trend Filter */}
        <select
          value={trendFilter}
          onChange={(e) => setTrendFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">All Trends</option>
          <option value="improving">Improving (Rising Water Table)</option>
          <option value="declining">Declining (Depleting Water Table)</option>
          <option value="stable">Stable</option>
        </select>

        {/* Source Filter */}
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">All Data Sources</option>
          <option value="REAL">REAL (CGWB Network)</option>
          <option value="SIMULATED">SIMULATED (Virtual DWLR)</option>
        </select>

        <span className="text-xs text-slate-500 font-semibold ml-auto">
          {filteredStations.length} of {stations.length} Stations
        </span>
      </div>

      {/* Main Map + Selected Station Card Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Map Canvas (8 cols on desktop) */}
        <div className="lg:col-span-8">
          <GroundwaterMap
            stations={filteredStations}
            selectedStationId={selectedStation?.station_id}
            onSelectStation={(st) => setSelectedStation(st)}
            heightClass="h-[520px]"
          />
        </div>

        {/* Selected Station Detail Sidebar (4 cols on desktop) */}
        <div className="lg:col-span-4 flex flex-col space-y-4">
          {selectedStation ? (
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between h-full">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    {selectedStation.station_id}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                    selectedStation.data_source === 'SIMULATED'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}>
                    {selectedStation.data_source === 'SIMULATED' ? 'SIMULATED (Virtual)' : 'REAL (CGWB)'}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-slate-800">
                  {selectedStation.station_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  District: <strong className="text-slate-700">{selectedStation.district}</strong>
                </p>

                {/* Depth card */}
                <div className="bg-sky-50/70 border border-sky-100 rounded-xl p-4 my-4">
                  <span className="text-xs font-semibold text-slate-500">
                    Latest Groundwater Depth
                  </span>
                  <div className="flex items-baseline space-x-1.5 mt-1">
                    <span className="text-3xl font-extrabold text-sky-800">
                      {selectedStation.latest_depth_mbgl.toFixed(2)}
                    </span>
                    <span className="text-xs font-bold text-sky-900 bg-sky-100 px-2 py-0.5 rounded">
                      m bgl
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Metres below ground level (Higher = deeper water table)
                  </p>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs mb-4">
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-slate-400 text-[10px] block">Current Trend</span>
                    <span className={`font-bold capitalize inline-flex items-center space-x-1 mt-0.5 ${
                      selectedStation.trend === 'improving' ? 'text-emerald-600' :
                      selectedStation.trend === 'declining' ? 'text-rose-600' : 'text-sky-600'
                    }`}>
                      {selectedStation.trend === 'improving' && <TrendingUp className="w-3.5 h-3.5" />}
                      {selectedStation.trend === 'declining' && <TrendingDown className="w-3.5 h-3.5" />}
                      {selectedStation.trend === 'stable' && <Minus className="w-3.5 h-3.5" />}
                      <span>{selectedStation.trend}</span>
                    </span>
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-slate-400 text-[10px] block">Aquifer Formation</span>
                    <span className="font-semibold text-slate-700 truncate block mt-0.5" title={selectedStation.aquifer_type}>
                      {selectedStation.aquifer_type || 'Basalt'}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-slate-400 text-[10px] block">Coordinates</span>
                    <span className="font-mono text-[11px] text-slate-700 block mt-0.5">
                      {selectedStation.latitude.toFixed(3)}, {selectedStation.longitude.toFixed(3)}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <span className="text-slate-400 text-[10px] block">Last Observation</span>
                    <span className="font-mono text-[11px] text-slate-700 block mt-0.5">
                      {selectedStation.last_updated.split(' ')[1] || selectedStation.last_updated}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-200">
                  <div className="flex items-center space-x-1.5 text-slate-700 font-bold mb-1">
                    <Info className="w-3.5 h-3.5 text-sky-600" />
                    <span>Hydrogeological Note</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {selectedStation.trend === 'declining'
                      ? 'Water table is currently undergoing drawdown. Monitoring required during irrigation cycles.'
                      : selectedStation.trend === 'improving'
                      ? 'Water table level is rising due to recent aquifer recharge and reduced pumping.'
                      : 'Equilibrium maintained; water level fluctuations remain within normal seasonal bounds.'}
                  </p>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={() => {
                  onSelectStationForTrends(selectedStation);
                  onNavigateTab('trends');
                }}
                className="mt-4 w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                <span>View Full Trend Analysis</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center h-full text-slate-400">
              <MapPin className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-medium">Select a monitoring station marker on the map to inspect its real-time telemetry.</p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
