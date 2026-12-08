'use client';

interface ModeSwitchProps {
  mode: 'chat' | 'autonomous';
  onChange: (mode: 'chat' | 'autonomous') => void;
}

const modeLabel: Record<'chat' | 'autonomous', string> = {
  chat: 'Chat',
  autonomous: 'Autonomous Run',
};

const modes: ReadonlyArray<'chat' | 'autonomous'> = ['chat', 'autonomous'];

function buttonClass(modeValue: 'chat' | 'autonomous', current: 'chat' | 'autonomous'): string {
  return `rounded-md px-3 py-1.5 text-sm font-medium transition ${
    modeValue === current ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
  }`;
}

export function ModeSwitch({ mode, onChange }: ModeSwitchProps) {
  return (
    <div className="inline-flex items-center justify-between w-full rounded-lg border border-slate-200 bg-white p-1">
      {modes.map((m) => (
        <button
          key={m}
          onClick={() => onChange(m)}
          aria-pressed={mode === m}
          className={buttonClass(m, mode)}
        >
          {modeLabel[m]}
        </button>
      ))}
    </div>
  );
}
