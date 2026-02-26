# app/agents/executor.py
"""
Execution Agent
Executes individual plan steps based on their action_type.
Supports: INTERNAL_LOGIC, DATABASE_WRITE, API_CALL, LLM_GENERATION, MOCK_INTEGRATION
"""
import asyncio
from datetime import datetime
from app.core.llm import llm_complete
from app.core.protocol import create_message, MessageType
from app.db.models import ActionType, Step

# Simulated failure flag for demo — step_order 3 fails on first attempt
SIMULATE_FAILURE_AT_STEP_ORDER = 3
SIMULATED_FAILURE_TRIGGERED = {}  # goal_id -> bool


async def _execute_internal_logic(step: Step) -> dict:
    """Pure in-process computation."""
    await asyncio.sleep(0.5)  # simulate work
    return {
        "result": f"Internal logic completed for: {step.description}",
        "computed_at": datetime.utcnow().isoformat(),
        "step_order": step.step_order,
    }


async def _execute_database_write(step: Step) -> dict:
    """Simulate a structured DB write."""
    await asyncio.sleep(0.3)
    return {
        "records_written": 1,
        "table": "execution_results",
        "key": step.id,
        "status": "written",
    }


async def _execute_api_call(step: Step) -> dict:
    """Simulate an external API call."""
    await asyncio.sleep(0.8)
    return {
        "status_code": 200,
        "response": {"message": "Mock API responded successfully"},
        "endpoint": f"/mock/{step.step_order}",
    }


async def _execute_llm_generation(step: Step) -> dict:
    """Use LLM to generate content for this step."""
    prompt = f"""
You are executing step {step.step_order} of an autonomous agent plan.

Step Description: {step.description}

Generate the actual user-facing output/content for this step. Be specific and detailed, and prefer MARKDOWN formatting in the content.

If this step is about creating a plan, schedule, roadmap, or study strategy,
then in the content write a well-structured markdown document with clear headings,
subheadings, and bullet points. For example, for a study plan you might start with:

  # GATE Study Plan
  ## Overview
  ...

IMPORTANT:
- Do NOT include logs, internal reasoning, or protocol messages.
- Only include what the end user should see.

Return ONLY the final user-facing content as plain text markdown.
Do not wrap it in JSON.
Do not add any explanation, summary, or metadata.
Preserve formatting exactly.
"""
    raw = await llm_complete(
        system_prompt="You are an execution agent generating content for a plan step.",
        user_prompt=prompt,
        max_tokens=1500,
    )
    content = raw or ""
    return {
        "generated_content": content,
        "summary": step.description,
        "word_count": len(content.split()),
    }


async def _execute_mock_integration(step: Step) -> dict:
    """Simulate a 3rd-party integration call."""
    await asyncio.sleep(0.5)
    return {
        "integration": "mock_service",
        "action": step.description,
        "result": "SUCCESS",
        "reference_id": f"REF-{step.id[:8].upper()}",
    }


EXECUTORS = {
    ActionType.INTERNAL_LOGIC: _execute_internal_logic,
    ActionType.DATABASE_WRITE: _execute_database_write,
    ActionType.API_CALL: _execute_api_call,
    ActionType.LLM_GENERATION: _execute_llm_generation,
    ActionType.MOCK_INTEGRATION: _execute_mock_integration,
}


async def execute_step(step: Step, goal_id: str) -> tuple[dict, dict]:
    """
    Executes a single step.
    Returns (output_dict, protocol_message_dict)
    Raises ExecutionError on failure.
    """
    # Simulate failure on first attempt at configured step
    if (
        step.step_order == SIMULATE_FAILURE_AT_STEP_ORDER
        and not SIMULATED_FAILURE_TRIGGERED.get(goal_id, False)
        and step.retry_count == 0
    ):
        SIMULATED_FAILURE_TRIGGERED[goal_id] = True
        err_msg = create_message(
            sender="ExecutionAgent",
            receiver="VerificationAgent",
            message_type=MessageType.FAILURE,
            payload={
                "step_id": step.id,
                "error": "Simulated failure: external data source unavailable",
                "step_order": step.step_order,
            },
        )
        raise ExecutionError(
            "Simulated failure: external data source unavailable",
            protocol_message=err_msg.model_dump(),
        )

    executor_fn = EXECUTORS.get(step.action_type)
    if not executor_fn:
        raise ExecutionError(f"No executor for action_type: {step.action_type}")

    output = await executor_fn(step)

    result_msg = create_message(
        sender="ExecutionAgent",
        receiver="VerificationAgent",
        message_type=MessageType.EXECUTION_RESULT,
        payload={
            "step_id": step.id,
            "step_order": step.step_order,
            "output": output,
        },
    )

    return output, result_msg.model_dump()


class ExecutionError(Exception):
    def __init__(self, message: str, protocol_message: dict | None = None):
        super().__init__(message)
        self.protocol_message = protocol_message or {}
