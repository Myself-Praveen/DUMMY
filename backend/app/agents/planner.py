# app/agents/planner.py
"""
Planner Agent
Takes a structured goal and produces a dependency-aware execution plan.
"""
from pydantic import BaseModel
from app.core.llm import llm_json
from app.core.protocol import create_message, MessageType
from app.schemas.goal import StructuredGoal
from app.db.models import ActionType

SYSTEM_PROMPT = """
You are a Planner Agent in an autonomous AI execution system.

Your task: Decompose a structured goal into a detailed, dependency-aware execution plan.

Each step MUST follow this schema:
{
  "id": "step_1",  // use simple IDs like step_1, step_2, etc.
  "description": "Clear description of what this step does",
  "action_type": "INTERNAL_LOGIC" OR "DATABASE_WRITE" OR "API_CALL" OR "LLM_GENERATION" OR "MOCK_INTEGRATION",
  "input_schema": {"field": "description"},
  "expected_output_schema": {"field": "description"},
  "depends_on": []  // list of step IDs this step depends on
}

Return JSON:
{
  "steps": [ ... ]
}

Rules:
- Minimum 5 steps, maximum 15 steps
- Steps must have logical dependencies
- Use LLM_GENERATION for content creation steps
- Use DATABASE_WRITE for saving results
- Use MOCK_INTEGRATION for external services
- Each step must be independently executable and verifiable
- Ensure no circular dependencies
- For action_type, choose EXACTLY ONE of:
  INTERNAL_LOGIC, DATABASE_WRITE, API_CALL, LLM_GENERATION, MOCK_INTEGRATION.
  Never combine multiple values with | or commas.
"""


class PlannerStepSchema(BaseModel):
    id: str
    description: str
    action_type: ActionType
    input_schema: dict
    expected_output_schema: dict
    depends_on: list[str]


class PlannerOutput(BaseModel):
    steps: list[PlannerStepSchema]


async def create_plan(
    structured_goal: StructuredGoal,
) -> tuple[PlannerOutput, dict]:
    """
    Creates an execution plan from a structured goal.
    Returns (PlannerOutput, protocol_message_dict)
    """
    msg = create_message(
        sender="PlannerAgent",
        receiver="ExecutionAgent",
        message_type=MessageType.PLAN_REQUEST,
        payload=structured_goal.model_dump(),
    )

    raw = await llm_json(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=f"Structured Goal:\n{structured_goal.model_dump_json(indent=2)}",
        max_tokens=3000,
    )
    # Normalize action_type strings so they always map to our enum
    allowed = {a.value for a in ActionType}
    for step in raw.get("steps", []):
        at = str(step.get("action_type", "")).strip()
        # If model returned something like "INTERNAL_LOGIC | DATABASE_WRITE", pick the first token.
        if "|" in at:
            at = at.split("|", 1)[0].strip()
        if "," in at:
            at = at.split(",", 1)[0].strip()
        if at not in allowed:
            # Fallback: choose a safe default
            at = "INTERNAL_LOGIC"
        step["action_type"] = at

    plan_output = PlannerOutput(**raw)

    response_msg = create_message(
        sender="PlannerAgent",
        receiver="ExecutionAgent",
        message_type=MessageType.PLAN_RESPONSE,
        payload={"steps": [s.model_dump() for s in plan_output.steps]},
    )

    return plan_output, response_msg.model_dump()
