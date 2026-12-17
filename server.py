"""SIITS shared submission server. Python standard library only."""
import csv
import io
import ipaddress
import json
import logging
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import sys
import threading
import time
import uuid
import webbrowser
import zipfile
from contextlib import closing
from datetime import datetime, timezone
from email import policy
from email.message import EmailMessage
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get('SIITS_DB', ROOT / 'data' / 'submissions.sqlite3'))
ADMIN_KEY = os.getenv('SIITS_ADMIN_KEY') or secrets.token_urlsafe(24)
ATTENDEE_TYPES = ('Student', 'Faculty', 'Researcher', 'Industry', 'Community', 'Other')
REVIEW_STATUSES = ('Submitted', 'Under Review', 'Accepted', 'Declined')
MAX_PDF = 10 * 1024 * 1024
FIELDS = {
    'rsvps': [('name', 1, 100), ('email', 1, 254), ('organization', 1, 150),
              ('attendeeType', 1, 30), ('needs', 0, 1000)],
    'proposals': [('title', 1, 120), ('presenter', 1, 300), ('email', 1, 254),
                  ('organization', 1, 150), ('abstract', 50, 3000), ('topic', 1, 120),
                  ('needs', 0, 1000)]
}
MAIL_FIELDS = ('confirmationEmail', 'organizerEmail')


def availability(now=None):
    plan = json.loads((ROOT / 'conference.json').read_text(encoding='utf-8'))
    now = now or datetime.now(timezone.utc)
    registration_open = datetime.fromisoformat(plan['registrationOpen'])
    poster_open = datetime.fromisoformat(plan['posterOpen'])
    deadline = plan['posterDeadline']
    poster_close = datetime.fromisoformat(deadline) if deadline else None
    posters_open = (os.getenv('SIITS_POSTERS_ENABLED') == '1' and poster_close is not None
                    and poster_open <= now < poster_close)
    form_url = None
    configured_url = plan.get('posterFormUrl')
    if posters_open and isinstance(configured_url, str):
        try:
            url = urlsplit(configured_url)
            if url.scheme == 'https' and url.netloc.lower() in {
                'forms.office.com', 'forms.microsoft.com', 'forms.cloud.microsoft'
            }:
                form_url = configured_url
        except ValueError:
            pass
    return {
        'registration': os.getenv('SIITS_REGISTRATION_ENABLED') == '1' and now >= registration_open,
        'posters': posters_open,
        'posterFormUrl': form_url,
        'registrationOpen': plan['registrationOpen'][:10],
        'posterOpen': plan['posterOpen'][:10],
        'posterDeadline': deadline[:10] if deadline else None,
        'posterNotification': plan['posterNotification'],
    }


def duplicate_key(collection, record):
    email = record.get('email', '').strip().casefold()
    if collection == 'rsvps':
        return email
    return json.dumps([email, ' '.join(record.get('title', '').split()).casefold()])


def initialize():
    DB.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY, collection TEXT NOT NULL, record TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS poster_files (entry_id INTEGER PRIMARY KEY, pdf BLOB NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS submission_keys (collection TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(collection, fingerprint))')
        for entry_id, collection, raw in db.execute('SELECT id, collection, record FROM entries'):
            record = json.loads(raw)
            if 'reference' not in record:
                record.update(reference=f'SIITS-LEGACY-{entry_id:06d}', hasPdf=False,
                              confirmationEmail='Not tracked', organizerEmail='Not tracked')
                if collection == 'proposals':
                    record['status'] = 'Submitted'
                else:
                    record['checkedIn'] = False
                db.execute('UPDATE entries SET record = ? WHERE id = ?', (json.dumps(record), entry_id))
            for field in MAIL_FIELDS:
                if record.get(field) == 'Pending':
                    record[field] = 'Failed: delivery interrupted or unconfirmed'
                    db.execute('UPDATE entries SET record = ? WHERE id = ?', (json.dumps(record), entry_id))
            db.execute('INSERT OR IGNORE INTO submission_keys VALUES (?, ?)',
                       (collection, duplicate_key(collection, record)))


def entries():
    result = {name: [] for name in FIELDS}
    with closing(sqlite3.connect(DB)) as db:
        for entry_id, collection, record in db.execute('SELECT id, collection, record FROM entries ORDER BY id'):
            result[collection].append(dict(json.loads(record), id=entry_id))
    return result


def export_csv(collection, records):
    columns = ['reference', 'createdAt'] + [field[0] for field in FIELDS[collection]]
    columns += ['checkedIn'] if collection == 'rsvps' else ['status', 'hasPdf']
    columns += list(MAIL_FIELDS)
    output = io.StringIO(newline='')
    writer = csv.DictWriter(output, columns, extrasaction='ignore')
    writer.writeheader()
    for record in records:
        values = {}
        for column in columns:
            value = str(record.get(column, ''))
            if value.lstrip().startswith(('=', '+', '-', '@')) or value.startswith(('\t', '\r', '\n')):
                value = "'" + value
            values[column] = value
        writer.writerow(values)
    return output.getvalue().encode('utf-8-sig')


def deliver_notifications(entry_id, collection, record):
    host = os.getenv('SIITS_SMTP_HOST')
    sender = os.getenv('SIITS_MAIL_FROM')
    organizer = os.getenv('SIITS_ORGANIZER_EMAIL')
    kind = 'RSVP' if collection == 'rsvps' else 'poster submission'
    reference = record['reference']
    for field, recipient, subject, body in (
        ('confirmationEmail', record['email'], f'SIITS {kind} confirmation',
         f'The Southeast Innovation & Immersive Technology Summit received your {kind}. Your reference number is {reference}.'),
        ('organizerEmail', organizer, f'New SIITS {kind}',
         f'A new {kind} was saved. Sign in to Organizer access to view reference {reference}.'),
    ):
        status = 'Failed: email configuration missing'
        if host and sender and recipient:
            try:
                message = EmailMessage()
                message['From'] = sender
                message['To'] = recipient
                message['Subject'] = subject
                message.set_content(body)
                context = ssl.create_default_context()
                with smtplib.SMTP(host, int(os.getenv('SIITS_SMTP_PORT', '587')), timeout=8) as smtp:
                    smtp.starttls(context=context)
                    username = os.getenv('SIITS_SMTP_USER')
                    if username:
                        smtp.login(username, os.environ['SIITS_SMTP_PASSWORD'])
                    refused = smtp.send_message(message)
                    status = 'Failed: SMTP rejected a recipient' if refused else 'Sent'
            except (OSError, ValueError, KeyError, smtplib.SMTPException):
                if status != 'Sent':
                    status = 'Failed: SMTP delivery error'
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            current = json.loads(db.execute('SELECT record FROM entries WHERE id = ?', (entry_id,)).fetchone()[0])
            current[field] = status
            db.execute('UPDATE entries SET record = ? WHERE id = ?', (json.dumps(current), entry_id))


class RateLimiter:
    def __init__(self):
        self.lock = threading.Lock()
        self.window = -1
        self.counts = {}
        self.total = 0

    def allow(self, address, limit, global_limit, count=True):
        window = int(time.monotonic() // 60)
        with self.lock:
            if window != self.window:
                self.window = window
                self.counts.clear()
                self.total = 0
            if self.total >= global_limit or self.counts.get(address, 0) >= limit:
                return False
            if count:
                self.total += 1
                self.counts[address] = self.counts.get(address, 0) + 1
            return True


submissions = RateLimiter()
failed_logins = RateLimiter()


def workbook(data):
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + ''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in (1, 2)) + '</Types>')
        archive.writestr('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        archive.writestr('xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="RSVPs" sheetId="1" r:id="rId1"/><sheet name="Poster submissions" sheetId="2" r:id="rId2"/></sheets></workbook>')
        archive.writestr('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in (1, 2)) + '</Relationships>')
        for i, name in enumerate(FIELDS, 1):
            columns = ['createdAt'] + [field[0] for field in FIELDS[name]]
            rows = [columns] + [[record.get(column, '') for column in columns] for record in data[name]]
            xml = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
            for row in rows:
                xml += '<row>' + ''.join('<c t="inlineStr"><is><t xml:space="preserve">' + escape(str(value)) + '</t></is></c>' for value in row) + '</row>'
            archive.writestr(f'xl/worksheets/sheet{i}.xml', xml + '</sheetData></worksheet>')
    return output.getvalue()

class Routes:
    def response_headers(self, body, content_type, filename):
        headers = [
            ('Content-Type', content_type),
            ('Content-Length', str(len(body))),
            ('Cache-Control', 'no-store'),
            ('X-Content-Type-Options', 'nosniff'),
            ('Referrer-Policy', 'no-referrer'),
            ('X-Frame-Options', 'DENY'),
        ]
        if self.path.startswith('/api/') or self.path == '/healthz':
            headers.append(('X-Robots-Tag', 'noindex, nofollow'))
        if filename:
            headers.append(('Content-Disposition', f'attachment; filename="{filename}"'))
        return headers

    def result(self, status, /, **payload):
        self.reply(status, json.dumps(payload).encode())

    def client_ip(self):
        peer = self.client_address[0]
        if peer == os.getenv('SIITS_TRUSTED_PROXY_IP'):
            try:
                return str(ipaddress.ip_address(self.headers.get('X-Real-IP', '')))
            except ValueError:
                pass
        return peer

    def organizer(self):
        address = self.client_ip()
        if not failed_logins.allow(address, 15, 150, count=False):
            self.result(429, error='Too many access attempts. Try again in a minute.')
            return False
        supplied = self.headers.get('Authorization', '').encode()
        if secrets.compare_digest(supplied, ('Bearer ' + ADMIN_KEY).encode()):
            return True
        failed_logins.allow(address, 15, 150)
        self.result(401, error='Organizer access denied.')
        return False

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/healthz':
            try:
                with closing(sqlite3.connect(DB.resolve().as_uri() + '?mode=ro', uri=True, timeout=1)) as db:
                    for table in ('entries', 'poster_files', 'submission_keys'):
                        db.execute(f'SELECT 1 FROM {table} LIMIT 1').fetchone()
            except sqlite3.Error:
                return self.result(503, status='unavailable')
            return self.result(200, status='ok')
        if path == '/api/availability':
            return self.result(200, **availability())
        download = re.fullmatch(r'/api/posters/(\d{1,18})/pdf', path)
        export = re.fullmatch(r'/api/export/(rsvps|proposals)\.csv', path)
        if download or export or path in ('/api/entries', '/api/export.xlsx'):
            if not self.organizer():
                return
            if download:
                with closing(sqlite3.connect(DB)) as db:
                    row = db.execute('SELECT pdf FROM poster_files WHERE entry_id = ?',
                                     (int(download[1]),)).fetchone()
                if not row:
                    return self.result(404, error='No PDF is available for this submission.')
                return self.reply(200, row[0], 'application/pdf', f'SIITS-poster-{download[1]}.pdf')
            data = entries()
            if export:
                collection = export[1]
                return self.reply(200, export_csv(collection, data[collection]),
                                  'text/csv; charset=utf-8', f'SIITS-{collection}.csv')
            if path.endswith('.xlsx'):
                return self.reply(200, workbook(data), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            return self.result(200, **data)
        files = {
            '/': ('index.html', 'text/html; charset=utf-8'),
            '/index.html': ('index.html', 'text/html; charset=utf-8'),
            '/share.jpg': ('share.jpg', 'image/jpeg'),
            '/logo-light.png': ('logo-light.png', 'image/png'),
            '/logo.webp': ('logo.webp', 'image/webp'),
            '/logo.svg': ('logo.svg', 'image/svg+xml'),
            '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
            '/hero-headset.svg': ('hero-headset.svg', 'image/svg+xml'),
            '/focus-visuals.svg': ('focus-visuals.svg', 'image/svg+xml'),
            '/scene-models.mjs': ('scene-models.mjs', 'text/javascript; charset=utf-8'),
            '/hero-mesh.mjs': ('hero-mesh.mjs', 'text/javascript; charset=utf-8'),
            '/styles.css': ('styles.css', 'text/css; charset=utf-8'),
            '/robots.txt': ('robots.txt', 'text/plain; charset=utf-8'),
        }
        if path not in files:
            return self.reply(404, b'{}')
        filename, mime = files[path]
        self.reply(200, (ROOT / filename).read_bytes(), mime)


    def read_body(self, maximum):
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            raise ValueError('Invalid request size.') from None
        if not 0 < size <= maximum:
            raise ValueError('Invalid request size. Posters must be 10 MB or smaller.')
        body = self.rfile.read(size)
        if len(body) != size:
            raise ValueError('The submission was incomplete.')
        return body

    def read_submission(self, collection):
        if collection == 'rsvps' and self.headers.get_content_type() == 'application/json':
            data = json.loads(self.read_body(24000))
            if not isinstance(data, dict):
                raise ValueError('Invalid submission.')
            return data, None
        if collection != 'proposals' or self.headers.get_content_type() != 'multipart/form-data':
            raise ValueError('Use the submission form to attach your poster PDF.')
        body = self.read_body(MAX_PDF + 24000)
        header = self.headers['Content-Type']
        if '\n' in header or '\r' in header:
            raise ValueError('Invalid upload.')
        message = BytesParser(policy=policy.default).parsebytes(f'Content-Type: {header}\r\n\r\n'.encode() + body)
        if not message.is_multipart() or message.defects:
            raise ValueError('Invalid upload.')
        data = {}
        pdf = None
        for part in message.iter_parts():
            field = part.get_param('name', header='content-disposition')
            if part.is_multipart() or field is None or field in data or (field == 'pdf' and pdf is not None):
                raise ValueError('Invalid upload field.')
            payload = part.get_payload(decode=True)
            if field == 'pdf':
                filename = part.get_filename() or ''
                trailer = re.search(rb'startxref\s+(\d{1,10})\s+%%EOF\s*$', payload[-1024:])
                offset = int(trailer[1]) if trailer else len(payload)
                xref = re.match(rb'(?:xref\b|\d+\s+\d+\s+obj\b)', payload[offset:offset + 80])
                if (not filename.lower().endswith('.pdf') or part.get_content_type() != 'application/pdf'
                        or not 0 < len(payload) <= MAX_PDF
                        or not re.match(rb'%PDF-(?:1\.[0-7]|2\.0)[\r\n]', payload)
                        or not xref):
                    raise ValueError('Attach a valid PDF of 10 MB or smaller.')
                pdf = payload
            else:
                data[field] = payload.decode('utf-8')
        if pdf is None:
            raise ValueError('Attach a poster PDF.')
        return data, pdf

    def do_POST(self):
        collection = self.path.removeprefix('/api/')
        if self.path != '/api/' + collection or collection not in FIELDS:
            return self.result(404)
        feature = 'registration' if collection == 'rsvps' else 'posters'
        if not availability()[feature]:
            return self.result(403, error='This submission window is closed.')
        if not submissions.allow(self.client_ip(), 20, 240):
            return self.result(429, error='Too many requests. Try again in a minute.')
        try:
            data, pdf = self.read_submission(collection)
            if data.get('website', ''):
                raise ValueError('The submission could not be accepted.')
            record = {}
            for field, minimum, maximum in FIELDS[collection]:
                value = data.get(field, '')
                if not isinstance(value, str):
                    raise ValueError(f'Invalid field: {field}.')
                value = value.strip()
                allowed_controls = '\n\r\t' if field in ('abstract', 'needs') else ''
                if not minimum <= len(value) <= maximum or any(
                    (ord(c) < 32 and c not in allowed_controls) or 0xD800 <= ord(c) <= 0xDFFF for c in value
                ):
                    raise ValueError(f'Check {field}: enter {minimum} to {maximum} characters.')
                record[field] = value
            if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", record['email']):
                raise ValueError('Enter a valid email address.')
            if collection == 'rsvps':
                if record['attendeeType'] not in ATTENDEE_TYPES:
                    raise ValueError('Select an attendee type.')
                record['checkedIn'] = False
            else:
                record.update(status='Submitted', hasPdf=True)
        except (ValueError, TypeError, TimeoutError) as error:
            return self.result(400, error=str(error) if type(error) is ValueError else 'Invalid submission.')
        record.update(createdAt=datetime.now(timezone.utc).isoformat(),
                      reference='SIITS-' + uuid.uuid4().hex[:16].upper(),
                      confirmationEmail='Pending', organizerEmail='Pending')
        try:
            with closing(sqlite3.connect(DB)) as db, db:
                key = db.execute('INSERT OR IGNORE INTO submission_keys VALUES (?, ?)',
                                 (collection, duplicate_key(collection, record)))
                if not key.rowcount:
                    return self.result(409, error='A submission with these details is already on file. Contact the organizers if you need to make changes.')
                entry_id = db.execute('INSERT INTO entries(collection, record) VALUES (?, ?)',
                                      (collection, json.dumps(record))).lastrowid
                if pdf is not None:
                    db.execute('INSERT INTO poster_files VALUES (?, ?)', (entry_id, pdf))
        except sqlite3.Error:
            return self.result(503, error='The submission could not be saved. Try again.')
        try:
            self.result(201, saved=True, reference=record['reference'])
        finally:
            self.notify(entry_id, collection, record)

    def notify(self, entry_id, collection, record):
        try:
            deliver_notifications(entry_id, collection, record)
        except Exception:
            logging.getLogger(__name__).error('Notification processing failed after a saved submission.')

    def do_PATCH(self):
        match = re.fullmatch(r'/api/entries/(rsvps|proposals)/(\d{1,18})', self.path)
        if not match:
            return self.result(404)
        if not self.organizer():
            return
        collection, entry_id = match.groups()
        field = 'checkedIn' if collection == 'rsvps' else 'status'
        try:
            payload = json.loads(self.read_body(1000))
            value = payload[field]
            valid = type(value) is bool if field == 'checkedIn' else value in REVIEW_STATUSES
            if not valid:
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            return self.result(400, error='Invalid status.')
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT record FROM entries WHERE id = ? AND collection = ?',
                             (entry_id, collection)).fetchone()
            if not row:
                return self.result(404, error='Submission not found.')
            record = json.loads(row[0])
            record[field] = value
            db.execute('UPDATE entries SET record = ? WHERE id = ?', (json.dumps(record), entry_id))
        self.result(200, id=int(entry_id), **record)

class Handler(Routes, BaseHTTPRequestHandler):
    timeout = 20

    def organizer(self):
        if not all(ipaddress.ip_address(address).is_loopback for address in (
            self.server.server_address[0], self.client_address[0], self.client_ip()
        )):
            self.result(404, error='Not found.')
            return False
        return super().organizer()

    def reply(self, status, body, content_type='application/json', filename=None):
        self.send_response(status)
        for name, value in self.response_headers(body, content_type, filename):
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def log_request(self, code='-', size='-'):
        # Avoid logging the URL, query, client address or request data.
        pass

    def log_error(self, format, *args):
        logging.getLogger(__name__).warning('Local HTTP server rejected a request.')


if __name__ == '__main__':
    initialize()
    if not os.environ.get('SIITS_ADMIN_KEY'):
        if sys.stdout.isatty():
            print('Local organizer access key:', ADMIN_KEY, flush=True)
        else:
            print('Set SIITS_ADMIN_KEY to use Organizer access without an interactive terminal.', flush=True)
    print('Open http://localhost:8000', flush=True)
    port = int(os.environ.get('PORT', '8000'))
    http = ThreadingHTTPServer((os.environ.get('SIITS_HOST', '127.0.0.1'), port), Handler)
    if '--open' in sys.argv:
        webbrowser.open(f'http://localhost:{port}')
    http.serve_forever()
