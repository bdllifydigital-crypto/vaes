'use client';

import React from 'react';
import { getSupabaseBrowserClient } from '../lib/supabase';

interface LoginGateProps {
  children: (user: { id: string; email?: string }) => React.ReactNode;
}

export function LoginGate({ children }: LoginGateProps) {
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const [user, setUser] = React.useState<{ id: string; email?: string } | null>(null);
  const [checking, setChecking] = React.useState(true);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ? { id: data.session.user.id, email: data.session.user.email } : null);
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
    });

    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setError(authError.message);
    }
    setSubmitting(false);
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#131314] flex items-center justify-center text-[#9aa0a6] text-sm">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#131314] flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl bg-[#1e1f20] border border-[#2f3033] p-8 shadow-2xl">
          <div className="flex items-center gap-2.5 mb-6">
            <span className="h-3 w-3 rounded-full bg-gradient-to-tr from-blue-400 to-purple-400" />
            <h1 className="text-lg font-semibold text-[#e3e3e3] tracking-tight">VAES Control Plane</h1>
          </div>
          <p className="text-xs text-[#9aa0a6] mb-6">
            Private engineering workspace. Sign in with your authorized credentials.
          </p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#c4c7c5] mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@velludigital.com"
                className="w-full rounded-xl bg-[#131314] border border-[#3c4043] px-3.5 py-2.5 text-sm text-[#e3e3e3] placeholder-[#757575] focus:outline-none focus:border-blue-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#c4c7c5] mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl bg-[#131314] border border-[#3c4043] px-3.5 py-2.5 text-sm text-[#e3e3e3] placeholder-[#757575] focus:outline-none focus:border-blue-400"
              />
            </div>
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#a8c7fa] text-[#062e6f] font-semibold text-sm py-2.5 hover:bg-[#d3e3fd] transition disabled:opacity-50"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <>{children(user)}</>;
}
