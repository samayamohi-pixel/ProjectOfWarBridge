import json
import os
from typing import Any

from openai import OpenAI


def analyze_resource_request(request_text: str) -> dict[str, Any]:
    """Extract structured fields from a civilian resource request."""

    if not request_text or not request_text.strip():
        raise ValueError("Request text cannot be empty")

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")

    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    client = OpenAI(api_key=api_key)

    response = client.chat.completions.create(
        model=model,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": (
                    "You extract information from WarBridge civilian resource "
                    "requests. Return JSON only. Do not approve, reject, or "
                    "allocate resources."
                ),
            },
            {
                "role": "user",
                "content": f"""
Extract these fields:

category
resource_name
quantity
unit
city
area
urgency
confidence
duplicate_candidate
duplicate_reason

Allowed categories:
food, drinking_water, clothing, hygiene_kit, medicine,
emergency_supply, transport, other

Allowed urgency values:
low, medium, high, critical

Use null when information is missing.
Confidence must be between 0 and 1.
Do not invent information.

Request:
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

    return validate_analysis(result)


def validate_analysis(result: dict[str, Any]) -> dict[str, Any]:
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
        category = "other"

    urgency = result.get("urgency")
    if urgency not in allowed_urgencies:
        urgency = "medium"

    quantity = result.get("quantity")
    try:
        quantity = float(quantity) if quantity is not None else None
        if quantity is not None and quantity < 0:
            quantity = None
    except (TypeError, ValueError):
        quantity = None

    try:
        confidence = float(result.get("confidence", 0))
    except (TypeError, ValueError):
        confidence = 0

    return {
        "category": category,
        "resource_name": result.get("resource_name"),
        "quantity": quantity,
        "unit": result.get("unit"),
        "city": result.get("city"),
        "area": result.get("area"),
        "urgency": urgency,
        "confidence": max(0, min(1, confidence)),
        "duplicate_candidate": bool(result.get("duplicate_candidate", False)),
        "duplicate_reason": result.get("duplicate_reason"),
    }