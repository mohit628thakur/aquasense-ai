import React, { useState, useEffect } from 'react';
import { Station, Reading, NavTab } from '../types';
import { 
  Activity, 
  Search, 
  Filter, 
  TrendingDown, 
  TrendingUp, 
  Minus, 
  Radio, 
  Database, 
  Clock, 
  Calendar, 
  ChevronRight, 
  X,
  Droplet,
  Info,
  ArrowUpRight
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface MonitoringPageProps {
  stations: Station[];
  initialSelectedStation?: Station | null;
  onNavigateTab: (tab: NavTab) => void;
  onSelectStationForTrends: (station: Station) => void;
}

export const MonitoringPage: React.FC<MonitoringPageProps> = ({
  stations,
  initialSelectedStation,
  onNavigateTab,
  onSelectStationForTrends,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [trendFilter, setTrendFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [activeStation, setActiveStation] = useState<Station | null>(initialSelectedStation || stations[0] || null);

  // Historical readings for active selected station
  const [stationReadings, setStationReadings] = useState<Reading[]>([]);
  const [isLoadingReadings, setIsLoadingReadings] = useState(false);

  // Sync initial selection
  useEffect(() => {
    if (initialSelectedStation) {
      setActiveStation(initialSelectedStation);
    }
  }, [initialSelectedStation]);

  // Fetch station historical readings when activeStation changes
  useEffect(() => {
    if (!activeStation) return;

    let isMounted = true;
    setIsLoadingReadings(true);

    fetch(`/api/stations/${activeStation.station_id}/readings?limit=150`)
      .then(res => res.json())
      .then(data => {
        if (isMounted && data.readings) {
          setStationReadings(data.readings);
        }
      })
      .catch(err => {
        console.error("Failed to load station readings:", err);
      })
      .finally(() => {
        if (isMounted) setIsLoadingReadings(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeStation?.station_id, activeStation?.latest_depth_mbgl]);

  // Unique districts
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

  // Chart data for selected station
  const chartData = [...stationReadings].map(r => {
    const dateLabel = r.timestamp.includes(' ') ? r.timestamp.split(' ')[0] : r.timestamp;
    return {
      date: dateLabel,
      timestamp: r.timestamp,
      depth: r.water_depth_mbgl,
      trend: r.trend
    };
  });

  const depths = chartData.map(d => d.depth);
  const minDepth = depths.length > 0 ? Math.floor(Math.min(...depths) - 1) : 0;
  const maxDepth = depths.length > 0 ? Math.ceil(Math.max(...depths) + 1) : 30;

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800">
            Groundwater Monitoring Stations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time DWLR network directory across districts in Madhya Pradesh.
          </p>
        </div>

        {/* Important notice required by prompt */}
        <div className="flex items-center space-x-2 px-3 py-1.5 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-800 font-medium">
          <Info className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            <strong>Important:</strong> Unit is <strong>m bgl</strong> (metres below ground level). Higher values indicate a deeper water table.
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
        
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by ID, station name, or district..."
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
          <option value="improving">Improving</option>
          <option value="declining">Declining</option>
          <option value="stable">Stable</option>
        </select>

        {/* Source Filter */}
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="">All Sources</option>
          <option value="REAL">REAL (CGWB)</option>
          <option value="SIMULATED">SIMULATED (Virtual)</option>
        </select>

        <span className="text-xs text-slate-500 font-semibold ml-auto">
          {filteredStations.length} Stations Found
        </span>
      </div>

      {/* Main Grid: Stations List (Left 5 cols) + Selected Station Detail (Right 7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Stations List Column (5 cols) */}
        <div className="lg:col-span-5 space-y-3 max-h-[750px] overflow-y-auto pr-1 custom-scrollbar">
          {filteredStations.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-400">
              No monitoring stations found matching filters.
            </div>
          ) : (
            filteredStations.map((station) => {
              const isSelected = activeStation?.station_id === station.station_id;
              
              return (
                <div
                  key={station.station_id}
                  onClick={() => setActiveStation(station)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all duration-150 relative overflow-hidden ${
                    isSelected
                      ? 'bg-sky-50/90 border-sky-400 shadow-sm ring-2 ring-sky-500/20'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-[11px] font-bold text-slate-600">
                          {station.station_id}
                        </span>
                        <span className={`px-2 py-0.2 rounded-md text-[9px] font-bold uppercase tracking-wider ${
                          station.data_source === 'SIMULATED'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}>
                          {station.data_source}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-800 mt-1">
                        {station.station_name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        District: <strong className="text-slate-700">{station.district}</strong>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-base font-extrabold text-sky-800">
                        {station.latest_depth_mbgl.toFixed(2)}
                      </div>
                      <span className="text-[10px] font-bold text-sky-900 bg-sky-100 px-1.5 py-0.2 rounded">
                        m bgl
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 mt-2">
                    <span className={`inline-flex items-center space-x-1 font-bold text-[11px] capitalize ${
                      station.trend === 'improving' ? 'text-emerald-600' :
                      station.trend === 'declining' ? 'text-rose-600' : 'text-sky-600'
                    }`}>
                      {station.trend === 'improving' && <TrendingUp className="w-3.5 h-3.5" />}
                      {station.trend === 'declining' && <TrendingDown className="w-3.5 h-3.5" />}
                      {station.trend === 'stable' && <Minus className="w-3.5 h-3.5" />}
                      <span>{station.trend}</span>
                    </span>

                    <span className="text-[10px] text-slate-400 font-mono">
                      Updated: {station.last_updated.split(' ')[1] || station.last_updated}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selected Station Inspection Panel (7 cols) */}
        <div className="lg:col-span-7">
          {activeStation ? (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
              
              {/* Station Title & Source Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-xs font-bold text-slate-500">
                      {activeStation.station_id}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${
                      activeStation.data_source === 'SIMULATED'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}>
                      {activeStation.data_source === 'SIMULATED' ? 'SIMULATED (Virtual DWLR)' : 'REAL (CGWB Calibrated)'}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-800 mt-1">
                    {activeStation.station_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    District: <strong>{activeStation.district}</strong> • Aquifer: <strong>{activeStation.aquifer_type || 'Basalt'}</strong>
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => {
                      onSelectStationForTrends(activeStation);
                      onNavigateTab('trends');
                    }}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-xl text-xs font-bold border border-sky-200 transition"
                  >
                    <span>Compare in Trends</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Station Depth & Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] block">Current Depth</span>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl font-extrabold text-sky-800">
                      {activeStation.latest_depth_mbgl.toFixed(2)}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">m bgl</span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] block">Baseline Depth</span>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl font-extrabold text-slate-700">
                      {activeStation.baseline_depth_mbgl?.toFixed(2) || '--'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">m bgl</span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] block">Trend Direction</span>
                  <div className="mt-1">
                    <span className={`inline-flex items-center space-x-1 font-bold capitalize ${
                      activeStation.trend === 'improving' ? 'text-emerald-600' :
                      activeStation.trend === 'declining' ? 'text-rose-600' : 'text-sky-600'
                    }`}>
                      {activeStation.trend === 'improving' && <TrendingUp className="w-3.5 h-3.5" />}
                      {activeStation.trend === 'declining' && <TrendingDown className="w-3.5 h-3.5" />}
                      {activeStation.trend === 'stable' && <Minus className="w-3.5 h-3.5" />}
                      <span>{activeStation.trend}</span>
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="text-slate-400 text-[10px] block">Last Recorded</span>
                  <div className="font-mono text-xs text-slate-700 font-semibold mt-1.5 truncate">
                    {activeStation.last_updated.split(' ')[1] || activeStation.last_updated}
                  </div>
                </div>

              </div>

              {/* Station's Groundwater-Level Graph */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Station Historical Groundwater-Level Graph
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    {stationReadings.length} observations
                  </span>
                </div>

                <div className="h-60 w-full bg-slate-50/60 p-2 rounded-xl border border-slate-100">
                  {isLoadingReadings ? (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      Loading station hydrograph...
                    </div>
                  ) : chartData.length === 0 ? (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No historical readings available for this station yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="stGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                        <YAxis domain={[minDepth, maxDepth]} tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} unit="m" />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const d = payload[0].payload;
                              return (
                                <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-md text-xs">
                                  <div className="text-slate-400 text-[10px]">{d.timestamp}</div>
                                  <div className="font-extrabold text-sky-800 text-sm mt-0.5">
                                    {d.depth.toFixed(2)} m bgl
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="depth"
                          stroke="#0284c7"
                          strokeWidth={2}
                          fill="url(#stGrad)"
                          dot={false}
                          activeDot={{ r: 5, fill: '#0369a1' }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Station Historical Readings Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Station Historical Readings
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    Chronological DWLR log
                  </span>
                </div>

                <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl custom-scrollbar">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 sticky top-0 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Observation Time</th>
                        <th className="py-2 px-3 text-right">Depth (m bgl)</th>
                        <th className="py-2 px-3 text-center">Trend</th>
                        <th className="py-2 px-3 text-center">Data Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stationReadings.slice(0, 50).map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                            {r.timestamp}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-sky-800">
                            {r.water_depth_mbgl.toFixed(2)} m
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold capitalize ${
                              r.trend === 'improving' ? 'text-emerald-700 bg-emerald-50' :
                              r.trend === 'declining' ? 'text-rose-700 bg-rose-50' : 'text-sky-700 bg-sky-50'
                            }`}>
                              {r.trend}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                              {r.data_source}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-slate-400">
              Select a station on the left to inspect its historical data.
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
