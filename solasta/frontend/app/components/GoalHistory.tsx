// components/GoalHistory.tsx
'use client';
import type { Goal } from '../lib/api';
import { StatusBadge } from './StatusBadge';

interface GoalHistoryProps {
  goals: Goal[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function GoalHistory({ goals, selectedId, onSelect }: GoalHistoryProps) {
  if (goals.length === 0) {
    return (
      <div className="text-gray-600 text-sm text-center py-8">
        No goals yet
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {goals.map((goal) => (
        <button
          key={goal.id}
          onClick={() => onSelect(goal.id)}
          className={`w-full text-left p-3 rounded-xl border transition-all ${
            selectedId === goal.id
              ? 'border-blue-500/60 bg-blue-950/20'
              : 'border-solasta-border bg-solasta-card hover:border-gray-600'
          }`}
        >
          <p className="text-sm text-gray-200 leading-snug line-clamp-2 mb-2">
            {goal.raw_goal}
          </p>
          <div className="flex items-center justify-between">
            <StatusBadge status={goal.status} />
            <span className="text-gray-600 text-xs">
              {new Date(goal.created_at).toLocaleDateString()}
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}
