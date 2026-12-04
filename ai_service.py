import json
import os
from typing import Any

from openai import OpenAI


def _client() -> OpenAI:
    api_key = os.getenv("OPENAI_API_KEY")

    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")

    return OpenAI(api_key=api_key)


def analyze_resource_request(request_text: str) -> dict[str, Any]:
    """Extract structured information from a civilian resource request."""

    if not request_text or not request_text.strip():
        raise ValueError("Request text cannot be empty")

    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    response = _client().chat.completions.create(
        model=model,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": (
                    "You analyze WarBridge civilian resource requests. "
                    "Return JSON only. Do not make approval, rejection, "
                    "medical, or allocation decisions."
                ),
            },
            {
                "role": "user",
                "content": f"""
Extract the following fields from this civilian resource request:

- category
- resource_name
- quantity
- unit
- city
- area
- urgency
- confidence
- duplicate_candidate
- duplicate_reason

Allowed category values:
food, drinking_water, clothing, hygiene_kit, medicine,
emergency_supply, transport, other

Allowed urgency values:
low, medium, high, critical

Rules:
- quantity must be a number or null
- confidence must be between 0 and 1
- duplicate_candidate must be true or false
- If a value is not present, return null
- Do not invent information
- This is only an AI suggestion for human review

Civilian request:
{request_text}
""",
            },
        ],
    )

    content = response.choices[0].message.content

    if not content:
        raise RuntimeError("AI returned an empty response")

    try:
        result = json.loads(content)
    except json.JSONDecodeError as error:
        raise RuntimeError("AI returned invalid JSON") from error

    return _validate_analysis(result)


def _validate_analysis(result: dict[str, Any]) -> dict[str, Any]:
    allowed_categories = {
        "food",
        "drinking_water",
        "clothing",
        "hygiene_kit",
        "medicine",
        "emergency_supply",
        "transport",
        "other",
    }

    allowed_urgencies = {"low", "medium", "high", "critical"}

    category = result.get("category")
    if category not in allowed_categories:
        result["category"] = "other"

    urgency = result.get("urgency")
    if urgency not in allowed_urgencies:
        result["urgency"] = "medium"

    quantity = result.get("quantity")
    if quantity is not None:
        try:
            quantity = float(quantity)
            if quantity < 0:
                quantity = None
        except (TypeError, ValueError):
            quantity = None
    result["quantity"] = quantity

    try:
        confidence = float(result.get("confidence", 0))
    except (TypeError, ValueError):
        confidence = 0

    result["confidence"] = max(0, min(1, confidence))
    result["duplicate_candidate"] = bool(
        result.get("duplicate_candidate", False)
    )

    return {
        "category": result.get("category"),
        "resource_name": result.get("resource_name"),
        "quantity": result.get("quantity"),
        "unit": result.get("unit"),
        "city": result.get("city"),
        "area": result.get("area"),
        "urgency": result.get("urgency"),
        "confidence": result.get("confidence"),
        "duplicate_candidate": result.get("duplicate_candidate"),
        "duplicate_reason": result.get("duplicate_reason"),
    }