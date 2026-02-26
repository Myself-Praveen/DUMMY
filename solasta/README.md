# 🚀 Solasta — Autonomous Multi-Agent AI System
### Hackathon: Solasta 2026

> A production-grade autonomous AI agent system featuring multi-agent planning, execution, verification, adaptive replanning, persistent memory, WebSocket live updates, and ASI:One protocol compliance.

---

## 🏗 Architecture

```
User Goal
   │
   ▼
┌─────────────────────┐
│  Goal Interpreter   │  → Converts raw text → StructuredGoal JSON
│  Agent              │
└─────────┬───────────┘
          │ ASI:One GOAL_RESPONSE
          ▼
┌─────────────────────┐
│  Planner Agent      │  → Creates dependency-aware step plan
└─────────┬───────────┘
          │ ASI:One PLAN_RESPONSE
          ▼
┌─────────────────────┐
│  Execution Agent    │  → Executes each step (Internal/DB/API/LLM/Mock)
└─────────┬───────────┘
          │ ASI:One EXECUTION_RESULT
          ▼
┌─────────────────────┐
│  Verification Agent │  → Validates output against expected schema
└─────────┬───────────┘
          │ (on failure) ASI:One REPLAN_REQUEST
          ▼
┌─────────────────────┐
│  Replanner Agent    │  → Generates alternative step → resumes execution
└─────────────────────┘
          │
          ▼
    PostgreSQL
    (Goals, Plans, Steps, StepExecutions, Logs, AgentMessages)
          │
          ▼
    WebSocket → Frontend Dashboard
```

---

## 📁 Project Structure

```
solasta/
├── backend/
│   ├── app/
│   │   ├── agents/
│   │   │   ├── goal_interpreter.py   # Goal Interpreter Agent
│   │   │   ├── planner.py            # Planner Agent
│   │   │   ├── executor.py           # Execution Agent
│   │   │   ├── verifier.py           # Verification Agent
│   │   │   └── replanner.py          # Adaptive Replanner Agent
│   │   ├── api/
│   │   │   ├── goals.py              # REST API routes
│   │   │   └── ws.py                 # WebSocket endpoint
│   │   ├── core/
│   │   │   ├── config.py             # Settings/env management
│   │   │   ├── llm.py                # Abstracted LLM client
│   │   │   └── protocol.py           # ASI:One message protocol
│   │   ├── db/
│   │   │   ├── database.py           # Async SQLAlchemy engine
│   │   │   └── models.py             # ORM models
│   │   ├── schemas/
│   │   │   └── goal.py               # Pydantic schemas
│   │   ├── services/
│   │   │   └── orchestrator.py       # Main execution orchestrator
│   │   ├── websocket/
│   │   │   └── manager.py            # WebSocket connection manager
│   │   └── main.py                   # FastAPI app entry point
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── app/
│   │   ├── components/
│   │   │   ├── GoalInput.tsx          # Goal submission chat UI
│   │   │   ├── StepsPanel.tsx         # Execution steps list
│   │   │   ├── DependencyGraph.tsx    # React Flow graph
│   │   │   ├── LogsPanel.tsx          # Live execution logs
│   │   │   ├── ProtocolPanel.tsx      # ASI:One messages viewer
│   │   │   ├── GoalHistory.tsx        # Past goals sidebar
│   │   │   └── StatusBadge.tsx        # Status indicator
│   │   ├── hooks/
│   │   │   └── useGoalWebSocket.ts    # WebSocket hook
│   │   ├── lib/
│   │   │   └── api.ts                 # Backend API client
│   │   ├── page.tsx                   # Main dashboard
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── package.json
│   ├── Dockerfile
│   └── .env.local.example
└── docker-compose.yml
```

---

## ⚡ Quick Start

### Prerequisites
- Docker & Docker Compose
- OpenAI API key (or compatible provider)

### 1. Clone and configure

```bash
git clone <repo>
cd solasta

# Set your OpenAI API key
export OPENAI_API_KEY=your_key_here
```

### 2. Start everything with Docker

```bash
docker-compose up --build
```

- Backend: http://localhost:8000
- Frontend: http://localhost:3000
- API Docs: http://localhost:8000/docs

### 3. Manual setup (without Docker)

**Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your DATABASE_URL and OPENAI_API_KEY
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

---

## 🧪 Demo Test Case

Submit this goal via the UI or API:

```
"Plan my complete GATE preparation schedule for 3 months and generate a weekly study plan."
```

What you'll observe:
1. **Goal Interpreter** converts it to structured JSON with constraints, domain, expected outcome
2. **Planner Agent** creates 8–12 dependency-aware steps
3. **Execution Agent** executes steps — **Step 3 intentionally fails on first attempt** (simulating external data source failure)
4. **Verification Agent** catches the failure
5. **Replanner Agent** generates an alternative approach for Step 3
6. Execution resumes with the replanned step
7. All steps complete — final outcome displayed

---

## 🌐 REST API

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/goals/` | Submit new goal (triggers execution) |
| GET | `/api/goals/` | List all goals |
| GET | `/api/goals/{id}` | Get goal details with plan & steps |
| GET | `/api/goals/{id}/logs` | Get execution logs |
| GET | `/api/goals/{id}/messages` | Get ASI:One protocol messages |
| WS | `/ws/{goal_id}` | WebSocket for live updates |

---

## 📡 ASI:One Protocol

All inter-agent communication follows this envelope:

```json
{
  "protocol": "ASI_ONE",
  "message_id": "uuid",
  "sender": "PlannerAgent",
  "receiver": "ExecutionAgent",
  "message_type": "PLAN_RESPONSE",
  "payload": { ... },
  "timestamp": "2026-01-01T00:00:00Z"
}
```

Message types: `GOAL_REQUEST`, `GOAL_RESPONSE`, `PLAN_REQUEST`, `PLAN_RESPONSE`,
`EXECUTION_REQUEST`, `EXECUTION_RESULT`, `VERIFICATION_REQUEST`, `VERIFICATION_RESULT`,
`FAILURE`, `REPLAN_REQUEST`, `REPLAN_RESPONSE`

---

## 🗃 Database Schema

| Table | Purpose |
|-------|---------|
| `goals` | User goals + status + structured interpretation |
| `plans` | Versioned execution plans per goal |
| `steps` | Individual plan steps with dependency tracking |
| `step_executions` | Execution attempts with outputs + verification results |
| `logs` | Full execution trace per agent |
| `agent_messages` | All ASI:One protocol messages |

---

## 🔧 Extending the System

**Add a new action type:**
1. Add to `ActionType` enum in `app/db/models.py`
2. Implement executor function in `app/agents/executor.py`
3. Register in `EXECUTORS` dict

**Switch LLM provider:**
Update `OPENAI_BASE_URL` in `.env` to any OpenAI-compatible endpoint (Ollama, Azure OpenAI, Together AI, etc.)

---

## 🏆 Key Features Demonstrated

- ✅ Multi-agent coordination (5 specialized agents)
- ✅ Dependency-aware plan execution
- ✅ Step-level verification with schema validation
- ✅ Adaptive replanning on failure (simulated + real)
- ✅ Full execution history persistence (PostgreSQL)
- ✅ ASI:One protocol for all inter-agent messages
- ✅ WebSocket live streaming of all events
- ✅ React Flow dependency graph visualization
- ✅ Production-ready async FastAPI backend
- ✅ Next.js 14 App Router frontend with Tailwind
