import React from 'react';
import { Alert } from '../types';
import { AlertTriangle, AlertCircle, Info, CheckCircle2, ChevronRight, X } from 'lucide-react';

interface AlertsPanelProps {
  alerts: Alert[];
  onDismiss?: (id: number) => void;
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({ alerts, onDismiss }) => {
  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg border border-amber-200">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            System & Groundwater Alerts
          </h3>
          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px] font-bold">
            {alerts.length} Active
          </span>
        </div>
        <span className="text-xs text-slate-400">
          Evaluated from DWLR telemetry
        </span>
      </div>

      <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
        {alerts.map((alert) => {
          const isCritical = alert.severity === 'CRITICAL';
          const isWarning = alert.severity === 'WARNING';
          
          let borderClass = 'border-sky-200 bg-sky-50/50';
          let icon = <Info className="w-4 h-4 text-sky-600 shrink-0" />;
          let badgeClass = 'bg-sky-100 text-sky-800 border-sky-200';

          if (isCritical) {
            borderClass = 'border-rose-200 bg-rose-50/50';
            icon = <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />;
            badgeClass = 'bg-rose-100 text-rose-800 border-rose-200';
          } else if (isWarning) {
            borderClass = 'border-amber-200 bg-amber-50/50';
            icon = <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />;
            badgeClass = 'bg-amber-100 text-amber-800 border-amber-200';
          } else if (alert.category === 'IMPROVING_TREND') {
            borderClass = 'border-emerald-200 bg-emerald-50/50';
            icon = <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
            badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
          }

          return (
            <div
              key={alert.id}
              className={`p-3 rounded-xl border ${borderClass} flex items-start justify-between gap-3 text-xs transition hover:shadow-xs`}
            >
              <div className="flex items-start space-x-2.5">
                <div className="mt-0.5">{icon}</div>
                <div>
                  <div className="flex items-center space-x-2 mb-0.5">
                    <span className="font-bold text-slate-800">{alert.station_name}</span>
                    <span className="text-[10px] font-semibold text-slate-500">({alert.district})</span>
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border uppercase tracking-wider ${badgeClass}`}>
                      {alert.severity}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    {alert.message}
                  </p>
                  <div className="text-[10px] text-slate-400 mt-1 font-mono">
                    Triggered: {alert.timestamp}
                  </div>
                </div>
              </div>

              {onDismiss && (
                <button
                  onClick={() => onDismiss(alert.id)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition"
                  title="Dismiss alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
