"""Actual service and HTTP boundary regressions; no live data or paid calls."""
import math
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from backend.config import settings
from backend.database import get_db
from backend.models import HitMissEnum
from backend.routers import verification, wizard
from backend.services import ai_wizard, ncei_verification


class ServiceIntegrityTests(unittest.IsolatedAsyncioTestCase):
    async def test_missing_key_does_not_invent_historical_observations(self):
        with patch.object(settings, 'NCEI_API_KEY', ''):
            result = await ncei_verification.fetch_storm_events('Tornado', 'TX', 2020, 2021)
        self.assertEqual(result['status'], 'unavailable')
        self.assertEqual(result['verification_status'], 'NOT_VERIFIED')
        self.assertIsNone(result['data'])
        self.assertNotIn('mock_data', result)
        self.assertEqual((result['event_type'], result['state'], result['begin_year'], result['end_year']), ('Tornado', 'TX', 2020, 2021))

    async def test_a_key_does_not_enable_wrong_dataset_or_synthetic_fallback(self):
        with patch.object(settings, 'NCEI_API_KEY', 'synthetic-test-key'), patch('httpx.AsyncClient', side_effect=AssertionError('No weather network request allowed')) as transport:
            result = await ncei_verification.fetch_storm_events('Flood')
        transport.assert_not_called()
        self.assertEqual(result['status'], 'unavailable')
        self.assertIsNone(result['data'])
        self.assertNotIn('mock_data', result)

    async def test_free_text_cannot_be_verified_by_positive_or_negated_keywords(self):
        for outcome in [None, '', 'occurred', 'did not occur', 'not confirmed', 'incorrect', 'yes', 'no', 'a direct hit', 'no direct hit', 'unknown']:
            with self.subTest(outcome=outcome):
                result = await ncei_verification.verify_prediction('Flood in a defined area tomorrow', 0.8, outcome)
                self.assertEqual(result['status'], 'pending')
                self.assertEqual(result['verification_status'], 'NOT_VERIFIED')
                self.assertIsNone(result['brier_score'])
                self.assertIsNone(result['learning_delta'])
                self.assertEqual(result['hit_miss'], 'pending')

    async def test_brier_arithmetic_preserves_valid_zero_and_binary_outcomes(self):
        for probability, observed, expected in [(0, False, 0), (1, True, 0), (1, False, 1), (0.8, True, 0.04), (0.8, False, 0.64)]:
            with self.subTest(probability=probability, observed=observed):
                self.assertEqual(await ncei_verification.calculate_brier_score(probability, observed), expected)

    async def test_invalid_probability_is_never_clamped_or_defaulted(self):
        for probability in [None, True, '0.5', math.nan, math.inf, -0.01, 1.01]:
            with self.subTest(probability=probability), self.assertRaises(ValueError):
                await ncei_verification.calculate_brier_score(probability, True)

    async def test_non_boolean_outcome_cannot_be_scored(self):
        for outcome in [None, 0, 1, 'false', 'not occurred', [], {}]:
            with self.subTest(outcome=outcome), self.assertRaises(ValueError):
                await ncei_verification.calculate_brier_score(0.7, outcome)

    async def test_internal_model_caller_cannot_bypass_authority_gate(self):
        with patch.object(settings, 'ANTHROPIC_API_KEY', 'synthetic-test-key'), patch('anthropic.Anthropic', side_effect=AssertionError('No provider client allowed')) as provider:
            try:
                await ai_wizard.run_wizard('synthetic question', context='synthetic context')
            except RuntimeError as error:
                self.assertEqual(type(error).__name__, 'ModelProcessingUnavailable')
                self.assertIn('No request was sent or logged', str(error))
            else:
                self.fail('The internal model service must remain unavailable')
        provider.assert_not_called()


class HttpIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(wizard.router)
        self.app.include_router(verification.router)
        self.db_accesses = 0

        async def deny_database():
            self.db_accesses += 1
            raise AssertionError('This capability must not touch the database')
            yield  # makes the override an async dependency generator

        self.app.dependency_overrides[get_db] = deny_database
        self.client = TestClient(self.app)

    def test_http_model_calls_are_unavailable_even_with_key_or_claimed_identity(self):
        for headers in [{}, {'Authorization': 'Bearer caller-claimed-identity', 'X-Role': 'admin'}]:
            with self.subTest(headers=headers), patch.object(settings, 'ANTHROPIC_API_KEY', 'synthetic-test-key'), patch('anthropic.Anthropic', side_effect=AssertionError('No provider call allowed')) as provider:
                response = self.client.post('/wizard/query', json={'query': 'synthetic question', 'auto_log': True}, headers=headers)
                self.assertEqual(response.status_code, 503)
                self.assertIn('authorization', response.json()['detail'])
                provider.assert_not_called()
        self.assertEqual(self.db_accesses, 0)

    def test_storm_status_has_no_observed_or_mock_numbers(self):
        response = self.client.get('/verification/storm-events?event_type=Hail&begin_year=2021&end_year=2022')
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result['verification_status'], 'NOT_VERIFIED')
        self.assertIsNone(result['data'])
        self.assertNotIn('mock_data', result)
        self.assertEqual(result['event_type'], 'Hail')

    def test_unverified_legacy_scores_cannot_be_ranked_as_accuracy(self):
        response = self.client.get('/verification/leaderboard')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'unavailable')
        self.assertEqual(response.json()['rows'], [])
        self.assertEqual(self.db_accesses, 0)

    def test_verification_does_not_modify_existing_recorded_scores(self):
        entry = SimpleNamespace(prediction='synthetic prediction', confidence_score=0.8, observed_outcome='not confirmed', brier_score=0.123, hit_miss=HitMissEnum.partial, learning_delta=-0.3)
        db = SimpleNamespace(execute=AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: entry)), flush=AsyncMock())

        async def existing_record():
            yield db

        self.app.dependency_overrides[get_db] = existing_record
        response = self.client.post('/verification/verify/1')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'pending')
        self.assertIsNone(response.json()['brier_score'])
        self.assertEqual((entry.brier_score, entry.hit_miss, entry.learning_delta), (0.123, HitMissEnum.partial, -0.3))
        db.flush.assert_not_awaited()


if __name__ == '__main__':
    unittest.main()
