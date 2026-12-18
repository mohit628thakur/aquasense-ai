import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Station } from '../types';
import { MapPin, Info, Compass, Layers } from 'lucide-react';

interface GroundwaterMapProps {
  stations: Station[];
  onSelectStation?: (station: Station) => void;
  selectedStationId?: string;
  heightClass?: string;
}

export const GroundwaterMap: React.FC<GroundwaterMapProps> = ({
  stations,
  onSelectStation,
  selectedStationId,
  heightClass = 'h-[340px] sm:h-[400px]'
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      // Madhya Pradesh center coordinates: ~23.25 N, 77.41 E
      const map = L.map(mapContainerRef.current, {
        center: [23.4733, 77.9479],
        zoom: 7,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      // CartoDB Positron clean map tiles (modern light theme suitable for SIH)
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 19,
      }).addTo(map);

      const markersGroup = L.layerGroup().addTo(map);
      markersLayerRef.current = markersGroup;
      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update Markers when stations or selectedStation changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    stations.forEach((station) => {
      const isSelected = selectedStationId === station.station_id;
      const isSimulated = station.data_source === 'SIMULATED';
      
      // Determine colors based on trend
      let markerColor = '#0284c7'; // Stable / Ocean
      let trendIcon = '—';
      let trendText = 'Stable';
      
      if (station.trend === 'improving') {
        markerColor = '#10b981'; // Green
        trendIcon = '▲';
        trendText = 'Improving';
      } else if (station.trend === 'declining') {
        markerColor = '#ef4444'; // Red / Rose
        trendIcon = '▼';
        trendText = 'Declining';
      }

      // Custom DivIcon
      const iconHtml = `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
          <div style="
            width: ${isSelected ? '36px' : '28px'};
            height: ${isSelected ? '36px' : '28px'};
            background: ${markerColor};
            border: 2.5px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 4px 10px rgba(0,0,0,0.25);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #ffffff;
            font-size: 11px;
            font-weight: bold;
            transition: transform 0.2s ease;
            ${isSelected ? 'transform: scale(1.15); outline: 3px solid #0284c7;' : ''}
          ">
            <span>${trendIcon}</span>
          </div>
          <span style="
            margin-top: 2px;
            background: rgba(15, 23, 42, 0.85);
            color: #ffffff;
            padding: 1px 5px;
            border-radius: 4px;
            font-size: 9px;
            font-weight: 600;
            white-space: nowrap;
            letter-spacing: 0.3px;
          ">
            ${isSimulated ? 'VIRTUAL' : 'REAL'}
          </span>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-dwlr-pin',
        html: iconHtml,
        iconSize: [36, 46],
        iconAnchor: [18, 23],
        popupAnchor: [0, -20],
      });

      const marker = L.marker([station.latitude, station.longitude], { icon: customIcon });

      // Rich popup matching requirement 5
      const popupHtml = `
        <div style="font-family: Inter, system-ui, sans-serif; padding: 14px; min-width: 230px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">
            <div>
              <div style="font-weight: 700; color: #0f172a; font-size: 13px; line-height: 1.3;">${station.station_name}</div>
              <div style="color: #64748b; font-size: 11px; margin-top: 2px;">District: <strong>${station.district}</strong></div>
            </div>
            <span style="
              font-size: 9px;
              font-weight: 800;
              padding: 2px 6px;
              border-radius: 4px;
              background: ${isSimulated ? '#fef3c7' : '#dcfce7'};
              color: ${isSimulated ? '#92400e' : '#166534'};
              border: 1px solid ${isSimulated ? '#fde68a' : '#bbf7d0'};
              margin-left: 6px;
            ">
              ${station.data_source}
            </span>
          </div>
          
          <div style="margin-bottom: 6px;">
            <div style="font-size: 11px; color: #64748b;">Latest Groundwater Depth:</div>
            <div style="font-size: 18px; font-weight: 800; color: #0284c7;">
              ${station.latest_depth_mbgl.toFixed(2)} <span style="font-size: 11px; font-weight: 600; color: #475569;">m bgl</span>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; font-size: 11px; color: #475569; margin-bottom: 4px;">
            <span>Current Trend:</span>
            <span style="font-weight: 700; color: ${markerColor}; text-transform: capitalize;">${trendIcon} ${trendText}</span>
          </div>

          <div style="display: flex; justify-content: space-between; font-size: 10px; color: #64748b; margin-bottom: 10px;">
            <span>Last Observation:</span>
            <span style="font-family: monospace;">${station.last_updated.split(' ')[1] || station.last_updated}</span>
          </div>

          <div style="background: #f8fafc; border-radius: 6px; padding: 6px 8px; font-size: 10px; color: #475569; border: 1px solid #e2e8f0;">
            Aquifer: <strong>${station.aquifer_type || 'Basalt Aquifer'}</strong>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        if (onSelectStation) {
          onSelectStation(station);
        }
      });

      marker.addTo(layer);
    });

  }, [stations, selectedStationId, onSelectStation]);

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex flex-col h-full relative">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 bg-sky-50 text-sky-600 rounded-lg border border-sky-100">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Interactive Groundwater Monitoring Map
            </h3>
            <p className="text-xs text-slate-500">
              Focus: Madhya Pradesh (State-wide DWLR Telemetry Grid)
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="hidden lg:flex items-center space-x-3 text-xs bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span className="text-slate-600 font-medium">Improving</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
            <span className="text-slate-600 font-medium">Declining</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600"></span>
            <span className="text-slate-600 font-medium">Stable</span>
          </span>
        </div>
      </div>

      {/* Map Element */}
      <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 shadow-inner relative z-10`}>
        <div ref={mapContainerRef} className="w-full h-full" />
      </div>

      {/* Map Footer Note */}
      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center space-x-1.5">
          <Info className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>Click any station marker to inspect live groundwater depth & trend metadata.</span>
        </div>
        <div className="text-[11px] font-semibold text-slate-600">
          Showing {stations.length} DWLR Stations
        </div>
      </div>

    </div>
  );
};
