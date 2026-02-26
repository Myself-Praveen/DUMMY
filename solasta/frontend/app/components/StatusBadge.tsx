// components/StatusBadge.tsx
'use client';

const STATUS_STYLES: Record<string, string> = {
  PENDING:     'bg-gray-800 text-gray-400 border-gray-600',
  IN_PROGRESS: 'bg-blue-900/50 text-blue-300 border-blue-500 animate-pulse',
  PLANNING:    'bg-purple-900/50 text-purple-300 border-purple-500 animate-pulse',
  EXECUTING:   'bg-blue-900/50 text-blue-300 border-blue-500 animate-pulse',
  COMPLETED:   'bg-emerald-900/50 text-emerald-300 border-emerald-500',
  FAILED:      'bg-red-900/50 text-red-300 border-red-500',
  SKIPPED:     'bg-gray-800 text-gray-500 border-gray-600',
};

const STATUS_ICONS: Record<string, string> = {
  PENDING: '○',
  IN_PROGRESS: '◉',
  PLANNING: '◉',
  EXECUTING: '◉',
  COMPLETED: '✓',
  FAILED: '✗',
  SKIPPED: '—',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.PENDING;
  const icon = STATUS_ICONS[status] || '○';
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full border ${style}`}>
      <span>{icon}</span>
      {status}
    </span>
  );
}
