# app/api/goals.py
import asyncio
import uuid
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.database import get_db
from app.db.models import Goal, Plan, GoalStatus
from app.schemas.goal import GoalCreateRequest, GoalResponse, GoalListItem, LogSchema, AgentMessageSchema
from app.services.orchestrator import Orchestrator

router = APIRouter(prefix="/goals", tags=["Goals"])


def _gen_id():
    return str(uuid.uuid4())


@router.post("/", response_model=GoalListItem, status_code=201)
async def create_goal(
    request: GoalCreateRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Submit a new goal. Execution begins immediately in the background."""
    goal = Goal(
        id=_gen_id(),
        user_id=request.user_id,
        raw_goal=request.raw_goal,
        status=GoalStatus.PENDING,
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)

    # Kick off execution asynchronously
    goal_id = goal.id

    async def run_orchestrator():
        from app.db.database import AsyncSessionLocal
        async with AsyncSessionLocal() as bg_db:
            orch = Orchestrator(db=bg_db, goal_id=goal_id)
            try:
                await orch.run()
                await bg_db.commit()
            except Exception as e:
                await bg_db.rollback()
                print(f"[Orchestrator ERROR] {e}")

    background_tasks.add_task(run_orchestrator)

    return goal


@router.get("/", response_model=list[GoalListItem])
async def list_goals(
    user_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """List all goals, optionally filtered by user."""
    query = select(Goal).order_by(Goal.created_at.desc())
    if user_id:
        query = query.where(Goal.user_id == user_id)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{goal_id}", response_model=GoalResponse)
async def get_goal(goal_id: str, db: AsyncSession = Depends(get_db)):
    """Get full goal details including plan and steps."""
    result = await db.execute(
        select(Goal)
        .where(Goal.id == goal_id)
        .options(
            selectinload(Goal.plans).selectinload(Plan.steps)
        )
    )
    goal = result.scalar_one_or_none()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    return goal


@router.get("/{goal_id}/logs", response_model=list[LogSchema])
async def get_goal_logs(goal_id: str, db: AsyncSession = Depends(get_db)):
    """Get execution logs for a goal."""
    from app.db.models import Log
    result = await db.execute(
        select(Log).where(Log.goal_id == goal_id).order_by(Log.created_at)
    )
    return result.scalars().all()


@router.get("/{goal_id}/messages", response_model=list[AgentMessageSchema])
async def get_agent_messages(goal_id: str, db: AsyncSession = Depends(get_db)):
    """Get all ASI:One protocol messages for a goal."""
    from app.db.models import AgentMessage
    result = await db.execute(
        select(AgentMessage).where(AgentMessage.goal_id == goal_id).order_by(AgentMessage.created_at)
    )
    return result.scalars().all()
