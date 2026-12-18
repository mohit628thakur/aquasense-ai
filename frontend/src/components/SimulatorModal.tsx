import React, { useState } from 'react';
import { 
  X, 
  Play, 
  Pause, 
  RotateCw, 
  Terminal, 
  Radio, 
  Zap, 
  Copy, 
  Check, 
  ExternalLink,
  Sliders
} from 'lucide-react';
import { SystemStatus } from '../types';

interface SimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: SystemStatus | null;
  onToggleSimulator: (action: 'start' | 'stop' | 'step', interval?: number) => Promise<void>;
}

export const SimulatorModal: React.FC<SimulatorModalProps> = ({
  isOpen,
  onClose,
  status,
  onToggleSimulator,
}) => {
  const [interval, setInterval] = useState<number>(3.0);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isSimOnline = Boolean(status?.simulator_connected);
  const isInternalRunning = Boolean(status?.internal_simulator_running);

  const handleAction = async (action: 'start' | 'stop' | 'step') => {
    setIsSubmitting(true);
    try {
      await onToggleSimulator(action, interval);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 2500);
  };

  const cliCommand = "python simulator.py --interval 2.5";
  const cliAnomalyCommand = "python simulator.py --anomaly";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                DWLR Sensor Simulator Control
              </h3>
              <p className="text-xs text-slate-500">
                AquaSense AI – DWLR Sensor Simulator (SIH25068)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          
          {/* Status Box */}
          <div className={`p-4 rounded-xl border flex items-center justify-between ${
            isSimOnline 
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800' 
              : 'bg-slate-100/80 border-slate-200 text-slate-700'
          }`}>
            <div className="flex items-center space-x-3">
              <span className={`w-3.5 h-3.5 rounded-full ${isSimOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}></span>
              <div>
                <div className="text-xs font-bold tracking-wide">
                  {isSimOnline ? '🟢 LIVE SIMULATION CONNECTED' : '⚪ SIMULATOR OFFLINE'}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {isSimOnline 
                    ? 'Receiving real-time DWLR telemetry frames' 
                    : 'No telemetry frames received in the last 12s'}
                </div>
              </div>
            </div>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white/80 border border-slate-200">
              WebSocket Active
            </span>
          </div>

          {/* Quick Browser Simulator Controls */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center space-x-1.5">
                <Sliders className="w-4 h-4 text-sky-600" />
                <span>Web-Embedded Simulator</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Interval: <strong>{interval}s</strong>
              </span>
            </div>

            {/* Interval buttons */}
            <div className="flex items-center space-x-2">
              <span className="text-xs text-slate-500 font-medium">Speed:</span>
              {[1.0, 2.0, 3.0, 5.0].map((sec) => (
                <button
                  key={sec}
                  onClick={() => setInterval(sec)}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold border transition ${
                    interval === sec
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 pt-1">
              {!isInternalRunning ? (
                <button
                  onClick={() => handleAction('start')}
                  disabled={isSubmitting}
                  className="flex-1 flex items-center justify-center space-x-2 py-2 px-3 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-500/20 transition disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start Live Simulation</span>
                </button>
              ) : (
                <button
                  onClick={() => handleAction('stop')}
                  disabled={isSubmitting}
                  className="flex-1 flex items-center justify-center space-x-2 py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-500/20 transition disabled:opacity-50"
                >
                  <Pause className="w-3.5 h-3.5 fill-white" />
                  <span>Pause Simulator</span>
                </button>
              )}

              <button
                onClick={() => handleAction('step')}
                disabled={isSubmitting}
                className="flex items-center space-x-1.5 py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition disabled:opacity-50"
                title="Send single simulated DWLR reading"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>Step 1 Reading</span>
              </button>
            </div>
          </div>

          {/* Standalone Application CLI Box */}
          <div className="space-y-2">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700">
              <Terminal className="w-4 h-4 text-slate-600" />
              <span>Run Separate Application (CLI Simulator)</span>
            </div>
            <p className="text-xs text-slate-500">
              Per SIH requirements, a standalone Python simulator is included in the project directory:
            </p>

            {/* Code Block 1 */}
            <div className="bg-slate-900 text-slate-200 rounded-xl p-3 font-mono text-xs flex items-center justify-between">
              <span className="text-emerald-400 select-all">{cliCommand}</span>
              <button
                onClick={() => copyToClipboard(cliCommand)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition"
                title="Copy command"
              >
                {copiedCmd === cliCommand ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Code Block 2 */}
            <div className="bg-slate-900 text-slate-200 rounded-xl p-3 font-mono text-xs flex items-center justify-between">
              <span className="text-amber-400 select-all">{cliAnomalyCommand}</span>
              <button
                onClick={() => copyToClipboard(cliAnomalyCommand)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition"
                title="Copy command"
              >
                {copiedCmd === cliAnomalyCommand ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Backend Target: <strong>http://localhost:8000</strong></span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg transition"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
