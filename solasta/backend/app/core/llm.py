# app/core/llm.py
"""
Abstracted LLM interface — swap provider by changing config only.
"""
import json
import re
from openai import AsyncOpenAI
from app.core.config import settings

_client: AsyncOpenAI | None = None


def get_llm_client() -> AsyncOpenAI:
    global _client
    if _client is None:
        _client = AsyncOpenAI(
            api_key=settings.OPENAI_API_KEY,
            base_url=settings.OPENAI_BASE_URL,
        )
    return _client


async def llm_complete(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.3,
    max_tokens: int = 2000,
) -> str:
    """Send a completion request and return the raw text."""
    client = get_llm_client()
    response = await client.chat.completions.create(
        model=settings.OPENAI_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        temperature=temperature,
        max_tokens=max_tokens,
    )
    return response.choices[0].message.content or ""


async def llm_json(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    max_tokens: int = 2000,
) -> dict:
    """Return parsed JSON from LLM. Raises ValueError on bad JSON."""
    raw = await llm_complete(
        system_prompt + "\n\nYou MUST respond with valid JSON only. No markdown fences.",
        user_prompt,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    # Strip markdown code fences if present
    raw = re.sub(r"```(?:json)?", "", raw).strip().rstrip("`").strip()
    return json.loads(raw)
