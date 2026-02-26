// components/LogsPanel.tsx
'use client';
import { useEffect, useRef } from 'react';

interface LogEntry {
  agent: string;
  level: string;
  message: string;
  timestamp: string;
}

const LEVEL_COLORS: Record<string, string> = {
  INFO:  'text-blue-400',
  WARN:  'text-yellow-400',
  ERROR: 'text-red-400',
  DEBUG: 'text-gray-500',
};

const AGENT_COLORS: Record<string, string> = {
  GoalInterpreterAgent: 'text-purple-400',
  PlannerAgent:         'text-blue-400',
  ExecutionAgent:       'text-emerald-400',
  VerificationAgent:    'text-yellow-400',
  ReplannerAgent:       'text-orange-400',
  Orchestrator:         'text-gray-300',
};

interface LogsPanelProps {
  logs: LogEntry[];
}

export function LogsPanel({ logs }: LogsPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (logs.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-600 text-sm">
        Logs will stream here during execution...
      </div>
    );
  }

  return (
    <div className="space-y-1 font-mono text-xs max-h-80 overflow-y-auto">
      {logs.map((log, i) => (
        <div key={i} className="flex gap-2 items-start leading-relaxed">
          <span className="text-gray-600 flex-shrink-0 pt-0.5">
            {new Date(log.timestamp).toLocaleTimeString()}
          </span>
          <span className={`flex-shrink-0 w-5 pt-0.5 ${LEVEL_COLORS[log.level] || 'text-gray-400'}`}>
            {log.level[0]}
          </span>
          <span className={`flex-shrink-0 ${AGENT_COLORS[log.agent] || 'text-gray-400'}`}>
            [{log.agent}]
          </span>
          <span className="text-gray-300">{log.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
