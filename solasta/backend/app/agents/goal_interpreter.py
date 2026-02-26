# app/agents/goal_interpreter.py
"""
Goal Interpreter Agent
Converts raw user text into a structured goal JSON using LLM.
"""
from app.core.llm import llm_json
from app.core.protocol import create_message, MessageType
from app.schemas.goal import StructuredGoal

SYSTEM_PROMPT = """
You are a Goal Interpreter Agent in an autonomous AI system.

Your task: Convert a raw user goal string into a structured JSON object.

Required schema:
{
  "goal": "concise restatement of the goal",
  "constraints": ["list", "of", "constraints"],
  "expected_outcome": "measurable outcome when goal is achieved",
  "domain": "EDUCATION | BUSINESS | TECHNICAL | PERSONAL | RESEARCH | OTHER",
  "priority": "HIGH | MEDIUM | LOW"
}

Rules:
- Be specific about constraints (time, resources, format, etc.)
- Expected outcome must be concrete and verifiable
- If no constraints are obvious, infer reasonable ones
"""


async def interpret_goal(raw_goal: str) -> tuple[StructuredGoal, dict]:
    """
    Interprets raw goal string.
    Returns (StructuredGoal, raw_protocol_message)
    """
    msg = create_message(
        sender="GoalInterpreterAgent",
        receiver="PlannerAgent",
        message_type=MessageType.GOAL_REQUEST,
        payload={"raw_goal": raw_goal},
    )

    structured = await llm_json(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=f"Raw Goal: {raw_goal}",
    )

    validated = StructuredGoal(**structured)

    response_msg = create_message(
        sender="GoalInterpreterAgent",
        receiver="PlannerAgent",
        message_type=MessageType.GOAL_RESPONSE,
        payload=validated.model_dump(),
    )

    return validated, response_msg.model_dump()
