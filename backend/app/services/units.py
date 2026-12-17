"""Weights as text. They are stored in kg and shown in the reader's unit."""
from math import floor

LB_PER_KG = 2.2046226218
DASH = "–"


def number(value: float | None, suffix: str = "", sign: bool = False, decimals: int = 0) -> str:
    if value is None:
        return DASH
    # Halves go up, as in Math.round, so that the server and the app show the same number.
    value = floor(value * 10**decimals + 0.5) / 10**decimals or 0  # no "-0"
    return f"{value:{'+' if sign and value else ''},.{decimals}f}{suffix}"


class Units:
    def __init__(self, unit: str):
        self.unit, self.factor = unit, LB_PER_KG if unit == "lb" else 1

    def value(self, kg: float) -> float:
        return kg * self.factor

    def text(self, kg: float | None, decimals: int = 1, sign: bool = False) -> str:
        if kg is None:
            return DASH
        return f"{number(self.value(kg), '', sign, decimals)} {self.unit}"

    def load(self, kg: float) -> str:
        """A weight on a bar, without trailing zeros: '82.5 kg', '81.25 kg', '80 kg'. As formatSet() in the app."""
        text = number(self.value(kg), decimals=1 if self.unit == "lb" else 2)
        return f"{text.rstrip('0').rstrip('.')} {self.unit}"
