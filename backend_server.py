import base64
import json
import re
import os
import smtplib
import ssl
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

ROOT = Path(__file__).resolve().parent
STATIC_ROOT = ROOT / 'public_html'
MAILBOX_FILE = ROOT / 'mailbox.json'
MANUSCRIPTS_FILE = ROOT / 'manuscripts.json'
MANUSCRIPTS_UPLOAD_ROOT = STATIC_ROOT / 'uploads' / 'manuscripts'
IMAGE_DATA_URL_PATTERN = re.compile(r'^data:(image/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$', re.DOTALL | re.IGNORECASE)
IMAGE_EXTENSIONS = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
}

reset_store = {}


def normalize_email(value: str) -> str:
    return (value or '').strip().lower()


def generate_code() -> str:
    import random
    return str(random.randint(100000, 999999))


def generate_token() -> str:
    import time
    import secrets
    return f"{int(time.time() * 1000)}-{secrets.token_urlsafe(8)}"


def load_mailbox():
    if not MAILBOX_FILE.exists():
        return []
    try:
        data = json.loads(MAILBOX_FILE.read_text())
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_mailbox(entries):
    MAILBOX_FILE.write_text(json.dumps(entries, ensure_ascii=False, indent=2))


def load_manuscripts():
    if not MANUSCRIPTS_FILE.exists():
        return []
    try:
        data = json.loads(MANUSCRIPTS_FILE.read_text())
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_manuscripts(entries):
    temporary_file = MANUSCRIPTS_FILE.with_suffix('.tmp')
    temporary_file.write_text(json.dumps(entries, ensure_ascii=False, indent=2))
    temporary_file.replace(MANUSCRIPTS_FILE)


def normalize_story_id(value=''):
    normalized = re.sub(r'[^a-zA-Z0-9_-]+', '', str(value or ''))[:96]
    return normalized or f"story-{__import__('time').time_ns()}"


def is_stored_manuscript_asset(value=''):
    path = str(value or '')
    return path.startswith('uploads/manuscripts/') and '..' not in path


def persist_manuscript_image(value, story_id, index):
    source = str(value or '')
    if is_stored_manuscript_asset(source):
        return source

    match = IMAGE_DATA_URL_PATTERN.match(source)
    if not match:
        raise ValueError('Chaque page doit être une image valide.')

    mime_type = match.group(1).lower()
    encoded_data = ''.join(match.group(2).split())
    try:
        image_data = base64.b64decode(encoded_data, validate=True)
    except Exception as error:
        raise ValueError('Une page image est invalide.') from error

    if len(image_data) > 20 * 1024 * 1024:
        raise ValueError('Chaque image doit faire au maximum 20 Mo.')

    extension = IMAGE_EXTENSIONS[mime_type]
    story_directory = MANUSCRIPTS_UPLOAD_ROOT / story_id
    story_directory.mkdir(parents=True, exist_ok=True)
    file_name = f'page-{index + 1:02d}.{extension}'
    destination = story_directory / file_name
    temporary_destination = destination.with_suffix(f'{destination.suffix}.tmp')
    temporary_destination.write_bytes(image_data)
    temporary_destination.replace(destination)
    return f'uploads/manuscripts/{story_id}/{file_name}'


def normalize_manuscript(payload):
    title = str(payload.get('title', '')).strip()[:160]
    author = str(payload.get('author', '')).strip()[:80]
    raw_pages = [str(page) for page in payload.get('pages', []) if isinstance(page, str) and page][:48]
    if not title or not raw_pages:
        return None

    story_id = normalize_story_id(payload.get('id'))
    stored_pages = {}
    pages = []
    for index, page in enumerate(raw_pages):
        if page not in stored_pages:
            stored_pages[page] = persist_manuscript_image(page, story_id, index)
        pages.append(stored_pages[page])

    def resolve_asset(value, fallback):
        source = str(value or '')
        return stored_pages.get(source) or (source if is_stored_manuscript_asset(source) else fallback)

    return {
        'id': story_id,
        'author': author or 'Invité',
        'email': normalize_email(payload.get('email', '')),
        'title': title,
        'summary': str(payload.get('summary', '')).strip()[:2000],
        'fileCount': len(pages),
        'files': [str(file) for file in payload.get('files', []) if file][:48] or [f'page-{index + 1}' for index in range(len(pages))],
        'pages': pages,
        'front': resolve_asset(payload.get('front'), pages[0]),
        'firstCover': resolve_asset(payload.get('firstCover'), pages[0]),
        'lastCover': resolve_asset(payload.get('lastCover'), pages[-1]),
        'submittedAt': str(payload.get('submittedAt') or __import__('datetime').datetime.utcnow().isoformat() + 'Z'),
        'likes': int(payload.get('likes') or 0),
        'dislikes': int(payload.get('dislikes') or 0),
        'score': int(payload.get('score') or 0),
        'status': str(payload.get('status') or 'pending'),
        'updatedAt': __import__('datetime').datetime.utcnow().isoformat() + 'Z',
    }


def migrate_legacy_manuscripts():
    manuscripts = load_manuscripts()
    migrated_manuscripts = []
    changed = False

    for manuscript in manuscripts:
        assets = [*manuscript.get('pages', []), manuscript.get('front', ''), manuscript.get('firstCover', ''), manuscript.get('lastCover', '')]
        if not any(str(asset).startswith('data:image/') for asset in assets):
            migrated_manuscripts.append(manuscript)
            continue

        try:
            migrated_manuscripts.append(normalize_manuscript(manuscript))
            changed = True
        except ValueError:
            migrated_manuscripts.append(manuscript)

    if changed:
        save_manuscripts(migrated_manuscripts)


def build_reset_link(email: str, token: str) -> str:
    return f"http://localhost:8001/reset-password.html?email={__import__('urllib.parse').parse.quote(email)}&token={__import__('urllib.parse').parse.quote(token)}"


def send_email_via_smtp(to_email: str, code: str, token: str):
    host = os.getenv('SMTP_HOST')
    port = int(os.getenv('SMTP_PORT', '587'))
    user = os.getenv('SMTP_USER')
    password = os.getenv('SMTP_PASS')
    sender = os.getenv('SMTP_FROM', 'Bouddha & Co <noreply@bouddhaandco.fr>')

    if not host or not user or not password:
        mailbox = load_mailbox()
        reset_url = build_reset_link(to_email, token)
        entry = {
            'to': to_email,
            'subject': 'Réinitialisation de votre mot de passe',
            'code': code,
            'token': token,
            'reset_url': reset_url,
            'created_at': __import__('datetime').datetime.utcnow().isoformat() + 'Z',
        }
        mailbox.append(entry)
        save_mailbox(mailbox)
        print(f"[MAILBOX] {to_email} :: code={code} :: token={token} :: url={reset_url}")
        return {
            'success': True,
            'mode': 'mailbox',
            'preview_url': f'http://localhost:8001/mailbox.json',
            'reset_url': reset_url,
        }

    msg = EmailMessage()
    msg['Subject'] = 'Réinitialisation de votre mot de passe'
    msg['From'] = sender
    msg['To'] = to_email

    reset_url = build_reset_link(to_email, token)
    msg.set_content(
        f"Bonjour,\n\n"
        f"Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.\n\n"
        f"Code de sécurité : {code}\n\n"
        f"Cliquez sur ce lien pour créer un nouveau mot de passe : {reset_url}\n\n"
        f"Ce code et ce lien sont valables pendant 1 heure.\n\n"
        f"Merci pour votre confiance,\nL’équipe Bouddha & Co"
    )
    msg.add_alternative(
        """
        <div style=\"font-family:Arial,sans-serif;max-width:640px;margin:0 auto;background:#f5efe9;padding:30px;\">
            <div style=\"background:#fff; border-radius:18px; padding:24px; box-shadow:0 12px 28px rgba(0,0,0,.06);\">
                <div style=\"background:linear-gradient(135deg,#211d1b,#473630); color:#fff; padding:18px 20px; border-radius:12px 12px 0 0; letter-spacing:0.12em; text-transform:uppercase; font-size:12px; font-weight:700;\">
                    Bouddha & Co
                </div>
                <div style=\"padding:22px 0; color:#2a2421;\">
                    <h2 style=\"margin:0 0 10px;\">Réinitialisation de votre mot de passe</h2>
                    <p>Bonjour,</p>
                    <p>Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.</p>
                    <div style=\"padding:18px 20px; margin:20px 0; background:#f3eadf; border-radius:12px; text-align:center;\">
                        <div style=\"font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#695b50;\">Code de sécurité</div>
                        <div style=\"font-size:36px; font-weight:700; letter-spacing:0.16em; margin-top:8px;\">%s</div>
                    </div>
                    <p>Pour continuer, cliquez sur le bouton ci-dessous :</p>
                    <p style=\"text-align:center; margin:24px 0;\"><a href=\"%s\" style=\"display:inline-block;background:#1f1c1a;color:#fff;text-decoration:none;padding:14px 22px;border-radius:999px;font-weight:700;\">Réinitialiser mon mot de passe</a></p>
                    <p>Ce code et ce lien sont valables pendant 1 heure.</p>
                </div>
            </div>
        </div>
        """ % (code, reset_url), subtype='html'
    )

    context = ssl.create_default_context()
    with smtplib.SMTP(host, port) as smtp:
        smtp.starttls(context=context)
        smtp.login(user, password)
        smtp.send_message(msg)

    return {
        'success': True,
        'mode': 'smtp',
        'preview_url': None,
        'reset_url': reset_url,
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def set_cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.set_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == '/api/health':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.set_cors()
            self.end_headers()
            self.wfile.write(json.dumps({'ok': True, 'message': 'Bouddha backend is running.'}).encode())
            return

        if parsed.path == '/api/manuscripts':
            return self.send_json(200, {'success': True, 'manuscripts': load_manuscripts()})

        if parsed.path == '/mailbox.json':
            data = load_mailbox()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.set_cors()
            self.end_headers()
            self.wfile.write(json.dumps(data, ensure_ascii=False).encode())
            return

        path = parsed.path
        if path in ('', '/'):
            path = '/index.html'
        actual = (STATIC_ROOT / path.lstrip('/')).resolve()
        if STATIC_ROOT in actual.parents or actual == STATIC_ROOT:
            if actual.is_dir():
                actual = actual / 'index.html'
            if actual.exists():
                self.send_response(200)
                content_type = {
                    '.css': 'text/css; charset=utf-8',
                    '.js': 'application/javascript; charset=utf-8',
                    '.json': 'application/json; charset=utf-8',
                    '.png': 'image/png',
                    '.jpg': 'image/jpeg',
                    '.jpeg': 'image/jpeg',
                    '.webp': 'image/webp',
                    '.gif': 'image/gif',
                    '.svg': 'image/svg+xml',
                }.get(actual.suffix.lower(), 'text/html; charset=utf-8')
                self.send_header('Content-Type', content_type)
                self.set_cors()
                self.end_headers()
                self.wfile.write(actual.read_bytes())
                return

        self.send_response(404)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.set_cors()
        self.end_headers()
        self.wfile.write(b'Not found')

    def get_json_body(self):
        length = int(self.headers.get('Content-Length', '0'))
        raw = self.rfile.read(length) if length else b''
        if not raw:
            return {}
        try:
            return json.loads(raw.decode('utf-8'))
        except Exception:
            return {}

    def send_json(self, status, payload):
        encoded = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.set_cors()
        self.end_headers()
        self.wfile.write(encoded)

    def do_POST(self):
        parsed = urlparse(self.path)
        body = self.get_json_body()

        if parsed.path == '/api/manuscripts':
            try:
                manuscript = normalize_manuscript(body)
                if not manuscript:
                    return self.send_json(400, {'success': False, 'message': 'Une histoire doit avoir un titre et au moins une page.'})
            except ValueError as error:
                return self.send_json(400, {'success': False, 'message': str(error)})

            manuscripts = load_manuscripts()
            existing_index = next((index for index, entry in enumerate(manuscripts) if str(entry.get('id', '')) == manuscript['id']), -1)
            if existing_index == -1:
                manuscripts.append(manuscript)
            else:
                manuscripts[existing_index] = {**manuscripts[existing_index], **manuscript}

            save_manuscripts(manuscripts)
            return self.send_json(201 if existing_index == -1 else 200, {'success': True, 'manuscript': manuscript})

        if parsed.path == '/api/password-reset':
            email = normalize_email(body.get('email', ''))
            if not email or '@' not in email:
                return self.send_json(400, {'success': False, 'message': 'Adresse e-mail invalide.'})

            code = generate_code()
            token = generate_token()
            expires_at = __import__('time').time() + 3600
            reset_store[email] = {'email': email, 'code': code, 'token': token, 'expires_at': expires_at}
            result = send_email_via_smtp(email, code, token)
            return self.send_json(200, {
                'success': True,
                'message': 'Le message de récupération a été envoyé.',
                'email': email,
                'code': code,
                'token': token,
                'reset_url': result.get('reset_url'),
                'preview_url': result.get('preview_url'),
            })

        if parsed.path == '/api/validate-reset':
            email = normalize_email(body.get('email', ''))
            code = str(body.get('code', ''))
            token = str(body.get('token', ''))
            if not email or not code or not token:
                return self.send_json(400, {'success': False, 'message': 'Informations incomplètes.'})
            entry = reset_store.get(email)
            if not entry:
                return self.send_json(404, {'success': False, 'message': 'Demande introuvable.'})
            if __import__('time').time() > entry['expires_at']:
                reset_store.pop(email, None)
                return self.send_json(410, {'success': False, 'message': 'Le code a expiré.'})
            if entry['token'] != token or entry['code'] != code:
                return self.send_json(401, {'success': False, 'message': 'Code ou token invalide.'})
            return self.send_json(200, {'success': True, 'message': 'Code validé.'})

        if parsed.path == '/api/reset-password':
            email = normalize_email(body.get('email', ''))
            code = str(body.get('code', ''))
            token = str(body.get('token', ''))
            password = str(body.get('password', ''))
            if not email or not code or not token:
                return self.send_json(400, {'success': False, 'message': 'Informations incomplètes.'})
            if len(password) < 6:
                return self.send_json(400, {'success': False, 'message': 'Le mot de passe doit contenir au moins 6 caractères.'})
            entry = reset_store.get(email)
            if not entry:
                return self.send_json(404, {'success': False, 'message': 'Demande introuvable.'})
            if __import__('time').time() > entry['expires_at']:
                reset_store.pop(email, None)
                return self.send_json(410, {'success': False, 'message': 'Le code a expiré.'})
            if entry['token'] != token or entry['code'] != code:
                return self.send_json(401, {'success': False, 'message': 'Code ou token invalide.'})
            reset_store.pop(email, None)
            return self.send_json(200, {'success': True, 'message': 'Le mot de passe a bien été mis à jour.'})

        self.send_json(404, {'success': False, 'message': 'Endpoint introuvable.'})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        prefix = '/api/manuscripts/'
        if not parsed.path.startswith(prefix):
            return self.send_json(404, {'success': False, 'message': 'Endpoint introuvable.'})

        manuscript_id = normalize_story_id(parsed.path[len(prefix):])
        manuscripts = load_manuscripts()
        target_index = next((index for index, entry in enumerate(manuscripts) if str(entry.get('id', '')) == manuscript_id), -1)
        if target_index == -1:
            return self.send_json(404, {'success': False, 'message': 'Création introuvable.'})

        deleted_manuscript = manuscripts.pop(target_index)
        save_manuscripts(manuscripts)
        upload_directory = MANUSCRIPTS_UPLOAD_ROOT / manuscript_id
        if upload_directory.exists() and upload_directory.is_dir():
            import shutil
            shutil.rmtree(upload_directory, ignore_errors=True)
        return self.send_json(200, {'success': True, 'manuscript': deleted_manuscript})


if __name__ == '__main__':
    port = int(os.getenv('PORT', '3001'))
    migrate_legacy_manuscripts()
    print(f"Starting Bouddha backend on http://localhost:{port}")
    print("If SMTP_HOST/SMTP_USER/SMTP_PASS are not configured, the app stores the message in mailbox.json for local verification.")
    server = ThreadingHTTPServer(('0.0.0.0', port), Handler)
    server.serve_forever()
