"""Real dependency behavior and input/installed-version consistency checks."""
import errno
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from dotenv import set_key
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from python_multipart.multipart import parse_form


class DependencyBoundaryTests(unittest.TestCase):
    def test_each_declared_direct_dependency_matches_the_installed_lock(self):
        requirements = Path(__file__).resolve().parents[1] / 'requirements.txt'
        for line in requirements.read_text().splitlines():
            if not line or line.startswith('#'):
                continue
            name, pinned = line.split('==')
            name = name.split('[')[0]
            with self.subTest(package=name):
                self.assertEqual(version(name), pinned)

    def test_audited_runtime_installer_matches_the_hashed_bootstrap(self):
        bootstrap = Path(__file__).resolve().parents[1] / 'bootstrap.lock'
        declared = next(line for line in bootstrap.read_text().splitlines() if line.startswith('pip=='))
        self.assertEqual(version('pip'), declared.split('==', 1)[1].split()[0])

    def test_urlencoded_form_limits_are_enforced_by_the_actual_parser(self):
        app = FastAPI()

        @app.post('/synthetic-form')
        async def bounded_form(request: Request):
            return dict(await request.form(max_fields=1, max_part_size=4))

        with TestClient(app) as client:
            headers = {'Content-Type': 'application/x-www-form-urlencoded'}
            self.assertEqual(client.post('/synthetic-form', headers=headers, content='a=ok').json(), {'a': 'ok'})
            for body in ['a=1&b=2', 'a=oversized']:
                with self.subTest(body=body):
                    self.assertEqual(client.post('/synthetic-form', headers=headers, content=body).status_code, 400)

    def test_negative_content_length_rejects_before_reading_the_stream(self):
        stream = Mock()
        with self.assertRaisesRegex(ValueError, 'non-negative'):
            parse_form({'Content-Type': b'application/x-www-form-urlencoded', 'Content-Length': b'-1'}, stream, None, None)
        stream.read.assert_not_called()

    def test_dotenv_replacement_does_not_overwrite_a_symlink_target(self):
        with TemporaryDirectory() as directory:
            target = Path(directory) / 'synthetic-target'
            target.write_text('FIXTURE_VALUE=before\n')
            link = Path(directory) / 'synthetic.env'
            link.symlink_to(target)
            # Exercise the original cross-device fallback condition without
            # requiring another mounted filesystem or touching real settings.
            with patch('os.rename', side_effect=OSError(errno.EXDEV, 'Synthetic cross-device boundary')):
                set_key(link, 'FIXTURE_VALUE', 'after')
            self.assertEqual(target.read_text(), 'FIXTURE_VALUE=before\n')
            self.assertFalse(link.is_symlink())
            self.assertIn('after', link.read_text())


if __name__ == '__main__':
    unittest.main()
