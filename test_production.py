from contextlib import closing
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from wsgiref.util import setup_testing_defaults

from db_maintenance import copy_database
from production import application, main
import server


class ProductionTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.database = self.folder / 'live.sqlite3'
        self.enterContext(patch.object(server, 'DB', self.database))
        self.enterContext(patch.object(server, 'ADMIN_KEY', 'fixture-key'))
        self.enterContext(patch.object(server, 'submissions', server.RateLimiter()))
        self.enterContext(patch.dict(server.os.environ, {'SIITS_SITE_ORIGIN': 'https://conference.example'}))
        server.initialize()

    def call(self, path, method='GET', payload=None, **headers):
        env = {}
        setup_testing_defaults(env)
        body = json.dumps(payload).encode() if payload is not None else b''
        env.update(REQUEST_METHOD=method, PATH_INFO=path, CONTENT_TYPE='application/json',
                   CONTENT_LENGTH=str(len(body)), **headers)
        env['wsgi.input'] = io.BytesIO(body)
        responses = []
        stream = application(env, lambda status, fields: responses.append((status, dict(fields))))
        output = b''.join(stream)
        status, fields = responses[0]
        return int(status[:3]), fields, json.loads(output)

    def test_health_and_private_files(self):
        status, headers, response = self.call('/healthz')
        self.assertEqual((status, response), (200, {'status': 'ok'}))
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(self.call('/api/availability')[0], 200)
        for path, method in (
            ('/api/entries', 'GET'), ('/api/export.xlsx', 'GET'),
            ('/api/export/rsvps.csv', 'GET'), ('/api/export/proposals.csv', 'GET'),
            ('/api/posters/1/pdf', 'GET'), ('/api/entries/rsvps/1', 'PATCH'),
            ('/api/entries/proposals/1', 'PATCH'),
        ):
            with self.subTest(path=path):
                self.assertEqual(self.call(path, method)[0], 404)
                self.assertEqual(self.call(path, method, HTTP_AUTHORIZATION='Bearer fixture-key')[0], 404)
        self.assertEqual(self.call('/audit.sqlite3')[0], 404)
        self.assertEqual(self.call('/backups/archive.sqlite3')[0], 404)
        with patch.object(server, 'DB', self.folder / 'missing'):
            self.assertEqual(self.call('/healthz')[0], 503)
            self.assertFalse(server.DB.exists())

    def test_poster_form_destination_requires_an_open_window(self):
        now = datetime(2027, 1, 10, tzinfo=timezone.utc)
        url = 'https://forms.office.com/r/example'
        plan = dict(registrationOpen='2027-01-08T00:00:00-05:00',
                    posterOpen='2027-01-08T00:00:00-05:00',
                    posterDeadline='2027-01-16T00:00:00-05:00',
                    posterNotification='2027-02-05', posterFormUrl=url)
        with patch.object(server, 'ROOT', self.folder):
            config = self.folder / 'conference.json'
            for flag, date, destination, expected in (
                ('0', now, url, None),
                ('1', datetime(2027, 1, 1, tzinfo=timezone.utc), url, None),
                ('1', datetime(2027, 2, 1, tzinfo=timezone.utc), url, None),
                ('1', now, None, None),
                ('1', now, 'https://forms.office.com@unapproved.example/r/example', None),
                ('1', now, url, url),
            ):
                with self.subTest(flag=flag, date=date, destination=destination):
                    config.write_text(json.dumps(dict(plan, posterFormUrl=destination)), encoding='utf-8')
                    with patch.dict(server.os.environ, {'SIITS_POSTERS_ENABLED': flag}), \
                            patch.object(server, 'datetime', wraps=datetime) as clock:
                        clock.now.return_value = date
                        status, _, response = self.call('/api/availability')
                    self.assertEqual(status, 200)
                    self.assertEqual(response['posterFormUrl'], expected)

    def test_origin_and_saved_response_despite_notification_failure(self):
        form = dict(name='Test Attendee', email='test@example.invalid', organization='Example',
                    attendeeType='Student')
        with patch.object(server, 'availability', return_value={'registration': False}):
            self.assertEqual(self.call('/api/rsvps', 'POST', form)[0], 403)
        with patch.object(server, 'availability', return_value={'registration': True}), \
                patch.object(server, 'deliver_notifications', side_effect=sqlite3.OperationalError):
            self.assertEqual(self.call('/api/rsvps', 'POST', form, HTTP_ORIGIN='https://other.example')[0], 403)
            self.assertEqual(self.call('/api/rsvps', 'POST', form, HTTP_SEC_FETCH_SITE='cross-site')[0], 403)
            with self.assertLogs('server', level='ERROR'):
                status, _, result = self.call('/api/rsvps', 'POST', form,
                                              HTTP_ORIGIN='https://conference.example')
            self.assertEqual(status, 201)
            self.assertTrue(result['saved'])
            self.assertEqual(self.call('/api/rsvps', 'POST', form)[0], 409)
        entries = server.entries()
        self.assertEqual(entries['rsvps'][0]['reference'], result['reference'])

    def test_backup_restore_active_database_and_no_overwrite(self):
        snapshot = self.folder / 'backup.sqlite3'
        restored = self.folder / 'restored.sqlite3'
        source = sqlite3.connect(self.database)
        self.addCleanup(source.close)
        source.execute('PRAGMA journal_mode=WAL')
        with source:
            source.execute('INSERT INTO entries VALUES (1, ?, ?)', ('proposals', '{"title":"Test"}'))
            source.execute('INSERT INTO poster_files VALUES (1, ?)', (b'synthetic document bytes',))
            source.execute('INSERT INTO submission_keys VALUES (?, ?)', ('proposals', 'isolated-test'))
        copy_database(self.database, snapshot)
        with source:
            source.execute('INSERT INTO entries VALUES (2, ?, ?)', ('rsvps', '{}'))
        copy_database(snapshot, restored)
        with closing(sqlite3.connect(restored)) as db:
            self.assertEqual(db.execute('SELECT id FROM entries').fetchall(), [(1,)])
            self.assertEqual(db.execute('SELECT pdf FROM poster_files').fetchone()[0], b'synthetic document bytes')
            self.assertEqual(db.execute('SELECT fingerprint FROM submission_keys').fetchone()[0], 'isolated-test')
        with self.assertRaises(FileExistsError):
            copy_database(snapshot, self.database)
        with self.assertRaises(FileExistsError):
            copy_database(snapshot, restored)
        bad = self.folder / 'bad.sqlite3'
        bad.write_bytes(b'invalid')
        with self.assertRaises(sqlite3.Error):
            copy_database(bad, self.folder / 'denied.sqlite3')
        self.assertFalse((self.folder / 'denied.sqlite3').exists())

    def test_production_requires_fresh_key_before_start(self):
        with patch.dict(server.os.environ, {'SIITS_ADMIN_KEY': ''}):
            with self.assertRaises(SystemExit):
                main()
