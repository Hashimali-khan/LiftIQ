"""Expected values are worked out by hand from the formulas in the spec (A7)."""
from dataclasses import replace
from datetime import date
from itertools import product

import pytest

from app.services.nutrition_calc import (
    ACTIVITY_FACTORS, CALORIE_FLOOR, GOAL_RULES, Person, adherence_percent, age_on, baseline_plan, bmr_kcal,
    day_status, fiber_target_g, goal_delta_kcal, macro_kcal, plan_problem, tdee_kcal,
)

MAN = Person('male', 30, 180, 80, 'moderate')
WOMAN = Person('female', 25, 165, 60, 'light')


def test_age_on_the_birthday():
    born = date(2000, 5, 10)
    assert age_on(born, date(2026, 5, 9)) == 25
    assert age_on(born, date(2026, 5, 10)) == 26
    assert age_on(date(2004, 2, 29), date(2026, 2, 28)) == 21


def test_bmr_for_both_sexes():
    assert bmr_kcal('male', 80, 180, 30) == 800 + 1125 - 150 + 5 == 1780
    assert bmr_kcal('female', 60, 165, 25) == 600 + 1031.25 - 125 - 161 == 1345.25


@pytest.mark.parametrize('level,expected', [
    ('sedentary', 2136), ('light', 2447.5), ('moderate', 2759), ('very', 3070.5), ('extra', 3382),
])
def test_every_activity_level(level, expected):
    assert tdee_kcal(1780, level) == pytest.approx(expected)


def test_goal_deltas():
    assert goal_delta_kcal('fat_loss', 0.5, 2759) == pytest.approx(-550)
    assert goal_delta_kcal('muscle_gain', 0.25, 2759) == pytest.approx(275)
    assert goal_delta_kcal('maintain', 0, 2759) == 0
    assert goal_delta_kcal('recomp', 0, 2759) == pytest.approx(-275.9)


@pytest.mark.parametrize('person,goal,pace,calories,protein,carbs,fat,fiber', [
    (MAN, 'fat_loss', 0.5, 2209, 160, 248, 64, 31),     # 2209 - 640 - 576 = 993 / 4
    (MAN, 'muscle_gain', 0.25, 3034, 144, 434, 80, 42),  # 3034 - 576 - 720 = 1738 / 4
    (MAN, 'maintain', 0, 2759, 144, 366, 80, 39),        # 2759 - 576 - 720 = 1463 / 4
    (MAN, 'recomp', 0, 2483, 160, 317, 64, 35),          # 2483 - 640 - 576 = 1267 / 4
    (WOMAN, 'fat_loss', 0.25, 1575, 120, 166, 48, 22),   # TDEE 1849.72; 1575 - 480 - 432 = 663 / 4
    (WOMAN, 'muscle_gain', 0.1, 1960, 108, 247, 60, 27),  # 1960 - 432 - 540 = 988 / 4
    (WOMAN, 'maintain', 0, 1850, 108, 220, 60, 26),       # 1850 - 432 - 540 = 878 / 4 = 219.5
    (WOMAN, 'recomp', 0, 1665, 120, 188, 48, 23),         # 1665 - 480 - 432 = 753 / 4
])
def test_every_goal_for_both_sexes(person, goal, pace, calories, protein, carbs, fat, fiber):
    plan = baseline_plan(person, goal, pace)
    assert (plan.calories, plan.protein_g, plan.carbs_g, plan.fat_g, plan.fiber_g) == (
        calories, protein, carbs, fat, fiber)
    assert not plan.floor_applied


def test_calorie_floor():
    small = Person('female', 60, 150, 50, 'sedentary')  # TDEE 1171.8 - 1100 would be 72 kcal
    plan = baseline_plan(small, 'fat_loss', 1)
    assert plan.calories == 1200 and plan.floor_applied
    plan = baseline_plan(replace(small, sex='male'), 'fat_loss', 1)
    assert plan.calories == 1500 and plan.floor_applied


def test_fiber_target():
    assert fiber_target_g(2000) == 28


def test_every_baseline_is_a_valid_plan():
    """From the lightest to the heaviest profile the app accepts."""
    for sex, level, goal, weight, height, age in product(
        CALORIE_FLOOR, ACTIVITY_FACTORS, GOAL_RULES, (20, 45, 80, 150, 400), (100, 170, 250), (13, 40, 100),
    ):
        for pace in GOAL_RULES[goal].pace:
            person = Person(sex, age, height, weight, level)
            plan = baseline_plan(person, goal, pace)
            assert plan_problem(plan, plan, sex) is None, (person, goal, pace, plan)
            assert macro_kcal(plan.protein_g, plan.carbs_g, plan.fat_g) == pytest.approx(plan.calories, abs=2)
            assert 4 * plan.carbs_g >= 0.29 * plan.calories


@pytest.mark.parametrize('change,word', [
    (dict(calories=800, protein_g=60, carbs_g=80, fat_g=26), 'at least 1500'),
    (dict(calories=1980), 'within 10%'), (dict(calories=2440), 'within 10%'),
    (dict(carbs_g=180), 'within 5%'), (dict(protein_g=200, carbs_g=208), 'protein_g'),
    (dict(fat_g=20, carbs_g=347), 'fat_g'), (dict(fiber_g=5), 'fiber_g'),
])
def test_guard_rails_reject(change, word):
    baseline = baseline_plan(MAN, 'fat_loss', 0.5)
    assert word in plan_problem(replace(baseline, **change), baseline, 'male')


def test_guard_rails_accept_a_small_change():
    baseline = baseline_plan(MAN, 'fat_loss', 0.5)
    assert plan_problem(replace(baseline, calories=2100, carbs_g=221), baseline, 'male') is None


def test_day_status():
    assert day_status(0, 0, 2000) == 'not_logged'
    assert day_status(1, 500, None) == 'no_target'
    assert [day_status(1, c, 2000) for c in (1799, 1800, 2200, 2201)] == ['under', 'on_target', 'on_target', 'over']


def test_adherence_ignores_unlogged_days():
    assert adherence_percent(['on_target', 'not_logged', 'not_logged', 'over']) == 50
    assert adherence_percent(['on_target', 'on_target', 'under', 'no_target']) == 67
    assert adherence_percent(['not_logged', 'no_target']) is None
