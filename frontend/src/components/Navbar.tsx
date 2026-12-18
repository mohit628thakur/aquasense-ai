import React from 'react';
import { NavTab, SystemStatus } from '../types';
import { 
  Droplets, 
  LayoutDashboard, 
  Map, 
  Activity, 
  TrendingDown, 
  Upload, 
  Radio, 
  SlidersHorizontal,
  RefreshCw
} from 'lucide-react';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  status: SystemStatus | null;
  onOpenSimulator: () => void;
  onRefreshData: () => void;
  isRefreshing: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  status,
  onOpenSimulator,
  onRefreshData,
  isRefreshing
}) => {
  const isSimOnline = Boolean(status?.simulator_connected);

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'map', label: 'Groundwater Map', icon: <Map className="w-4 h-4" /> },
    { id: 'monitoring', label: 'Monitoring Stations', icon: <Activity className="w-4 h-4" /> },
    { id: 'trends', label: 'Trend Analysis', icon: <TrendingDown className="w-4 h-4" /> },
    { id: 'upload', label: 'Upload Data', icon: <Upload className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Logo & Tagline */}
          <div 
            onClick={() => onSelectTab('dashboard')} 
            className="flex items-center space-x-3 cursor-pointer group select-none"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 via-sky-600 to-blue-700 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 group-hover:scale-105 transition duration-200">
              <Droplets className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xl font-bold bg-gradient-to-r from-sky-700 via-blue-700 to-cyan-600 bg-clip-text text-transparent">
                  AquaSense AI
                </span>
                <span className="text-[10px] font-semibold tracking-wider px-2 py-0.5 bg-sky-100 text-sky-800 rounded-full border border-sky-200">
                  SIH25068
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium hidden sm:block">
                Smart Monitoring for a Sustainable Water Future
              </p>
            </div>
          </div>

          {/* 5 Main Navigation Tabs */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-2">
            {navItems.map((item) => {
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'bg-sky-50 text-sky-700 shadow-sm border border-sky-200 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className={active ? 'text-sky-600' : 'text-slate-500'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Simulator Status Indicator & Controls */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            
            {/* Live Indicator requested by prompt */}
            <div 
              title={isSimOnline ? "DWLR Sensor Simulator is actively transmitting readings" : "DWLR Simulator is offline. Click Simulator Controls to start."}
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 ${
                isSimOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-sm'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
              }`}
            >
              {isSimOnline ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="tracking-wide">🟢 LIVE SIMULATION CONNECTED</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-slate-400"></span>
                  <span className="tracking-wide">⚪ SIMULATOR OFFLINE</span>
                </>
              )}
            </div>

            {/* Simulator Control Trigger */}
            <button
              onClick={onOpenSimulator}
              className="flex items-center space-x-1 px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold transition shadow-sm"
              title="Configure Virtual DWLR Sensor Simulator"
            >
              <Radio className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden lg:inline">Simulator</span>
            </button>

            {/* Refresh Data */}
            <button
              onClick={onRefreshData}
              disabled={isRefreshing}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              title="Refresh Telemetry Data"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-sky-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Row */}
        <div className="flex md:hidden overflow-x-auto py-2 border-t border-slate-100 space-x-1 custom-scrollbar">
          {navItems.map((item) => {
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center space-x-1 whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  active
                    ? 'bg-sky-100 text-sky-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
