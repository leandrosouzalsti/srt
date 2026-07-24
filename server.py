import os
import json
import base64
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse
from pathlib import Path

UPLOAD_DIR = Path(__file__).parent / 'uploads'
UPLOAD_DIR.mkdir(exist_ok=True)

BASE_DIR = Path(__file__).parent

# Arquivo onde as configuracoes serao persistidas
CONFIG_FILE = BASE_DIR / 'config_data.json'

def load_config_data():
    """Carrega configuracoes do arquivo JSON."""
    if CONFIG_FILE.exists():
        try:
            with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            pass
    return {}

def save_config_data(data):
    """Salva configuracoes no arquivo JSON."""
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css':  'text/css; charset=utf-8',
    '.js':   'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif':  'image/gif',
    '.svg':  'image/svg+xml',
    '.ico':  'image/x-icon',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2':'font/woff2',
    '.ttf':  'font/ttf',
}

USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

class Handler(BaseHTTPRequestHandler):

    def _send_cors_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def do_OPTIONS(self):
        self.send_response(200)
        self._send_cors_headers()
        self.end_headers()

    # ------------------------------------------------------------------
    # GET  – servir arquivos estaticos e a rota /api/config
    # ------------------------------------------------------------------
    def do_GET(self):
        parsed = urlparse(self.path)
        path   = parsed.path

        # ---- API: GET /api/config  (configuracoes do sorteio) ----
        if path == '/api/config':
            data = load_config_data()
            body = json.dumps(data).encode('utf-8')
            self.send_response(200)
            self._send_cors_headers()
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # ---- Arquivos estaticos ----
        if path == '/':
            path = '/index.html'

        file_path = BASE_DIR / path.lstrip('/')
        try:
            file_path.resolve().relative_to(BASE_DIR.resolve())
        except ValueError:
            self.send_response(403)
            self.end_headers()
            return

        if file_path.is_file():
            suffix = file_path.suffix.lower()
            content_type = MIME_TYPES.get(suffix, 'application/octet-stream')
            body = file_path.read_bytes()
            self.send_response(200)
            self._send_cors_headers()
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'Not Found')

    # ------------------------------------------------------------------
    # POST – /api/config, /api/discord
    # ------------------------------------------------------------------
    def do_POST(self):
        parsed = urlparse(self.path)
        path   = parsed.path

        length = int(self.headers.get('Content-Length', 0))
        body   = self.rfile.read(length)

        try:
            data = json.loads(body.decode('utf-8'))
        except Exception:
            self.send_response(400)
            self.end_headers()
            return

        # ---- API: POST /api/config  (salvar configuracoes) ----
        if path == '/api/config':
            try:
                save_config_data(data)
                resp = json.dumps({"ok": True}).encode('utf-8')
                self.send_response(200)
                self._send_cors_headers()
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                resp = json.dumps({"ok": False, "error": str(e)}).encode('utf-8')
                self.send_response(500)
                self._send_cors_headers()
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(resp)
            return

        # ---- API: POST /api/discord  (webhook) ----
        if path == '/api/discord':
            webhook_url = data.get('webhookUrl')
            if not webhook_url:
                self.send_response(400)
                self.end_headers()
                return

            payload   = data.get('payload', {})
            filename  = data.get('filename')
            file_b64  = data.get('fileBase64', '')

            if filename and file_b64:
                fpath = UPLOAD_DIR / filename
                with open(fpath, 'wb') as fh:
                    raw = file_b64.split(',')[1] if ',' in file_b64 else file_b64
                    fh.write(base64.b64decode(raw))

            bot_token  = data.get('botToken')
            discord_id = data.get('discordId')

            import urllib.request
            import uuid

            webhook_ok = True
            error_msg  = ""

            try:
                if filename and file_b64:
                    if payload and isinstance(payload.get('embeds'), list) and len(payload['embeds']) > 0:
                        payload['embeds'][0]['image'] = {'url': f'attachment://{filename}'}

                    boundary = '----WebKitFormBoundary' + uuid.uuid4().hex
                    headers  = {
                        'Content-Type': f'multipart/form-data; boundary={boundary}',
                        'User-Agent': USER_AGENT
                    }
                    mbody = bytearray()
                    mbody.extend(f'--{boundary}\r\n'.encode('utf-8'))
                    mbody.extend(b'Content-Disposition: form-data; name="payload_json"\r\n')
                    mbody.extend(b'Content-Type: application/json\r\n\r\n')
                    mbody.extend(json.dumps(payload).encode('utf-8'))
                    mbody.extend(b'\r\n')

                    with open(fpath, 'rb') as f:
                        file_data = f.read()

                    mbody.extend(f'--{boundary}\r\n'.encode('utf-8'))
                    mbody.extend(f'Content-Disposition: form-data; name="files[0]"; filename="{filename}"\r\n'.encode('utf-8'))
                    mbody.extend(b'Content-Type: image/jpeg\r\n\r\n')
                    mbody.extend(file_data)
                    mbody.extend(b'\r\n')
                    mbody.extend(f'--{boundary}--\r\n'.encode('utf-8'))

                    req = urllib.request.Request(webhook_url, data=bytes(mbody), headers=headers)
                else:
                    req = urllib.request.Request(
                        webhook_url,
                        data=json.dumps(payload).encode('utf-8'),
                        headers={'Content-Type': 'application/json', 'User-Agent': USER_AGENT}
                    )

                with urllib.request.urlopen(req, timeout=15) as response:
                    pass
            except Exception as exc:
                webhook_ok = False
                error_msg  = str(exc)
                if hasattr(exc, 'read'):
                    try:
                        error_msg += " | " + exc.read().decode('utf-8')
                    except Exception:
                        pass
                print("Erro ao enviar Webhook local:", error_msg)

            dm_ok = False
            if bot_token and discord_id and discord_id.isdigit():
                try:
                    dm_req = urllib.request.Request(
                        'https://discord.com/api/v10/users/@me/channels',
                        data=json.dumps({"recipient_id": discord_id}).encode('utf-8'),
                        headers={'Authorization': f'Bot {bot_token}', 'Content-Type': 'application/json', 'User-Agent': USER_AGENT}
                    )
                    with urllib.request.urlopen(dm_req, timeout=10) as dm_res:
                        dm_data   = json.loads(dm_res.read().decode('utf-8'))
                        channel_id = dm_data.get('id')
                    if channel_id:
                        msg_req = urllib.request.Request(
                            f'https://discord.com/api/v10/channels/{channel_id}/messages',
                            data=json.dumps({"content": payload.get("content", "")}).encode('utf-8'),
                            headers={'Authorization': f'Bot {bot_token}', 'Content-Type': 'application/json', 'User-Agent': USER_AGENT}
                        )
                        with urllib.request.urlopen(msg_req, timeout=10):
                            dm_ok = True
                except Exception as e:
                    print("Erro ao enviar DM:", e)
                    error_msg += " | DM Error: " + str(e)

            if webhook_ok:
                resp = json.dumps({"ok": True, "dm_sent": dm_ok}).encode('utf-8')
                self.send_response(200)
                self._send_cors_headers()
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(resp)
            else:
                self.send_response(502)
                self._send_cors_headers()
                self.end_headers()
                self.wfile.write(error_msg.encode('utf-8'))
            return

        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        return


server = HTTPServer(('127.0.0.1', 8001), Handler)
print('Servidor SRT Motors rodando em http://127.0.0.1:8001')
print('Acesse: http://127.0.0.1:8001/index.html')
server.serve_forever()
