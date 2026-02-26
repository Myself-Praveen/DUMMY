# app/schemas/goal.py
from pydantic import BaseModel, Field
from typing import Any
from datetime import datetime
from app.db.models import GoalStatus, StepStatus, ActionType


# ── Goal Schemas ──────────────────────────────────────────────────
class GoalCreateRequest(BaseModel):
    raw_goal: str = Field(..., min_length=10, max_length=2000)
    user_id: str = Field(default="anonymous")


class StructuredGoal(BaseModel):
    goal: str
    constraints: list[str]
    expected_outcome: str
    domain: str
    priority: str = "MEDIUM"


# ── Step Schemas ──────────────────────────────────────────────────
class StepSchema(BaseModel):
    id: str
    plan_id: str
    step_order: int
    description: str
    action_type: ActionType
    input_schema: dict[str, Any] | None
    expected_output_schema: dict[str, Any] | None
    depends_on: list[str]
    status: StepStatus
    retry_count: int
    failure_reason: str | None
    actual_output: dict[str, Any] | None
    is_replanned: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ── Plan Schemas ──────────────────────────────────────────────────
class PlanSchema(BaseModel):
    id: str
    goal_id: str
    version: int
    is_active: bool
    steps: list[StepSchema]
    created_at: datetime

    class Config:
        from_attributes = True


# ── Goal Response ─────────────────────────────────────────────────
class GoalResponse(BaseModel):
    id: str
    user_id: str
    raw_goal: str
    structured_goal: dict[str, Any] | None
    status: GoalStatus
    final_outcome: str | None
    plans: list[PlanSchema]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class GoalListItem(BaseModel):
    id: str
    user_id: str
    raw_goal: str
    status: GoalStatus
    created_at: datetime

    class Config:
        from_attributes = True


# ── Log Schema ────────────────────────────────────────────────────
class LogSchema(BaseModel):
    id: str
    goal_id: str
    level: str
    agent: str
    message: str
    created_at: datetime

    class Config:
        from_attributes = True


# ── AgentMessage Schema ───────────────────────────────────────────
class AgentMessageSchema(BaseModel):
    id: str
    goal_id: str
    protocol: str
    sender: str
    receiver: str
    message_type: str
    payload: dict[str, Any]
    created_at: datetime

    class Config:
        from_attributes = True


# ── WebSocket event ───────────────────────────────────────────────
class WSEvent(BaseModel):
    event: str
    goal_id: str
    data: dict[str, Any]
