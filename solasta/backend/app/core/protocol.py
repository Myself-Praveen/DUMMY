# app/core/protocol.py
"""
ASI:One Chat Protocol for inter-agent communication.
All messages between agents MUST follow this schema.
"""
from enum import Enum
from typing import Any
from pydantic import BaseModel
import uuid
from datetime import datetime


class MessageType(str, Enum):
    GOAL_REQUEST = "GOAL_REQUEST"
    GOAL_RESPONSE = "GOAL_RESPONSE"
    PLAN_REQUEST = "PLAN_REQUEST"
    PLAN_RESPONSE = "PLAN_RESPONSE"
    EXECUTION_REQUEST = "EXECUTION_REQUEST"
    EXECUTION_RESULT = "EXECUTION_RESULT"
    VERIFICATION_REQUEST = "VERIFICATION_REQUEST"
    VERIFICATION_RESULT = "VERIFICATION_RESULT"
    FAILURE = "FAILURE"
    REPLAN_REQUEST = "REPLAN_REQUEST"
    REPLAN_RESPONSE = "REPLAN_RESPONSE"


class ASIMessage(BaseModel):
    """Universal ASI:One protocol message envelope."""
    protocol: str = "ASI_ONE"
    message_id: str = ""
    sender: str
    receiver: str
    message_type: MessageType
    payload: dict[str, Any]
    timestamp: str = ""

    def model_post_init(self, __context: Any) -> None:
        if not self.message_id:
            self.message_id = str(uuid.uuid4())
        if not self.timestamp:
            self.timestamp = datetime.utcnow().isoformat()


def create_message(
    sender: str,
    receiver: str,
    message_type: MessageType,
    payload: dict[str, Any],
) -> ASIMessage:
    return ASIMessage(
        sender=sender,
        receiver=receiver,
        message_type=message_type,
        payload=payload,
    )
