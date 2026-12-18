import os
import time
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.auth import CurrentUser, get_current_user
from app.core.config import Settings
from app.core.db import get_database
from app.main import create_app

SUPABASE_URL = 'https://project.test'
SECRET = 'test-secret-that-is-long-enough-for-hs256'
USER = CurrentUser(id=UUID('11111111-1111-4111-8111-111111111111'), email='a@example.test')


def make_settings(**overrides):
    values = dict(_env_file=None, database_url='', supabase_url=SUPABASE_URL, supabase_jwt_secret=SECRET,
                  ai_provider='gemini', gemini_api_key='test', gemini_model='test-model')
    return Settings(**{**values, **overrides})


def make_client(signed_in=True, **overrides):
    app = create_app(make_settings(**overrides))
    if signed_in:
        app.dependency_overrides[get_current_user] = lambda: USER
    return TestClient(app)


def for_user(database, user, **overrides):
    """A client that is signed in as `user` and uses `database`."""
    client = make_client(**overrides)
    client.app.dependency_overrides[get_current_user] = lambda: user
    client.app.dependency_overrides[get_database] = lambda: database
    return client


def make_token(key=SECRET, algorithm='HS256', headers=None, **claims):
    payload = {'sub': str(USER.id), 'email': USER.email, 'aud': 'authenticated',
               'iss': SUPABASE_URL + '/auth/v1', 'exp': int(time.time()) + 60, **claims}
    return jwt.encode({k: v for k, v in payload.items() if v is not None}, key, algorithm=algorithm, headers=headers)


@pytest.fixture(scope='session')
def test_database():
    """A database with auth.users and all migrations applied. Never point this at real data."""
    url = os.environ.get('TEST_DATABASE_URL')
    if not url:
        pytest.skip('TEST_DATABASE_URL is not set')
    from app.core.db import Database
    return Database(url)


@pytest.fixture
def two_users(test_database):
    from sqlalchemy import text
    users = [CurrentUser(id=uuid4(), email=f'{uuid4()}@example.test') for _ in range(2)]
    with test_database.service_session() as s:
        for u in users:
            s.execute(text('INSERT INTO auth.users (id, email) VALUES (:id, :email)'), {'id': u.id, 'email': u.email})
    yield users
    with test_database.service_session() as s:
        for u in users:
            s.execute(text('DELETE FROM auth.users WHERE id = :id'), {'id': u.id})
