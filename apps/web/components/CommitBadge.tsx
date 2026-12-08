'use client';

interface CommitBadgeProps {
  commitHash: string | null;
}

export function CommitBadge({ commitHash }: CommitBadgeProps) {
  if (!commitHash) {
    return null;
  }
  const short = commitHash.slice(0, 7);
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-slate-200 bg-slate-100 text-slate-600 text-xs font-mono font-medium"
      title={`Commit ${commitHash}`}
    >
      <svg className="h-3 w-3 fill-current" viewBox="0 0 20 20"><path d="M12.2 2.2a2.8 2.8 0 00-4 0v5.6a2.8 2.8 0 00-4 0V10a2.8 2.8 0 00-4 0v5.6a2.8 2.8 0 00-4 0V16a2.8 2.8 0 004 0v-5.6a2.8 2.8 0 004 0V16a2.8 2.8 0 004 0v-5.6a2.8 2.8 0 004 0v5.6a2.8 2.8 0 004 0V10a2.8 2.8 0 00-4 0z" /></svg>
      {short}
    </span>
  );
}
