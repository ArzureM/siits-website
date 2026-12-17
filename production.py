"""Production WSGI entry point. Local development still uses server.py."""
from email.message import Message
from http import HTTPStatus
import logging
import os
from pathlib import Path
from urllib.parse import urlsplit

import server

PUBLIC_ROUTES = {
    '/healthz': 'GET',
    '/api/availability': 'GET',
    '/api/rsvps': 'POST',
    '/api/proposals': 'POST',
}


class Request(server.Routes):
    def __init__(self, environ):
        self.path = environ['PATH_INFO']
        self.client_address = (environ.get('REMOTE_ADDR', ''), 0)
        self.rfile = environ['wsgi.input']
        headers = Message()
        headers['Content-Type'] = environ.get('CONTENT_TYPE') or 'application/octet-stream'
        headers['Content-Length'] = environ.get('CONTENT_LENGTH') or '0'
        self.headers = headers
        self.notification = None

    def reply(self, status, body, content_type='application/json', filename=None):
        self.response = (f'{status} {HTTPStatus(status).phrase}',
                         self.response_headers(body, content_type, filename), body)

    def client_ip(self):
        # Render/Netlify forwarded addresses are not trusted by this adapter.
        return self.client_address[0]

    def notify(self, entry_id, collection, record):
        self.notification = (entry_id, collection, record)


def application(environ, start_response):
    request = Request(environ)
    method = environ['REQUEST_METHOD']
    origin = environ.get('HTTP_ORIGIN')
    try:
        if request.path not in PUBLIC_ROUTES:
            request.result(404, error='Not found.')
        elif method != PUBLIC_ROUTES[request.path]:
            request.result(405, error='Method not allowed.')
        elif method == 'POST' and (
            (origin is not None and origin != os.environ.get('SIITS_SITE_ORIGIN'))
            or environ.get('HTTP_SEC_FETCH_SITE') == 'cross-site'
        ):
            request.result(403, error='Request origin is not allowed.')
        else:
            getattr(request, 'do_' + method)()
    except Exception:
        logging.getLogger(__name__).error('API request failed.')
        request.result(503, error='The service could not complete the request.')
    status, headers, body = request.response
    start_response(status, headers)
    yield body
    if request.notification:
        super(Request, request).notify(*request.notification)


def main():
    key = os.getenv('SIITS_ADMIN_KEY', '')
    if len(key) < 32 or not key.isascii() or not all(33 <= ord(char) <= 126 for char in key):
        raise SystemExit('Configure a freshly generated SIITS_ADMIN_KEY of at least 32 printable characters.')
    origin = os.getenv('SIITS_SITE_ORIGIN', '')
    parsed = urlsplit(origin)
    if parsed.scheme != 'https' or not parsed.hostname or origin != f'https://{parsed.netloc}' or parsed.username or parsed.password:
        raise SystemExit('Configure SIITS_SITE_ORIGIN as the exact HTTPS frontend origin.')
    disk = Path('/var/data')
    if not os.getenv('SIITS_DB') or not server.DB.is_absolute() or not server.DB.resolve().is_relative_to(disk):
        raise SystemExit('Configure SIITS_DB as an absolute path under the Render disk at /var/data.')
    if not disk.is_dir():
        raise SystemExit('Attach the Render persistent disk before starting the service.')
    from waitress import serve

    os.umask(0o077)
    server.initialize()
    serve(application, host='0.0.0.0', port=int(os.getenv('PORT', '10000')),
          threads=6, connection_limit=100, channel_timeout=30,
          max_request_header_size=32768, max_request_body_size=server.MAX_PDF + 24000,
          clear_untrusted_proxy_headers=True, expose_tracebacks=False)


if __name__ == '__main__':
    main()

