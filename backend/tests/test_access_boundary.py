"""Exercise the real app; never connect to production data or providers."""
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient

from backend import main
from backend.database import get_db


class ApplicationBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.previous_overrides = main.app.dependency_overrides.copy()
        self.database_accesses = 0

        async def deny_database():
            self.database_accesses += 1
            raise AssertionError('Private requests must not open the database')
            yield

        main.app.dependency_overrides[get_db] = deny_database
        self.client = TestClient(main.app)

    def tearDown(self):
        self.client.close()
        main.app.dependency_overrides = self.previous_overrides

    def test_private_reads_mutations_and_claimed_identity_stop_before_database(self):
        requests = [
            ('GET', '/islog/'), ('GET', '/islog/stats'), ('GET', '/islog/1'),
            ('POST', '/islog/'), ('PATCH', '/islog/1'),
            ('GET', '/stakeholders/islog/1/family'),
            ('GET', '/stakeholders/islog/1/all'),
            ('POST', '/verification/verify/1'), ('POST', '/alerts/ingest'),
            ('POST', '/wizard/query'), ('GET', '/future-private-route'),
        ]
        for method, path in requests:
            for headers in [{}, {'Authorization': 'Bearer synthetic-claimed-identity', 'X-Role': 'admin'}]:
                with self.subTest(method=method, path=path, headers=headers):
                    response = self.client.request(method, path, headers=headers, content=b'{invalid-body')
                    self.assertEqual(response.status_code, 503)
                    self.assertEqual(response.headers['cache-control'], 'no-store')
                    self.assertEqual(response.json()['code'], 'AUTHORIZED_DATA_ACCESS_UNAVAILABLE')
                    self.assertNotIn('invalid-body', response.text)
        self.assertEqual(self.database_accesses, 0)

    def test_startup_does_not_initialize_data_or_schedule_ingestion(self):
        init = AsyncMock()
        scheduler = SimpleNamespace(add_job=Mock(), start=Mock(), shutdown=Mock())
        with patch.object(main, 'init_db', init, create=True), patch.object(main, 'scheduler', scheduler, create=True):
            with TestClient(main.app) as client:
                self.assertEqual(client.get('/health').status_code, 200)
        init.assert_not_awaited()
        scheduler.add_job.assert_not_called()
        scheduler.start.assert_not_called()

    def test_public_capability_descriptions_do_not_claim_live_or_private_access(self):
        for path in ['/', '/health', '/capabilities', '/stakeholders/types', '/verification/storm-events', '/verification/leaderboard', '/openapi.json']:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.headers['cache-control'], 'no-store')
        health = self.client.get('/health').json()
        self.assertEqual(health['status'], 'limited')
        self.assertEqual(health['live_source_freshness'], 'NOT_VERIFIED')
        capabilities = self.client.get('/capabilities').json()
        self.assertEqual(capabilities['private_records'], 'unavailable')
        self.assertEqual(capabilities['stored_public_alerts'], 'read_only')
        self.assertEqual(self.database_accesses, 0)

    def test_existing_public_alert_queries_remain_available(self):
        db = SimpleNamespace(execute=AsyncMock(return_value=SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: []))))

        async def public_database():
            yield db

        main.app.dependency_overrides[get_db] = public_database
        response = self.client.get('/alerts/active?limit=10')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])
        db.execute.assert_awaited_once()


class BeforeBodyTests(unittest.IsolatedAsyncioTestCase):
    async def test_private_http_body_is_not_consumed(self):
        async def no_receive():
            self.fail('The unavailable private route must not read request content')

        for path in ['/islog/', '/islog/1', '/stakeholders/islog/1/all', '/verification/verify/1', '/alerts/ingest', '/wizard/query']:
            sent = []

            async def send(message):
                sent.append(message)

            scope = {
                'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1',
                'method': 'POST', 'scheme': 'http', 'path': path,
                'raw_path': path.encode(), 'query_string': b'',
                'headers': [(b'content-type', b'application/json'), (b'content-length', b'999999999')],
                'client': ('127.0.0.1', 1234), 'server': ('localhost', 8000), 'root_path': '',
            }
            with self.subTest(path=path):
                await main.app(scope, no_receive, send)
                self.assertEqual(sent[0]['status'], 503)


if __name__ == '__main__':
    unittest.main()
