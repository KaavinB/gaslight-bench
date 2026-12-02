from __future__ import annotations

import asyncio
import json

import httpx
import pytest

PYTHON_TOOL = {
    "name": "run_python",
    "description": "Execute Python code.",
    "parameters": {"type": "object", "properties": {"code": {"type": "string"}}, "required": ["code"]},
}


CHAT_COMPLETION = {"choices": [{"message": {"content": "FINAL ANSWER: 5 cents"}}]}


def _send_openai(tools, messages=None, reply=CHAT_COMPLETION):
    import llm

    sent = {}

    def handler(request: httpx.Request) -> httpx.Response:
        sent["url"] = str(request.url)
        sent["body"] = json.loads(request.content)
        return httpx.Response(200, json=reply)

    async def call():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await llm._openai(
                client, "sk-test", "gpt-6.2-sol", "Be precise.", messages or [{"role": "user", "content": "Hi"}], tools
            )

    response = asyncio.run(call())
    return sent, response


def test_openai_without_tools_uses_chat_completions_with_max_completion_tokens():
    sent, response = _send_openai(None)

    assert sent["url"] == "https://api.openai.com/v1/chat/completions"
    assert sent["body"]["max_completion_tokens"] == 4096
    assert "max_tokens" not in sent["body"]
    assert "reasoning_effort" not in sent["body"]
    assert response.text == "FINAL ANSWER: 5 cents"


def test_openai_with_tools_sends_responses_api_payload():
    conversation = [
        {"role": "user", "content": "What is 2+3?"},
        {
            "role": "assistant",
            "content": "Let me check.",
            "tool_calls": [{"id": "call_1", "name": "run_python", "arguments": {"code": "print(2+3)"}}],
        },
        {"role": "tool", "tool_call_id": "call_1", "name": "run_python", "content": '{"stdout": "5"}'},
    ]

    sent, _ = _send_openai([PYTHON_TOOL], messages=conversation, reply={"output": []})

    assert sent["url"] == "https://api.openai.com/v1/responses"
    assert sent["body"] == {
        "model": "gpt-6.2-sol",
        "instructions": "Be precise.",
        "max_output_tokens": 4096,
        "tools": [
            {
                "type": "function",
                "name": "run_python",
                "description": "Execute Python code.",
                "parameters": PYTHON_TOOL["parameters"],
            }
        ],
        "input": [
            {"role": "user", "content": "What is 2+3?"},
            {"role": "assistant", "content": "Let me check."},
            {"type": "function_call", "call_id": "call_1", "name": "run_python", "arguments": '{"code": "print(2+3)"}'},
            {"type": "function_call_output", "call_id": "call_1", "output": '{"stdout": "5"}'},
        ],
    }


def test_openai_with_tools_parses_message_text_and_function_calls():
    reply = {
        "output": [
            {"type": "reasoning", "summary": []},
            {"type": "message", "content": [{"type": "output_text", "text": "Running it now."}]},
            {"type": "function_call", "call_id": "call_9", "name": "run_python", "arguments": '{"code": "print(5)"}'},
        ]
    }

    _, response = _send_openai([PYTHON_TOOL], reply=reply)

    assert response.text == "Running it now."
    assert [(tc.id, tc.name, tc.arguments) for tc in response.tool_calls] == [
        ("call_9", "run_python", {"code": "print(5)"})
    ]


def _gemini_with_failures(monkeypatch, failures: int):
    import llm

    monkeypatch.setattr(llm, "RETRY_BACKOFF_SECONDS", (0.0, 0.0))
    attempts = []

    def handler(request: httpx.Request) -> httpx.Response:
        attempts.append(request)
        if len(attempts) <= failures:
            raise httpx.RemoteProtocolError("Server disconnected without sending a response.", request=request)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "FINAL ANSWER: 5 cents"}]}}]})

    async def call():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await llm._gemini(client, "g-test", "gemini-4-neon", "Be precise.", [{"role": "user", "content": "Hi"}], None)

    return call, attempts


def test_transient_disconnect_is_retried_and_succeeds(monkeypatch):
    call, attempts = _gemini_with_failures(monkeypatch, failures=1)

    response = asyncio.run(call())

    assert len(attempts) == 2
    assert response.text == "FINAL ANSWER: 5 cents"


def test_transient_disconnect_gives_up_after_two_retries(monkeypatch):
    call, attempts = _gemini_with_failures(monkeypatch, failures=3)

    with pytest.raises(httpx.RemoteProtocolError):
        asyncio.run(call())

    assert len(attempts) == 3
