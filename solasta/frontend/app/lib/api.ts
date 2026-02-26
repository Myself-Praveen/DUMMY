// lib/api.ts
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const WS_URL_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000';

// Export so WebSocket hook can use same base
export { WS_URL_BASE };

export interface Goal {
  id: string;
  user_id: string;
  raw_goal: string;
  structured_goal: Record<string, unknown> | null;
  status: string;
  final_outcome: string | null;
  plans: Plan[];
  created_at: string;
  updated_at: string;
}

export interface Plan {
  id: string;
  goal_id: string;
  version: number;
  is_active: boolean;
  steps: Step[];
  created_at: string;
}

export interface Step {
  id: string;
  plan_id: string;
  step_order: number;
  description: string;
  action_type: string;
  input_schema: Record<string, unknown> | null;
  expected_output_schema: Record<string, unknown> | null;
  depends_on: string[];
  status: string;
  retry_count: number;
  failure_reason: string | null;
  actual_output: Record<string, unknown> | null;
  is_replanned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Log {
  id: string;
  goal_id: string;
  level: string;
  agent: string;
  message: string;
  created_at: string;
}

export interface AgentMessage {
  id: string;
  goal_id: string;
  protocol: string;
  sender: string;
  receiver: string;
  message_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export async function createGoal(raw_goal: string, user_id = 'user_demo') {
  const res = await fetch(`${API_URL}/api/goals/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw_goal, user_id }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Goal>;
}

export async function getGoal(id: string, retries = 3): Promise<Goal> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(`${API_URL}/api/goals/${id}`);
      if (!res.ok) throw new Error(await res.text());
      return res.json() as Promise<Goal>;
    } catch (e) {
      if (attempt < retries - 1) {
        await new Promise(r => setTimeout(r, 800)); // wait 800ms then retry
      } else {
        throw e;
      }
    }
  }
  throw new Error('Failed to fetch goal after retries');
}

export async function listGoals() {
  const res = await fetch(`${API_URL}/api/goals/`);
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Goal[]>;
}

export async function getGoalLogs(id: string) {
  const res = await fetch(`${API_URL}/api/goals/${id}/logs`);
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Log[]>;
}

export async function getAgentMessages(id: string) {
  const res = await fetch(`${API_URL}/api/goals/${id}/messages`);
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<AgentMessage[]>;
}
