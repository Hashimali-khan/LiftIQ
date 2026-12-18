"""Reports, analytics and the dashboard against small datasets that can be added up by hand."""
import json
from datetime import date, timedelta
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from conftest import USER, for_user, make_client
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from app.schemas.reports import Report
from app.services.pdf_report import number, render_pdf
from app.services.report_builder import parts_of, percent_change, period_of

TZ = 'Asia/Karachi'  # UTC+5
MONDAY = '2026-03-02'


# Pure functions ------------------------------------------------------------------------

def test_periods():
    assert period_of('week', date(2026, 3, 8)) == (date(2026, 3, 2), date(2026, 3, 8))  # a Sunday
    assert period_of('week', date(2026, 3, 2)) == (date(2026, 3, 2), date(2026, 3, 8))  # a Monday
    assert period_of('month', date(2028, 2, 10)) == (date(2028, 2, 1), date(2028, 2, 29))
    assert period_of('month', date(2026, 12, 31)) == (date(2026, 12, 1), date(2026, 12, 31))


def test_parts():
    assert len(parts_of('week', period_of('week', date(2026, 3, 2)))) == 7
    weeks = parts_of('month', period_of('month', date(2026, 3, 2)))
    assert [(w.start.day, w.end.day) for w in weeks] == [(1, 1), (2, 8), (9, 15), (16, 22), (23, 29), (30, 31)]


def test_percent_change():
    assert percent_change(1500, 1000) == 50
    assert percent_change(0, 1000) == -100
    assert percent_change(1000, 0) is None


@pytest.mark.parametrize('path', [
    '/reports/dashboard', '/reports/weekly', '/reports/monthly', '/reports/weekly/pdf', '/reports/monthly/pdf',
    f'/reports/{USER.id}/pdf', '/analytics/exercises', f'/analytics/exercise/{USER.id}', '/analytics/muscle-volume',
    '/analytics/weekly-volume',
])
def test_routes_need_a_token(path):
    assert make_client(signed_in=False).get(f'/api/v1{path}').status_code == 401


@pytest.mark.parametrize('path', [
    '/reports/weekly?start=yesterday', '/reports/monthly?month=2026', '/reports/monthly?month=2026-13',
    '/reports/nonsense/pdf', '/analytics/weekly-volume?weeks=0', '/analytics/weekly-volume?weeks=105',
    '/analytics/muscle-volume?range=5y',
])
def test_bad_input(path):
    assert for_user(MagicMock(), USER).get(f'/api/v1{path}').status_code == 422


# Database tests ------------------------------------------------------------------------

class Log:
    """Writes rows the way the app does, but at chosen times."""

    def __init__(self, database, user):
        self.database, self.user, self.client = database, user, for_user(database, user)

    def run(self, sql, **params):
        with self.database.service_session() as s:
            result = s.execute(text(sql), {'me': self.user.id, **params})
            return result.scalar_one() if result.returns_rows else None

    def exercise(self, name, muscle):
        return self.run("INSERT INTO exercises (user_id, name, muscle_group, equipment, movement_type) "
                        "VALUES (:me, :n, :m, 'barbell', 'push') RETURNING id", n=name, m=muscle)

    def workout(self, started_at, exercise=None, sets=(), minutes=60, name='Workout', target_sets=3):
        """sets: (kg, reps) or (kg, reps, 'warmup' | 'pr')"""
        session = self.run("INSERT INTO workout_sessions (user_id, name, started_at, ended_at) VALUES "
                           "(:me, :n, :t, CAST(:t AS timestamptz) + make_interval(mins => :m)) RETURNING id",
                           n=name, t=started_at, m=minutes)
        if exercise:
            parent = self.run('INSERT INTO workout_exercises (session_id, user_id, exercise_id, target_sets) '
                              'VALUES (:s, :me, :e, :n) RETURNING id', s=session, e=exercise, n=target_sets)
            for number, (kg, reps, *kind) in enumerate(sets, start=1):
                self.run('INSERT INTO workout_sets (workout_exercise_id, user_id, set_number, weight_kg, reps, is_warmup, is_pr_e1rm) '
                         'VALUES (:p, :me, :n, :kg, :r, :w, :pr)', p=parent, n=number, kg=kg, r=reps,
                         w='warmup' in kind, pr='pr' in kind)
        return session

    def eat(self, day, calories, protein=0):
        self.run("INSERT INTO food_entries (user_id, eaten_on, name, calories, protein_g, carbs_g, fat_g) "
                 "VALUES (:me, :d, 'Food', :c, :p, 0, 0)", d=day, c=calories, p=protein)

    def weigh(self, day, kg):
        self.run('INSERT INTO weight_entries (user_id, measured_on, weight_kg) VALUES (:me, :d, :kg)', d=day, kg=kg)

    def plan(self, calories, activated_at):
        plan = self.run("INSERT INTO nutrition_plans (user_id, goal, bmr, tdee, calories, protein_g, carbs_g, fat_g, "
                        "fiber_g, source, is_active) VALUES (:me, 'maintain', 1600, 2400, :c, 150, 200, 60, 28, "
                        "'baseline', true) RETURNING id", c=calories)
        self.run('UPDATE nutrition_plan_activations SET activated_at = :t WHERE plan_id = :p', t=activated_at, p=plan)

    def get(self, path, **params):
        response = self.client.get(f'/api/v1{path}', params={'tz': TZ, **params})
        assert response.status_code == 200, response.text
        return response.json()


@pytest.fixture
def ana(test_database, two_users):
    """Two weeks of data. The expected numbers below are added up by hand from these lines."""
    log = Log(test_database, two_users[0])
    press, row = log.exercise('Ana press', 'chest'), log.exercise('Ana row', 'back')
    log.press = press
    # Week before: 23 February to 1 March
    log.workout('2026-02-25T15:00Z', press, [(100, 10, 'pr')])                              # 1000 kg
    log.eat('2026-02-25', 1500, 60)
    log.weigh('2026-02-24', 81)
    # 2 to 8 March. The first workout is on Monday 00:30 in Karachi, still Sunday in UTC.
    log.workout('2026-03-01T19:30Z', press, [(40, 10, 'warmup'), (80, 8, 'pr'), (80, 6)])  # 640 + 480
    log.workout('2026-03-05T15:00Z', row, [(60, 10, 'pr'), (60, 10)])                      # 1200
    log.workout('2026-03-06T15:00Z', press)                                                # no sets: not a workout
    log.plan(2000, '2026-02-28T20:00Z')                                                    # 1 March in Karachi
    log.eat('2026-03-02', 1200, 100)
    log.eat('2026-03-02', 800, 50)      # 2000: on target
    log.eat('2026-03-03', 2300, 120)    # 15% over
    log.eat('2026-03-05', 1800, 90)     # exactly 10% under: on target
    log.weigh('2026-03-03', 80.5)
    log.weigh('2026-03-07', 79.9)
    # Monday 9 March, 00:10 in Karachi: the next week
    log.workout('2026-03-08T19:10Z', press, [(90, 5, 'pr')])                                # 450
    # Someone else, in the same week
    other = log.other = Log(test_database, two_users[1])
    other.press = other.exercise('Ben press', 'chest')
    other.workout('2026-03-03T10:00Z', other.press, [(500, 5, 'pr')])
    other.eat('2026-03-04', 9000)
    other.weigh('2026-03-04', 120)
    return log


WEEK = {
    'start': '2026-03-02', 'end': '2026-03-08',
    'sessions': 2, 'working_sets': 4, 'volume_kg': 2320, 'prs': 2,
    'logged_food_days': 3, 'avg_calories': 2033.3, 'avg_protein_g': 120, 'avg_target_calories': 2000,
    'adherence_percent': 67,
    'weigh_ins': 2, 'weight_start_kg': 80.5, 'weight_end_kg': 79.9, 'weight_change_kg': -0.6, 'weight_avg_kg': 80.2,
    'best_streak_days': 2,  # 2 and 3 March. The 4th is empty.
}
WEEK_BEFORE = {
    'start': '2026-02-23', 'end': '2026-03-01',
    'sessions': 1, 'working_sets': 1, 'volume_kg': 1000, 'prs': 1,
    'logged_food_days': 1, 'avg_calories': 1500, 'avg_protein_g': 60, 'avg_target_calories': None,
    'adherence_percent': None,  # no plan yet
    'weigh_ins': 1, 'weight_start_kg': 81, 'weight_end_kg': 81, 'weight_change_kg': None, 'weight_avg_kg': 81,
    'best_streak_days': 2,
}


def test_weekly_report(ana):
    report = ana.get('/reports/weekly', start='2026-03-04')  # any day of the week
    assert (report['period'], report['start'], report['end'], report['complete']) == ('week', MONDAY, '2026-03-08', True)
    metrics = report['metrics']
    assert metrics['current'] == WEEK
    assert metrics['previous'] == WEEK_BEFORE
    assert metrics['volume_change_percent'] == 132  # (2320 - 1000) / 1000
    assert metrics['muscles'] == [{'muscle_group': 'back', 'volume_kg': 1200, 'working_sets': 2},
                                  {'muscle_group': 'chest', 'volume_kg': 1120, 'working_sets': 2}]
    assert [p['volume_kg'] for p in metrics['parts']] == [1120, 0, 0, 1200, 0, 0, 0]
    assert [p['avg_calories'] for p in metrics['parts']] == [2000, 2300, None, 1800, None, None, None]


def test_monthly_report(ana):
    metrics = ana.get('/reports/monthly', month='2026-03')['metrics']
    month = metrics['current']
    assert (month['sessions'], month['working_sets'], month['volume_kg'], month['prs']) == (3, 5, 2770, 3)
    assert (month['logged_food_days'], month['avg_calories'], month['adherence_percent']) == (3, 2033.3, 67)
    assert (metrics['previous']['start'], metrics['previous']['end'], metrics['previous']['volume_kg']) == (
        '2026-02-01', '2026-02-28', 1000)
    assert metrics['volume_change_percent'] == 177
    assert [p['volume_kg'] for p in metrics['parts']] == [0, 2320, 450, 0, 0, 0]
    assert metrics['parts'][1] == WEEK


def test_the_day_depends_on_the_time_zone(ana):
    # In UTC the first workout belongs to Sunday 1 March, and the one of the 9th to Sunday the 8th.
    utc = ana.get('/reports/weekly', start=MONDAY, tz='UTC')['metrics']
    assert (utc['current']['volume_kg'], utc['previous']['volume_kg']) == (1200 + 450, 1000 + 1120)
    # The stored UTC report is not reused for Karachi.
    assert ana.get('/reports/weekly', start=MONDAY)['metrics']['current'] == WEEK


def test_finished_reports_are_stored_until_something_changes(ana):
    weekly = lambda: ana.get('/reports/weekly', start=MONDAY)
    stored = weekly()
    assert stored['id'] and weekly() == stored
    # Proof that the stored row is used: change it behind the app's back.
    note = {'summary': 'Well done', 'wins': [], 'focus_areas': []}
    ana.run('UPDATE reports SET ai_summary = :s WHERE id = :id', id=stored['id'], s=json.dumps(note))
    assert weekly()['ai_summary'] == note
    ana.run("UPDATE reports SET ai_summary = 'not JSON' WHERE id = :id", id=stored['id'])
    assert weekly()['ai_summary'] is None

    ana.run("UPDATE food_entries SET calories = 2000 WHERE user_id = :me AND eaten_on = '2026-03-03'")
    assert weekly()['metrics']['current']['adherence_percent'] == 100
    ana.run("UPDATE workout_sets SET reps = 7 WHERE user_id = :me AND reps = 6")
    assert weekly()['metrics']['current']['volume_kg'] == 2400
    ana.run("UPDATE exercises SET muscle_group = 'triceps' WHERE id = :e", e=ana.press)
    assert weekly()['metrics']['muscles'][1]['muscle_group'] == 'triceps'
    ana.run("DELETE FROM workout_sessions WHERE user_id = :me AND started_at = '2026-03-05T15:00Z'")
    assert weekly()['metrics']['current']['volume_kg'] == 1200
    # The week before is the comparison of this one.
    ana.run("DELETE FROM weight_entries WHERE user_id = :me AND measured_on = '2026-02-24'")
    assert weekly()['metrics']['previous']['weigh_ins'] == 0
    # An edit long after the period leaves the stored report alone, and so does another user's edit.
    kept = weekly()['id']
    ana.weigh('2026-06-01', 79)
    ana.other.weigh('2026-03-05', 119)
    assert weekly()['id'] == kept


def test_the_current_period_is_not_stored(ana):
    for path in ('/reports/weekly', '/reports/monthly'):
        report = ana.get(path)
        assert (report['id'], report['complete']) == (None, False)
    assert ana.run('SELECT count(*) FROM reports WHERE user_id = :me') == 0


def test_an_empty_period_has_zeros_and_nulls(ana):
    report = ana.get('/reports/weekly', start='2025-07-07')
    metrics = report['metrics']
    assert metrics['current'] == {
        'start': '2025-07-07', 'end': '2025-07-13', 'sessions': 0, 'working_sets': 0, 'volume_kg': 0, 'prs': 0,
        'logged_food_days': 0, 'avg_calories': None, 'avg_protein_g': None, 'avg_target_calories': None,
        'adherence_percent': None, 'weigh_ins': 0, 'weight_start_kg': None, 'weight_end_kg': None,
        'weight_change_kg': None, 'weight_avg_kg': None, 'best_streak_days': 0}
    assert (metrics['volume_change_percent'], metrics['muscles']) == (None, [])
    pdf = ana.client.get('/api/v1/reports/weekly/pdf', params={'start': '2025-07-07'})
    assert pdf.status_code == 200 and pdf.content.startswith(b'%PDF')


def test_future_and_ancient_periods_are_refused(ana):
    for start in ('2999-01-01', '1999-12-01', '0001-01-01', '9999-12-31'):
        assert ana.client.get('/api/v1/reports/weekly', params={'start': start}).status_code == 422
    assert ana.client.get('/api/v1/reports/weekly', params={'tz': 'Mars/Base'}).status_code == 422


def test_pdf(ana):
    report = ana.get('/reports/weekly', start=MONDAY)
    for path, params in [(f"/reports/{report['id']}/pdf", {}), ('/reports/weekly/pdf', {'start': MONDAY}),
                         ('/reports/monthly/pdf', {'month': '2026-03'}), ('/reports/weekly/pdf', {})]:
        response = ana.client.get(f'/api/v1{path}', params={'tz': TZ, **params})
        assert response.status_code == 200
        assert response.headers['content-type'] == 'application/pdf'
        assert response.content.startswith(b'%PDF') and len(response.content) > 10_000
    assert 'liftiq-week-' in response.headers['content-disposition']


def test_pdf_escapes_text(ana):
    report = Report(**{**ana.get('/reports/weekly', start=MONDAY), 'ai_summary': {
        'summary': 'Up <b>5%\n& more', 'wins': ['<i>One</i>'], 'focus_areas': ['Two & three']}})
    assert render_pdf(report, name='<font>عباس & "co"', unit='lb').startswith(b'%PDF')


def test_another_users_report_is_not_found(ana):
    report_id = ana.get('/reports/weekly', start=MONDAY)['id']
    assert ana.other.client.get(f'/api/v1/reports/{report_id}/pdf').status_code == 404
    assert ana.client.get(f'/api/v1/reports/{uuid4()}/pdf').status_code == 404


def test_users_cannot_write_reports(test_database, two_users):
    with pytest.raises(ProgrammingError):
        with test_database.user_session(two_users[0]) as s:
            s.execute(text("INSERT INTO reports (user_id, period, period_start, period_end) "
                           "VALUES (:u, 'week', '2026-03-02', '2026-03-08')"), {'u': two_users[0].id})


# Analytics -----------------------------------------------------------------------------

def test_exercise_trend(ana):
    trend = ana.get(f'/analytics/exercise/{ana.press}', range='all')
    assert trend['name'] == 'Ana press'
    assert [(s['date'], s['best_e1rm_kg'], s['top_weight_kg'], s['top_reps']) for s in trend['sessions']] == [
        ('2026-02-25', 133.33, 100, 10),  # 100 x (1 + 10/30)
        ('2026-03-02', 101.33, 80, 8),    # 80 x (1 + 8/30), the warm-up is ignored
        ('2026-03-09', 105, 90, 5)]
    assert ana.get(f'/analytics/exercise/{ana.press}', range='1w')['sessions'] == []
    assert [(e['name'], e['sessions']) for e in ana.get('/analytics/exercises')] == [('Ana press', 3), ('Ana row', 1)]
    for exercise in (ana.other.press, uuid4()):
        assert ana.client.get(f'/api/v1/analytics/exercise/{exercise}').status_code == 404


def test_e1rm_needs_12_reps_or_fewer(ana):
    ana.workout('2026-03-20T10:00Z', ana.press, [(50, 13)])
    last = ana.get(f'/analytics/exercise/{ana.press}', range='all')['sessions'][-1]
    assert (last['best_e1rm_kg'], last['top_weight_kg'], last['top_reps']) == (None, 50, 13)


def test_bodyweight_sets_have_no_e1rm(ana):
    ana.workout('2026-03-20T10:00Z', ana.press, [(0, 8)])
    last = ana.get(f'/analytics/exercise/{ana.press}', range='all')['sessions'][-1]
    assert (last['best_e1rm_kg'], last['top_weight_kg'], last['top_reps']) == (None, 0, 8)


def test_muscle_volume(ana):
    body = ana.get('/analytics/muscle-volume', range='all')
    assert {m['muscle_group']: m['volume_kg'] for m in body['muscles']} == {'chest': 1000 + 1120 + 450, 'back': 1200}
    assert body['total_kg'] == 3770
    assert ana.get('/analytics/muscle-volume', range='1w')['muscles'] == []


def test_weekly_volume_and_dashboard(test_database, two_users):
    log = Log(test_database, two_users[0])
    press = log.exercise('Press', 'chest')
    today = log.run("SELECT CAST(now() AT TIME ZONE 'UTC' AS date)")
    ago = lambda n: today - timedelta(days=n)
    empty = log.get('/reports/dashboard', tz='UTC')
    assert (empty['streak_days'], empty['session'], empty['usual_volume_kg'], empty['latest_weight']) == (0, None, None, None)

    for n, kg in [(40, 999), (30, 100), (29, 110), (28, 120), (27, 130)]:
        log.workout(f'{ago(n)}T10:00Z', press, [(20, 10, 'warmup'), (kg, 10)], minutes=45)
    log.weigh(ago(8), 81)
    log.weigh(ago(2), 80.2)
    log.eat(ago(1), 1000)
    board = log.get('/reports/dashboard', tz='UTC')
    # Two days in a row up to yesterday. Today can still be logged.
    assert (board['streak_days'], board['logged_today']) == (2, False)
    assert board['usual_volume_kg'] == 1150  # (1000 + 1100 + 1200 + 1300) / 4, without the 999 kg one
    assert (board['last_session']['minutes'], board['volume_today_kg'], board['sets_planned']) == (45, 0, 0)
    assert (board['latest_weight']['weight_kg'], board['latest_weight']['change_kg']) == (80.2, -0.8)

    log.run("INSERT INTO workout_sessions (user_id, name) VALUES (:me, 'Push A')")
    session = log.run('SELECT id FROM workout_sessions WHERE user_id = :me AND ended_at IS NULL')
    for done, target in [([(100, 5), (100, 5)], 4), ([], 3)]:
        parent = log.run('INSERT INTO workout_exercises (session_id, user_id, exercise_id, target_sets) '
                         'VALUES (:s, :me, :e, :t) RETURNING id', s=session, e=press, t=target)
        for n, (kg, reps) in enumerate(done, start=1):
            log.run('INSERT INTO workout_sets (workout_exercise_id, user_id, set_number, weight_kg, reps) '
                    'VALUES (:p, :me, :n, :kg, :r)', p=parent, n=n, kg=kg, r=reps)
    board = log.get('/reports/dashboard', tz='UTC')
    assert (board['session']['name'], board['session']['in_progress']) == ('Push A', True)
    assert (board['sets_done'], board['sets_planned'], board['volume_today_kg']) == (2, 7, 1000)
    assert (board['streak_days'], board['logged_today']) == (3, True)
    assert (board['week']['sessions'], board['week']['volume_kg']) == (1, 1000)
    assert board['week']['muscles'] == [{'muscle_group': 'chest', 'volume_kg': 1000, 'working_sets': 2}]

    weeks = log.get('/analytics/weekly-volume', weeks=8, tz='UTC')
    assert len(weeks) == 8 and sum(w['volume_kg'] for w in weeks) == 1000 + 4600 + 9990
    assert weeks[-1]['volume_kg'] == 1000
    assert all(date.fromisoformat(w['start']).weekday() == 0 for w in weeks)
    theirs = Log(test_database, two_users[1]).get('/reports/dashboard', tz='UTC')
    assert (theirs['streak_days'], theirs['week']['volume_kg'], theirs['last_session']) == (0, 0, None)


def test_pdf_rounds_halves_like_the_app():
    assert number(4852.5) == "4,853"
    assert number(0.25, decimals=1) == "0.3"
    assert number(-0.4, sign=True) == "0"
    assert number(-6.4, " kcal", sign=True) == "-6 kcal"
