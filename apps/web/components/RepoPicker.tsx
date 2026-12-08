'use client';

interface RepoPickerProps {
  projects: Array<{ id: string; slug: string; name: string }>;
  value: string | null;
  onChange: (id: string | null) => void;
}

export function RepoPicker({ projects, value, onChange }: RepoPickerProps) {
  return (
    <div className="flex items-center gap-3">
      <label className="text-xs font-medium text-slate-500 uppercase tracking-wider">Repo</label>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        aria-label="Select managed target repository"
      >
        <option value="">Select a repository</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name} ({project.slug})
          </option>
        ))}
      </select>
    </div>
  );
}
