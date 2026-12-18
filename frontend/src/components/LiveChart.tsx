import React from 'react';
import { Reading } from '../types';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  AreaChart,
} from 'recharts';
import { Activity, Info, Zap } from 'lucide-react';

interface LiveChartProps {
  readings: Reading[];
  selectedStationId?: string;
  onStationSelect?: (stationId: string) => void;
  stationsList?: { station_id: string; station_name: string }[];
}

export const LiveChart: React.FC<LiveChartProps> = ({
  readings,
  selectedStationId,
  onStationSelect,
  stationsList = []
}) => {
  // Filter readings if station selected, otherwise take recent readings in chronological order
  const filteredReadings = selectedStationId
    ? readings.filter(r => r.station_id === selectedStationId)
    : readings;

  // Format data for Recharts (take recent 25 readings and order chronologically)
  const chartData = [...filteredReadings]
    .slice(0, 30)
    .reverse()
    .map((r) => {
      const timePart = r.timestamp.includes(' ')
        ? r.timestamp.split(' ')[1]
        : r.timestamp.slice(11, 19) || r.timestamp;

      return {
        id: r.id,
        time: timePart,
        depth: r.water_depth_mbgl,
        station: r.station_name,
        station_id: r.station_id,
        trend: r.trend,
        source: r.data_source,
      };
    });

  // Calculate min and max for clean Y-axis scale
  const depths = chartData.map(d => d.depth);
  const minDepth = depths.length > 0 ? Math.floor(Math.min(...depths) - 1) : 0;
  const maxDepth = depths.length > 0 ? Math.ceil(Math.max(...depths) + 1) : 30;

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col h-full">
      
      {/* Header with Title and Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-sky-50 text-sky-600 rounded-lg border border-sky-100">
              <Activity className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              Live Groundwater-Level Telemetry
            </h3>
            <span className="flex items-center space-x-1 px-2 py-0.5 bg-cyan-50 text-cyan-700 border border-cyan-200 rounded-full text-[10px] font-semibold">
              <Zap className="w-3 h-3 text-cyan-500 fill-cyan-500 animate-pulse" />
              <span>Real-Time Stream</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Unit: metres below ground level (m bgl). Higher values indicate a deeper water table.
          </p>
        </div>

        {/* Optional Station Filter */}
        {onStationSelect && stationsList.length > 0 && (
          <div className="flex items-center space-x-2">
            <label className="text-xs font-medium text-slate-500">Filter Station:</label>
            <select
              value={selectedStationId || ''}
              onChange={(e) => onStationSelect(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="">All Telemetry Stream</option>
              {stationsList.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Chart Canvas */}
      <div className="w-full h-64 sm:h-72 mt-4">
        {chartData.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
            <Activity className="w-8 h-8 text-slate-300 animate-bounce mb-2" />
            <p className="text-sm font-medium">Awaiting live DWLR telemetry data...</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
              <defs>
                <linearGradient id="depthGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
              />
              <YAxis
                domain={[minDepth, maxDepth]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
                unit="m"
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white/95 backdrop-blur-sm p-3 border border-slate-200 rounded-xl shadow-lg text-xs">
                        <div className="flex items-center justify-between space-x-3 mb-1.5 border-b border-slate-100 pb-1">
                          <span className="font-bold text-slate-800">{data.station}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                            data.source === 'SIMULATED' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {data.source}
                          </span>
                        </div>
                        <div className="flex items-baseline space-x-1 my-1">
                          <span className="text-slate-500 font-medium">Water Depth:</span>
                          <span className="text-sm font-extrabold text-sky-700">{data.depth.toFixed(2)} m bgl</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                          <span>Trend: <strong className="capitalize text-slate-700">{data.trend}</strong></span>
                          <span>Time: {data.time}</span>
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
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#depthGradient)"
                isAnimationActive={false}
                dot={{ r: 3, fill: '#0284c7', strokeWidth: 1, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#0369a1', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Hydrogeological interpretation note */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center space-x-1.5">
          <Info className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>
            Real-time feed updates automatically via WebSocket without page refresh.
          </span>
        </div>
        <div className="hidden sm:flex items-center space-x-2 text-[11px]">
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>Real DWLR</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
            <span>Virtual DWLR</span>
          </span>
        </div>
      </div>

    </div>
  );
};
