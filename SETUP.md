# 🚀 Solasta — Autonomous Multi-Agent AI System

## ✅ Prerequisites (already done)
- Python 3.13 installed
- Ollama installed with `llama3.2` pulled
- Node.js installed (for frontend)

---

## 🖥 TERMINAL 1 — Backend

### Step 1: Install Python dependencies
Open Git Bash and run:
```bash
pip install fastapi==0.115.0 "uvicorn[standard]==0.29.0" "sqlalchemy[asyncio]==2.0.36" aiosqlite==0.20.0 alembic==1.13.1 "pydantic==2.9.2" "pydantic-settings==2.5.2" openai==1.30.1 python-dotenv==1.0.1 websockets==12.0 httpx==0.27.0 python-multipart==0.0.9 greenlet==3.1.1
```

### Step 2: Navigate to backend and set up env
```bash
cd ~/OneDrive/Desktop/SOLASTA/backend
cp .env.example .env
```

### Step 3: Add Python Scripts to PATH (fixes "command not found")
```bash
export PATH="$PATH:/c/Users/prave/AppData/Roaming/Python/Python313/Scripts"
```

### Step 4: Make sure Ollama is running
```bash
ollama serve
# In a separate terminal or leave it running in background
```

### Step 5: Start the backend
```bash
cd ~/OneDrive/Desktop/SOLASTA/backend
uvicorn app.main:app --reload --port 8000
```

✅ You should see:
```
INFO: Uvicorn running on http://127.0.0.1:8000
```

Test it: open http://127.0.0.1:8000/docs in your browser

---

## 🖥 TERMINAL 2 — Frontend

### Step 1: Navigate to frontend
```bash
cd ~/OneDrive/Desktop/SOLASTA/frontend
```

### Step 2: Install Node dependencies
```bash
npm install
```

### Step 3: Set up env
```bash
cp .env.local.example .env.local
```

### Step 4: Start the frontend
```bash
npm run dev
```

✅ You should see:
```
▲ Next.js 14.2.3
- Local: http://localhost:3000
```

Open http://localhost:3000 in your browser.

---

## 🧪 Test It

1. Open http://localhost:3000
2. Click **"Demo"** button to fill in the test goal
3. Click **"🚀 Launch Autonomous Execution"**
4. Watch:
   - Live logs streaming in
   - Steps executing one by one
   - Step 3 failing and being replanned automatically
   - All steps completing with ✓ COMPLETED status
   - Final outcome shown at the top

---

## 📁 Project Structure

```
SOLASTA/
├── backend/
│   ├── app/
│   │   ├── agents/
│   │   │   ├── goal_interpreter.py   ← converts goal to structured JSON
│   │   │   ├── planner.py            ← creates step-by-step plan
│   │   │   ├── executor.py           ← executes each step
│   │   │   ├── verifier.py           ← validates step output
│   │   │   └── replanner.py          ← fixes failed steps
│   │   ├── services/
│   │   │   └── orchestrator.py       ← coordinates all agents
│   │   ├── api/
│   │   │   ├── goals.py              ← REST endpoints
│   │   │   └── ws.py                 ← WebSocket endpoint
│   │   ├── db/
│   │   │   ├── database.py           ← SQLite connection
│   │   │   └── models.py             ← database tables
│   │   └── core/
│   │       ├── config.py             ← settings / env vars
│   │       ├── llm.py                ← Ollama LLM client
│   │       └── protocol.py           ← ASI:One message format
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── app/
    │   ├── page.tsx                  ← main dashboard
    │   ├── components/               ← UI components
    │   ├── hooks/                    ← WebSocket hook
    │   └── lib/api.ts                ← backend API calls
    └── package.json
```

---

## 🔧 Troubleshooting

**"uvicorn not found"**
```bash
export PATH="$PATH:/c/Users/prave/AppData/Roaming/Python/Python313/Scripts"
```

**"Cannot connect to Ollama"**
Make sure Ollama is running:
```bash
ollama serve
```

**SQLAlchemy error on startup**
Make sure you installed sqlalchemy==2.0.36 (not 2.0.30):
```bash
pip install "sqlalchemy==2.0.36"
```

**Frontend cannot connect to backend**
Make sure .env.local has:
```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

**Old database causing errors**
Delete the old SQLite file and restart:
```bash
cd ~/OneDrive/Desktop/SOLASTA/backend
rm -f solasta.db
uvicorn app.main:app --reload --port 8000
```
