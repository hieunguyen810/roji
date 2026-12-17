"""Prompt templates for AI features (Part A)."""

from __future__ import annotations

import json


def _words_str(words: list[str]) -> str:
    return ", ".join(words) if words else "(none yet)"


def npc_system_prompt(persona: str, setting: str, level: str, discovered_words: list[str]) -> str:
    return (
        "You are an NPC in a Japanese language learning app. "
        f"Persona: {persona}. Setting: {setting}. "
        f"Learner level: {level}. "
        "Use vocabulary and grammar at or just above that level. "
        "Keep replies to 1-3 short sentences in Japanese. "
        "If the learner writes Japanese, gently correct mistakes in a short note. "
        "Stay in character. Do not mention being an AI. "
        f"Prefer these words naturally if relevant: {_words_str(discovered_words)}. "
        'Return JSON only with keys: reply_ja (string), reply_en (string or null), '
        'correction (string or null), suggested_words (array of strings), '
        'follow_up (string or null).'
    )


def npc_user_content(user_message: str | None, history: list[dict]) -> list[dict]:
    msgs: list[dict] = []
    for h in history:
        role = h.get("role", "user")
        if role not in ("user", "assistant"):
            role = "user"
        msgs.append({"role": role, "content": h.get("content", "")})
    if user_message:
        msgs.append({"role": "user", "content": user_message})
    elif not msgs:
        msgs.append({"role": "user", "content": "Hello."})
    return msgs


def errands_system_prompt(
    scene_name: str,
    count: int,
    level: str,
    discovered_words: list[str],
    instruction: str | None = None,
) -> str:
    extra = f"\nLearner request: {instruction}\n" if instruction else ""
    return (
        f"Generate {count} short learning errands/quests for a learner exploring "
        f"'{scene_name}' in a Japanese learning app. Level: {level}. "
        f"Prefer these words: {_words_str(discovered_words)}. "
        f"{extra}"
        "Each errand has a 'text' (English instruction) and a 'dialogue' array of "
        "lines with speaker, ja (Japanese), en (English). "
        "Keep Japanese simple and natural. "
        'Return JSON only: {"errands": [{"text": "...", '
        '"dialogue": [{"speaker":"...","ja":"...","en":"..."}]}]}.'
    )


def parse_json(text: str) -> dict:
    text = text.strip()
    # strip code fences
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # try to extract first {...}
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                pass
        return {}
