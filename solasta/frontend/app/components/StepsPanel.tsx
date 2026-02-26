// components/StepsPanel.tsx
'use client';
import { StatusBadge } from './StatusBadge';
import type { Step } from '../lib/api';

const ACTION_COLORS: Record<string, string> = {
  INTERNAL_LOGIC:  'text-blue-400',
  DATABASE_WRITE:  'text-purple-400',
  API_CALL:        'text-yellow-400',
  LLM_GENERATION:  'text-emerald-400',
  MOCK_INTEGRATION: 'text-orange-400',
};

interface StepsPanelProps {
  steps: Step[];
}

export function StepsPanel({ steps }: StepsPanelProps) {
  if (steps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-gray-600">
        <span className="text-3xl mb-2">📋</span>
        <p className="text-sm">Plan will appear here once the Planner Agent runs</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {steps.map((step, idx) => (
        <div
          key={step.id}
          className={`border rounded-xl p-4 transition-all ${
            step.status === 'IN_PROGRESS'
              ? 'border-blue-500/50 bg-blue-950/20'
              : step.status === 'COMPLETED'
              ? 'border-emerald-800/50 bg-emerald-950/10'
              : step.status === 'FAILED'
              ? 'border-red-800/50 bg-red-950/10'
              : 'border-solasta-border bg-solasta-card'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-solasta-bg border border-solasta-border flex items-center justify-center text-xs text-gray-400 mt-0.5">
                {step.step_order}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-100 font-medium leading-snug">
                  {step.description}
                  {step.is_replanned && (
                    <span className="ml-2 text-xs text-orange-400 font-normal">[REPLANNED]</span>
                  )}
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className={`text-xs font-mono ${ACTION_COLORS[step.action_type] || 'text-gray-400'}`}>
                    {step.action_type}
                  </span>
                  {step.retry_count > 0 && (
                    <span className="text-xs text-yellow-500">↺ retry {step.retry_count}</span>
                  )}
                </div>
                {step.failure_reason && (
                  <p className="text-xs text-red-400 mt-1.5 bg-red-950/30 rounded p-2">
                    ✗ {step.failure_reason}
                  </p>
                )}
                {step.actual_output && step.status === 'COMPLETED' && (
                  <details className="mt-2">
                    <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">
                      View output
                    </summary>
                    <pre className="text-xs text-gray-400 bg-solasta-bg rounded p-2 mt-1 overflow-auto max-h-32">
                      {JSON.stringify(step.actual_output, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            </div>
            <StatusBadge status={step.status} />
          </div>
        </div>
      ))}
    </div>
  );
}
