'use client';

export type DeployStatus =
  | 'queued'
  | 'cloning'
  | 'coding'
  | 'verifying'
  | 'pushing'
  | 'deploying'
  | 'completed'
  | 'failed'
  | 'cancelled';

interface DeployStatusProps {
  status: DeployStatus;
}

const statusLabel: Record<DeployStatus, string> = {
  queued: 'Queued',
  cloning: 'Cloning',
  coding: 'Coding',
  verifying: 'Verifying',
  pushing: 'Pushing',
  deploying: 'Deploying',
  completed: 'Deployed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const statusColor: Record<DeployStatus, string> = {
  queued: 'text-amber-600 border-amber-200 bg-amber-50',
  cloning: 'text-blue-600 border-blue-200 bg-blue-50',
  coding: 'text-indigo-600 border-indigo-200 bg-indigo-50',
  verifying: 'text-purple-600 border-purple-200 bg-purple-50',
  pushing: 'text-pink-600 border-pink-200 bg-pink-50',
  deploying: 'text-rose-600 border-rose-200 bg-rose-50',
  completed: 'text-emerald-600 border-emerald-200 bg-emerald-50',
  failed: 'text-rose-700 border-rose-200 bg-rose-50',
  cancelled: 'text-slate-600 border-slate-200 bg-slate-50',
};

export function DeployStatus({ status }: DeployStatusProps) {
  const label = statusLabel[status] ?? status;
  const color = statusColor[status] ?? 'text-slate-600 border-slate-200 bg-slate-50';
  const isComplete = status === 'completed' || status === 'failed' || status === 'cancelled';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${color}`}
      aria-live="polite"
    >
      {isComplete ? (
        status === 'completed' ? (
          <svg className="h-3 w-3 fill-current" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586l-2.293-2.293a1 1 0 00-1.414 1.414l4 4a1 1 0 001.414 0l4-4a1 1 0 00-1.414-1.414L11 13.586z" /></svg>
        ) : (
          <svg className="h-3 w-3 fill-current" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 001.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586z" /></svg>
        )
      ) : (
        <svg className="h-3 w-3 animate-spin fill-current" viewBox="0 0 20 20"><path d="M10 2a6 6 0 00-6 6v1.5a6.5 6.5 0 0013 0V8a6 6 0 00-6-6z" /></svg>
      )}
      {label}
    </span>
  );
}
