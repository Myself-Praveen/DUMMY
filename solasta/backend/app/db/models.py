# app/db/models.py
import uuid
from datetime import datetime
from sqlalchemy import (
    String, Text, Integer, DateTime, ForeignKey, JSON, Enum as SAEnum, event
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.database import Base
import enum


class GoalStatus(str, enum.Enum):
    PENDING = "PENDING"
    PLANNING = "PLANNING"
    EXECUTING = "EXECUTING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class StepStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class ActionType(str, enum.Enum):
    INTERNAL_LOGIC = "INTERNAL_LOGIC"
    DATABASE_WRITE = "DATABASE_WRITE"
    API_CALL = "API_CALL"
    LLM_GENERATION = "LLM_GENERATION"
    MOCK_INTEGRATION = "MOCK_INTEGRATION"


def generate_id():
    return str(uuid.uuid4())


def now():
    return datetime.utcnow()


class Goal(Base):
    __tablename__ = "goals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    user_id: Mapped[str] = mapped_column(String(100), nullable=False)
    raw_goal: Mapped[str] = mapped_column(Text, nullable=False)
    structured_goal: Mapped[dict] = mapped_column(JSON, nullable=True)
    status: Mapped[GoalStatus] = mapped_column(
        SAEnum(GoalStatus), default=GoalStatus.PENDING
    )
    final_outcome: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    plans: Mapped[list["Plan"]] = relationship("Plan", back_populates="goal")
    logs: Mapped[list["Log"]] = relationship("Log", back_populates="goal")
    agent_messages: Mapped[list["AgentMessage"]] = relationship(
        "AgentMessage", back_populates="goal"
    )


class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    goal_id: Mapped[str] = mapped_column(String(36), ForeignKey("goals.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1)
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    goal: Mapped["Goal"] = relationship("Goal", back_populates="plans")
    steps: Mapped[list["Step"]] = relationship(
        "Step", back_populates="plan", order_by="Step.step_order"
    )


class Step(Base):
    __tablename__ = "steps"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    plan_id: Mapped[str] = mapped_column(String(36), ForeignKey("plans.id"), nullable=False)
    step_order: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    action_type: Mapped[ActionType] = mapped_column(SAEnum(ActionType))
    input_schema: Mapped[dict] = mapped_column(JSON, nullable=True)
    expected_output_schema: Mapped[dict] = mapped_column(JSON, nullable=True)
    depends_on: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[StepStatus] = mapped_column(
        SAEnum(StepStatus), default=StepStatus.PENDING
    )
    retry_count: Mapped[int] = mapped_column(Integer, default=0)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    actual_output: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    is_replanned: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    plan: Mapped["Plan"] = relationship("Plan", back_populates="steps")
    executions: Mapped[list["StepExecution"]] = relationship(
        "StepExecution", back_populates="step"
    )


class StepExecution(Base):
    __tablename__ = "step_executions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    step_id: Mapped[str] = mapped_column(String(36), ForeignKey("steps.id"), nullable=False)
    attempt_number: Mapped[int] = mapped_column(Integer, default=1)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[StepStatus] = mapped_column(SAEnum(StepStatus))
    output: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_passed: Mapped[bool | None] = mapped_column(nullable=True)

    step: Mapped["Step"] = relationship("Step", back_populates="executions")


class Log(Base):
    __tablename__ = "logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    goal_id: Mapped[str] = mapped_column(String(36), ForeignKey("goals.id"), nullable=False)
    level: Mapped[str] = mapped_column(String(20), default="INFO")
    agent: Mapped[str] = mapped_column(String(100))
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    goal: Mapped["Goal"] = relationship("Goal", back_populates="logs")


class AgentMessage(Base):
    __tablename__ = "agent_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    goal_id: Mapped[str] = mapped_column(String(36), ForeignKey("goals.id"), nullable=False)
    protocol: Mapped[str] = mapped_column(String(20), default="ASI_ONE")
    sender: Mapped[str] = mapped_column(String(100))
    receiver: Mapped[str] = mapped_column(String(100))
    message_type: Mapped[str] = mapped_column(String(50))
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

    goal: Mapped["Goal"] = relationship("Goal", back_populates="agent_messages")

