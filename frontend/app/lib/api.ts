// lib/api.ts
// Use same-origin in browser so Next.js rewrites proxy to backend; full URL for SSR.
const API_URL =
  typeof window !== 'undefined'
    ? ''
    : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000');

function wrapNetworkError(e: unknown): Error {
  const msg =
    e instanceof TypeError && e.message === 'Failed to fetch'
      ? 'Cannot reach the backend. Start it with: cd backend && uvicorn app.main:app --reload --port 8000'
      : e instanceof Error
        ? e.message
        : String(e);
  return new Error(msg);
}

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
  try {
    const res = await fetch(`${API_URL}/api/goals/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_goal, user_id }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<Goal>;
  } catch (e) {
    throw wrapNetworkError(e);
  }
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
        throw wrapNetworkError(e);
      }
    }
  }
  throw new Error('Failed to fetch goal after retries');
}

export async function listGoals() {
  try {
    const res = await fetch(`${API_URL}/api/goals/`);
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<Goal[]>;
  } catch (e) {
    throw wrapNetworkError(e);
  }
}

export async function getGoalLogs(id: string) {
  try {
    const res = await fetch(`${API_URL}/api/goals/${id}/logs`);
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<Log[]>;
  } catch (e) {
    throw wrapNetworkError(e);
  }
}

export async function getAgentMessages(id: string) {
  try {
    const res = await fetch(`${API_URL}/api/goals/${id}/messages`);
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<AgentMessage[]>;
  } catch (e) {
    throw wrapNetworkError(e);
  }
}
