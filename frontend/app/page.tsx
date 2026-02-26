'use client';
import { useState, useEffect, useCallback } from 'react';
import { GoalInput } from './components/GoalInput';
import { StepsPanel } from './components/StepsPanel';
import { LogsPanel } from './components/LogsPanel';
import { DependencyGraph } from './components/DependencyGraph';
import { ProtocolPanel } from './components/ProtocolPanel';
import { GoalHistory } from './components/GoalHistory';
import { StatusBadge } from './components/StatusBadge';
import { useGoalWebSocket, WSEvent } from './hooks/useGoalWebSocket';
import { getGoal, getGoalLogs, getAgentMessages, listGoals } from './lib/api';
import type { Goal, Step, Log, AgentMessage } from './lib/api';

type TabKey = 'steps' | 'graph' | 'logs' | 'protocol';

export default function Dashboard() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [logs, setLogs] = useState<{ agent: string; level: string; message: string; timestamp: string }[]>([]);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('steps');

  // Load goals list on mount
  useEffect(() => {
    listGoals().then(setGoals).catch(console.error);
  }, []);

  // Load goal details when selection changes
  const loadGoal = useCallback(async (id: string) => {
    const [g, dbLogs, dbMsgs] = await Promise.all([
      getGoal(id),
      getGoalLogs(id),
      getAgentMessages(id),
    ]);
    setGoal(g);
    setSteps(g.plans.flatMap((p) => (p.is_active ? p.steps : [])));
    setLogs(dbLogs.map((l: Log) => ({
      agent: l.agent,
      level: l.level,
      message: l.message,
      timestamp: l.created_at,
    })));
    setMessages(dbMsgs);
  }, []);

  useEffect(() => {
    if (selectedGoalId) loadGoal(selectedGoalId);
  }, [selectedGoalId, loadGoal]);

  // WebSocket live updates
  const handleWsEvent = useCallback((event: WSEvent) => {
    const { event: type, data } = event;

    if (type === 'log') {
      setLogs((prev) => [...prev, {
        agent: data.agent as string,
        level: data.level as string,
        message: data.message as string,
        timestamp: data.timestamp as string,
      }]);
    }

    if (type === 'goal_status') {
      setGoal((prev) => prev ? {
        ...prev,
        status: data.status as string,
        final_outcome: (data.outcome as string) || prev.final_outcome,
      } : prev);
      setGoals((prev) => prev.map((g) =>
        g.id === selectedGoalId ? { ...g, status: data.status as string } : g
      ));
    }

    if (type === 'plan_created') {
      const incoming = data.steps as Step[];
      setSteps(incoming);
    }

    if (type === 'step_update') {
      setSteps((prev) =>
        prev.map((s) =>
          s.id === (data.step_id as string)
            ? {
                ...s,
                status: data.status as string,
                retry_count: data.retry_count as number,
                failure_reason: (data.failure_reason as string) || null,
                actual_output: (data.actual_output as Record<string, unknown>) || s.actual_output,
              }
            : s
        )
      );
    }

    if (type === 'step_replanned') {
      setSteps((prev) =>
        prev.map((s) =>
          s.id === (data.step_id as string)
            ? {
                ...s,
                description: data.new_description as string,
                action_type: data.new_action_type as string,
                is_replanned: true,
                status: 'PENDING',
              }
            : s
        )
      );
    }

    if (type === 'structured_goal') {
      setGoal((prev) =>
        prev ? { ...prev, structured_goal: data as Record<string, unknown> } : prev
      );
    }
  }, [selectedGoalId]);

  useGoalWebSocket(selectedGoalId, handleWsEvent);

  const handleGoalCreated = (id: string) => {
    setSelectedGoalId(id);
    setSteps([]);
    setLogs([]);
    setMessages([]);
    listGoals().then(setGoals);
  };

  const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'steps',    label: 'Execution Steps', icon: '⚙️' },
    { key: 'graph',    label: 'Dependency Graph', icon: '🔗' },
    { key: 'logs',     label: 'Live Logs',        icon: '📜' },
    { key: 'protocol', label: 'ASI:One Protocol', icon: '📡' },
  ];

  const completedCount = steps.filter((s) => s.status === 'COMPLETED').length;
  const failedCount = steps.filter((s) => s.status === 'FAILED').length;
  const replanCount = steps.filter((s) => s.is_replanned).length;

  const finalStepOutput: string | null = (() => {
    if (!steps.length) return null;

    const completedWithOutput = steps.filter(
      (s) => s.status === 'COMPLETED' && s.actual_output != null
    );
    if (!completedWithOutput.length) return null;

    // 1) Prefer completed LLM_GENERATION steps with output
    const llmCompleted = completedWithOutput.filter(
      (s) => s.action_type === 'LLM_GENERATION'
    );
    const candidate =
      llmCompleted.length > 0
        ? llmCompleted.reduce((a, b) =>
            a.step_order >= b.step_order ? a : b
          )
        : completedWithOutput.reduce((a, b) =>
            a.step_order >= b.step_order ? a : b
          );

    const out = candidate.actual_output as unknown;

    if (typeof out === 'string') return out;

    if (out && typeof out === 'object') {
      const obj = out as Record<string, unknown>;

      // Prefer dedicated generated_content field when present
      if (typeof obj.generated_content === 'string') {
        return obj.generated_content;
      }

      // Ignore pure technical write/DB outputs as "final output"
      const techKeys = ['records_written', 'table', 'key', 'status', 'status_code', 'integration'];
      const allKeys = Object.keys(obj);
      const nonTechKeys = allKeys.filter((k) => !techKeys.includes(k));

      if (nonTechKeys.length === 1 && typeof obj[nonTechKeys[0]] === 'string') {
        return obj[nonTechKeys[0]] as string;
      }

      // If nothing better, still show something rather than a technical record
      if (allKeys.length === 1 && typeof obj[allKeys[0]] === 'string') {
        return obj[allKeys[0]] as string;
      }

      return JSON.stringify(obj, null, 2);
    }

    return null;
  })();

  const handleCopyFinalOutput = async () => {
    if (!finalStepOutput) return;
    try {
      await navigator.clipboard.writeText(finalStepOutput);
      // Optional: could add a toast; keeping UI minimal for now.
    } catch {
      // ignore copy errors
    }
  };

  const handleDownloadMarkdown = () => {
    if (!finalStepOutput) return;
    const blob = new Blob([finalStepOutput], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gate-study-plan.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!finalStepOutput) return;
    const w = window.open('', '_blank');
    if (!w) return;

    // Very lightweight markdown-to-HTML for headings and lists
    const escapeHtml = (str: string) =>
      str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const lines = finalStepOutput.split('\n');
    const htmlLines = lines.map((line) => {
      if (line.startsWith('### ')) {
        return `<h3>${escapeHtml(line.slice(4))}</h3>`;
      }
      if (line.startsWith('## ')) {
        return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      }
      if (line.startsWith('# ')) {
        return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      }
      if (line.startsWith('- ')) {
        return `<p>• ${escapeHtml(line.slice(2))}</p>`;
      }
      return `<p>${escapeHtml(line)}</p>`;
    });

    w.document.write(`
      <html>
        <head>
          <title>GATE Study Plan</title>
          <style>
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 32px; color: #111827; }
            h1 { font-size: 28px; margin-bottom: 12px; }
            h2 { font-size: 20px; margin-top: 18px; margin-bottom: 8px; }
            h3 { font-size: 16px; margin-top: 14px; margin-bottom: 6px; }
            p { font-size: 13px; line-height: 1.5; margin: 4px 0; }
          </style>
        </head>
        <body>
          ${htmlLines.join('\n')}
        </body>
      </html>
    `);
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div className="min-h-screen bg-solasta-bg text-gray-100">
      {/* Header */}
      <header className="border-b border-solasta-border px-6 py-4">
        <div className="max-w-screen-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-sm font-bold">S</div>
            <div>
              <h1 className="text-white font-bold">Solasta</h1>
              <p className="text-gray-500 text-xs">Autonomous Multi-Agent AI System · ASI:One Protocol</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span>🤖 5 Agents Active</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            <span>System Online</span>
          </div>
        </div>
      </header>

      <div className="max-w-screen-2xl mx-auto flex gap-4 p-4 h-[calc(100vh-73px)]">
        {/* Sidebar */}
        <aside className="w-72 flex-shrink-0 flex flex-col gap-4 overflow-y-auto">
          <GoalInput onGoalCreated={handleGoalCreated} />

          <div className="bg-solasta-card border border-solasta-border rounded-2xl p-4 flex-1">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Goal History
            </h3>
            <GoalHistory
              goals={goals}
              selectedId={selectedGoalId}
              onSelect={setSelectedGoalId}
            />
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 flex flex-col gap-4 overflow-hidden">
          {/* Goal overview */}
          {goal ? (
            <div className="bg-solasta-card border border-solasta-border rounded-2xl p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold">{goal.raw_goal}</p>
                  {goal.structured_goal && (
                    <p className="text-gray-400 text-sm mt-1">
                      {(goal.structured_goal as Record<string,string>).expected_outcome}
                    </p>
                  )}
                  {goal.final_outcome && (
                    <div className="mt-2 text-sm bg-emerald-950/30 border border-emerald-800/40 rounded-lg px-3 py-2 text-emerald-300">
                      ✓ {goal.final_outcome}
                    </div>
                  )}
                  {finalStepOutput && (
                    <div className="mt-3 text-sm bg-solasta-bg border border-solasta-border rounded-lg">
                      <div className="px-3 py-2 border-b border-solasta-border flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                          Final Output
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleCopyFinalOutput}
                            className="px-2 py-1 rounded-md border border-solasta-border text-[10px] text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
                          >
                            Copy
                          </button>
                          <button
                            onClick={handleDownloadMarkdown}
                            className="px-2 py-1 rounded-md border border-solasta-border text-[10px] text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
                          >
                            .md
                          </button>
                          <button
                            onClick={handleExportPdf}
                            className="px-2 py-1 rounded-md border border-solasta-border text-[10px] text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
                          >
                            PDF
                          </button>
                        </div>
                      </div>
                      <pre className="px-3 py-2 text-gray-100 whitespace-pre-wrap break-words max-h-64 overflow-auto text-xs">
                        {finalStepOutput}
                      </pre>
                    </div>
                  )}
                </div>
                <StatusBadge status={goal.status} />
              </div>

              {/* Stats bar */}
              {steps.length > 0 && (
                <div className="flex gap-6 mt-4 pt-4 border-t border-solasta-border text-sm">
                  <div>
                    <span className="text-gray-500 text-xs">Total</span>
                    <p className="text-white font-semibold">{steps.length}</p>
                  </div>
                  <div>
                    <span className="text-gray-500 text-xs">Completed</span>
                    <p className="text-emerald-400 font-semibold">{completedCount}</p>
                  </div>
                  <div>
                    <span className="text-gray-500 text-xs">Failed</span>
                    <p className="text-red-400 font-semibold">{failedCount}</p>
                  </div>
                  <div>
                    <span className="text-gray-500 text-xs">Replanned</span>
                    <p className="text-orange-400 font-semibold">{replanCount}</p>
                  </div>
                  {/* Progress bar */}
                  <div className="flex-1 flex items-center">
                    <div className="w-full bg-solasta-bg rounded-full h-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${steps.length ? (completedCount / steps.length) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="text-gray-400 text-xs ml-2 flex-shrink-0">
                      {steps.length ? Math.round((completedCount / steps.length) * 100) : 0}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-solasta-card border border-solasta-border rounded-2xl p-8 text-center text-gray-600">
              <div className="text-4xl mb-3">🤖</div>
              <p className="text-sm">Submit a goal or select one from history to see the execution dashboard</p>
            </div>
          )}

          {/* Tabbed content */}
          <div className="bg-solasta-card border border-solasta-border rounded-2xl flex flex-col flex-1 overflow-hidden">
            <div className="flex border-b border-solasta-border px-4">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-3 text-xs font-medium transition-colors border-b-2 -mb-px ${
                    activeTab === tab.key
                      ? 'border-blue-500 text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === 'steps' && <StepsPanel steps={steps} />}
              {activeTab === 'graph' && <DependencyGraph steps={steps} />}
              {activeTab === 'logs' && <LogsPanel logs={logs} />}
              {activeTab === 'protocol' && <ProtocolPanel messages={messages} />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
