from datetime import date, timedelta

import pytest
from conftest import USER, for_user, make_client
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from unittest.mock import MagicMock

from app.services.weight_trend import goal_progress, moving_average, weekly_rate


def days(*pairs):
    return [(date(2026, 3, day), kg) for day, kg in pairs]


def test_moving_average_skips_missing_days():
    points = moving_average(days((1, 80.0), (3, 81.0), (7, 79.0), (8, 78.0), (20, 77.0)))
    assert [p.ma7_kg for p in points] == [
        80.0,   # 1 March only
        80.5,   # (80 + 81) / 2
        80.0,   # 1 to 7 March: (80 + 81 + 79) / 3
        79.33,  # 2 to 8 March: (81 + 79 + 78) / 3, the 1st has dropped out
        77.0,   # nothing else within 7 days
    ]
    assert moving_average([]) == []


@pytest.mark.parametrize('start,now,goal,expected', [
    (80, 77, 70, 30.0),    # loss: 3 of 10 kg
    (60, 63, 65, 60.0),    # gain: 3 of 5 kg
    (80, 70, 70, 100.0),   # reached
    (80, 68, 70, 100.0),   # passed
    (60, 66, 65, 100.0),
    (80, 82, 70, 0.0),     # moved away from the goal
    (75, 78, 75, 100.0),   # started at the goal
])
def test_goal_progress(start, now, goal, expected):
    assert goal_progress(start, now, goal) == expected


def test_weekly_rate():
    # Averages 80 and (80 + 79) / 2 = 79.5, 7 days later the 1st has dropped out: (79 + 78) / 2 = 78.5
    points = moving_average(days((1, 80.0), (4, 79.0), (8, 78.0)))
    assert weekly_rate(points) == (-1.5, date(2026, 3, 1), date(2026, 3, 8))
    assert weekly_rate(points[:2]) is None  # 3 days are too few
    assert weekly_rate([]) is None
    # Only the last 4 weeks count: 90 kg from January is ignored.
    old = [(date(2026, 1, 1), 90.0), *days((1, 80.0), (15, 79.0))]
    assert weekly_rate(moving_average(old)).kg_per_week == -0.5


def test_weights_need_a_token_and_a_known_range():
    assert make_client(signed_in=False).get('/api/v1/weights/trend').status_code == 401
    assert for_user(MagicMock(), USER).get('/api/v1/weights/trend', params={'range': '2w'}).status_code == 422


def weigh(session, user, day, kg):
    session.execute(text('INSERT INTO weight_entries (user_id, measured_on, weight_kg) VALUES (:u, :d, :kg)'),
                    {'u': user.id, 'd': day, 'kg': kg})


def test_trend_route(test_database, two_users):
    a, b = two_users
    get = lambda user, **params: for_user(test_database, user).get('/api/v1/weights/trend', params=params)
    with test_database.service_session() as s:
        today = s.execute(text("SELECT CAST(now() AT TIME ZONE 'UTC' AS date)")).scalar_one()
        for ago, kg in [(60, 84), (9, 81), (3, 80.4), (0, 80)]:
            weigh(s, a, today - timedelta(days=ago), kg)
        weigh(s, b, today, 55)
        s.execute(text('UPDATE profiles SET goal_weight_kg = 74 WHERE user_id = :u'), {'u': a.id})

    month = get(a, range='1m').json()
    assert [p['weight_kg'] for p in month['points']] == [81, 80.4, 80]
    assert [p['ma7_kg'] for p in month['points']] == [81, 80.7, 80.2]
    assert (month['first']['weight_kg'], month['latest']['weight_kg']) == (84, 80)
    assert (month['change_kg'], month['goal_progress_percent']) == (-1, 40)  # 4 of 10 kg
    assert month['rate']['kg_per_week'] == -0.62  # -0.8 kg in 9 days
    week = get(a, range='1w').json()
    assert [p['ma7_kg'] for p in week['points']] == [80.7, 80.2]  # days before the range still count
    assert get(a, range='all').json()['change_kg'] == -4
    theirs = get(b, range='all').json()
    assert (len(theirs['points']), theirs['change_kg'], theirs['rate'], theirs['goal_progress_percent']) == (1, None, None, None)
    assert get(a, tz='Mars/Base').status_code == 422


def test_no_weigh_ins(test_database, two_users):
    body = for_user(test_database, two_users[0]).get('/api/v1/weights/trend').json()
    assert body == {'points': [], 'first': None, 'latest': None, 'change_kg': None, 'goal_weight_kg': None,
                    'goal_progress_percent': None, 'rate': None}


@pytest.mark.parametrize('kg', [19.99, 400.01, -80])
def test_database_rejects_impossible_weights(test_database, two_users, kg):
    with pytest.raises(IntegrityError):
        with test_database.user_session(two_users[0]) as s:
            weigh(s, two_users[0], date(2026, 3, 1), kg)
