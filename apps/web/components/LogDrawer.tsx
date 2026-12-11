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
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Live run logs"
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl flex flex-col border-l border-[#2f3033] bg-[#131314] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2f3033] bg-[#1e1f20] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <h2 className="text-sm font-medium text-[#e3e3e3]">Live Runner Stream</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[#9aa0a6] hover:bg-[#2f3033] hover:text-[#e3e3e3]"
            aria-label="Close logs"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-[#c4c7c5]">
          {logs.length === 0 ? (
            <p className="text-[#757575] italic">Waiting for runner log chunks…</p>
          ) : (
            logs.map((entry, i) => (
              <div key={i} className="my-1 break-words whitespace-pre-wrap">
                <span className="text-blue-400 mr-2">[{entry.stream}]</span>
                <span className={entry.stream === 'stderr' ? 'text-rose-300' : 'text-[#e3e3e3]'}>
                  {entry.chunk}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
