from datetime import date
from unittest.mock import patch

import pytest
from conftest import for_user, make_settings
from sqlalchemy import text

from scripts import seed_demo_user as demo


@pytest.mark.parametrize('argv,database_url,message', [
    ([], 'postgresql://u:p@db.test/x', 'Run it again with --confirm'),
    (['--confirm'], '', 'DATABASE_URL is not set'),
])
def test_refuses_without_confirmation_or_database(argv, database_url, message):
    with patch.object(demo, 'seed') as seed, patch.object(demo, 'find_account') as find:
        with pytest.raises(SystemExit, match=message):
            demo.main(argv, make_settings(database_url=database_url))
    seed.assert_not_called()
    find.assert_not_called()


def test_refuses_an_account_it_did_not_create(test_database, two_users):
    with pytest.raises(SystemExit, match='not created by this script'):
        demo.find_account(test_database, two_users[0].email)
    with test_database.service_session() as s:
        s.execute(text("UPDATE auth.users SET raw_app_meta_data = '{\"liftiq_demo\": true}' WHERE id = :id"),
                  {'id': two_users[0].id})
    assert demo.find_account(test_database, two_users[0].email.upper()) == two_users[0].id


def counts(session, user):
    return {table: session.execute(text(f'SELECT count(*) FROM {table} WHERE user_id = :u'), {'u': user.id}).scalar_one()
            for table in (*demo.OWN_TABLES, 'workout_sets')}


def test_running_twice_gives_the_same_data(test_database, two_users):
    a, b = two_users
    today = date.today()
    with test_database.service_session() as s:
        s.execute(text("INSERT INTO water_entries (user_id, drank_on, ml) VALUES (:u, '2026-01-01', 1)"), {'u': b.id})
        demo.seed(s, a.id, today, 'UTC')
        first = counts(s, a)
        demo.seed(s, a.id, today, 'UTC')
        assert counts(s, a) == first
        assert counts(s, b)['water_entries'] == 1
    assert first['workout_sets'] > 300 and first['food_entries'] > 150 and first['weight_entries'] > 35

    client = for_user(test_database, a)
    trend = client.get('/api/v1/weights/trend', params={'range': 'all'}).json()
    assert trend['change_kg'] < -2 and 0 < trend['goal_progress_percent'] < 100
    month = client.get('/api/v1/reports/monthly').json()['metrics']
    assert month['current']['prs'] + month['previous']['prs'] > 0
