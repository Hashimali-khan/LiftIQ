import time
from types import SimpleNamespace
from unittest.mock import patch

import jwt
import pytest
from conftest import SECRET, USER, make_client, make_settings, make_token
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.auth import TokenVerifier
from app.core.errors import AppError

ROUTES = [('/api/v1/coach/chat', {'message': 'hi'}), ('/api/v1/food/estimate', {'text': 'rice'})]


@pytest.mark.parametrize('route,body', ROUTES)
@pytest.mark.parametrize('headers', [
    {}, {'Authorization': 'Bearer nonsense'}, {'Authorization': 'Basic abc'},
    {'Authorization': 'Bearer ' + make_token(exp=int(time.time()) - 10)},
])
def test_missing_invalid_or_expired_token(route, body, headers):
    response = make_client(signed_in=False).post(route, json=body, headers=headers)
    assert response.status_code == 401
    assert response.json()['error']['code'] == 'unauthorized'


def test_every_api_route_requires_a_user():
    client = make_client(signed_in=False)
    for path, operations in client.app.openapi()['paths'].items():
        if path.startswith('/api/'):
            for method in operations:
                assert client.request(method, path.replace('{', '').replace('}', ''), json={}).status_code == 401, path


@pytest.mark.parametrize('claims', [
    {'aud': 'anon'}, {'aud': None}, {'sub': 'not-a-uuid'}, {'sub': None}, {'exp': None},
    {'iss': 'https://other.test/auth/v1'},
])
def test_bad_claims(claims):
    with pytest.raises(AppError) as exc:
        TokenVerifier(make_settings()).verify(make_token(**claims))
    assert exc.value.status == 401


def test_wrong_secret_and_unsigned_token():
    for token in (make_token(key='x' * 40), make_token(key=None, algorithm='none')):
        with pytest.raises(AppError) as exc:
            TokenVerifier(make_settings()).verify(token)
        assert exc.value.status == 401


def test_valid_legacy_token():
    assert TokenVerifier(make_settings()).verify(make_token()) == USER


def test_hs256_rejected_when_no_secret_is_set():
    with pytest.raises(AppError) as exc:
        TokenVerifier(make_settings(supabase_jwt_secret='')).verify(make_token())
    assert exc.value.status == 401


def test_asymmetric_token():
    key, other = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())
    verifier = TokenVerifier(make_settings(supabase_jwt_secret=''))
    with patch.object(jwt.PyJWKClient, 'get_signing_key_from_jwt', return_value=SimpleNamespace(key=key.public_key())):
        assert verifier.verify(make_token(key, 'ES256', {'kid': '1'})) == USER
        with pytest.raises(AppError) as exc:
            verifier.verify(make_token(other, 'ES256', {'kid': '1'}))
    assert exc.value.status == 401


def test_key_server_down_is_not_reported_as_a_bad_token():
    token = make_token(ec.generate_private_key(ec.SECP256R1()), 'ES256', {'kid': '1'})
    with patch.object(jwt.PyJWKClient, 'get_signing_key_from_jwt', side_effect=jwt.PyJWKClientConnectionError('down')):
        with pytest.raises(AppError) as exc:
            TokenVerifier(make_settings()).verify(token)
    assert exc.value.status == 503


def test_unknown_route_uses_the_standard_error_shape():
    response = make_client().get('/api/v1/nope')
    assert response.status_code == 404
    assert response.json()['error']['code'] == 'not_found'
