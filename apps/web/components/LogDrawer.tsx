'use client';

interface LogEntry {
  stream: string;
  chunk: string;
  created_at: string;
}

interface LogDrawerProps {
  logs: LogEntry[];
  open: boolean;
  onClose: () => void;
}

export function LogDrawer({ logs, open, onClose }: LogDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Live run logs"
    >
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="flex-1 flex flex-col border-l border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Live run logs</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:text-slate-600"
            aria-label="Close logs"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4 font-mono text-xs log-drawer bg-slate-50 text-slate-700">
          {logs.length === 0 ? (
            <p className="text-slate-400 italic">No logs yet.</p>
          ) : (
            logs.map((entry, i) => (
              <div key={i} className="my-1 break-all whitespace-pre-wrap">
                <span className="text-slate-400">{`[${entry.stream}] `}</span>
                {entry.chunk}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
