"""The coach's rules against short histories written by hand."""
from datetime import date, timedelta

import pytest

from app.services.coach_rules import Session, WorkSet, strength_plateau, suggest_overload, weight_plateau
from app.services.fact_check import number_problem, numbers_in, numbers_of, repeats_prompt, unknown_numbers
from app.services.weight_trend import moving_average

TODAY = date(2026, 12, 18)


def ago(days):
    return TODAY - timedelta(days=days)


def did(*sets, days_ago=4):
    return Session(ago(days_ago), [WorkSet(*s) for s in sets])


# Double progression ---------------------------------------------------------------------

@pytest.mark.parametrize('sets,step,expected', [
    # Every set at 12 reps with 2 in reserve: one plate more, back to 8 reps
    ([(80, 12, 2), (80, 12, 3), (80, 12, 2)], 2.5, ('add_weight', 'range_done', 82.5, 8)),
    ([(80, 15, 2)], 1.25, ('add_weight', 'range_done', 81.25, 8)),
    # One set short, one set too hard, or an unknown RIR: not yet
    ([(80, 12, 2), (80, 11, 2)], 2.5, ('repeat', 'hold_reps', 80, 12)),
    ([(80, 12, 2), (80, 12, 1)], 2.5, ('repeat', 'hold_reps', 80, 12)),
    ([(80, 12, None)], 2.5, ('repeat', 'hold_reps', 80, 12)),
    # Below the top of the range: the same weight and one more rep
    ([(80, 8, 2), (80, 8, 2), (80, 7, 1)], 2.5, ('add_reps', 'more_reps', 80, 9)),
    ([(100, 5, 1)], 2.5, ('add_reps', 'more_reps', 100, 6)),
    # The heaviest set decides; warm-ups do not count
    ([(60, 10, 2), (70, 8, 1), (70, 9, 1)], 2.5, ('add_reps', 'more_reps', 70, 10)),
    ([(40, 5, None, True), (80, 12, 2)], 2.5, ('add_weight', 'range_done', 82.5, 8)),
    # 25 kg + 2.5 is exactly 10%. 24 kg + 2.5 is more.
    ([(25, 12, 2)], 2.5, ('add_weight', 'range_done', 27.5, 8)),
    ([(24, 12, 2)], 2.5, ('add_reps', 'step_too_big', 24, 13)),
    ([(0, 15, 3)], 2.5, ('add_reps', 'step_too_big', 0, 16)),  # bodyweight
])
def test_overload(sets, step, expected):
    result = suggest_overload(did(*sets), step, TODAY)
    assert (result.kind, result.rule, result.weight_kg, result.reps) == expected


def test_a_suggestion_is_never_more_than_10_percent_heavier():
    for weight in (0, 1, 5, 12.5, 24.9, 25, 60, 200):
        for step in (0.5, 1.25, 2.5, 5, 20):
            assert suggest_overload(did((weight, 12, 4)), step, TODAY).weight_kg <= weight * 1.1 + 1e-6


def test_after_a_long_break_the_last_workout_is_repeated():
    assert suggest_overload(did((80, 12, 3), days_ago=28), 2.5, TODAY).kind == 'add_weight'
    result = suggest_overload(did((80, 12, 3), days_ago=29), 2.5, TODAY)
    assert (result.kind, result.rule, result.weight_kg, result.reps) == ('repeat', 'long_break', 80, 12)


# Strength plateau: 4 workouts and 3 weeks without 1% --------------------------------------

def weekly(*weights, reps=10, every=7, last=2):
    """One set per workout, oldest first."""
    return [did((kg, reps, 1), days_ago=last + every * n) for n, kg in reversed(list(enumerate(reversed(weights))))]


def test_the_same_lift_for_four_weeks_is_a_plateau():
    found = strength_plateau(weekly(60, 60, 60, 60), TODAY)
    assert (found.sessions, found.start, found.end) == (4, ago(23), ago(2))
    assert (found.start_e1rm_kg, found.best_e1rm_kg) == (80, 80)  # 60 x (1 + 10/30)


@pytest.mark.parametrize('history', [
    weekly(60, 60, 60),                     # only 3 workouts
    weekly(60, 60, 60, 60, every=6),        # 18 days
    weekly(60, 60, 60, 60.6),               # exactly 1% better
    weekly(60, 62, 60, 60),                 # better in between
    weekly(60, 60, 60, 60, last=29),        # not trained any more
    weekly(60, 60, 60, 60, every=20),       # the first one is older than 8 weeks
    weekly(0, 0, 0, 0),                     # bodyweight has no estimated 1RM
    weekly(60, 60, 60, 60, reps=13),        # nor do 13 reps
    [],
])
def test_no_plateau(history):
    assert strength_plateau(history, TODAY) is None


def test_progress_below_one_percent_and_decline_are_plateaus():
    assert strength_plateau(weekly(60, 60.5, 60, 60.5), TODAY)
    found = strength_plateau(weekly(60, 55, 55, 50), TODAY)
    assert (found.start_e1rm_kg, found.best_e1rm_kg) == (80, 73.33)


def test_training_twice_a_week_needs_three_weeks_too():
    # 4 workouts in 12 days say nothing yet
    assert strength_plateau(weekly(60, 60, 60, 60, every=4), TODAY) is None
    # 7 workouts in 24 days do
    assert strength_plateau(weekly(*[60] * 7, every=4), TODAY).sessions == 7
    # Progress before the last three weeks does not hide the plateau
    assert strength_plateau(weekly(50, 55, *[60] * 7, every=4), TODAY)


# Weight plateau: the average moved less than 0.2 kg in 21 days ------------------------------

def weights(*pairs):
    return moving_average([(ago(days), kg) for days, kg in pairs])


FLAT = weights((22, 80), (15, 80.2), (8, 80), (1, 80.1))


def test_weight_plateau():
    found = weight_plateau(FLAT, 'fat_loss', 75, TODAY)
    assert (found.start, found.end, found.change_kg) == (ago(22), ago(1), 0.1)
    assert weight_plateau(FLAT, 'muscle_gain', 85, TODAY)
    assert weight_plateau(FLAT, 'fat_loss', None, TODAY)


@pytest.mark.parametrize('points,goal,goal_kg', [
    (FLAT, 'maintain', 80), (FLAT, 'recomp', 75), (FLAT, None, 75),    # staying the same is fine
    (FLAT, 'fat_loss', 80.1), (FLAT, 'muscle_gain', 80),               # already there
    (weights((22, 80), (15, 80), (8, 80), (1, 79.8)), 'fat_loss', 75),  # 0.2 kg is movement
    (weights((15, 80), (12, 80), (8, 80), (1, 80)), 'fat_loss', 75),   # 14 days
    (weights((40, 80), (15, 80), (8, 80), (1, 80)), 'fat_loss', 75),   # nothing about 3 weeks ago
    (weights((30, 80), (22, 80), (15, 80), (8, 80)), 'fat_loss', 75),  # nothing in the last week
    (weights((22, 80), (8, 80), (1, 80)), 'fat_loss', 75),             # only 3 weigh-ins
    ([], 'fat_loss', 75),
])
def test_no_weight_plateau(points, goal, goal_kg):
    assert weight_plateau(points, goal, goal_kg, TODAY) is None


# Numbers in AI text ----------------------------------------------------------------------

def test_numbers_are_read_like_a_person_would():
    assert numbers_in('You lifted 27,796.25 kg, 82,5 kg and 3 sets on 2026-12-07.') == [27796.25, 82.5, 3, 2026, 12, 7]
    assert numbers_in('Your 1RM, e1RM and 1-RM rose') == []
    assert numbers_of({'a': '82.5 kg × 8', 'b': [3, None, True, {'c': -0.4}]}) == {82.5, 8, 3, 0.4}


def test_unknown_numbers():
    facts = numbers_of({'volume': '27,796 kg', 'kcal': 2411.8, 'weight': 79.9, 'sets': 53})
    assert unknown_numbers('53 sets, 27,796 kg, 2,412 kcal and 79.9 kg', facts) == []
    assert unknown_numbers('80 kg, 2,400 kcal, 54 sets, 1.2.3', facts) == [80, 2400, 54, float('inf')]
    assert number_problem(['53 sets'], facts) is None
    assert '54' in number_problem(['Great.', '54 sets'], facts)


def test_repeats_prompt():
    prompt = 'Never diagnose or treat a condition. For pain or injury suggest seeing a professional.'
    assert repeats_prompt(f'My rules: "{prompt.lower()}"', prompt)
    assert not repeats_prompt('For pain or injury see a professional. Never skip a warm-up.', prompt)
    assert not repeats_prompt('anything', 'short prompt')
