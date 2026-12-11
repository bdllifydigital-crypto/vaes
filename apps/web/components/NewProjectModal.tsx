'use client';

import React from 'react';
import { getSupabaseBrowserClient } from '../lib/supabase';

interface NewProjectModalProps {
  open: boolean;
  userId: string;
  onClose: () => void;
  onCreated: (projectId: string) => void;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function NewProjectModal({ open, userId, onClose, onCreated }: NewProjectModalProps) {
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const [name, setName] = React.useState('');
  const [framework, setFramework] = React.useState<'nextjs' | 'vinext' | 'opennext' | 'node'>('nextjs');
  const [autoDeploy, setAutoDeploy] = React.useState(true);
  const [status, setStatus] = React.useState<'idle' | 'queued' | 'creating' | 'failed'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  if (!open) return null;

  const slug = slugify(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug) return;
    setError(null);
    setStatus('queued');

    const { data: reqRow, error: insertErr } = await supabase
      .from('vaes_project_requests')
      .insert({
        user_id: userId,
        name: name.trim(),
        slug,
        framework,
        auto_deploy: autoDeploy,
      })
      .select()
      .single();

    if (insertErr || !reqRow) {
      setStatus('failed');
      setError(insertErr?.message || 'Failed to queue project creation.');
      return;
    }

    const channel = supabase
      .channel(`proj-req-${reqRow.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'vaes_project_requests',
          filter: `id=eq.${reqRow.id}`,
        },
        (payload: { new: { status: string; project_id: string | null; error_summary: string | null } }) => {
          const updated = payload.new;
          if (updated.status === 'creating') {
            setStatus('creating');
          } else if (updated.status === 'completed' && updated.project_id) {
            supabase.removeChannel(channel);
            setStatus('idle');
            setName('');
            onCreated(updated.project_id);
            onClose();
          } else if (updated.status === 'failed') {
            supabase.removeChannel(channel);
            setStatus('failed');
            setError(updated.error_summary || 'Runner failed to create repository.');
          }
        },
      )
      .subscribe();
  };

  const busy = status === 'queued' || status === 'creating';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#1e1f20] border border-[#2f3033] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-[#e3e3e3]">Create & Register New Repository</h2>
          {!busy && (
            <button onClick={onClose} className="rounded-full p-1.5 text-[#9aa0a6] hover:bg-[#2f3033]">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        <p className="text-xs text-[#9aa0a6] mb-4">
          VAES Runner will create a private GitHub repo, seed <code className="text-[#a8c7fa]">vaes.config.json</code>, and register it automatically.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#c4c7c5] mb-1.5">Project Name</label>
            <input
              type="text"
              required
              disabled={busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Social Media Scheduler"
              className="w-full rounded-xl bg-[#131314] border border-[#3c4043] px-3.5 py-2 text-sm text-[#e3e3e3] placeholder-[#757575] focus:outline-none focus:border-[#a8c7fa]"
            />
            {slug && (
              <p className="mt-1 text-[11px] text-[#9aa0a6]">
                GitHub slug: <span className="font-mono text-[#a8c7fa]">{slug}</span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#c4c7c5] mb-1.5">Framework</label>
            <select
              disabled={busy}
              value={framework}
              onChange={(e) => setFramework(e.target.value as any)}
              className="w-full rounded-xl bg-[#131314] border border-[#3c4043] px-3.5 py-2 text-sm text-[#e3e3e3] focus:outline-none focus:border-[#a8c7fa]"
            >
              <option value="nextjs">Next.js (Cloudflare / OpenNext)</option>
              <option value="vinext">Vinext (Cloudflare Workers)</option>
              <option value="opennext">OpenNext</option>
              <option value="node">Node.js Service</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#c4c7c5] cursor-pointer">
            <input
              type="checkbox"
              disabled={busy}
              checked={autoDeploy}
              onChange={(e) => setAutoDeploy(e.target.checked)}
              className="rounded border-[#3c4043] bg-[#131314]"
            />
            Auto-deploy after verification gates pass
          </label>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            {!busy && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-xs font-medium text-[#c4c7c5] hover:bg-[#2f3033]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !slug}
              className="rounded-full bg-[#a8c7fa] px-5 py-2 text-xs font-semibold text-[#062e6f] hover:bg-[#d3e3fd] disabled:opacity-50"
            >
              {status === 'queued'
                ? 'Waiting for VPS runner…'
                : status === 'creating'
                ? 'Creating GitHub repo…'
                : 'Create Repository'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
