# app/agents/replanner.py
"""
Adaptive Replanner Agent
Triggered on step failure. Analyzes failure and modifies the plan.
Preserves execution history.
"""
from app.core.llm import llm_json
from app.core.protocol import create_message, MessageType
from app.db.models import Step, ActionType

SYSTEM_PROMPT = """
You are an Adaptive Replanner Agent in an autonomous AI execution system.

A step has failed. Analyze the failure and produce an alternative step to replace it.

Return a JSON object representing the replacement step:
{
  "description": "Alternative approach to achieve the same outcome",
  "action_type": "INTERNAL_LOGIC | DATABASE_WRITE | API_CALL | LLM_GENERATION | MOCK_INTEGRATION",
  "input_schema": {"field": "description"},
  "expected_output_schema": {"field": "description"},
  "reasoning": "Why this alternative approach will succeed"
}

Rules:
- Use a DIFFERENT action_type than the failed step when possible
- If original was API_CALL, try INTERNAL_LOGIC or LLM_GENERATION
- Be creative but realistic
- The new step must achieve the same goal as the failed step
"""


async def replan_step(
    failed_step: Step,
    failure_reason: str,
    goal_context: str,
) -> tuple[dict, dict]:
    """
    Creates an alternative step for the failed step.
    Returns (new_step_data: dict, protocol_message: dict)
    """
    replan_request = create_message(
        sender="VerificationAgent",
        receiver="ReplannerAgent",
        message_type=MessageType.REPLAN_REQUEST,
        payload={
            "failed_step_id": failed_step.id,
            "failed_step_description": failed_step.description,
            "failed_step_action_type": failed_step.action_type,
            "failure_reason": failure_reason,
            "goal_context": goal_context,
        },
    )

    user_prompt = f"""
Failed Step Details:
- Description: {failed_step.description}
- Action Type: {failed_step.action_type}
- Failure Reason: {failure_reason}
- Goal Context: {goal_context}
- Attempt Number: {failed_step.retry_count + 1}

Produce an alternative step that achieves the same objective via a different approach.
"""

    alternative = await llm_json(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=user_prompt,
    )

    # Validate action_type
    try:
        action_type = ActionType(alternative.get("action_type", "INTERNAL_LOGIC"))
    except ValueError:
        action_type = ActionType.INTERNAL_LOGIC

    new_step_data = {
        "description": alternative.get("description", f"[REPLANNED] {failed_step.description}"),
        "action_type": action_type,
        "input_schema": alternative.get("input_schema", {}),
        "expected_output_schema": alternative.get("expected_output_schema", {}),
        "depends_on": failed_step.depends_on,
        "step_order": failed_step.step_order,
        "is_replanned": True,
        "replanning_reasoning": alternative.get("reasoning", ""),
    }

    response_msg = create_message(
        sender="ReplannerAgent",
        receiver="ExecutionAgent",
        message_type=MessageType.REPLAN_RESPONSE,
        payload={
            "original_step_id": failed_step.id,
            "new_step": new_step_data,
            "reasoning": alternative.get("reasoning", ""),
        },
    )

    return new_step_data, response_msg.model_dump()
