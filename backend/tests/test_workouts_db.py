"""Needs TEST_DATABASE_URL: the SQL functions and policies behind workout tracking."""
import json
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError


class As:
    """Runs statements as one signed-in user, each in its own transaction, like the browser does."""

    def __init__(self, database, user):
        self.database, self.user = database, user

    def run(self, sql, **params):
        with self.database.user_session(self.user) as s:
            result = s.execute(text(sql), {'me': self.user.id, **params})
            return result.mappings().all() if result.returns_rows else result.rowcount

    def value(self, sql, **params):
        return next(iter(self.run(sql, **params)[0].values()))

    def exercise(self, name='Test press'):
        return self.value("INSERT INTO exercises (user_id, name, muscle_group, equipment, movement_type) "
                          "VALUES (:me, :name, 'chest', 'barbell', 'push') RETURNING id", name=name)

    def start(self, template=None):
        return self.value('SELECT start_workout(:n, :t)', n='Workout', t=template)

    def finish(self, session):
        return self.value('SELECT finish_workout(:s)', s=session)

    def add(self, session, exercise, position=0):
        return self.value('INSERT INTO workout_exercises (session_id, user_id, exercise_id, position) '
                          'VALUES (:s, :me, :e, :p) RETURNING id', s=session, e=exercise, p=position)

    def log(self, parent, weight, reps, number=1, warmup=False, set_id=None, rir=2):
        return self.value('SELECT log_workout_set(:id, :we, :me, :n, :w, :r, :rir, :warm)',
                          id=set_id or uuid4(), we=parent, n=number, w=weight, r=reps, rir=rir, warm=warmup)

    def template(self, items, name='Push A', template_id=None):
        template_id = template_id or uuid4()
        self.run('SELECT save_template(:id, :n, CAST(:x AS jsonb))', id=template_id, n=name,
                 x=json.dumps([{'exercise_id': str(e), 'target_sets': n} for e, n in items]))
        return template_id


@pytest.fixture
def ana(test_database, two_users):
    return As(test_database, two_users[0])


@pytest.fixture
def ben(test_database, two_users):
    return As(test_database, two_users[1])


def code(error):
    return error.value.orig.sqlstate


def flags(result):
    return result['is_pr_weight'], result['is_pr_e1rm']


def test_pr_rules(ana):
    parent = ana.add(ana.start(), ana.exercise())
    warmup = ana.log(parent, 200, 5, warmup=True, rir=None)
    assert flags(warmup) == (False, False)
    first = ana.log(parent, 80, 8)
    assert flags(first) == (True, True)  # the warm-up above was not counted
    assert first['e1rm'] == 101.33
    assert flags(ana.log(parent, 85, 8)) == (True, True)
    assert flags(ana.log(parent, 70, 5)) == (False, False)
    assert flags(ana.log(parent, 85, 8)) == (False, False)  # equal is not a record
    assert flags(ana.log(parent, 80, 12)) == (False, True)  # lighter, but a better estimate
    assert flags(ana.log(parent, 90, 1)) == (True, False)


def test_second_active_session_is_rejected(ana, ben):
    first = ana.start()
    with pytest.raises(DBAPIError) as exc:
        ana.start()
    assert code(exc) == '23505'
    ben.start()  # one per user, not one in total
    ana.finish(first)
    assert ana.start() != first


def test_editing_a_past_set_keeps_its_date_and_ignores_later_sets(ana):
    exercise = ana.exercise()
    session = ana.start()
    parent = ana.add(session, exercise)
    typo = uuid4()
    ana.log(parent, 800, 8, set_id=typo)
    before = ana.value('SELECT completed_at FROM workout_sets WHERE id = :i', i=typo)
    ana.finish(session)
    later = ana.add(ana.start(), exercise)
    ana.log(later, 85, 8)
    assert flags(ana.log(parent, 80, 8, set_id=typo)) == (True, True)
    row = ana.run('SELECT completed_at, weight_kg FROM workout_sets WHERE id = :i', i=typo)
    assert [tuple(r.values()) for r in row] == [(before, 80)]  # updated, not copied


def test_template_copies_exercises_and_set_counts(ana):
    press, row = ana.exercise('Press x'), ana.exercise('Row x')
    template = ana.template([(press, 4), (row, 2)])
    session = ana.start(template)
    copied = ana.run('SELECT exercise_id, position, target_sets FROM workout_exercises '
                     'WHERE session_id = :s ORDER BY position', s=session)
    assert [tuple(r.values()) for r in copied] == [(press, 0, 4), (row, 1, 2)]
    assert ana.value('SELECT name FROM workout_sessions WHERE id = :s', s=session) == 'Push A'
    assert ana.value('SELECT count(*) FROM workout_sets') == 0

    ana.template([(row, 5)], name='Pull', template_id=template)  # replaces, never appends
    assert [tuple(r.values()) for r in ana.run('SELECT exercise_id, target_sets FROM template_exercises')] == [(row, 5)]
    with pytest.raises(DBAPIError):
        ana.template([(press, 3), (uuid4(), 3)], name='Broken', template_id=template)
    assert ana.value('SELECT name FROM workout_templates') == 'Pull'  # the failed save changed nothing

    ana.run('DELETE FROM workout_templates WHERE id = :t', t=template)
    assert ana.value('SELECT count(*) FROM workout_sessions') == 1


def test_last_sets_come_from_the_last_finished_workout_with_sets(ana, ben):
    exercise = ana.exercise()

    def last():
        return [(r['set_number'], r['weight_kg'], r['reps'], r['is_warmup'])
                for r in ana.run('SELECT * FROM last_exercise_sets(CAST(:e AS uuid[]))', e=[str(exercise)])]

    old = ana.start()
    ana.log(ana.add(old, exercise), 70, 10)
    assert last() == []  # still open
    ana.finish(old)
    recent = ana.start()
    parent = ana.add(recent, exercise)
    ana.log(parent, 80, 8, number=2)
    ana.log(parent, 40, 10, number=1, warmup=True)
    ana.finish(recent)
    empty = ana.start()
    ana.add(empty, exercise)
    ana.finish(empty)
    assert last() == [(1, 40, 10, True), (2, 80, 8, False)]
    assert ben.run('SELECT * FROM last_exercise_sets(CAST(:e AS uuid[]))', e=[str(exercise)]) == []


def test_finish_is_repeatable_and_ignores_idle_time(ana, test_database):
    session = ana.start()
    parent = ana.add(session, ana.exercise())
    ana.log(parent, 80, 8)
    # Started two days ago, last set one day later, then forgotten.
    with test_database.service_session() as s:
        s.execute(text("UPDATE workout_sessions SET started_at = now() - interval '2 days' WHERE id = :s"), {'s': session})
        s.execute(text("UPDATE workout_sets SET completed_at = now() - interval '47 hours' WHERE workout_exercise_id = :p"), {'p': parent})
    ended = ana.finish(session)
    assert ana.finish(session) == ended
    assert ana.value("SELECT round(extract(epoch FROM ended_at - started_at)) FROM workout_sessions WHERE id = :s", s=session) == 3600


def test_reorder_needs_the_complete_list(ana):
    session = ana.start()
    a, b = ana.add(session, ana.exercise('A x'), 0), ana.add(session, ana.exercise('B x'), 1)
    reorder = 'SELECT reorder_workout_exercises(:s, CAST(:i AS uuid[]))'
    ana.run(reorder, s=session, i=[str(b), str(a)])
    assert [r['id'] for r in ana.run('SELECT id FROM workout_exercises ORDER BY position')] == [b, a]
    with pytest.raises(DBAPIError):
        ana.run(reorder, s=session, i=[str(a)])


def test_duplicate_exercise_names(ana, ben, test_database):
    preset = f'Preset {uuid4()}'
    with test_database.service_session() as s:
        s.execute(text("INSERT INTO exercises (name, muscle_group, equipment, movement_type) "
                       "VALUES (:n, 'chest', 'barbell', 'push')"), {'n': preset})
    try:
        mine = ana.exercise('My press')
        for name in (preset.upper(), f'  {preset} ', 'MY PRESS'):
            with pytest.raises(DBAPIError) as exc:
                ana.exercise(name)
            assert code(exc) == '23505'
        with pytest.raises(DBAPIError):
            ana.run('UPDATE exercises SET name = :n WHERE id = :i', n=preset.lower(), i=mine)
        ana.run("UPDATE exercises SET name = 'my press' WHERE id = :i", i=mine)  # only the case changes
        ben.exercise('My press')
        assert ana.run("UPDATE exercises SET name = 'Hacked' WHERE user_id IS NULL") == 0
    finally:
        with test_database.service_session() as s:
            s.execute(text('DELETE FROM exercises WHERE user_id IS NULL AND name = :n'), {'n': preset})


def test_another_users_workout_is_out_of_reach(ana, ben):
    exercise = ana.exercise()
    session = ana.start()
    parent = ana.add(session, exercise)
    set_id = uuid4()
    ana.log(parent, 80, 8, set_id=set_id)
    template = ana.template([(exercise, 3)])
    ben_session = ben.start()
    ben_parent = ben.add(ben_session, ben.exercise())

    attempts = [
        lambda: ben.finish(session),
        lambda: ben.start(template),
        lambda: ben.log(parent, 1, 1),
        lambda: ben.log(ben_parent, 1, 1, set_id=set_id),  # overwriting by set id
        lambda: ben.add(session, exercise),
        lambda: ben.add(ben_session, exercise),            # Ana's custom exercise
        lambda: ben.template([(exercise, 3)]),
        lambda: ben.template([], template_id=template),
        lambda: ben.run('SELECT reorder_workout_exercises(:s, CAST(:i AS uuid[]))', s=session, i=[str(parent)]),
    ]
    for attempt in attempts:
        with pytest.raises(DBAPIError):
            attempt()
    assert ben.run('DELETE FROM workout_sets WHERE id = :i', i=set_id) == 0
    assert ben.run('DELETE FROM workout_sessions WHERE id = :s', s=session) == 0
    assert ana.value('SELECT weight_kg FROM workout_sets') == 80
    assert ana.value('SELECT count(*) FROM workout_sessions WHERE ended_at IS NULL') == 1
