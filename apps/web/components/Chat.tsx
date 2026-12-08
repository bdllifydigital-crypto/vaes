'use client';

import React from 'react';
import { DeployStatus } from './DeployStatus';
import { CommitBadge } from './CommitBadge';
import { RepoPicker } from './RepoPicker';
import { ModeSwitch } from './ModeSwitch';
import { ChatComposer } from './ChatComposer';
import { LogDrawer } from './LogDrawer';

type VaesProject = { id: string; slug: string; name: string };
type VaesMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
};
type VaesRun = {
  id: string;
  status: string;
  commit_hash: string | null;
  deploy_url: string | null;
  error_summary: string | null;
  created_at: string;
};

export function Chat() {
  const [projects, setProjects] = React.useState<VaesProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<'chat' | 'autonomous'>('autonomous');
  const [messages, setMessages] = React.useState<VaesMessage[]>([]);
  const [run, setRun] = React.useState<VaesRun | null>(null);
  const [logs, setLogs] = React.useState<{ stream: string; chunk: string; created_at: string }[]>([]);
  const [logsOpen, setLogsOpen] = React.useState(false);
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    setProjects([
      { id: '1', slug: 'vellu-ai-agency', name: 'Vellu AI Agency' },
      { id: '2', slug: 'biza-pro', name: 'Biza Pro' },
    ]);
  }, []);

  const handleSend = (message: string) => {
    setInput('');
    setSending(true);
    const userMsg: VaesMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: message,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    if (mode === 'autonomous') {
      setRun({
        id: `run-${Date.now()}`,
        status: 'queued',
        commit_hash: null,
        deploy_url: null,
        error_summary: null,
        created_at: new Date().toISOString(),
      });
      // Simulate live log streaming
      const streams: Array<'stdout' | 'stderr' | 'agent' | 'gate'> = ['agent', 'stdout', 'gate'];
      let i = 0;
      const timer = setInterval(() => {
        setLogs((prev) => [
          ...prev,
          { stream: streams[i % streams.length], chunk: `Processing step ${i + 1}...\n`, created_at: new Date().toISOString() },
        ]);
        i += 1;
        if (i >= 6) {
          clearInterval(timer);
          setRun((prev) => (prev ? { ...prev, status: 'completed', commit_hash: 'a1b2c3d' } : prev));
          setSending(false);
        }
      }, 800);
    } else {
      setMessages((prev) => [
        ...prev,
        { id: `msg-${Date.now() + 1}`, role: 'assistant', content: `Received: "${message}" (chat mode — echo placeholder)`, created_at: new Date().toISOString() },
      ]);
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col border border-slate-200 bg-white">
      <header className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="max-w-md mx-auto flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="font-semibold text-slate-900">VAES Control Plane</span>
          </div>
          <div className="flex items-center gap-2">
            <ModeSwitch mode={mode} onChange={setMode} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-md mx-auto overflow-y-auto p-4 sm:px-6">
        <RepoPicker projects={projects} value={selectedProjectId} onChange={setSelectedProjectId} />

        <div className="mt-4 space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={`max-w-full rounded-lg p-3 ${
              m.role === 'user'
                ? 'ml-auto bg-indigo-600 text-white'
                : m.role === 'system'
                ? 'bg-slate-100 text-slate-500'
                : 'bg-white border border-slate-200 text-slate-800'
            }`}>
              {m.content}
            </div>
          ))}
          {run && (
            <div className="ml-auto max-w-full rounded-lg p-3 bg-indigo-50 text-indigo-800 text-sm">
              Autonomous run {run.id.slice(0, 8)} — {run.status}
            </div>
          )}
        </div>

        {run && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Run status</h3>
              <DeployStatus status={run.status as any} />
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              {run.commit_hash && <CommitBadge commitHash={run.commit_hash} />}
              {run.deploy_url && (
                <a href={run.deploy_url} target="_blank" rel="noopener noreferrer" className="underline">Deploy URL</a>
              )}
              {run.error_summary && (
                <span className="text-rose-600">{run.error_summary}</span>
              )}
            </div>
            <button
              onClick={() => setLogsOpen(true)}
              className="mt-3 inline-flex items-center gap-1 text-sm text-indigo-600 underline-offset-2 hover:underline"
            >
              View live logs
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17l5-5-5-5M20 7l-7 7" /></svg>
            </button>
          </div>
        )}
      </main>

      <ChatComposer onSend={handleSend} disabled={sending} />

      <LogDrawer logs={logs} open={logsOpen} onClose={() => setLogsOpen(false)} />
    </div>
  );
}
