import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Droplets,
  ExternalLink,
  MapPin,
  Radio,
  Search,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import GroundwaterMap from './GroundwaterMap';
import {
  formatShortTime,
  formatTimestamp,
  sourceBadgeClass,
  trendBadgeClass,
} from '../utils/format';

export default function DashboardView({ status, stations, readings, onNavigate }) {
  const [chartStationId, setChartStationId] = useState('ALL_LATEST');
  const [chartMode, setChartMode] = useState('area');
  const [chartLimit, setChartLimit] = useState(30);
  const [trendFilter, setTrendFilter] = useState('ALL');
  const [obsSearch, setObsSearch] = useState('');

  const latestReading = status?.latest_reading;
  const alerts = status?.alerts || [];
  const simConnected = Boolean(status?.simulator_connected);

  const selectedStation = useMemo(
    () => stations.find((s) => s.station_id === chartStationId) || null,
    [stations, chartStationId]
  );

  const filteredStations = useMemo(() => {
    if (trendFilter === 'ALL') return stations;
    return stations.filter((s) => s.trend === trendFilter);
  }, [stations, trendFilter]);

  const filteredAlerts = useMemo(() => {
    if (trendFilter === 'ALL') return alerts;
    return alerts.filter((a) => {
      const st = stations.find((s) => s.station_id === a.station_id);
      return st ? st.trend === trendFilter : true;
    });
  }, [alerts, stations, trendFilter]);

  const filteredReadings = useMemo(() => {
    const q = obsSearch.trim().toLowerCase();
    return readings
      .filter((r) => {
        if (trendFilter !== 'ALL' && r.trend !== trendFilter) return false;
        if (chartStationId !== 'ALL_LATEST' && r.station_id !== chartStationId) return false;
        if (q) {
          return (
            r.station_id.toLowerCase().includes(q) ||
            r.station_name.toLowerCase().includes(q) ||
            r.district.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 100);
  }, [readings, trendFilter, chartStationId, obsSearch]);

  const chartData = useMemo(() => {
    const sourceList =
      chartStationId === 'ALL_LATEST'
        ? readings.filter((r) => trendFilter === 'ALL' || r.trend === trendFilter).slice(0, chartLimit)
        : readings.filter((r) => r.station_id === chartStationId).slice(0, chartLimit);

    return [...sourceList]
      .reverse()
      .map((r) => ({
        time: formatShortTime(r.observed_at),
        depth: Number(r.depth_m_bgl),
        station: r.station_name,
        source: r.data_source,
      }));
  }, [readings, chartStationId, chartLimit, trendFilter]);

  const simulatorUrl =
    typeof window !== 'undefined' && window.location.port === '5173'
      ? `${window.location.protocol}//${window.location.hostname}:8000/simulator`
      : '/simulator';

  const handleFocusStation = (stationId) => {
    setChartStationId((prev) => (prev === stationId ? 'ALL_LATEST' : stationId));
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Groundwater Monitoring Dashboard</h1>
          <p className="page-subtitle">
            Real-time Digital Water Level Recorder (DWLR) overview · Latest update:{' '}
            <strong>{formatTimestamp(status?.last_system_update)}</strong>
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <a
            href={simulatorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline"
            style={{ textDecoration: 'none', fontSize: '0.85rem' }}
            title="Open the interactive animated DWLR borehole simulator"
          >
            <ExternalLink size={15} />
            Open DWLR Simulator
          </a>
          <div className={`sim-pill ${simConnected ? 'connected' : ''}`}>
            <span>{simConnected ? '🟢 LIVE SIMULATION CONNECTED' : '⚪ SIMULATOR OFFLINE'}</span>
          </div>
        </div>
      </div>

      {/* 4 Main Information Cards (Interactive) */}
      <div className="kpi-grid">
        <div
          className="card kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onNavigate?.('stations')}
          title="Click to open Monitoring Stations directory"
        >
          <div className="kpi-top">
            <span className="kpi-label">Total Monitoring Stations</span>
            <div className="kpi-icon">
              <Database size={20} />
            </div>
          </div>
          <div className="kpi-value">{status?.total_stations ?? stations.length}</div>
          <div className="kpi-foot">Madhya Pradesh DWLR network · View all →</div>
        </div>

        <div
          className="card kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => onNavigate?.('map')}
          title="Click to inspect stations on the Groundwater Map"
        >
          <div className="kpi-top">
            <span className="kpi-label">Active Stations</span>
            <div className="kpi-icon success">
              <Radio size={20} />
            </div>
          </div>
          <div className="kpi-value">{status?.active_stations ?? 0}</div>
          <div className="kpi-foot">Reporting observations · Open Map →</div>
        </div>

        <div
          className="card kpi-card"
          style={{
            cursor: latestReading ? 'pointer' : 'default',
            borderColor:
              latestReading && chartStationId === latestReading.station_id ? '#0284c7' : undefined,
          }}
          onClick={() => latestReading && handleFocusStation(latestReading.station_id)}
          title="Click to focus this station on the Live Graph"
        >
          <div className="kpi-top">
            <span className="kpi-label">Latest Groundwater Reading</span>
            <div className="kpi-icon">
              <Droplets size={20} />
            </div>
          </div>
          <div className="kpi-value">
            {latestReading ? `${Number(latestReading.depth_m_bgl).toFixed(2)} m bgl` : '—'}
          </div>
          <div className="kpi-foot">
            {latestReading ? (
              <>
                <span>{latestReading.station_name}</span>
                <span className={sourceBadgeClass(latestReading.data_source)}>
                  {latestReading.data_source}
                </span>
              </>
            ) : (
              'No observations yet'
            )}
          </div>
        </div>

        <div
          className="card kpi-card"
          style={{
            cursor: 'pointer',
            borderColor: trendFilter === 'DECLINING' ? '#e11d48' : undefined,
            background: trendFilter === 'DECLINING' ? '#fff1f2' : undefined,
          }}
          onClick={() => setTrendFilter((prev) => (prev === 'DECLINING' ? 'ALL' : 'DECLINING'))}
          title="Click to filter dashboard to declining stations only"
        >
          <div className="kpi-top">
            <span className="kpi-label">Stations Showing Declining Trends</span>
            <div className="kpi-icon danger">
              <TrendingDown size={20} />
            </div>
          </div>
          <div className="kpi-value">{status?.declining_stations ?? 0}</div>
          <div className="kpi-foot">
            {trendFilter === 'DECLINING'
              ? 'Filtered to declining · Click to reset'
              : 'Click to filter declining stations'}
          </div>
        </div>
      </div>

      {/* Interactive Cross-Filter Strip */}
      <div
        className="card"
        style={{
          marginBottom: '1.25rem',
          padding: '0.75rem 1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569', marginRight: '0.25rem' }}>
            Filter Trend:
          </span>
          {['ALL', 'DECLINING', 'IMPROVING', 'STABLE'].map((tf) => (
            <button
              key={tf}
              type="button"
              className={`btn ${trendFilter === tf ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '0.32rem 0.75rem', fontSize: '0.8rem' }}
              onClick={() => setTrendFilter(tf)}
            >
              {tf === 'ALL' ? 'All Trends' : tf}
            </button>
          ))}
        </div>

        {(selectedStation || trendFilter !== 'ALL' || obsSearch) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {selectedStation && (
              <span className="badge source-real" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                Focused: {selectedStation.station_name}
              </span>
            )}
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
              onClick={() => {
                setChartStationId('ALL_LATEST');
                setTrendFilter('ALL');
                setObsSearch('');
              }}
            >
              <X size={13} /> Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Live Graph + Alerts */}
      <div className="grid-3-2">
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
            <div>
              <h2 className="card-title">
                <Activity size={18} color="#0284c7" />
                Live Groundwater-Level Graph
              </h2>
              <p className="card-desc">
                Auto-updates via WebSocket · Depth in metres below ground level (m bgl)
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn ${chartMode === 'area' ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                onClick={() => setChartMode('area')}
              >
                Area
              </button>
              <button
                type="button"
                className={`btn ${chartMode === 'line' ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                onClick={() => setChartMode('line')}
              >
                Line
              </button>
              <select
                className="select"
                value={chartLimit}
                onChange={(e) => setChartLimit(Number(e.target.value))}
                style={{ padding: '0.35rem 0.55rem', fontSize: '0.8rem' }}
                title="Number of recent readings"
              >
                <option value={15}>Last 15</option>
                <option value={30}>Last 30</option>
                <option value={50}>Last 50</option>
              </select>
              <select
                className="select"
                value={chartStationId}
                onChange={(e) => setChartStationId(e.target.value)}
                style={{ maxWidth: '210px', fontSize: '0.82rem' }}
              >
                <option value="ALL_LATEST">All Stations (Recent {chartLimit})</option>
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name} ({s.data_source})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ width: '100%', height: '300px' }}>
            <ResponsiveContainer>
              {chartMode === 'area' ? (
                <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="depthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    domain={['auto', 'auto']}
                    label={{
                      value: 'm bgl',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontSize: 11, fill: '#475569' },
                    }}
                  />
                  <Tooltip
                    formatter={(value) => [`${Number(value).toFixed(2)} m bgl`, 'Depth']}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload
                        ? `${label} — ${payload[0].payload.station} (${payload[0].payload.source})`
                        : label
                    }
                  />
                  {selectedStation && (
                    <ReferenceLine
                      y={Number(selectedStation.critical_depth_m_bgl || 18)}
                      stroke="#e11d48"
                      strokeDasharray="4 4"
                      label={{
                        value: `Critical (${Number(selectedStation.critical_depth_m_bgl || 18).toFixed(1)} m)`,
                        position: 'insideTopRight',
                        fill: '#e11d48',
                        fontSize: 11,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="depth"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#depthGrad)"
                    dot={{ r: 3, fill: '#06b6d4' }}
                    activeDot={{ r: 6 }}
                  />
                </AreaChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    domain={['auto', 'auto']}
                    label={{
                      value: 'm bgl',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontSize: 11, fill: '#475569' },
                    }}
                  />
                  <Tooltip
                    formatter={(value) => [`${Number(value).toFixed(2)} m bgl`, 'Depth']}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload
                        ? `${label} — ${payload[0].payload.station} (${payload[0].payload.source})`
                        : label
                    }
                  />
                  {selectedStation && (
                    <ReferenceLine
                      y={Number(selectedStation.critical_depth_m_bgl || 18)}
                      stroke="#e11d48"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="depth"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#06b6d4' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <AlertTriangle size={18} color="#d97706" />
                System Alerts ({filteredAlerts.length})
              </h2>
              <p className="card-desc">
                Click any alert to inspect that station on the live graph
              </p>
            </div>
          </div>
          {filteredAlerts.length === 0 ? (
            <div className="callout">
              No matching alerts for the current filter.
            </div>
          ) : (
            <div className="alerts-list">
              {filteredAlerts.map((al) => (
                <div
                  key={al.id}
                  className={`alert-item ${al.severity}`}
                  style={{
                    cursor: 'pointer',
                    outline: chartStationId === al.station_id ? '2px solid #0284c7' : 'none',
                  }}
                  onClick={() => handleFocusStation(al.station_id)}
                  title="Click to focus this station on the live graph"
                >
                  <div className="alert-head">
                    <span>
                      {al.station_name} ({al.district})
                    </span>
                    <span className={sourceBadgeClass(al.data_source)}>{al.data_source}</span>
                  </div>
                  <div className="alert-msg">{al.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Map */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <MapPin size={18} color="#0284c7" />
              Interactive Groundwater Monitoring Map (Madhya Pradesh)
            </h2>
            <p className="card-desc">
              Showing {filteredStations.length} of {stations.length} stations · Click any marker to inspect depth, trend, and source
            </p>
          </div>
        </div>
        <GroundwaterMap stations={filteredStations} height="360px" />
      </div>

      {/* Recent Groundwater Observations (Latest 100) */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 className="card-title">
              Recent Groundwater Observations ({filteredReadings.length})
            </h2>
            <p className="card-desc">
              Click any row to focus that station on the live graph · New readings appear automatically
            </p>
          </div>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              color="#64748b"
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="input"
              placeholder="Search station or district..."
              value={obsSearch}
              onChange={(e) => setObsSearch(e.target.value)}
              style={{ paddingLeft: '2rem', minWidth: '220px', fontSize: '0.84rem' }}
            />
          </div>
        </div>
        <div className="table-wrap" style={{ maxHeight: '420px', overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Station ID</th>
                <th>Station Name</th>
                <th>District</th>
                <th>Groundwater Depth</th>
                <th>Observation Time</th>
                <th>Trend</th>
                <th>Data Source</th>
              </tr>
            </thead>
            <tbody>
              {filteredReadings.map((r) => (
                <tr
                  key={`${r.id}-${r.station_id}-${r.observed_at}`}
                  onClick={() => handleFocusStation(r.station_id)}
                  style={{
                    cursor: 'pointer',
                    background: chartStationId === r.station_id ? '#e0f2fe' : undefined,
                  }}
                  title="Click to focus this station on the live graph"
                >
                  <td>
                    <code>{r.station_id}</code>
                  </td>
                  <td style={{ fontWeight: 600 }}>{r.station_name}</td>
                  <td>{r.district}</td>
                  <td style={{ fontWeight: 700, color: '#0369a1' }}>
                    {Number(r.depth_m_bgl).toFixed(2)} m bgl
                  </td>
                  <td>{formatTimestamp(r.observed_at)}</td>
                  <td>
                    <span className={trendBadgeClass(r.trend)}>{r.trend}</span>
                  </td>
                  <td>
                    <span className={sourceBadgeClass(r.data_source)}>{r.data_source}</span>
                  </td>
                </tr>
              ))}
              {filteredReadings.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>
                    No matching observations found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
