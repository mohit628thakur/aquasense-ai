import React, { useState } from 'react';
import { Reading } from '../types';
import { 
  Table, 
  Search, 
  Filter, 
  TrendingDown, 
  TrendingUp, 
  Minus, 
  Radio, 
  Clock,
  Sparkles,
  Database
} from 'lucide-react';

interface RecentObservationsTableProps {
  readings: Reading[];
  latestReadingId?: number;
}

export const RecentObservationsTable: React.FC<RecentObservationsTableProps> = ({
  readings,
  latestReadingId
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'REAL' | 'SIMULATED'>('ALL');
  const [districtFilter, setDistrictFilter] = useState('');

  // Extract unique districts
  const districts = Array.from(new Set(readings.map(r => r.district))).filter(Boolean).sort();

  // Filtered readings (keep top 100 max)
  const filteredReadings = readings
    .slice(0, 100)
    .filter(r => {
      const matchesSearch = 
        r.station_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.station_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.district.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesSource = sourceFilter === 'ALL' || r.data_source === sourceFilter;
      const matchesDistrict = !districtFilter || r.district === districtFilter;

      return matchesSearch && matchesSource && matchesDistrict;
    });

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
      
      {/* Table Title and Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-100 gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-sky-50 text-sky-600 rounded-lg border border-sky-100">
              <Table className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              Recent Groundwater Observations
            </h3>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-full border border-slate-200">
              Latest {filteredReadings.length} of 100
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time DWLR observations streamed directly from telemetry sensors & simulator.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search station or district..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500 w-44 sm:w-52"
            />
          </div>

          {/* District Filter */}
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="">All Districts</option>
            {districts.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {/* Data Source Filter */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium border border-slate-200">
            <button
              onClick={() => setSourceFilter('ALL')}
              className={`px-2 py-1 rounded-md transition ${sourceFilter === 'ALL' ? 'bg-white text-slate-800 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'}`}
            >
              All
            </button>
            <button
              onClick={() => setSourceFilter('REAL')}
              className={`px-2 py-1 rounded-md transition ${sourceFilter === 'REAL' ? 'bg-white text-emerald-700 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Real
            </button>
            <button
              onClick={() => setSourceFilter('SIMULATED')}
              className={`px-2 py-1 rounded-md transition ${sourceFilter === 'SIMULATED' ? 'bg-white text-amber-700 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Simulated
            </button>
          </div>

        </div>
      </div>

      {/* Observations Table */}
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-3">Station ID</th>
              <th className="py-2.5 px-3">Station Name</th>
              <th className="py-2.5 px-3">District</th>
              <th className="py-2.5 px-3 text-right">Groundwater Depth</th>
              <th className="py-2.5 px-3">Observation Time</th>
              <th className="py-2.5 px-3 text-center">Trend</th>
              <th className="py-2.5 px-3 text-center">Data Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredReadings.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  No groundwater observations found matching the criteria.
                </td>
              </tr>
            ) : (
              filteredReadings.map((reading) => {
                const isLatest = reading.id === latestReadingId;
                
                return (
                  <tr
                    key={reading.id}
                    className={`transition-colors duration-200 ${
                      isLatest 
                        ? 'bg-sky-50/90 font-semibold text-slate-900 animate-pulse' 
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Station ID */}
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                      {reading.station_id}
                    </td>

                    {/* Station Name */}
                    <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                      {reading.station_name}
                    </td>

                    {/* District */}
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {reading.district}
                    </td>

                    {/* Groundwater Depth */}
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <span className="font-extrabold text-sky-800 text-sm">
                        {reading.water_depth_mbgl.toFixed(2)}
                      </span>
                      <span className="text-[11px] text-slate-500 font-semibold ml-1">
                        m bgl
                      </span>
                    </td>

                    {/* Observation Time */}
                    <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                      {reading.timestamp}
                    </td>

                    {/* Trend */}
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {reading.trend === 'improving' ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                          <TrendingUp className="w-3 h-3 text-emerald-600" />
                          <span>Improving</span>
                        </span>
                      ) : reading.trend === 'declining' ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-[10px] font-bold">
                          <TrendingDown className="w-3 h-3 text-rose-600" />
                          <span>Declining</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-full text-[10px] font-bold">
                          <Minus className="w-3 h-3 text-sky-600" />
                          <span>Stable</span>
                        </span>
                      )}
                    </td>

                    {/* Data Source Badge */}
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {reading.data_source === 'SIMULATED' ? (
                        <span 
                          title="Generated from virtual DWLR sensor simulator"
                          className="inline-flex items-center space-x-1 px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-md text-[10px] font-bold uppercase tracking-wider"
                        >
                          <Radio className="w-2.5 h-2.5 text-amber-600 animate-pulse" />
                          <span>SIMULATED</span>
                        </span>
                      ) : (
                        <span 
                          title="Calibrated observation from state DWLR telemetry"
                          className="inline-flex items-center space-x-1 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md text-[10px] font-bold uppercase tracking-wider"
                        >
                          <Database className="w-2.5 h-2.5 text-emerald-600" />
                          <span>REAL</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Info */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
        <div className="flex items-center space-x-2">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>New observations arrive automatically via WebSocket. Buffer maintains latest 100 entries.</span>
        </div>
        <div className="font-semibold text-slate-600">
          Unit: metres below ground level (m bgl)
        </div>
      </div>

    </div>
  );
};
