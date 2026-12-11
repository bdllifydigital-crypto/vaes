'use client';

import React from 'react';
import {
  getSupabaseBrowserClient,
  VaesProject,
  VaesThread,
  VaesMessage,
  VaesRun,
  VaesRunLog,
} from '../lib/supabase';
import { DeployStatus } from './DeployStatus';
import { CommitBadge } from './CommitBadge';
import { LogDrawer } from './LogDrawer';
import { NewProjectModal } from './NewProjectModal';

interface ChatProps {
  user: { id: string; email?: string };
}

const ACTIVE_RUN_STATUSES = new Set(['queued', 'cloning', 'coding', 'verifying', 'pushing', 'deploying']);
function isRunActive(status?: string | null): boolean {
  return Boolean(status && ACTIVE_RUN_STATUSES.has(status));
}

export function Chat({ user }: ChatProps) {
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [projects, setProjects] = React.useState<VaesProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('');
  const [threads, setThreads] = React.useState<VaesThread[]>([]);
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<'chat' | 'autonomous'>('autonomous');
  const [messages, setMessages] = React.useState<VaesMessage[]>([]);
  const [activeRun, setActiveRun] = React.useState<VaesRun | null>(null);
  const [logs, setLogs] = React.useState<VaesRunLog[]>([]);
  const [logsOpen, setLogsOpen] = React.useState(false);
  const [newProjectOpen, setNewProjectOpen] = React.useState(false);
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [waitingChatReply, setWaitingChatReply] = React.useState(false);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const [stalledSeconds, setStalledSeconds] = React.useState<number>(0);
  const lastActivityRef = React.useRef<number>(Date.now());
  const alertedRunRef = React.useRef<string | null>(null);

  const triggerAlert = React.useCallback((title: string, body: string) => {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {}

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  }, []);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  const loadInitialData = React.useCallback(async () => {
    const [{ data: projData }, { data: threadData }] = await Promise.all([
      supabase.from('vaes_projects').select('*').order('name', { ascending: true }),
      supabase
        .from('vaes_threads')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false }),
    ]);

    if (projData) {
      setProjects(projData as VaesProject[]);
      if (projData.length > 0 && !selectedProjectId) {
        setSelectedProjectId(projData[0].id);
      }
    }
    if (threadData) {
      setThreads(threadData as VaesThread[]);
    }
  }, [supabase, user.id, selectedProjectId]);

  React.useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  React.useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      setActiveRun(null);
      setLogs([]);
      return;
    }

    (async () => {
      const [{ data: msgData }, { data: runData }] = await Promise.all([
        supabase
          .from('vaes_messages')
          .select('*')
          .eq('thread_id', activeThreadId)
          .order('created_at', { ascending: true }),
        supabase
          .from('vaes_runs')
          .select('*')
          .eq('thread_id', activeThreadId)
          .order('created_at', { ascending: false })
          .limit(1),
      ]);

      if (msgData && msgData.length > 0) {
        setMessages((prev) => {
          const map = new Map<string, VaesMessage>();
          for (const m of prev) map.set(m.id, m);
          for (const m of msgData as VaesMessage[]) map.set(m.id, m);
          return Array.from(map.values()).sort(
            (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
          );
        });
      }
      const latestRun = runData && runData.length > 0 ? (runData[0] as VaesRun) : null;
      setActiveRun(latestRun);

      if (latestRun) {
        const { data: logData } = await supabase
          .from('vaes_run_logs')
          .select('*')
          .eq('run_id', latestRun.id)
          .order('id', { ascending: true });
        if (logData) setLogs(logData as VaesRunLog[]);
      } else {
        setLogs([]);
      }
    })();
  }, [activeThreadId, supabase]);

  React.useEffect(() => {
    if (!activeThreadId) return;
    const msgChannel = supabase
      .channel(`thread-msgs-${activeThreadId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'vaes_messages', filter: `thread_id=eq.${activeThreadId}` },
        (payload: { new: unknown }) => {
          const incoming = payload.new as VaesMessage;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          if (incoming.role === 'assistant') {
            setWaitingChatReply(false);
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(msgChannel);
    };
  }, [activeThreadId, supabase]);

  React.useEffect(() => {
    if (!activeRun) return;

    const channel = supabase
      .channel(`run-${activeRun.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'vaes_runs', filter: `id=eq.${activeRun.id}` },
        (payload: { new: unknown }) => {
          const updated = payload.new as VaesRun;
          lastActivityRef.current = Date.now();
          setStalledSeconds(0);
          setActiveRun(updated);
          if (updated.status === 'failed' || updated.status === 'completed') {
            triggerAlert(
              `VAES Run ${updated.status.toUpperCase()}`,
              updated.error_summary || `Run #${updated.id.slice(0, 8)} finished with status: ${updated.status}`,
            );
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'vaes_run_logs', filter: `run_id=eq.${activeRun.id}` },
        (payload: { new: unknown }) => {
          lastActivityRef.current = Date.now();
          setStalledSeconds(0);
          setLogs((prev) => [...prev, payload.new as VaesRunLog]);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeRun, supabase]);

  React.useEffect(() => {
    if (!activeRun || !isRunActive(activeRun.status)) {
      setStalledSeconds(0);
      return;
    }
    lastActivityRef.current = Date.now();
    const timer = setInterval(() => {
      const idle = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      setStalledSeconds(idle);
      if (idle >= 90 && alertedRunRef.current !== activeRun.id) {
        alertedRunRef.current = activeRun.id;
        triggerAlert(
          'VAES Run May Be Stuck',
          `Run #${activeRun.id.slice(0, 8)} has emitted no logs for ${idle}s. Check Live logs or VPS memory.`,
        );
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [activeRun, triggerAlert]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeRun]);

  const isRunning =
    sending ||
    waitingChatReply ||
    isRunActive(activeRun?.status);

  const handleStop = async () => {
    setWaitingChatReply(false);
    setSending(false);
    if (activeRun && isRunActive(activeRun.status)) {
      const { data } = await supabase
        .from('vaes_runs')
        .update({
          status: 'cancelled',
          error_summary: 'Stopped by user.',
          finished_at: new Date().toISOString(),
        })
        .eq('id', activeRun.id)
        .select()
        .single();
      if (data) setActiveRun(data as VaesRun);
    }
  };

  const handleNewChat = () => {
    setWaitingChatReply(false);
    setActiveThreadId(null);
    setMessages([]);
    setActiveRun(null);
    setLogs([]);
    setStatusError(null);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleDeleteThread = async (e: React.MouseEvent, threadId: string) => {
    e.stopPropagation();
    await supabase.from('vaes_threads').delete().eq('id', threadId);
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      handleNewChat();
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;

    if (mode === 'autonomous' && !selectedProjectId) {
      setStatusError('Select or register a target repository in vaes_projects first.');
      return;
    }

    setStatusError(null);
    setStalledSeconds(0);
    lastActivityRef.current = Date.now();
    alertedRunRef.current = null;
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    setSending(true);
    setInput('');

    try {
      let threadId = activeThreadId;
      let createdNewThread: VaesThread | null = null;

      if (!threadId) {
        const { data: newThread, error: threadErr } = await supabase
          .from('vaes_threads')
          .insert({
            user_id: user.id,
            project_id: selectedProjectId || null,
            title: prompt.slice(0, 60),
            mode,
          })
          .select()
          .single();

        if (threadErr || !newThread) throw new Error(threadErr?.message || 'Failed to create thread');
        threadId = newThread.id;
        createdNewThread = newThread as VaesThread;
      } else {
        await supabase
          .from('vaes_threads')
          .update({ mode, updated_at: new Date().toISOString() })
          .eq('id', threadId);
      }

      let runId: string | null = null;

      if (mode === 'autonomous') {
        const { data: createdRun, error: runErr } = await supabase
          .from('vaes_runs')
          .insert({
            thread_id: threadId,
            project_id: selectedProjectId,
            status: 'queued',
            prompt,
          })
          .select()
          .single();

        if (runErr || !createdRun) throw new Error(runErr?.message || 'Failed to queue run');
        runId = createdRun.id;
        setActiveRun(createdRun as VaesRun);
        setLogs([]);
      }

      const { data: insertedMsg, error: msgErr } = await supabase
        .from('vaes_messages')
        .insert({
          thread_id: threadId,
          role: 'user',
          content: prompt,
          run_id: runId,
        })
        .select()
        .single();

      if (msgErr || !insertedMsg) throw new Error(msgErr?.message || 'Failed to save message');
      setMessages((prev) => (prev.some((m) => m.id === insertedMsg.id) ? prev : [...prev, insertedMsg as VaesMessage]));

      if (mode === 'chat') {
        setWaitingChatReply(true);
      }

      if (createdNewThread) {
        setActiveThreadId(threadId);
        setThreads((prev) => [createdNewThread!, ...prev]);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Unexpected error dispatching request.');
    } finally {
      setSending(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#131314] text-[#e3e3e3]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 flex flex-col bg-[#1e1f20] border-r border-[#2f3033] transition-all duration-200 ${
          sidebarOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-full md:w-0 md:overflow-hidden'
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-full p-2 text-[#c4c7c5] hover:bg-[#2f3033]"
            title="Collapse sidebar"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="text-xs font-medium tracking-wider uppercase text-[#9aa0a6]">VAES</span>
        </div>

        <div className="px-3 py-2">
          <button
            onClick={handleNewChat}
            className="flex items-center gap-3 w-full rounded-full bg-[#282a2c] hover:bg-[#333537] px-4 py-2.5 text-sm font-medium text-[#e3e3e3] transition"
          >
            <svg className="h-4 w-4 text-[#a8c7fa]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2">
          <div className="px-3 py-1.5 text-xs font-medium text-[#9aa0a6]">Recent</div>
          {threads.length === 0 ? (
            <p className="px-3 py-4 text-xs text-[#757575]">No runs or chats yet.</p>
          ) : (
            <ul className="space-y-1">
              {threads.map((t) => {
                const isActive = t.id === activeThreadId;
                return (
                  <li key={t.id}>
                    <div
                      onClick={() => {
                        setActiveThreadId(t.id);
                        if (t.project_id) setSelectedProjectId(t.project_id);
                        setMode(t.mode);
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          setSidebarOpen(false);
                        }
                      }}
                      className={`group flex items-center justify-between rounded-full px-3.5 py-2 text-sm cursor-pointer transition ${
                        isActive
                          ? 'bg-[#004a77] text-[#c2e7ff] font-medium'
                          : 'text-[#c4c7c5] hover:bg-[#282a2c]'
                      }`}
                    >
                      <span className="truncate pr-2">{t.title || 'Untitled session'}</span>
                      <button
                        onClick={(e) => handleDeleteThread(e, t.id)}
                        className="opacity-0 group-hover:opacity-100 text-[#9aa0a6] hover:text-rose-300 p-1 rounded-full"
                        title="Delete chat"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-[#2f3033] p-3 flex items-center justify-between text-xs text-[#9aa0a6]">
          <span className="truncate max-w-[165px]">{user.email}</span>
          <button
            onClick={handleSignOut}
            className="rounded-full px-2.5 py-1 text-[#c4c7c5] hover:bg-[#2f3033] hover:text-white transition"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center justify-between px-4 py-3 border-b border-[#1e1f20]">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-full p-2 text-[#c4c7c5] hover:bg-[#1e1f20]"
                title="Open chat history"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            )}
            <div className="flex items-center gap-2">
              <span className="text-lg font-medium text-[#e3e3e3]">VAES</span>
              <span className="rounded-full bg-[#1e1f20] border border-[#2f3033] px-2.5 py-0.5 text-[11px] text-[#a8c7fa]">
                Qwen 2.5 Coder 32B
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-full bg-[#1e1f20] border border-[#2f3033] px-3.5 py-1.5 text-xs text-[#e3e3e3] focus:outline-none focus:border-[#a8c7fa]"
              aria-label="Target repository"
            >
              <option value="">Select repository…</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.slug})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setNewProjectOpen(true)}
              className="rounded-full bg-[#282a2c] hover:bg-[#333537] border border-[#3c4043] px-3 py-1.5 text-xs font-medium text-[#a8c7fa] transition"
              title="Create and register a new GitHub repository"
            >
              + New
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 && !activeRun ? (
              <div className="pt-16 pb-8 text-center md:text-left">
                <h1 className="text-3xl md:text-4xl font-medium bg-gradient-to-r from-[#4285f4] via-[#9b72cb] to-[#d96570] bg-clip-text text-transparent">
                  Hello, Bradley
                </h1>
                <p className="mt-2 text-xl md:text-2xl text-[#5f6368] font-normal">
                  What would you like to build or deploy today?
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-3xl px-5 py-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#282a2c] text-[#e3e3e3]'
                        : 'bg-transparent text-[#e3e3e3] border border-[#2f3033]'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))
            )}

            {activeRun && (
              <div className="rounded-2xl border border-[#2f3033] bg-[#1e1f20] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono text-[#9aa0a6]">
                      Run #{activeRun.id.slice(0, 8)}
                    </span>
                    <DeployStatus status={activeRun.status as any} />
                  </div>
                  <button
                    onClick={() => setLogsOpen(true)}
                    className="rounded-full bg-[#282a2c] hover:bg-[#333537] px-3 py-1 text-xs font-medium text-[#a8c7fa] transition"
                  >
                    Live logs ({logs.length})
                  </button>
                </div>

                {stalledSeconds >= 60 && isRunActive(activeRun.status) && (
                  <div className="mt-3 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-300 flex items-center justify-between">
                    <span>⚠️ No log activity for {stalledSeconds}s — runner may be installing heavy packages or stalled.</span>
                    <button
                      type="button"
                      onClick={() => setLogsOpen(true)}
                      className="underline font-medium ml-2"
                    >
                      Inspect logs
                    </button>
                  </div>
                )}

                {(activeRun.commit_hash || activeRun.deploy_url || activeRun.error_summary) && (
                  <div className="mt-3 pt-3 border-t border-[#2f3033] flex flex-wrap items-center gap-3 text-xs">
                    {activeRun.commit_hash && <CommitBadge commitHash={activeRun.commit_hash} />}
                    {activeRun.deploy_url && (
                      <a
                        href={activeRun.deploy_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#a8c7fa] hover:underline"
                      >
                        {activeRun.deploy_url}
                      </a>
                    )}
                    {activeRun.error_summary && (
                      <span className="text-rose-300">{activeRun.error_summary}</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {statusError && (
              <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
                {statusError}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </main>

        <footer className="px-4 pb-5 pt-2">
          <form
            onSubmit={handleSend}
            className="max-w-3xl mx-auto rounded-3xl bg-[#1e1f20] border border-[#2f3033] focus-within:border-[#4c4f54] px-4 py-3 shadow-lg"
          >
            <textarea
              rows={3}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!isRunning) handleSend(e);
                }
              }}
              placeholder={
                mode === 'autonomous'
                  ? 'Describe an engineering task for VAES to code, test, and push…'
                  : 'Ask VAES a question…'
              }
              className="w-full min-h-[72px] max-h-[220px] overflow-y-auto resize-y bg-transparent text-sm leading-relaxed text-[#e3e3e3] placeholder-[#9aa0a6] focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <div className="inline-flex rounded-full bg-[#131314] p-0.5 border border-[#2f3033]">
                <button
                  type="button"
                  onClick={() => setMode('autonomous')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    mode === 'autonomous'
                      ? 'bg-[#004a77] text-[#c2e7ff]'
                      : 'text-[#9aa0a6] hover:text-[#e3e3e3]'
                  }`}
                >
                  Autonomous Run
                </button>
                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    mode === 'chat'
                      ? 'bg-[#004a77] text-[#c2e7ff]'
                      : 'text-[#9aa0a6] hover:text-[#e3e3e3]'
                  }`}
                >
                  Chat
                </button>
              </div>

              {isRunning ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 transition"
                  title="Stop running task"
                  aria-label="Stop running task"
                >
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-400 animate-pulse" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="rounded-full bg-[#a8c7fa] p-2 text-[#062e6f] hover:bg-[#d3e3fd] disabled:opacity-40 transition"
                  aria-label="Send prompt"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </button>
              )}
            </div>
          </form>
        </footer>
      </div>

      <LogDrawer logs={logs} open={logsOpen} onClose={() => setLogsOpen(false)} />

      <NewProjectModal
        open={newProjectOpen}
        userId={user.id}
        onClose={() => setNewProjectOpen(false)}
        onCreated={async (newId) => {
          await loadInitialData();
          setSelectedProjectId(newId);
        }}
      />
    </div>
  );
}










