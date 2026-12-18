import React from 'react';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import { formatTimestamp, sourceBadgeClass, trendBadgeClass } from '../utils/format';

const MP_CENTER = [23.4733, 77.9479];

function createStationIcon(trend, dataSource) {
  const color =
    trend === 'DECLINING' ? '#e11d48' : trend === 'IMPROVING' ? '#059669' : '#0284c7';
  const isSimulated = dataSource !== 'REAL';

  const html = `
    <div style="
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: ${color};
      border: ${isSimulated ? '3px dashed #f59e0b' : '3px solid #ffffff'};
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 10px;
      font-weight: 700;
    ">${isSimulated ? 'S' : 'R'}</div>
  `;

  return L.divIcon({
    html,
    className: 'custom-dwlr-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

export default function GroundwaterMap({ stations = [], height = '380px', onSelectStation }) {
  return (
    <div>
      <div className="map-box" style={{ height }}>
        <MapContainer
          center={MP_CENTER}
          zoom={6}
          style={{ width: '100%', height: '100%' }}
          scrollWheelZoom={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {stations.map((st) => (
            <Marker
              key={st.station_id}
              position={[st.latitude, st.longitude]}
              icon={createStationIcon(st.trend, st.data_source)}
              eventHandlers={{
                click: () => {
                  if (onSelectStation) onSelectStation(st);
                },
              }}
            >
              <Popup>
                <div style={{ minWidth: '210px', fontFamily: 'Inter, sans-serif' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '2px' }}>
                    {st.station_name}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginBottom: '8px' }}>
                    {st.station_id} · {st.district} District
                  </div>
                  <div style={{ fontSize: '0.84rem', marginBottom: '4px' }}>
                    <strong>Latest Depth:</strong>{' '}
                    {st.latest_depth_m_bgl !== null && st.latest_depth_m_bgl !== undefined
                      ? `${Number(st.latest_depth_m_bgl).toFixed(2)} m bgl`
                      : '—'}
                  </div>
                  <div style={{ fontSize: '0.8rem', marginBottom: '6px', color: '#475569' }}>
                    <strong>Last Observed:</strong> {formatTimestamp(st.last_updated)}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span className={trendBadgeClass(st.trend)}>{st.trend}</span>
                    <span className={sourceBadgeClass(st.data_source)}>{st.data_source}</span>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <div
        style={{
          display: 'flex',
          gap: '1rem',
          flexWrap: 'wrap',
          marginTop: '0.65rem',
          fontSize: '0.78rem',
          color: '#475569',
        }}
      >
        <span>
          <strong style={{ color: '#059669' }}>●</strong> Improving Trend
        </span>
        <span>
          <strong style={{ color: '#e11d48' }}>●</strong> Declining Trend
        </span>
        <span>
          <strong style={{ color: '#0284c7' }}>●</strong> Stable Trend
        </span>
        <span>
          <strong>Dashed Amber Ring (S):</strong> Simulated Virtual Station
        </span>
        <span>
          <strong>Solid White Ring (R):</strong> Real DWLR Station
        </span>
      </div>
    </div>
  );
}
