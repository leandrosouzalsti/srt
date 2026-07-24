import urllib.request
import json
import uuid

webhook_url = 'https://discord.com/api/webhooks/1529193833252786278/LnUJmPBVseSMAaxSCyEvA_m-hdC6nFRyoEzphAz9XAVn4oOWYbSInNVkqFarOVqXFVfm'

filename = "comprovante_1042.jpg"

payload = {
    'content': '🚨 **NOVAS COTAS REGISTRADAS!** <@1042> - 5 cota(s) confirmada(s)!\n👤 Nome: Carlos Silva\n🆔 ID: 1042\n🎟️ Cotas: 5\n🔢 Números: #123456, #654321',
    'embeds': [{
        'title': '🏎️ SRT MOTORS - Sorteio de Veículo',
        'color': 14752840,
        'fields': [
            {'name': '👤 Nome no RP', 'value': 'Carlos Silva', 'inline': True},
            {'name': '🆔 ID no Jogo', 'value': '1042', 'inline': True},
            {'name': '💬 Usuário Discord', 'value': 'Carlos#1234', 'inline': False},
            {'name': '🎟️ Quantidade de Cotas', 'value': '**5**', 'inline': True},
            {'name': '🔢 Números da Sorte', 'value': '#123456, #654321', 'inline': False}
        ],
        'image': {'url': f'attachment://{filename}'},
        'footer': {'text': 'SRT MOTORS • Sistema de Autenticação'},
    }]
}

boundary = '----WebKitFormBoundary' + uuid.uuid4().hex
headers = {
    'Content-Type': f'multipart/form-data; boundary={boundary}',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
}

body = bytearray()
body.extend(f'--{boundary}\r\n'.encode('utf-8'))
body.extend(b'Content-Disposition: form-data; name="payload_json"\r\n')
body.extend(b'Content-Type: application/json\r\n\r\n')
body.extend(json.dumps(payload).encode('utf-8'))
body.extend(b'\r\n')

fake_image = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82'

body.extend(f'--{boundary}\r\n'.encode('utf-8'))
body.extend(f'Content-Disposition: form-data; name="files[0]"; filename="{filename}"\r\n'.encode('utf-8'))
body.extend(b'Content-Type: image/png\r\n\r\n')
body.extend(fake_image)
body.extend(b'\r\n')
body.extend(f'--{boundary}--\r\n'.encode('utf-8'))

req = urllib.request.Request(webhook_url, data=bytes(body), headers=headers)
try:
    with urllib.request.urlopen(req) as res:
        print('SUCCESS status:', res.status, res.read().decode('utf-8'))
except Exception as e:
    print('ERROR:', e)
    if hasattr(e, 'read'):
        print('RESPONSE:', e.read().decode('utf-8'))
