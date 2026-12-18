import React, { useEffect, useMemo, useState } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatShortTime } from '../utils/format';

const LINE_COLORS = ['#0284c7', '#e11d48', '#059669', '#d97706', '#7c3aed'];

export default function TrendAnalysisView({ stations = [], liveTick }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [seriesMap, setSeriesMap] = useState({});

  useEffect(() => {
    if (selectedIds.length === 0 && stations.length > 0) {
      setSelectedIds([stations[0].station_id]);
    }
  }, [stations, selectedIds.length]);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setSeriesMap({});
      return;
    }

    let active = true;
    const params = new URLSearchParams();
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';

    Promise.all(
      selectedIds.map((id) =>
        fetch(`/api/stations/${encodeURIComponent(id)}/readings${qs}`)
          .then((r) => r.json())
          .then((data) => ({ id, readings: data.readings || [] }))
          .catch(() => ({ id, readings: [] }))
      )
    ).then((results) => {
      if (!active) return;
      const next = {};
      for (const item of results) {
        next[item.id] = item.readings;
      }
      setSeriesMap(next);
    });

    return () => {
      active = false;
    };
  }, [selectedIds, startDate, endDate, liveTick]);

  const toggleStation = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const chartData = useMemo(() => {
    const timeBuckets = new Map();
    for (const id of selectedIds) {
      const list = seriesMap[id] || [];
      for (const r of list) {
        const label = formatShortTime(r.observed_at);
        if (!timeBuckets.has(r.observed_at)) {
          timeBuckets.set(r.observed_at, { rawTime: r.observed_at, time: label });
        }
        timeBuckets.get(r.observed_at)[id] = Number(r.depth_m_bgl);
      }
    }
    return Array.from(timeBuckets.values()).sort((a, b) =>
      a.rawTime.localeCompare(b.rawTime)
    );
  }, [seriesMap, selectedIds]);

  const primaryId = selectedIds[0];
  const primaryStation = stations.find((s) => s.station_id === primaryId);
  const primaryReadings = seriesMap[primaryId] || [];

  const explanation = useMemo(() => {
    if (primaryReadings.length < 2) {
      return 'Select a station with at least two observations to generate a trend explanation.';
    }
    const first = Number(primaryReadings[0].depth_m_bgl);
    const last = Number(primaryReadings[primaryReadings.length - 1].depth_m_bgl);
    const diff = last - first;
    if (diff >= 0.05) {
      return `Groundwater depth at ${primaryStation?.station_name || primaryId} has increased by ${diff.toFixed(2)} m bgl (from ${first.toFixed(2)} to ${last.toFixed(2)} m bgl), indicating that the water table has become deeper.`;
    }
    if (diff <= -0.05) {
      return `Groundwater depth at ${primaryStation?.station_name || primaryId} has decreased by ${Math.abs(diff).toFixed(2)} m bgl (from ${first.toFixed(2)} to ${last.toFixed(2)} m bgl), indicating that the water table has risen and conditions are improving.`;
    }
    return `Groundwater depth at ${primaryStation?.station_name || primaryId} has remained relatively stable around ${last.toFixed(2)} m bgl.`;
  }, [primaryReadings, primaryStation, primaryId]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Groundwater Trend Analysis</h1>
          <p className="page-subtitle">
            Compare monitoring stations over time · Auto-updates when live readings arrive
          </p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-header">
          <div className="controls-bar" style={{ width: '100%', justifyContent: 'space-between' }}>
            <div className="controls-bar">
              <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                Primary Station:{' '}
                <select
                  className="select"
                  value={primaryId || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedIds((prev) => [val, ...prev.filter((x) => x !== val)].slice(0, 4));
                  }}
                >
                  {stations.map((s) => (
                    <option key={s.station_id} value={s.station_id}>
                      {s.station_name} ({s.district}) — {s.data_source}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                From:{' '}
                <input
                  type="date"
                  className="input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>

              <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                To:{' '}
                <input
                  type="date"
                  className="input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </label>

              {(startDate || endDate) && (
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  Clear Dates
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '0.45rem' }}>
            Compare up to 4 stations:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {stations.map((s) => {
              const active = selectedIds.includes(s.station_id);
              return (
                <button
                  key={s.station_id}
                  type="button"
                  onClick={() => toggleStation(s.station_id)}
                  className={`btn ${active ? 'btn-primary' : 'btn-outline'}`}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                >
                  {s.station_name} ({s.data_source})
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ width: '100%', height: '370px' }}>
          <ResponsiveContainer>
            <LineChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={['auto', 'auto']}
                label={{
                  value: 'Depth (m bgl)',
                  angle: -90,
                  position: 'insideLeft',
                  style: { fontSize: 11, fill: '#475569' },
                }}
              />
              <Tooltip
                formatter={(value, name) => {
                  const st = stations.find((s) => s.station_id === name);
                  return [
                    `${Number(value).toFixed(2)} m bgl`,
                    st ? `${st.station_name} (${st.data_source})` : name,
                  ];
                }}
              />
              <Legend
                formatter={(val) => {
                  const st = stations.find((s) => s.station_id === val);
                  return st ? `${st.station_name} (${st.data_source})` : val;
                }}
              />
              {selectedIds.map((id, idx) => (
                <Line
                  key={id}
                  type="monotone"
                  dataKey={id}
                  stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="callout" style={{ marginTop: '1rem' }}>
          <TrendingUp size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>Trend Interpretation:</strong> {explanation}
          </div>
        </div>
      </div>

      <div className="callout">
        <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          Note: Real and simulated stations are always tagged with their <code>REAL</code> or{' '}
          <code>SIMULATED</code> source label so demonstration data is never confused with actual
          government DWLR observations.
        </div>
      </div>
    </div>
  );
}
