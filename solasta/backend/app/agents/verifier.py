# app/agents/verifier.py
"""
Verification Agent
Validates step execution output against expected_output_schema.
"""
from app.core.protocol import create_message, MessageType
from app.db.models import Step


async def verify_step(step: Step, output: dict) -> tuple[bool, str, dict]:
    """
    Validates output against the step's expected_output_schema.
    Returns (passed: bool, reason: str, protocol_message: dict)
    """
    schema = step.expected_output_schema or {}
    failures = []

    # Skip verification if schema is a placeholder (LLM returned generic {"field": "description"})
    PLACEHOLDER_KEYS = {"field", "key", "value", "output", "result", "data", "response"}
    real_schema_keys = [k for k in schema if k.lower() not in PLACEHOLDER_KEYS]

    # Structural verification: only check non-placeholder keys
    for key in real_schema_keys:
        if key not in output:
            failures.append(f"Missing required field: '{key}'")

    # Type checking for known types
    for key, expected_type_desc in schema.items():
        if key in output and key in real_schema_keys:
            val = output[key]
            if "number" in str(expected_type_desc).lower() and not isinstance(val, (int, float)):
                failures.append(f"Field '{key}' expected number, got {type(val).__name__}")
            elif "list" in str(expected_type_desc).lower() and not isinstance(val, list):
                failures.append(f"Field '{key}' expected list, got {type(val).__name__}")

    # Content validation: output must not be empty
    if not output:
        failures.append("Output is empty")

    passed = len(failures) == 0
    reason = "; ".join(failures) if failures else "All verification checks passed"

    msg = create_message(
        sender="VerificationAgent",
        receiver="ExecutionAgent" if passed else "ReplannerAgent",
        message_type=MessageType.VERIFICATION_RESULT,
        payload={
            "step_id": step.id,
            "passed": passed,
            "reason": reason,
            "output_keys": list(output.keys()),
        },
    )

    return passed, reason, msg.model_dump()
