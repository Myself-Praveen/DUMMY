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
    try {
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
    } catch (e) {
      console.error('Failed to load goal:', e);
      // Will be populated via WebSocket events instead
    }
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

  const handleGoalCreated = useCallback((id: string) => {
    // Reset state for new goal
    setSteps([]);
    setLogs([]);
    setMessages([]);
    setGoal(null);

    // Add optimistic goal entry to history immediately
    setGoals((prev) => [
      {
        id,
        user_id: 'user_demo',
        raw_goal: '(loading...)',
        structured_goal: null,
        status: 'PENDING',
        final_outcome: null,
        plans: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as Goal,
      ...prev,
    ]);

    // Select it — the useEffect will load it, with retry logic in getGoal
    setSelectedGoalId(id);

    // Refresh goals list after a short delay to get real data
    setTimeout(() => listGoals().then(setGoals).catch(console.error), 2000);
  }, []);

  const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'steps',    label: 'Execution Steps', icon: '⚙️' },
    { key: 'graph',    label: 'Dependency Graph', icon: '🔗' },
    { key: 'logs',     label: 'Live Logs',        icon: '📜' },
    { key: 'protocol', label: 'ASI:One Protocol', icon: '📡' },
  ];

  const completedCount = steps.filter((s) => s.status === 'COMPLETED').length;
  const failedCount = steps.filter((s) => s.status === 'FAILED').length;
  const replanCount = steps.filter((s) => s.is_replanned).length;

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
