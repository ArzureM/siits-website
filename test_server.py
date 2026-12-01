import io
import json
from unittest.mock import patch
import tempfile
import threading
import unittest
import urllib.request
import urllib.error
import zipfile
from pathlib import Path
from xml.etree import ElementTree
import server

class SubmissionTest(unittest.TestCase):
    def test_planned_launch_and_unconfirmed_poster_deadline(self):
        before = server.datetime.fromisoformat('2027-01-08T04:59:59+00:00')
        after = server.datetime.fromisoformat('2027-01-08T05:00:00+00:00')
        with patch.dict(server.os.environ, {
            'SIITS_REGISTRATION_ENABLED': '1', 'SIITS_POSTERS_ENABLED': '1',
        }):
            self.assertFalse(server.availability(before)['registration'])
            self.assertTrue(server.availability(after)['registration'])
            self.assertFalse(server.availability(after)['posters'])


    def test_legacy_records_are_migrated(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, 'DB', Path(folder) / 'legacy.sqlite3'):
            with server.closing(server.sqlite3.connect(server.DB)) as db, db:
                db.execute('CREATE TABLE entries (id INTEGER PRIMARY KEY, collection TEXT NOT NULL, record TEXT NOT NULL)')
                db.execute('INSERT INTO entries VALUES (?, ?, ?)', (
                    7, 'proposals', json.dumps({'title': 'Existing poster', 'email': 'legacy@example.com'})))
            server.initialize()
            server.initialize()
            record, = server.entries()['proposals']
            self.assertEqual(record['reference'], 'SIITS-LEGACY-000007')
            self.assertEqual(record['status'], 'Submitted')
            self.assertFalse(record['hasPdf'])
            self.assertEqual(record['confirmationEmail'], 'Not tracked')


    def test_shared_entries_and_workbook(self):
        with tempfile.TemporaryDirectory() as folder:
            previous = server.DB
            server.DB = Path(folder) / 'submissions.sqlite3'
            server.initialize()
            http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
            thread = threading.Thread(target=http.serve_forever, daemon=True)
            thread.start()
            base = f'http://127.0.0.1:{http.server_port}'
            def request(path, data=None, authorized=False, method=None, content_type='application/json'):
                headers = {'Content-Type': content_type}
                if authorized:
                    headers['Authorization'] = 'Bearer ' + server.ADMIN_KEY
                if data is not None and not isinstance(data, bytes):
                    data = json.dumps(data).encode()
                return urllib.request.urlopen(urllib.request.Request(base + path, data=data, headers=headers, method=method))
            rsvp = {'name': '=1+1', 'email': 'attendee@example.com', 'organization': 'Example',
                    'attendeeType': 'Student'}
            poster = {'title': 'Poster', 'presenter': 'Presenter', 'email': 'presenter@example.com',
                      'abstract': 'A' * 50, 'organization': 'Example', 'topic': 'Immersive learning'}
            pdf = b'%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'
            pdf += b'xref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 >>\nstartxref\n%d\n%%%%EOF\n' % len(pdf)

            def submit_poster(file):
                body = ''.join(f'--test\r\nContent-Disposition: form-data; name="{field}"\r\n\r\n{value}\r\n'
                               for field, value in poster.items()).encode()
                body += b'--test\r\nContent-Disposition: form-data; name="pdf"; filename="poster.pdf"\r\nContent-Type: application/pdf\r\n\r\n'
                return request('/api/proposals', body + file + b'\r\n--test--\r\n',
                               content_type='multipart/form-data; boundary=test')

            try:
                with patch.dict(server.os.environ, {'SIITS_REGISTRATION_ENABLED': '', 'SIITS_POSTERS_ENABLED': ''}):
                    self.assertFalse(json.load(request('/api/availability'))['registration'])
                    with self.assertRaises(urllib.error.HTTPError) as error:
                        request('/api/rsvps', rsvp)
                    self.assertEqual(error.exception.code, 403)
                availability = patch.object(server, 'availability', return_value={'registration': True, 'posters': True})
                availability.start()
                self.addCleanup(availability.stop)
                with patch.dict(server.os.environ, {
                    'SIITS_SMTP_HOST': 'smtp.example.com', 'SIITS_MAIL_FROM': 'summit@example.com',
                    'SIITS_ORGANIZER_EMAIL': 'organizer@example.com', 'SIITS_SMTP_USER': '',
                }), patch('server.smtplib.SMTP') as smtp:
                    mail = smtp.return_value.__enter__.return_value
                    def send(message):
                        if message['Subject'] == 'New SIITS RSVP':
                            raise server.smtplib.SMTPException()
                    mail.send_message.side_effect = send
                    with request('/api/rsvps', rsvp) as response:
                        self.assertEqual(response.status, 201)
                        reference = json.load(response)['reference']
                    with self.assertRaises(urllib.error.HTTPError) as error:
                        submit_poster(b'%PDF-1.7\nfake\n%%EOF')
                    self.assertEqual(error.exception.code, 400)
                    self.assertEqual(submit_poster(pdf).status, 201)
                    for _ in range(100):
                        data = server.entries()
                        if data['proposals'][0]['organizerEmail'] != 'Pending':
                            break
                        threading.Event().wait(.02)
                    self.assertEqual(data['rsvps'][0]['reference'], reference)
                    self.assertEqual(data['rsvps'][0]['confirmationEmail'], 'Sent')
                    self.assertIn('Failed', data['rsvps'][0]['organizerEmail'])
                    self.assertEqual(data['proposals'][0]['organizerEmail'], 'Sent')
                    self.assertEqual(mail.send_message.call_count, 4)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    request('/api/rsvps', dict(rsvp, email=rsvp['email'].upper()))
                self.assertEqual(error.exception.code, 409)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    submit_poster(pdf)
                self.assertEqual(error.exception.code, 409)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    request('/api/rsvps', dict(rsvp, website='spam'))
                self.assertEqual(error.exception.code, 400)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    request('/api/rsvps', {'name': ' ', 'email': 'invalid'})
                self.assertEqual(error.exception.code, 400)
                for path in ['/api/entries', '/api/export.xlsx', '/data/submissions.sqlite3']:
                    with self.assertRaises(urllib.error.HTTPError):
                        request(path)
                data = json.load(request('/api/entries', authorized=True))
                self.assertEqual(len(data['rsvps']), 1)
                self.assertEqual(len(data['proposals']), 1)
                rsvp_path = '/api/entries/rsvps/' + str(data['rsvps'][0]['id'])
                poster_id = data['proposals'][0]['id']
                poster_path = f'/api/entries/proposals/{poster_id}'
                pdf_path = f'/api/posters/{poster_id}/pdf'
                for path in (pdf_path, '/api/export/rsvps.csv'):
                    with self.assertRaises(urllib.error.HTTPError) as error:
                        request(path)
                    self.assertEqual(error.exception.code, 401)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    request(poster_path, {'status': 'Accepted'}, method='PATCH')
                self.assertEqual(error.exception.code, 401)
                self.assertEqual(request(pdf_path, authorized=True).read(), pdf)
                self.assertTrue(json.load(request(rsvp_path, {'checkedIn': True}, True, 'PATCH'))['checkedIn'])
                self.assertEqual(json.load(request(poster_path, {'status': 'Under Review'}, True, 'PATCH'))['status'], 'Under Review')
                self.assertIn(b"'=1+1", request('/api/export/rsvps.csv', authorized=True).read())
                server.initialize()
                self.assertEqual(server.entries()['proposals'][0]['status'], 'Under Review')
                self.assertEqual(len(server.entries()['rsvps']), 1)
                with zipfile.ZipFile(io.BytesIO(request('/api/export.xlsx', authorized=True).read())) as book:
                    for name in book.namelist():
                        ElementTree.fromstring(book.read(name))
                    self.assertIn(b'=1+1', book.read('xl/worksheets/sheet1.xml'))
                    self.assertNotIn(b'<f>', book.read('xl/worksheets/sheet1.xml'))
                    self.assertIn(b'Poster', book.read('xl/worksheets/sheet2.xml'))
                self.assertIn(b'Under committee review', request('/').read())
                self.assertEqual(request('/hero-mesh.mjs').status, 200)
            finally:
                http.shutdown()
                http.server_close()
                thread.join()
                server.DB = previous

if __name__ == '__main__':
    unittest.main()
