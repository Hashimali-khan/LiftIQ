"""Checks AI text against the numbers it was given. Compute in code, explain with AI."""
import re
from collections.abc import Iterable

# "1RM" is a name, not a number.
ONE_RM = re.compile(r"\b(?:e?1[\s-]?RM|one[\s-]rep max)\b", re.IGNORECASE)
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
THOUSANDS = re.compile(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?")


def numbers_in(text: str) -> list[float]:
    """'2,411.8 kcal on 2026-03-02' -> [2411.8, 2026, 3, 2]"""
    found = []
    for token in NUMBER.findall(ONE_RM.sub("", text)):
        token = token.replace(",", "") if THOUSANDS.fullmatch(token) else token.replace(",", ".")
        # "1.2.3" is not a number. Infinity matches no fact, so it is always reported.
        found.append(float(token) if token.count(".") <= 1 else float("inf"))
    return found


def numbers_of(facts) -> set[float]:
    """Every number in a JSON-like value, also the ones inside its texts."""
    if isinstance(facts, dict):
        return set().union(*(numbers_of(value) for value in facts.values()))
    if isinstance(facts, (list, tuple)):
        return set().union(*(numbers_of(value) for value in facts))
    if isinstance(facts, str):
        return set(numbers_in(facts))
    if isinstance(facts, bool) or facts is None:
        return set()
    return {abs(float(facts))}


def unknown_numbers(text: str, known: Iterable[float]) -> list[float]:
    """Numbers in the text that are not among the facts. Large ones may be rounded to a whole number."""
    known = list(known)
    return [value for value in numbers_in(text) if not any(
        abs(value - fact) < 1e-6 or (fact >= 100 and value.is_integer() and abs(value - fact) <= 0.5)
        for fact in known)]


def number_problem(texts: Iterable[str], known: Iterable[float]) -> str | None:
    """For AIService.ask_json(check=...)."""
    wrong = unknown_numbers(" \n".join(texts), known)
    if not wrong:
        return None
    return f"These numbers are not in the data: {', '.join(f'{n:g}' for n in wrong[:5])}. Use only numbers from the data."


def texts_in(value) -> list[str]:
    """Every string value in a JSON-like structure."""
    if isinstance(value, dict):
        value = list(value.values())
    if isinstance(value, (list, tuple)):
        return [text for item in value for text in texts_in(item)]
    return [value] if isinstance(value, str) else []


def repeats_prompt(text: str, system: str, words: int = 10) -> bool:
    """True if the text contains 10 words in a row from the system prompt."""
    said = " ".join(re.findall(r"\w+", text.lower()))
    rules = re.findall(r"\w+", system.lower())
    return any(" ".join(rules[i:i + words]) in said for i in range(len(rules) - words + 1))
