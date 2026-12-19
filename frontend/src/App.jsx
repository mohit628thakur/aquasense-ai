import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Droplets,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  RadioTower,
  ShieldCheck,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import DashboardView from './components/DashboardView';
import GroundwaterMap from './components/GroundwaterMap';
import LoginView from './components/LoginView';
import StationsView from './components/StationsView';
import TrendAnalysisView from './components/TrendAnalysisView';
import UploadDataView from './components/UploadDataView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, adminOnly: false },
  { id: 'map', label: 'Groundwater Map', icon: Map, adminOnly: false },
  { id: 'stations', label: 'Monitoring Stations', icon: RadioTower, adminOnly: false },
  { id: 'trends', label: 'Trend Analysis', icon: Activity, adminOnly: false },
  { id: 'upload', label: 'Upload Data', icon: Upload, adminOnly: true },
];

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('aquasense_token') || '');
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [tabHistory, setTabHistory] = useState(['dashboard']);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [waveTick, setWaveTick] = useState(0);
  const [showWaveOverlay, setShowWaveOverlay] = useState(false);
  const [status, setStatus] = useState(null);
  const [stations, setStations] = useState([]);
  const [readings, setReadings] = useState([]);
  const [liveTick, setLiveTick] = useState(0);
  const [declinePopups, setDeclinePopups] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const wsRef = useRef(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (waveTick === 0) return;
    setShowWaveOverlay(true);
    const timer = setTimeout(() => setShowWaveOverlay(false), 350);
    return () => clearTimeout(timer);
  }, [waveTick]);

  const navigateTo = useCallback((nextTab) => {
    setSidebarOpen(false);
    setActiveTab((curr) => {
      if (curr === nextTab) return curr;
      setTabHistory((prev) => [...prev, nextTab]);
      window.history.pushState({ tab: nextTab }, '');
      setWaveTick((w) => w + 1);
      return nextTab;
    });
  }, []);

  const handleGoBack = useCallback(() => {
    setTabHistory((prev) => {
      if (prev.length > 1) {
        const nextHist = prev.slice(0, -1);
        setActiveTab(nextHist[nextHist.length - 1]);
        setWaveTick((w) => w + 1);
        return nextHist;
      }
      setActiveTab('dashboard');
      setWaveTick((w) => w + 1);
      return ['dashboard'];
    });
  }, []);

  useEffect(() => {
    const onPopState = (e) => {
      const targetTab = e.state?.tab;
      if (targetTab) {
        setActiveTab(targetTab);
        setTabHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : ['dashboard']));
      } else {
        handleGoBack();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleGoBack]);

  const playAlertChime = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [880, 660].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.14, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.17);
      });
    } catch {
      // Ignore audio autoplay blocks
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setCurrentUser(null);
      setAuthChecked(true);
      return;
    }
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setCurrentUser(data.user))
      .catch(() => {
        localStorage.removeItem('aquasense_token');
        setToken('');
        setCurrentUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, [token]);

  const handleAuthSuccess = (newToken, user) => {
    localStorage.setItem('aquasense_token', newToken);
    setToken(newToken);
    setCurrentUser(user);
    setActiveTab('dashboard');
  };

  const handleLogout = async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    localStorage.removeItem('aquasense_token');
    setToken('');
    setCurrentUser(null);
    setActiveTab('dashboard');
  };

  const fetchInitialData = useCallback(async () => {
    try {
      const [statusRes, stationsRes, readingsRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/stations'),
        fetch('/api/readings?limit=100'),
      ]);
      if (statusRes.ok) setStatus(await statusRes.json());
      if (stationsRes.ok) setStations(await stationsRes.json());
      if (readingsRes.ok) setReadings(await readingsRes.json());
    } catch (err) {
      console.error('Failed to fetch initial AquaSense data:', err);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    fetchInitialData();
  }, [currentUser, fetchInitialData]);

  useEffect(() => {
    if (!currentUser) return;
    let closedByUser = false;
    let reconnectTimer = null;
    let keepaliveTimer = null;
    let pollTimer = null;
    const liveChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('aquasense_live') : null;

    const handleLiveMessage = (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'status_update' && msg.status) {
        setStatus(msg.status);
      } else if (msg.type === 'new_reading') {
        if (msg.status) setStatus(msg.status);
        if (msg.reading) {
          setReadings((prev) => {
            const filtered = prev.filter((r) => r.id !== msg.reading.id);
            return [msg.reading, ...filtered].slice(0, 100);
          });
        }
        if (msg.station) {
          setStations((prev) => {
            const exists = prev.some((s) => s.station_id === msg.station.station_id);
            if (exists) {
              return prev.map((s) =>
                s.station_id === msg.station.station_id ? msg.station : s
              );
            }
            return [...prev, msg.station];
          });
        }
        const pushPopup = (popup) => {
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          setDeclinePopups((prev) => [{ id, ...popup }, ...prev].slice(0, 4));
          playAlertChime();
          setTimeout(() => {
            setDeclinePopups((prev) => prev.filter((p) => p.id !== id));
          }, 10000);
        };
        if (msg.sudden_decline) {
          pushPopup({ kind: 'decline', ...msg.sudden_decline });
        }
        if (msg.threshold_breach) {
          pushPopup({ kind: 'threshold', ...msg.threshold_breach });
        }
        setLiveTick((t) => t + 1);
      } else if (msg.type === 'station_updated' && msg.station) {
        if (msg.status) setStatus(msg.status);
        setStations((prev) => {
          const exists = prev.some((s) => s.station_id === msg.station.station_id);
          if (exists) {
            return prev.map((s) => (s.station_id === msg.station.station_id ? msg.station : s));
          }
          return [...prev, msg.station].sort((a, b) => a.station_id.localeCompare(b.station_id));
        });
        setLiveTick((t) => t + 1);
      } else if (msg.type === 'station_deleted' && msg.station_id) {
        if (msg.status) setStatus(msg.status);
        setStations((prev) => prev.filter((s) => s.station_id !== msg.station_id));
        setReadings((prev) => prev.filter((r) => r.station_id !== msg.station_id));
        setLiveTick((t) => t + 1);
      } else if (msg.type === 'bulk_upload') {
        fetchInitialData();
        setLiveTick((t) => t + 1);
      }
    };

    if (liveChannel) {
      liveChannel.onmessage = (event) => handleLiveMessage(event.data);
    }

    const connectWs = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/readings?role=dashboard`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (keepaliveTimer) clearInterval(keepaliveTimer);
        keepaliveTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          handleLiveMessage(JSON.parse(event.data));
        } catch (err) {
          console.error('WebSocket message error:', err);
        }
      };

      ws.onclose = () => {
        if (keepaliveTimer) clearInterval(keepaliveTimer);
        if (!closedByUser) {
          reconnectTimer = setTimeout(connectWs, 1500);
        }
      };
    };

    connectWs();

    const onTabActive = () => {
      if (document.visibilityState === 'visible') {
        fetchInitialData();
        setLiveTick((t) => t + 1);
        if (!wsRef.current || wsRef.current.readyState > WebSocket.OPEN) {
          connectWs();
        }
      }
    };

    window.addEventListener('focus', onTabActive);
    document.addEventListener('visibilitychange', onTabActive);

    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchInitialData();
      }
    }, 4000);

    return () => {
      closedByUser = true;
      window.removeEventListener('focus', onTabActive);
      document.removeEventListener('visibilitychange', onTabActive);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      if (pollTimer) clearInterval(pollTimer);
      if (liveChannel) liveChannel.close();
      if (wsRef.current) wsRef.current.close();
    };
  }, [currentUser, fetchInitialData]);

  if (!authChecked) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: '#475569' }}>
        Loading AquaSense AI...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView onAuthSuccess={handleAuthSuccess} />;
  }

  const simConnected = Boolean(status?.simulator_connected);
  const isAdmin = currentUser.role === 'admin';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';
  const simulatorUrl =
    typeof window !== 'undefined'
      ? `${window.location.protocol}//${window.location.hostname}:8000/simulator`
      : 'http://localhost:8000/simulator';

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Sidebar navigation">
        <div>
          <div className="brand" style={{ padding: '0.2rem 0.25rem' }}>
            <div className="brand-icon">
              <Droplets size={22} />
            </div>
            <div>
              <div className="brand-title">AquaSense AI</div>
              <div className="brand-tagline">Smart Water Monitoring</div>
            </div>
          </div>

          <div className="sidebar-section-label">Navigation</div>
          <nav className="sidebar-nav" aria-label="Main navigation">
            {visibleNavItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => navigateTo(id)}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="sidebar-section-label">Virtual Sensor</div>
          <a
            href={simulatorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline"
            style={{ width: '100%', justifyContent: 'flex-start', textDecoration: 'none', fontSize: '0.85rem' }}
          >
            <ExternalLink size={15} />
            Open DWLR Simulator
          </a>
        </div>

        <div className="sidebar-footer">
          <div
            className={`sim-pill ${simConnected ? 'connected' : ''}`}
            style={{ width: '100%', justifyContent: 'center' }}
            title="Live DWLR Sensor Simulator Connection Status"
          >
            <span>{simConnected ? '🟢 LIVE SIMULATION' : '⚪ SIMULATOR OFFLINE'}</span>
          </div>

          <div className="sidebar-user-card">
            {isAdmin ? <ShieldCheck size={18} color="#0284c7" /> : <User size={18} color="#475569" />}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', truncate: 'ellipsis' }}>
                {currentUser.username}
              </div>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0369a1' }}>
                {currentUser.role.toUpperCase()} ACCOUNT
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '0.45rem 0.5rem', fontSize: '0.78rem' }}
              onClick={() => setSoundEnabled((v) => !v)}
              title="Toggle alert chime"
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {soundEnabled ? 'Sound' : 'Muted'}
            </button>

            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '0.45rem 0.5rem', fontSize: '0.78rem' }}
              onClick={handleLogout}
              title="Sign out"
            >
              <LogOut size={14} />
              Logout
            </button>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle sidebar menu"
            >
              <Menu size={18} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div
                className="brand-icon"
                style={{ width: '32px', height: '32px', borderRadius: '9px' }}
              >
                <Droplets size={18} />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  AquaSense AI
                </span>
                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0284c7' }}>
                  · {activeNavLabel}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {(tabHistory.length > 1 || activeTab !== 'dashboard') && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleGoBack}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.38rem 0.8rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                <ArrowLeft size={14} />
                Back
                {tabHistory.length > 1
                  ? ` to ${NAV_ITEMS.find((n) => n.id === tabHistory[tabHistory.length - 2])?.label || 'Previous'}`
                  : ' to Dashboard'}
              </button>
            )}
          </div>
          {showWaveOverlay && <div key={`bar-${waveTick}`} className="topbar-progress" aria-hidden="true" />}
        </header>

        <main className="container">
        {declinePopups.length > 0 && (
          <div className="toast-container" role="alert" aria-live="assertive">
            {declinePopups.map((p) => (
              <div key={p.id} className="toast-alert">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    marginBottom: '0.3rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontWeight: 800,
                      fontSize: '0.88rem',
                      color: '#be123c',
                    }}
                  >
                    <AlertTriangle size={17} />
                    {p.kind === 'threshold'
                      ? 'Critical Depth Limit Breached!'
                      : 'Sudden Water-Level Decline!'}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDeclinePopups((prev) => prev.filter((item) => item.id !== p.id))
                    }
                    style={{
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#9f1239',
                      padding: 0,
                    }}
                    aria-label="Dismiss notification"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                  {p.station_name} ({p.district})
                </div>
                <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.2rem' }}>
                  {p.kind === 'threshold' ? (
                    <>
                      Depth reached <strong>{p.new_depth.toFixed(2)} m bgl</strong>, exceeding the
                      critical limit of <strong>{p.critical_depth.toFixed(1)} m bgl</strong>.
                    </>
                  ) : (
                    <>
                      Depth dropped by <strong>+{p.drop_m.toFixed(2)} m bgl</strong> (from{' '}
                      {p.previous_depth.toFixed(2)} m to{' '}
                      <strong>{p.new_depth.toFixed(2)} m bgl</strong>).
                    </>
                  )}
                </div>
                <div style={{ marginTop: '0.45rem' }}>
                  <span
                    className={`badge ${
                      p.data_source === 'REAL' ? 'badge-real' : 'badge-simulated'
                    }`}
                  >
                    {p.data_source}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        <div key={activeTab} className="page-water-enter">
        {activeTab === 'dashboard' && (
          <DashboardView status={status} stations={stations} readings={readings} onNavigate={navigateTo} />
        )}

        {activeTab === 'map' && (
          <div>
            <div className="page-header">
              <div>
                <h1 className="page-title">Interactive Groundwater Map</h1>
                <p className="page-subtitle">
                  Madhya Pradesh DWLR network · Click any station marker for latest depth, trend, and data source
                </p>
              </div>
            </div>
            <div className="card">
              <GroundwaterMap stations={stations} height="560px" />
            </div>
          </div>
        )}

        {activeTab === 'stations' && (
          <StationsView
            stations={stations}
            liveTick={liveTick}
            isAdmin={isAdmin}
            token={token}
            onStationAdded={fetchInitialData}
          />
        )}

        {activeTab === 'trends' && (
          <TrendAnalysisView stations={stations} liveTick={liveTick} />
        )}

        {activeTab === 'upload' && isAdmin && (
          <UploadDataView
            token={token}
            liveTick={liveTick}
            onUploadSuccess={() => {
              fetchInitialData();
              setLiveTick((t) => t + 1);
            }}
          />
        )}
        </div>
      </main>
      </div>
    </div>
  );
}
