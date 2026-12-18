import React, { useEffect, useMemo, useState } from 'react';
import { Info, PlusCircle, Search, Trash2, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatShortTime,
  formatTimestamp,
  sourceBadgeClass,
  trendBadgeClass,
} from '../utils/format';

export default function StationsView({ stations = [], liveTick, isAdmin = false, token = '', onStationAdded }) {
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [stationReadings, setStationReadings] = useState([]);
  const [loadingReadings, setLoadingReadings] = useState(false);
  const [thresholdInput, setThresholdInput] = useState('');
  const [thresholdMsg, setThresholdMsg] = useState('');

  // Admin Add Station form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStation, setNewStation] = useState({
    station_id: '',
    station_name: '',
    district: '',
    latitude: '',
    longitude: '',
    initial_depth_m_bgl: '',
    critical_depth_m_bgl: '18.0',
    data_source: 'SIMULATED',
  });
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');
  const [addSuccess, setAddSuccess] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const districts = useMemo(() => {
    const set = new Set(stations.map((s) => s.district));
    return ['ALL', ...Array.from(set).sort()];
  }, [stations]);

  const filteredStations = useMemo(() => {
    return stations.filter((s) => {
      if (districtFilter !== 'ALL' && s.district !== districtFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          s.station_id.toLowerCase().includes(q) ||
          s.station_name.toLowerCase().includes(q) ||
          s.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stations, districtFilter, search]);

  useEffect(() => {
    if (!selectedId && filteredStations.length > 0) {
      setSelectedId(filteredStations[0].station_id);
    }
  }, [filteredStations, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoadingReadings(true);
    fetch(`/api/stations/${encodeURIComponent(selectedId)}/readings`)
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.readings)) {
          setStationReadings(data.readings);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingReadings(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, liveTick]);

  const selectedStation = stations.find((s) => s.station_id === selectedId);

  useEffect(() => {
    if (selectedStation) {
      setThresholdInput(String(selectedStation.critical_depth_m_bgl ?? 18));
      setThresholdMsg('');
    }
  }, [selectedStation?.station_id, selectedStation?.critical_depth_m_bgl]);

  const handleSaveThreshold = async () => {
    const val = parseFloat(thresholdInput);
    if (Number.isNaN(val) || val < 1 || val > 500) {
      setThresholdMsg('Enter 1–500 m bgl');
      return;
    }
    try {
      const res = await fetch(
        `/api/stations/${encodeURIComponent(selectedStation.station_id)}/threshold`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ critical_depth_m_bgl: val }),
        }
      );
      if (!res.ok) {
        const d = await res.json();
        setThresholdMsg(d.detail || 'Failed');
      } else {
        setThresholdMsg('Saved!');
      }
    } catch (err) {
      setThresholdMsg(err.message);
    }
  };

  const handleAddStation = async (e) => {
    e.preventDefault();
    setAddError('');
    setAddSuccess('');
    const lat = parseFloat(newStation.latitude);
    const lon = parseFloat(newStation.longitude);
    const crit = parseFloat(newStation.critical_depth_m_bgl || '18');
    const initDepth =
      newStation.initial_depth_m_bgl.trim() === ''
        ? null
        : parseFloat(newStation.initial_depth_m_bgl);

    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      setAddError('Latitude must be between -90 and 90.');
      return;
    }
    if (Number.isNaN(lon) || lon < -180 || lon > 180) {
      setAddError('Longitude must be between -180 and 180.');
      return;
    }
    if (initDepth !== null && (Number.isNaN(initDepth) || initDepth < 0 || initDepth > 500)) {
      setAddError('Initial depth must be between 0 and 500 m bgl.');
      return;
    }

    setAddLoading(true);
    try {
      const res = await fetch('/api/stations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          station_id: newStation.station_id.trim().toUpperCase(),
          station_name: newStation.station_name.trim(),
          district: newStation.district.trim(),
          latitude: lat,
          longitude: lon,
          initial_depth_m_bgl: initDepth,
          critical_depth_m_bgl: Number.isNaN(crit) ? 18.0 : crit,
          data_source: newStation.data_source,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.detail || 'Failed to add station.');
      } else {
        setAddSuccess(`Station ${data.station.station_id} added!`);
        setSelectedId(data.station.station_id);
        setNewStation({
          station_id: '',
          station_name: '',
          district: '',
          latitude: '',
          longitude: '',
          initial_depth_m_bgl: '',
          critical_depth_m_bgl: '18.0',
          data_source: 'SIMULATED',
        });
        setShowAddForm(false);
        if (onStationAdded) onStationAdded();
      }
    } catch (err) {
      setAddError(`Network error: ${err.message}`);
    } finally {
      setAddLoading(false);
    }
  };

  const handleDeleteStation = async (e, station) => {
    e.stopPropagation();
    setAddError('');
    setAddSuccess('');
    setDeletingId(station.station_id);
    try {
      const res = await fetch(
        `/api/stations/${encodeURIComponent(station.station_id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.detail || 'Failed to remove station.');
      } else {
        setAddSuccess(`Station ${station.station_id} removed.`);
        setConfirmDeleteId(null);
        if (selectedId === station.station_id) {
          setSelectedId(null);
        }
        if (onStationAdded) onStationAdded();
      }
    } catch (err) {
      setAddError(`Network error: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const chartData = useMemo(
    () =>
      stationReadings.map((r) => ({
        time: formatShortTime(r.observed_at),
        depth: Number(r.depth_m_bgl),
        source: r.data_source,
      })),
    [stationReadings]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">DWLR Monitoring Stations</h1>
          <p className="page-subtitle">
            Search, filter by district, and inspect historical groundwater observations
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            className={`btn ${showAddForm ? 'btn-outline' : 'btn-primary'}`}
            onClick={() => {
              setShowAddForm((v) => !v);
              setAddError('');
            }}
          >
            {showAddForm ? <X size={16} /> : <PlusCircle size={16} />}
            {showAddForm ? 'Close Form' : 'Add Station'}
          </button>
        )}
      </div>

      {addSuccess && (
        <div className="alert-item success" style={{ marginBottom: '1rem' }}>
          <div className="alert-msg">{addSuccess}</div>
        </div>
      )}

      {isAdmin && showAddForm && (
        <div className="card" style={{ marginBottom: '1.25rem', borderColor: '#7dd3fc' }}>
          <div className="card-header">
            <h2 className="card-title">
              <PlusCircle size={18} color="#0284c7" />
              Add New DWLR Monitoring Station (Admin)
            </h2>
          </div>

          <form onSubmit={handleAddStation}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '0.75rem',
                marginBottom: '0.9rem',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Station ID *
                </label>
                <input
                  required
                  className="input"
                  placeholder="DWLR-MP-VDS-15"
                  value={newStation.station_id}
                  onChange={(e) => setNewStation({ ...newStation, station_id: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Station Name *
                </label>
                <input
                  required
                  className="input"
                  placeholder="Vidisha Betwa DWLR"
                  value={newStation.station_name}
                  onChange={(e) => setNewStation({ ...newStation, station_name: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  District *
                </label>
                <input
                  required
                  className="input"
                  placeholder="Vidisha"
                  value={newStation.district}
                  onChange={(e) => setNewStation({ ...newStation, district: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Latitude *
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  className="input"
                  placeholder="23.5251"
                  value={newStation.latitude}
                  onChange={(e) => setNewStation({ ...newStation, latitude: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Longitude *
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  className="input"
                  placeholder="77.8081"
                  value={newStation.longitude}
                  onChange={(e) => setNewStation({ ...newStation, longitude: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Initial Depth (m bgl)
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="11.40"
                  value={newStation.initial_depth_m_bgl}
                  onChange={(e) => setNewStation({ ...newStation, initial_depth_m_bgl: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Critical Limit (m bgl)
                </label>
                <input
                  type="number"
                  step="0.5"
                  className="input"
                  value={newStation.critical_depth_m_bgl}
                  onChange={(e) => setNewStation({ ...newStation, critical_depth_m_bgl: e.target.value })}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Data Source
                </label>
                <select
                  className="select"
                  value={newStation.data_source}
                  onChange={(e) => setNewStation({ ...newStation, data_source: e.target.value })}
                >
                  <option value="SIMULATED">SIMULATED</option>
                  <option value="REAL">REAL</option>
                </select>
              </div>
            </div>

            {addError && (
              <div className="alert-item danger" style={{ marginBottom: '0.75rem' }}>
                <div className="alert-msg">{addError}</div>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={addLoading}>
              <PlusCircle size={16} />
              {addLoading ? 'Saving Station...' : 'Save Monitoring Station'}
            </button>
          </form>
        </div>
      )}

      <div className="callout" style={{ marginBottom: '1.25rem' }}>
        <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Understanding m bgl:</strong> Groundwater depth is measured in{' '}
          <strong>metres below ground level (m bgl)</strong>. Higher m bgl means the water table is
          deeper (declining), while lower m bgl means the water table is closer to the surface
          (improving).
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <div className="controls-bar" style={{ width: '100%', justifyContent: 'space-between' }}>
            <div className="controls-bar">
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#64748b',
                  }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: '2.1rem', minWidth: '240px' }}
                  placeholder="Search station ID or name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="select"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
              >
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d === 'ALL' ? 'All Districts' : d}
                  </option>
                ))}
              </select>
            </div>
            <span className="card-desc">
              Showing {filteredStations.length} of {stations.length} stations
            </span>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Station ID</th>
                <th>Station Name</th>
                <th>District</th>
                <th>Latest Depth</th>
                <th>Critical Limit</th>
                <th>Last Updated</th>
                <th>Current Trend</th>
                <th>Data Source</th>
                {isAdmin && <th style={{ minWidth: '132px', textAlign: 'center' }}>Remove</th>}
              </tr>
            </thead>
            <tbody>
              {filteredStations.map((st) => (
                <tr
                  key={st.station_id}
                  className={`clickable ${st.station_id === selectedId ? 'selected-row' : ''}`}
                  onClick={() => setSelectedId(st.station_id)}
                >
                  <td>
                    <code>{st.station_id}</code>
                  </td>
                  <td style={{ fontWeight: 600 }}>{st.station_name}</td>
                  <td>{st.district}</td>
                  <td style={{ fontWeight: 700, color: '#0369a1' }}>
                    {st.latest_depth_m_bgl !== null && st.latest_depth_m_bgl !== undefined
                      ? `${Number(st.latest_depth_m_bgl).toFixed(2)} m bgl`
                      : '—'}
                  </td>
                  <td>
                    <span
                      style={{
                        fontWeight: 600,
                        color:
                          st.latest_depth_m_bgl >= (st.critical_depth_m_bgl ?? 18)
                            ? '#e11d48'
                            : '#475569',
                      }}
                    >
                      {Number(st.critical_depth_m_bgl ?? 18).toFixed(1)} m
                    </span>
                  </td>
                  <td>{formatTimestamp(st.last_updated)}</td>
                  <td>
                    <span className={trendBadgeClass(st.trend)}>{st.trend}</span>
                  </td>
                  <td>
                    <span className={sourceBadgeClass(st.data_source)}>{st.data_source}</span>
                  </td>
                  {isAdmin && (
                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      {confirmDeleteId === st.station_id ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            disabled={deletingId === st.station_id}
                            onClick={(e) => handleDeleteStation(e, st)}
                            style={{
                              padding: '0.28rem 0.55rem',
                              borderRadius: '7px',
                              border: 'none',
                              background: '#e11d48',
                              color: '#ffffff',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {deletingId === st.station_id ? '...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === st.station_id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            style={{
                              padding: '0.28rem 0.5rem',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#475569',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(st.station_id);
                          }}
                          title={`Remove ${st.station_name}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.35rem 0.5rem',
                            borderRadius: '8px',
                            border: '1px solid #fecdd3',
                            background: '#fff1f2',
                            color: '#e11d48',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {filteredStations.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 9 : 8} style={{ textAlign: 'center', color: '#64748b' }}>
                    No matching stations found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedStation && (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">{selectedStation.station_name} — Groundwater Graph</h2>
                <p className="card-desc">
                  {selectedStation.station_id} · {selectedStation.district} District
                </p>
              </div>
              <span className={sourceBadgeClass(selectedStation.data_source)}>
                {selectedStation.data_source}
              </span>
            </div>
            {isAdmin && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.85rem',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '10px',
                  background: '#f8fdff',
                  border: '1px solid #bae6fd',
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0369a1' }}>
                  Critical Depth Limit (m bgl):
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="500"
                  className="input"
                  style={{ width: '95px', padding: '0.35rem 0.55rem' }}
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.38rem 0.75rem', fontSize: '0.8rem' }}
                  onClick={handleSaveThreshold}
                >
                  Save Limit
                </button>
                {thresholdMsg && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#059669' }}>
                    {thresholdMsg}
                  </span>
                )}
              </div>
            )}
            <div style={{ width: '100%', height: '290px' }}>
              <ResponsiveContainer>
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
                  />
                  <Line
                    type="monotone"
                    dataKey="depth"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#06b6d4' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Historical Readings</h2>
                <p className="card-desc">
                  {loadingReadings ? 'Loading...' : `${stationReadings.length} observations`}
                </p>
              </div>
            </div>
            <div className="table-wrap" style={{ maxHeight: '290px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Observation Time</th>
                    <th>Depth (m bgl)</th>
                    <th>Trend</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {[...stationReadings].reverse().map((r) => (
                    <tr key={r.id}>
                      <td>{formatTimestamp(r.observed_at)}</td>
                      <td style={{ fontWeight: 700 }}>{Number(r.depth_m_bgl).toFixed(2)}</td>
                      <td>
                        <span className={trendBadgeClass(r.trend)}>{r.trend}</span>
                      </td>
                      <td>
                        <span className={sourceBadgeClass(r.data_source)}>{r.data_source}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
