'use client';

import React from 'react';

interface ChatComposerProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function ChatComposer({ onSend, disabled }: ChatComposerProps) {
  const [text, setText] = React.useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
  };

  return (
    <form onSubmit={handleSubmit} className="sticky bottom-0 z-20 w-full border-t border-slate-200 bg-white pt-2 pb-2 px-3">
      <div className="max-w-md mx-auto">
        <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={disabled}
            placeholder={disabled ? 'Run in progress…' : 'Ask VAES…'}
            className="flex-1 rounded-none border-0 bg-transparent px-2 py-2 text-sm focus:ring-0 outline-none sm:px-3"
            autoComplete="off"
            spellCheck="false"
          />
          <button
            type="submit"
            disabled={disabled || !text.trim()}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 disabled:pointer-events-none"
          >
            Send
          </button>
        </div>
      </div>
    </form>
  );
}
