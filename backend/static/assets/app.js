/**
 * AquaSense AI - Client Application Controller
 * SIH25068 - Real-Time Groundwater Resource Evaluation Using DWLR Data
 */

// Application State
let appState = {
  currentRole: 'admin',
  currentPage: 'landing',
  stations: [],
  summary: null,
  alerts: [],
  map: null,
  mapMarkers: [],
  dashTrendChart: null,
  districtCompChart: null,
  predictionChart: null,
  featureChart: null,
  modalSparklineChart: null,
  selectedStationId: 'MP-BHP-001',
  forecastHorizon: 30,
  obsPage: 0,
  obsPageLimit: 50,
  activePersona: 'government'
};

// Initialize Application on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();
  fetchDashboardSummary();
  fetchStations();
  fetchAlerts();
});

// Navigation Controller
function navigateTo(pageId) {
  appState.currentPage = pageId;

  // Hide all pages
  document.querySelectorAll('.page-view').forEach(el => el.classList.add('hidden'));

  // Show target page
  const target = document.getElementById(`page-${pageId}`);
  if (target) {
    target.classList.remove('hidden');
  }

  // Update Sidebar active state
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.remove('bg-slate-800', 'text-white', 'border-l-4', 'border-cyan-400');
    btn.classList.add('text-slate-300');
  });
  const activeNav = document.getElementById(`nav-${pageId}`);
  if (activeNav) {
    activeNav.classList.add('bg-slate-800', 'text-white', 'border-l-4', 'border-cyan-400');
    activeNav.classList.remove('text-slate-300');
  }

  // Page specific initializers
  if (pageId === 'gis-map') {
    setTimeout(initOrResizeMap, 150);
  } else if (pageId === 'prediction') {
    setTimeout(runForecast, 100);
  } else if (pageId === 'recharge') {
    fetchRechargeData();
  } else if (pageId === 'stress') {
    fetchStressData();
  } else if (pageId === 'recommendations') {
    fetchRecommendations();
  } else if (pageId === 'alerts') {
    renderAlertsView();
  } else if (pageId === 'dwlr') {
    fetchObservations();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  lucide.createIcons();
}

// User Role Switching Controller
function toggleRoleDropdown() {
  const dd = document.getElementById('role-dropdown');
  dd.classList.toggle('hidden');
}

function switchRole(roleKey) {
  appState.currentRole = roleKey;
  const roleNames = {
    admin: 'Govt. Administrator',
    researcher: 'Researcher',
    farmer: 'Farmer / Public User'
  };
  document.getElementById('active-role-text').textContent = roleNames[roleKey] || 'Govt. Administrator';
  document.getElementById('role-dropdown').classList.add('hidden');

  // If user switches to farmer, jump to farmer recommendations or dashboard
  if (roleKey === 'farmer') {
    appState.activePersona = 'farmer';
    navigateTo('recommendations');
  } else if (roleKey === 'researcher') {
    appState.activePersona = 'researcher';
    navigateTo('prediction');
  } else {
    appState.activePersona = 'government';
    navigateTo('dashboard');
  }
}

// Close dropdown if clicking outside
document.addEventListener('click', (e) => {
  const btn = document.getElementById('role-btn');
  const dd = document.getElementById('role-dropdown');
  if (btn && dd && !btn.contains(e.target) && !dd.contains(e.target)) {
    dd.classList.add('hidden');
  }
});

// FETCH & RENDER DASHBOARD SUMMARY
async function fetchDashboardSummary() {
  try {
    const res = await fetch('/api/summary');
    const data = await res.json();
    appState.summary = data;

    // Render Cards
    document.getElementById('dash-timestamp').textContent = data.latest_observation_timestamp || 'Live';
    document.getElementById('card-total-stations').textContent = data.cards.total_stations.value;
    document.getElementById('card-active-stations').textContent = data.cards.active_stations.value;
    document.getElementById('card-active-pct').textContent = `${data.cards.active_stations.percentage}%`;
    document.getElementById('card-latest-level').textContent = data.cards.latest_level_mbgl.value;
    document.getElementById('card-avg-level').textContent = data.cards.average_level_mbgl.value;
    document.getElementById('card-declining-count').textContent = data.cards.declining_stations.value;
    document.getElementById('card-attention-count').textContent = data.cards.attention_areas.value;

    renderDashboardTrendChart(data.recent_trend_history);
    renderDistrictCompChart(data.district_averages);
  } catch (err) {
    console.error('Failed to load dashboard summary:', err);
  }
}

function refreshDashboard() {
  fetchDashboardSummary();
  fetchStations();
  fetchAlerts();
}

// DASHBOARD CHARTS (Chart.js)
function renderDashboardTrendChart(trendData) {
  const ctx = document.getElementById('chart-dashboard-trend');
  if (!ctx || !trendData) return;

  const labels = trendData.map(d => d.date.slice(5)); // MM-DD
  const levels = trendData.map(d => d.avg_level_mbgl);
  const rain = trendData.map(d => d.rainfall_sum_mm);

  if (appState.dashTrendChart) {
    appState.dashTrendChart.destroy();
  }

  appState.dashTrendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Groundwater Level (m bgl)',
          data: levels,
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6, 182, 212, 0.1)',
          fill: true,
          tension: 0.35,
          yAxisID: 'y'
        },
        {
          label: 'Rainfall (mm)',
          data: rain,
          type: 'bar',
          backgroundColor: 'rgba(59, 130, 246, 0.35)',
          yAxisID: 'y1'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { boxWidth: 10, font: { size: 10 } } }
      },
      scales: {
        y: {
          reverse: true, // In m bgl, smaller numbers are closer to surface (shallower)
          title: { display: true, text: 'Depth (m bgl)', font: { size: 10 } },
          grid: { color: '#f1f5f9' }
        },
        y1: {
          position: 'right',
          title: { display: true, text: 'Rainfall (mm)', font: { size: 10 } },
          grid: { display: false }
        },
        x: { grid: { display: false }, ticks: { font: { size: 9 }, maxTicksLimit: 12 } }
      }
    }
  });
}

function renderDistrictCompChart(distAverages) {
  const ctx = document.getElementById('chart-district-comparison');
  if (!ctx || !distAverages) return;

  const labels = Object.keys(distAverages);
  const data = Object.values(distAverages);

  // Color code based on depth: <10m green, 10-18m yellow, >18m red
  const colors = data.map(val => {
    if (val < 10) return 'rgba(16, 185, 129, 0.8)';
    if (val < 18) return 'rgba(245, 158, 11, 0.8)';
    return 'rgba(239, 68, 68, 0.8)';
  });

  if (appState.districtCompChart) {
    appState.districtCompChart.destroy();
  }

  appState.districtCompChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Average Depth (m bgl)',
        data: data,
        backgroundColor: colors,
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          title: { display: true, text: 'm bgl (depth)', font: { size: 10 } },
          grid: { color: '#f1f5f9' }
        },
        x: {
          ticks: { font: { size: 9 }, maxRotation: 45, minRotation: 45 },
          grid: { display: false }
        }
      }
    }
  });
}

// FETCH & RENDER STATIONS (TABLE & MAP)
async function fetchStations() {
  try {
    const res = await fetch('/api/stations');
    const data = await res.json();
    appState.stations = data.stations || [];

    renderDashboardRecentTable(appState.stations.slice(0, 8));
    populateStationSelect(appState.stations);
  } catch (err) {
    console.error('Failed to load stations:', err);
  }
}

function renderDashboardRecentTable(stations) {
  const tbody = document.getElementById('dash-recent-table');
  if (!tbody) return;

  tbody.innerHTML = stations.map(s => {
    const trendColor = s.annual_trend > 0.35 ? 'text-rose-600' : (s.annual_trend < 0 ? 'text-emerald-600' : 'text-slate-600');
    const trendIcon = s.annual_trend > 0 ? '↑' : '↓';
    const statusBadge = s.is_active 
      ? '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">Online</span>'
      : '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">Silent</span>';

    return `
      <tr class="hover:bg-slate-50 cursor-pointer transition" onclick="openStationModal('${s.station_id}')">
        <td class="py-2.5 px-3">
          <span class="font-bold text-cyan-800 block">${s.station_id}</span>
          <span class="text-[10px] text-slate-500">${s.station_name}</span>
        </td>
        <td class="py-2.5 px-3 font-medium text-slate-700">${s.district}</td>
        <td class="py-2.5 px-3 font-bold text-slate-900">${s.latest_level_mbgl} m</td>
        <td class="py-2.5 px-3 font-semibold ${trendColor}">
          ${trendIcon} ${s.annual_trend > 0 ? '+' : ''}${s.annual_trend} m/yr
        </td>
        <td class="py-2.5 px-3 text-slate-500">
          <span class="${s.battery_pct < 30 ? 'text-rose-600 font-bold' : ''}">${s.battery_pct}%</span> / ${s.signal_rssi} dBm
        </td>
        <td class="py-2.5 px-3">${statusBadge}</td>
      </tr>
    `;
  }).join('');
}

function populateStationSelect(stations) {
  const select = document.getElementById('pred-station-select');
  if (!select) return;
  select.innerHTML = stations.map(s => `
    <option value="${s.station_id}">${s.station_id} (${s.station_name.split(' - ')[0]} - ${s.district})</option>
  `).join('');
}

// LEAFLET INTERACTIVE GIS MAP
function initOrResizeMap() {
  const container = document.getElementById('leaflet-map');
  if (!container) return;

  if (!appState.map) {
    // Center on Madhya Pradesh (Lat: 23.5, Lon: 78.5)
    appState.map = L.map('leaflet-map').setView([23.5, 78.5], 7);

    // OpenStreetMap Carto tiles
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 18
    }).addTo(appState.map);
  } else {
    appState.map.invalidateSize();
  }

  renderMapMarkers(appState.stations);
}

function getMarkerColor(station) {
  if (!station.is_active) return '#94a3b8'; // Offline gray
  const level = station.latest_level_mbgl || station.baseline_depth;
  if (level < 5.0) return '#10b981'; // Safe green
  if (level < 10.0) return '#f59e0b'; // Semi-critical amber
  if (level < 20.0) return '#f97316'; // Critical orange
  return '#ef4444'; // Over-exploited red
}

function renderMapMarkers(stations) {
  if (!appState.map) return;

  // Clear existing markers
  appState.mapMarkers.forEach(m => appState.map.removeLayer(m));
  appState.mapMarkers = [];

  stations.forEach(s => {
    const color = getMarkerColor(s);

    const customIcon = L.divIcon({
      className: 'custom-div-icon',
      html: `
        <div style="background-color: ${color}; width: 18px; height: 18px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 5px rgba(0,0,0,0.3);"></div>
      `,
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    const marker = L.marker([s.latitude, s.longitude], { icon: customIcon }).addTo(appState.map);

    const popupContent = `
      <div style="font-family: 'Inter', sans-serif; font-size: 11px; width: 200px;">
        <span style="font-size: 9px; font-weight: bold; color: #0891b2; text-transform: uppercase;">${s.station_id}</span>
        <h4 style="font-weight: bold; font-size: 12px; margin: 2px 0 6px 0; color: #0f172a;">${s.station_name}</h4>
        <div style="margin-bottom: 4px;"><strong>District:</strong> ${s.district}</div>
        <div style="margin-bottom: 4px;"><strong>Current Depth:</strong> <span style="font-weight: bold; color: #0284c7;">${s.latest_level_mbgl} m bgl</span></div>
        <div style="margin-bottom: 4px;"><strong>Aquifer:</strong> ${s.aquifer_type}</div>
        <div style="margin-bottom: 6px;"><strong>CGWB Status:</strong> <span style="font-weight: bold;">${s.cgwb_status}</span></div>
        <button onclick="openStationModal('${s.station_id}')" style="width: 100%; background: #0891b2; color: white; border: none; padding: 4px 8px; border-radius: 6px; font-size: 10px; font-weight: bold; cursor: pointer;">
          View Full Telemetry & Forecast
        </button>
      </div>
    `;

    marker.bindPopup(popupContent);
    appState.mapMarkers.push(marker);
  });
}

function filterMapStations() {
  const dist = document.getElementById('map-filter-district').value;
  const status = document.getElementById('map-filter-status').value;

  const filtered = appState.stations.filter(s => {
    const matchDist = !dist || s.district.toLowerCase() === dist.toLowerCase();
    const matchStatus = !status || s.cgwb_status.toLowerCase() === status.toLowerCase();
    return matchDist && matchStatus;
  });

  renderMapMarkers(filtered);
}

function resetMapView() {
  if (appState.map) {
    appState.map.setView([23.5, 78.5], 7);
    document.getElementById('map-filter-district').value = '';
    document.getElementById('map-filter-status').value = '';
    renderMapMarkers(appState.stations);
  }
}

// STATION DETAIL MODAL WITH SPARKLINE
async function openStationModal(stationId) {
  try {
    const res = await fetch(`/api/stations/${stationId}`);
    const data = await res.json();
    const m = data.metadata;
    const stats = data.statistics;

    appState.selectedStationId = stationId;

    document.getElementById('modal-station-id').textContent = m.station_id;
    document.getElementById('modal-station-name').textContent = m.station_name;
    document.getElementById('modal-district').textContent = m.district;
    document.getElementById('modal-level').textContent = `${m.latest_level_mbgl || stats.mean_depth_mbgl} m bgl`;
    document.getElementById('modal-trend').textContent = `${m.annual_trend > 0 ? '+' : ''}${m.annual_trend} m/yr`;
    document.getElementById('modal-aquifer').textContent = m.aquifer_type.split(' ')[0];

    document.getElementById('modal-telemetry-status').innerHTML = m.is_active
      ? `<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block mr-1"></span> Telemetry Active (Battery: ${m.battery_pct}%)`
      : `<span class="w-2 h-2 rounded-full bg-rose-500 inline-block mr-1"></span> Telemetry Silent / Battery Warning`;

    document.getElementById('station-detail-modal').classList.remove('hidden');

    // Render Sparkline
    renderModalSparkline(data.recent_observations);
    lucide.createIcons();
  } catch (err) {
    console.error('Failed to fetch station detail:', err);
  }
}

function closeStationModal() {
  document.getElementById('station-detail-modal').classList.add('hidden');
}

function renderModalSparkline(obs) {
  const ctx = document.getElementById('chart-modal-sparkline');
  if (!ctx || !obs) return;

  const labels = obs.map(o => o.observation_date.slice(5));
  const data = obs.map(o => o.water_level_mbgl);

  if (appState.modalSparklineChart) {
    appState.modalSparklineChart.destroy();
  }

  appState.modalSparklineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Historical 60-Day Water Level (m bgl)',
        data: data,
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.12)',
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { reverse: true, grid: { color: '#f1f5f9' }, title: { display: true, text: 'm bgl' } },
        x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }
      }
    }
  });
}

function navigateToStationPrediction() {
  closeStationModal();
  const select = document.getElementById('pred-station-select');
  if (select) {
    select.value = appState.selectedStationId;
  }
  navigateTo('prediction');
}

// AI GROUNDWATER PREDICTION ENGINE
function setForecastHorizon(days) {
  appState.forecastHorizon = days;
  [7, 30, 90].forEach(d => {
    const btn = document.getElementById(`btn-horizon-${d}`);
    if (btn) {
      if (d === days) {
        btn.classList.add('bg-cyan-600', 'text-white');
        btn.classList.remove('text-slate-600');
      } else {
        btn.classList.remove('bg-cyan-600', 'text-white');
        btn.classList.add('text-slate-600');
      }
    }
  });
  runForecast();
}

async function runForecast() {
  const stationId = document.getElementById('pred-station-select')?.value || 'MP-BHP-001';
  const modelType = document.getElementById('pred-model-select')?.value || 'gradient_boosting';
  const horizon = appState.forecastHorizon;

  try {
    const url = `/api/predict?station_id=${stationId}&model_type=${modelType}&horizon_days=${horizon}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.status !== 'SUCCESS') {
      alert(`Forecast error: ${data.message || 'Check station data'}`);
      return;
    }

    // Update Metrics
    const m = data.model_performance;
    document.getElementById('metric-r2').textContent = m.r2_score;
    document.getElementById('metric-rmse').textContent = `${m.rmse_m} m`;
    document.getElementById('metric-mae').textContent = `${m.mae_m} m`;
    document.getElementById('metric-mape').textContent = `${m.mape_pct}%`;
    document.getElementById('forecast-chart-title').textContent = `${data.station_name} - ${horizon}-Day Forecast (${data.model_type.replace('_', ' ')})`;
    document.getElementById('forecast-gen-date').textContent = `Generated: ${data.generated_at}`;

    renderPredictionChart(data.historical_observations, data.forecast);
    renderFeatureImportanceChart(data.feature_importance);
  } catch (err) {
    console.error('Failed to run forecast:', err);
  }
}

function renderPredictionChart(history, forecast) {
  const ctx = document.getElementById('chart-prediction-view');
  if (!ctx) return;

  const histLabels = history.map(h => h.observation_date);
  const histLevels = history.map(h => h.water_level_mbgl);

  const foreLabels = forecast.map(f => f.forecast_date);
  const forePred = forecast.map(f => f.predicted_mbgl);
  const foreUpper = forecast.map(f => f.upper_bound_mbgl);
  const foreLower = forecast.map(f => f.lower_bound_mbgl);

  const allLabels = [...histLabels, ...foreLabels];

  // Align arrays with null padding
  const paddedHist = [...histLevels, ...Array(foreLabels.length).fill(null)];
  const paddedPred = [...Array(histLabels.length).fill(null), ...forePred];
  const paddedUpper = [...Array(histLabels.length).fill(null), ...foreUpper];
  const paddedLower = [...Array(histLabels.length).fill(null), ...foreLower];

  // Connect last historical point to first forecast point
  paddedPred[histLabels.length - 1] = histLevels[histLevels.length - 1];
  paddedUpper[histLabels.length - 1] = histLevels[histLevels.length - 1];
  paddedLower[histLabels.length - 1] = histLevels[histLevels.length - 1];

  if (appState.predictionChart) {
    appState.predictionChart.destroy();
  }

  appState.predictionChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: allLabels,
      datasets: [
        {
          label: 'Historical DWLR Observations (m bgl)',
          data: paddedHist,
          borderColor: '#0284c7',
          backgroundColor: '#0284c7',
          borderWidth: 2,
          pointRadius: 1,
          tension: 0.2
        },
        {
          label: 'AI Forecasted Trend Line',
          data: paddedPred,
          borderColor: '#0d9488',
          borderDash: [5, 5],
          borderWidth: 2.5,
          pointRadius: 2,
          pointBackgroundColor: '#0d9488',
          tension: 0.2
        },
        {
          label: '95% Confidence Upper Bound',
          data: paddedUpper,
          borderColor: 'transparent',
          backgroundColor: 'rgba(13, 148, 136, 0.15)',
          fill: '+1',
          pointRadius: 0
        },
        {
          label: '95% Confidence Lower Bound',
          data: paddedLower,
          borderColor: 'transparent',
          backgroundColor: 'transparent',
          pointRadius: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { boxWidth: 10, font: { size: 10 } } }
      },
      scales: {
        y: {
          reverse: true,
          title: { display: true, text: 'Depth to Groundwater (m bgl)', font: { size: 10 } },
          grid: { color: '#f1f5f9' }
        },
        x: {
          grid: { display: false },
          ticks: { font: { size: 9 }, maxTicksLimit: 14 }
        }
      }
    }
  });
}

function renderFeatureImportanceChart(features) {
  const ctx = document.getElementById('chart-feature-importance');
  if (!ctx || !features) return;

  const labels = Object.keys(features);
  const vals = Object.values(features);

  if (appState.featureChart) {
    appState.featureChart.destroy();
  }

  appState.featureChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Weight',
        data: vals,
        backgroundColor: '#0891b2',
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 9 } } },
        y: { ticks: { font: { size: 9 } } }
      }
    }
  });
}

// RECHARGE ASSESSMENT (WTF METHOD)
async function fetchRechargeData() {
  try {
    const res = await fetch('/api/recharge');
    const data = await res.json();
    const tbody = document.getElementById('recharge-table-tbody');
    if (!tbody) return;

    tbody.innerHTML = data.assessments.map(item => {
      const e = item.recharge_evaluation;
      if (e.status === 'INSUFFICIENT_DATA') {
        return `
          <tr>
            <td class="py-2.5 px-3 font-bold text-slate-800">${item.station_id}</td>
            <td class="py-2.5 px-3 text-slate-600">${item.district}</td>
            <td class="py-2.5 px-3 text-slate-500">${item.aquifer_type}</td>
            <td colspan="5" class="py-2.5 px-3 text-amber-700 italic bg-amber-50/50">
              ${e.message}
            </td>
          </tr>
        `;
      }

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3">
            <span class="font-bold text-teal-800 block">${item.station_id}</span>
            <span class="text-[10px] text-slate-400">${item.station_name}</span>
          </td>
          <td class="py-2.5 px-3 font-medium text-slate-700">${item.district}</td>
          <td class="py-2.5 px-3 text-slate-500">${item.aquifer_type}</td>
          <td class="py-2.5 px-3 font-mono">${e.pre_monsoon_mbgl} m</td>
          <td class="py-2.5 px-3 font-mono">${e.post_monsoon_mbgl} m</td>
          <td class="py-2.5 px-3 font-bold text-emerald-700">+${e.net_water_table_rise_m} m</td>
          <td class="py-2.5 px-3 font-mono">${e.specific_yield_used}</td>
          <td class="py-2.5 px-3 font-bold text-teal-800">${e.gross_monsoon_recharge_mcm} MCM</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Failed to load recharge data:', err);
  }
}

async function runRechargeSimulation() {
  const pre = parseFloat(document.getElementById('sim-pre-mbgl').value);
  const post = parseFloat(document.getElementById('sim-post-mbgl').value);
  const sy = parseFloat(document.getElementById('sim-sy').value);
  const area = parseFloat(document.getElementById('sim-area').value);

  try {
    const res = await fetch('/api/recharge/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pre_monsoon_mbgl: pre, post_monsoon_mbgl: post, specific_yield: sy, area_sqkm: area, monsoon_draft_mcm: 2.0 })
    });
    const data = await res.json();
    const r = data.simulation_result;

    const box = document.getElementById('sim-result-box');
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="flex items-center justify-between font-bold text-teal-900 mb-2">
        <span>Simulation Result: ${r.gross_monsoon_recharge_mcm} MCM Gross Recharge</span>
        <span class="text-[10px] bg-teal-200 text-teal-900 px-2 py-0.5 rounded">Δh = ${r.net_water_table_rise_m}m</span>
      </div>
      <p class="text-teal-800">Subsurface storage change: <strong>${r.subsurface_storage_change_mcm} MCM</strong> over ${area} km² with Specific Yield Sy = ${sy}.</p>
    `;
  } catch (err) {
    console.error('Simulation error:', err);
  }
}

// GROUNDWATER STRESS & VULNERABILITY (GVI)
async function fetchStressData() {
  try {
    const res = await fetch('/api/stress');
    const data = await res.json();

    const tbody = document.getElementById('stress-table-tbody');
    if (!tbody) return;

    tbody.innerHTML = data.all_evaluations.map(s => {
      const gvi = s.ai_vulnerability_evaluation;
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3">
            <span class="font-bold text-slate-900 block">${s.station_id}</span>
            <span class="text-[10px] text-slate-400">${s.station_name}</span>
          </td>
          <td class="py-2.5 px-3 font-medium text-slate-700">${s.district}</td>
          <td class="py-2.5 px-3 font-mono font-bold">${s.latest_level_mbgl} m</td>
          <td class="py-2.5 px-3 font-semibold ${s.annual_trend_m_per_year > 0.35 ? 'text-rose-600' : 'text-slate-600'}">
            +${s.annual_trend_m_per_year} m/yr
          </td>
          <td class="py-2.5 px-3 font-semibold">${s.official_cgwb_category}</td>
          <td class="py-2.5 px-3">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${gvi.badge_class}">
              ${gvi.gvi_score} / 100
            </span>
          </td>
          <td class="py-2.5 px-3 text-slate-600">${gvi.urgency_level}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Failed to load stress data:', err);
  }
}

// AI RECOMMENDATIONS ENGINE
function setRecommendationPersona(persona) {
  appState.activePersona = persona;
  ['gov', 'farm', 'res'].forEach(p => {
    const btn = document.getElementById(`rec-tab-${p}`);
    if (btn) {
      if ((p === 'gov' && persona === 'government') || (p === 'farm' && persona === 'farmer') || (p === 'res' && persona === 'researcher')) {
        btn.classList.add('bg-white', 'shadow-sm', 'font-semibold', 'text-slate-900');
        btn.classList.remove('text-slate-600');
      } else {
        btn.classList.remove('bg-white', 'shadow-sm', 'font-semibold', 'text-slate-900');
        btn.classList.add('text-slate-600');
      }
    }
  });
  fetchRecommendations();
}

async function fetchRecommendations() {
  try {
    const res = await fetch(`/api/recommendations?persona=${appState.activePersona}`);
    const data = await res.json();
    const container = document.getElementById('recommendations-container');
    if (!container) return;

    container.innerHTML = data.recommendations.map(r => `
      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-2">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${r.priority === 'HIGH' || r.priority === 'URGENT' ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'}">
              ${r.priority} PRIORITY
            </span>
            <span class="text-xs text-slate-400 font-mono">${r.id}</span>
          </div>
          <span class="text-xs font-semibold text-slate-600">${r.category}</span>
        </div>

        <h3 class="text-sm font-bold text-slate-900">${r.title}</h3>
        <p class="text-xs text-slate-600 leading-relaxed">${r.details}</p>

        <div class="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
          ${r.expected_impact ? `<strong>Expected Hydrological Impact:</strong> ${r.expected_impact}` : ''}
          ${r.water_saving ? `<strong>Water Conservation Impact:</strong> ${r.water_saving}` : ''}
          ${r.dataset_recommended ? `<strong>Research Data Recommended:</strong> ${r.dataset_recommended}` : ''}
        </div>

        <div class="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
          <span>Target Districts: <strong>${r.target_districts ? r.target_districts.join(', ') : 'All'}</strong></span>
          <span class="italic">${r.disclaimer || r.practical_tip || r.suggested_action}</span>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('Failed to load recommendations:', err);
  }
}

// ALERTS & NOTIFICATIONS
async function fetchAlerts() {
  try {
    const res = await fetch('/api/alerts');
    const data = await res.json();
    appState.alerts = data.alerts || [];

    // Render Mini-List on Dashboard
    const mini = document.getElementById('dash-alerts-list');
    if (mini) {
      mini.innerHTML = appState.alerts.slice(0, 3).map(a => `
        <div class="p-3 rounded-xl border ${a.severity === 'CRITICAL' ? 'border-rose-200 bg-rose-50/50' : 'border-amber-200 bg-amber-50/50'} text-xs space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-bold ${a.severity === 'CRITICAL' ? 'text-rose-800' : 'text-amber-800'} text-[10px]">${a.category}</span>
            <span class="text-[10px] text-slate-400">${a.district}</span>
          </div>
          <p class="font-medium text-slate-800">${a.station_name}</p>
          <p class="text-[11px] text-slate-600">${a.details}</p>
        </div>
      `).join('');
    }

    const badge = document.getElementById('sidebar-alert-badge');
    if (badge) badge.textContent = data.unacknowledged_critical || '0';
  } catch (err) {
    console.error('Failed to load alerts:', err);
  }
}

function renderAlertsView() {
  const container = document.getElementById('alerts-full-list');
  if (!container) return;

  const sevFilter = document.getElementById('alert-filter-severity')?.value;
  const filtered = sevFilter ? appState.alerts.filter(a => a.severity === sevFilter) : appState.alerts;

  container.innerHTML = filtered.map(a => `
    <div class="bg-white p-5 rounded-2xl border ${a.severity === 'CRITICAL' ? 'border-rose-200' : 'border-slate-200'} shadow-sm space-y-2">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${a.severity === 'CRITICAL' ? 'bg-rose-100 text-rose-800' : (a.severity === 'WARNING' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800')}">
            ${a.severity}
          </span>
          <span class="text-xs font-mono font-bold text-slate-700">${a.id}</span>
          <span class="text-xs font-semibold text-slate-500">• ${a.district} (${a.station_id})</span>
        </div>
        <span class="text-[11px] text-slate-400">${a.timestamp}</span>
      </div>

      <h4 class="text-xs font-bold text-slate-900">${a.rule_triggered}</h4>
      <p class="text-xs text-slate-600">${a.details}</p>

      <div class="p-2.5 bg-slate-50 rounded-lg text-xs flex items-center justify-between">
        <span class="text-slate-700"><strong>Recommended Protocol:</strong> ${a.recommended_action}</span>
        ${a.acknowledged 
          ? '<span class="text-emerald-700 font-semibold text-[11px] flex items-center"><i data-lucide="check" class="w-3.5 h-3.5 mr-1"></i> Acknowledged</span>'
          : `<button onclick="acknowledgeAlert('${a.id}')" class="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-medium text-[11px] transition">Acknowledge</button>`
        }
      </div>
    </div>
  `).join('');

  lucide.createIcons();
}

async function acknowledgeAlert(alertId) {
  try {
    await fetch(`/api/alerts/${alertId}/acknowledge`, { method: 'POST' });
    const target = appState.alerts.find(a => a.id === alertId);
    if (target) target.acknowledged = true;
    renderAlertsView();
    fetchAlerts();
  } catch (err) {
    console.error('Failed to acknowledge alert:', err);
  }
}

// DWLR TELEMETRY OBSERVATIONS TABLE & PAGINATION
async function fetchObservations() {
  const dist = document.getElementById('dwlr-filter-district')?.value || '';
  const offset = appState.obsPage * appState.obsPageLimit;

  try {
    const url = `/api/observations?district=${dist}&limit=${appState.obsPageLimit}&offset=${offset}`;
    const res = await fetch(url);
    const data = await res.json();

    const tbody = document.getElementById('dwlr-observations-tbody');
    if (!tbody) return;

    tbody.innerHTML = data.observations.map(o => `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 font-mono font-bold text-cyan-800">${o.station_id}</td>
        <td class="py-2 px-3 text-slate-700 font-medium">${o.station_name}</td>
        <td class="py-2 px-3 text-slate-600">${o.district}</td>
        <td class="py-2 px-3 font-mono">${o.observation_date}</td>
        <td class="py-2 px-3 text-slate-500 font-mono">${o.observation_time}</td>
        <td class="py-2 px-3 font-bold text-slate-900">${o.water_level_mbgl} m</td>
        <td class="py-2 px-3 text-blue-700 font-mono">${o.rainfall_mm} mm</td>
        <td class="py-2 px-3"><span class="px-2 py-0.5 rounded text-[9px] bg-emerald-100 text-emerald-800 font-bold">${o.data_quality_flag}</span></td>
      </tr>
    `).join('');

    document.getElementById('dwlr-record-count-text').textContent = `Showing ${offset + 1} - ${offset + data.returned_records} of ${data.total_records} records`;
  } catch (err) {
    console.error('Failed to load observations:', err);
  }
}

function nextObservationPage() {
  appState.obsPage++;
  fetchObservations();
}

function prevObservationPage() {
  if (appState.obsPage > 0) {
    appState.obsPage--;
    fetchObservations();
  }
}

function filterObservationsTable() {
  appState.obsPage = 0;
  fetchObservations();
}

// FILE UPLOAD & RIGOROUS DATA VALIDATION
async function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);

  const resBox = document.getElementById('upload-validation-result');
  resBox.classList.remove('hidden');
  resBox.className = 'mt-4 p-4 rounded-xl text-xs space-y-2 bg-blue-50 border border-blue-200 text-blue-900';
  resBox.innerHTML = '<div class="flex items-center space-x-2"><i data-lucide="loader" class="w-4 h-4 animate-spin"></i><span>Ingesting and running validation pipeline on ' + file.name + '...</span></div>';
  lucide.createIcons();

  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    const result = await res.json();

    if (res.ok) {
      const s = result.summary;
      resBox.className = 'mt-4 p-4 rounded-xl text-xs space-y-2 bg-emerald-50 border border-emerald-200 text-emerald-900';
      resBox.innerHTML = `
        <div class="flex items-center justify-between font-bold text-emerald-950">
          <span>✓ Validation Complete: ${result.file_name}</span>
          <span class="bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded">Quality Score: ${s.data_quality_score_pct}%</span>
        </div>
        <p class="text-emerald-800">${result.message}</p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200 text-[11px]">
          <div>Received: <strong>${s.total_rows_received}</strong></div>
          <div>Retained: <strong>${s.valid_records_retained}</strong></div>
          <div>Duplicates Dropped: <strong>${s.duplicate_records}</strong></div>
          <div>Out-of-Bounds Filtered: <strong>${s.out_of_bounds_errors}</strong></div>
        </div>
      `;
      fetchObservations();
      fetchDashboardSummary();
    } else {
      resBox.className = 'mt-4 p-4 rounded-xl text-xs space-y-2 bg-rose-50 border border-rose-200 text-rose-900';
      resBox.innerHTML = `<strong>Upload Error:</strong> ${result.detail || 'File parsing failed'}`;
    }
    lucide.createIcons();
  } catch (err) {
    resBox.className = 'mt-4 p-4 rounded-xl text-xs space-y-2 bg-rose-50 border border-rose-200 text-rose-900';
    resBox.innerHTML = `<strong>Network Error:</strong> ${err.message}`;
  }
}

function downloadSampleTemplate() {
  window.location.href = '/api/template/csv';
}

function exportFilteredCsv() {
  const dist = document.getElementById('dwlr-filter-district')?.value || '';
  window.location.href = `/api/reports/export/csv?district=${dist}`;
}

// DISTRICT HYDROGEOLOGY REPORTS
async function fetchDistrictReport() {
  const dist = document.getElementById('report-district-select').value;
  try {
    const res = await fetch(`/api/reports/district/${dist}`);
    const r = await res.json();

    document.getElementById('rep-title').textContent = `District Hydrogeological Evaluation Report: ${r.district}`;
    document.getElementById('rep-id').textContent = r.report_id;
    document.getElementById('rep-date').textContent = `Generated: ${r.generated_at}`;
    document.getElementById('rep-avg-depth').textContent = `${r.hydrogeological_indicators.average_depth_mbgl} m bgl`;
    document.getElementById('rep-trend').textContent = `${r.hydrogeological_indicators.annual_drawdown_trend_m_per_year > 0 ? '+' : ''}${r.hydrogeological_indicators.annual_drawdown_trend_m_per_year} m/yr`;
    document.getElementById('rep-stations').textContent = `${r.station_summary.active_telemetry_stations} Active / ${r.station_summary.total_stations} Total`;
    document.getElementById('rep-aquifer').textContent = r.station_summary.dominant_aquifers.join(', ');
    document.getElementById('rep-summary').textContent = r.scientific_assessment_summary;
  } catch (err) {
    console.error('Failed to generate district report:', err);
  }
}
