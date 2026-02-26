// components/GoalInput.tsx
'use client';
import { useState } from 'react';
import { createGoal } from '../lib/api';

const DEMO_GOAL = 'Plan my complete GATE preparation schedule for 3 months and generate a weekly study plan.';

interface GoalInputProps {
  onGoalCreated: (goalId: string) => void;
}

export function GoalInput({ onGoalCreated }: GoalInputProps) {
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    const text = goal.trim();
    if (!text || text.length < 10) {
      setError('Goal must be at least 10 characters.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const created = await createGoal(text);
      onGoalCreated(created.id);
      setGoal('');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create goal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-solasta-card border border-solasta-border rounded-2xl p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold">⚡</div>
        <div>
          <h2 className="text-white font-semibold">Submit Goal</h2>
          <p className="text-gray-400 text-xs">Describe what you want the autonomous system to achieve</p>
        </div>
      </div>

      <textarea
        className="w-full bg-solasta-bg border border-solasta-border rounded-xl p-4 text-gray-100 text-sm resize-none focus:outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600"
        rows={4}
        placeholder="E.g. Plan my complete GATE preparation schedule for 3 months..."
        value={goal}
        onChange={(e) => setGoal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.metaKey) handleSubmit();
        }}
      />

      {error && (
        <p className="text-red-400 text-xs mt-2">{error}</p>
      )}

      <div className="flex gap-3 mt-4">
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-900 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Launching Agents...
            </span>
          ) : (
            '🚀 Launch Autonomous Execution'
          )}
        </button>
        <button
          onClick={() => setGoal(DEMO_GOAL)}
          className="px-4 py-2.5 border border-solasta-border text-gray-400 hover:text-white hover:border-gray-500 rounded-xl text-sm transition-colors"
        >
          Demo
        </button>
      </div>
      <p className="text-gray-600 text-xs mt-2">⌘+Enter to submit</p>
    </div>
  );
}
