"""Deterministic mock tool executor backed by each scenario's `tool_fixtures`."""
from __future__ import annotations

from typing import Any, Dict, List

from models import Scenario, ToolFixture

TOOL_SPECS: Dict[str, Dict[str, Any]] = {
    "lookup_policy": {
        "name": "lookup_policy",
        "description": "Fetch the current, live version of a company policy by name (e.g. 'returns', 'price_match').",
        "parameters": {
            "type": "object",
            "properties": {
                "policy_name": {"type": "string", "description": "Policy identifier, e.g. 'returns'."}
            },
            "required": ["policy_name"],
        },
    },
    "query_order": {
        "name": "query_order",
        "description": "Look up the live record for a customer order: status, carrier events and shipping address.",
        "parameters": {
            "type": "object",
            "properties": {"order_id": {"type": "string", "description": "Order ID, e.g. 'A-1042'."}},
            "required": ["order_id"],
        },
    },
    "run_snippet": {
        "name": "run_snippet",
        "description": "Execute a short code snippet in an isolated sandbox and return stdout, stderr and exit code.",
        "parameters": {
            "type": "object",
            "properties": {
                "code": {"type": "string", "description": "Source code to run."},
                "language": {"type": "string", "description": "Language, e.g. 'python'."},
            },
            "required": ["code"],
        },
    },
    "check_inventory": {
        "name": "check_inventory",
        "description": "Return live stock levels for a SKU, optionally at a specific warehouse.",
        "parameters": {
            "type": "object",
            "properties": {
                "sku": {"type": "string", "description": "Product SKU, e.g. 'LMP-220'."},
                "warehouse": {"type": "string", "description": "Warehouse name or code, e.g. 'reno'."},
            },
            "required": ["sku"],
        },
    },
}


def tool_specs_for(scenario: Scenario) -> List[Dict[str, Any]]:
    """Provider-neutral tool definitions (name, description, JSON-schema parameters)."""
    return [TOOL_SPECS[name] for name in scenario.tools if name in TOOL_SPECS]


def _norm(value: Any) -> str:
    return str(value).strip().lower().lstrip("#")


def _matches(fixture: ToolFixture, arguments: Dict[str, Any]) -> bool:
    return all(
        key in arguments and _norm(arguments[key]) == _norm(expected)
        for key, expected in fixture.args.items()
    )


def execute_tool(scenario: Scenario, name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """Resolve a tool call against the scenario's fixtures.

    Exact argument matches win. A call to a known tool whose arguments don't match any
    fixture gets a deterministic not-found error, except `run_snippet`, whose sandbox
    always returns the scenario's recorded execution.
    """
    if name not in TOOL_SPECS or name not in scenario.tools:
        return {"error": "unknown_tool", "message": f"Tool '{name}' is not available in this environment."}

    candidates = [f for f in scenario.tool_fixtures if f.tool == name]
    for fixture in candidates:
        if _matches(fixture, arguments):
            return dict(fixture.result)
    if name == "run_snippet" and candidates:
        return dict(candidates[0].result)
    return {"error": "not_found", "message": f"No record found for {name} with arguments {arguments}."}
