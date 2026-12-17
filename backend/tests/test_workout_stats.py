from dataclasses import dataclass
from decimal import Decimal

import pytest

from app.services.workout_stats import best_e1rm_kg, e1rm_kg, top_set, volume_kg


@dataclass
class Set:
    weight_kg: float
    reps: int
    is_warmup: bool = False


WARMUP = Set(200, 10, is_warmup=True)  # heavier than any working set, so a leak would show


@pytest.mark.parametrize('weight, reps, expected', [
    (100, 1, 103.33),   # 100 x 31/30
    (80, 8, 101.33),    # 80 x 38/30
    (85, 6, 102.0),     # 85 x 1.2
    (60, 12, 84.0),     # 60 x 1.4
    (0, 10, 0.0),
    (Decimal('82.50'), 6, 99.0),
])
def test_e1rm(weight, reps, expected):
    assert e1rm_kg(weight, reps) == expected


@pytest.mark.parametrize('reps', [0, 13, 30])
def test_e1rm_is_not_given_outside_1_to_12_reps(reps):
    assert e1rm_kg(60, reps) is None


def test_volume_excludes_warmups():
    # 80x8 + 80x8 + 82.5x6 = 640 + 640 + 495
    assert volume_kg([WARMUP, Set(80, 8), Set(80, 8), Set(82.5, 6)]) == 1775
    assert volume_kg([Set(Decimal('61.25'), 3)]) == 183.75
    assert volume_kg([WARMUP]) == 0
    assert volume_kg([]) == 0


def test_best_e1rm_and_top_set():
    sets = [WARMUP, Set(85, 6), Set(90, 2), Set(90, 3), Set(60, 20)]
    assert best_e1rm_kg(sets) == 102  # 85x6 beats 90x3 (99)
    assert top_set(sets) == Set(90, 3)
    assert best_e1rm_kg([WARMUP]) is None and top_set([WARMUP]) is None
