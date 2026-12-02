"""Maakt pebble.json voor de Pebble-app: de sheet compact en versleuteld (ChaCha20).
Gebruik: KL_WACHTWOORD=... python3 tools/pebblesync.py data.enc.json uit/pebble.json
Leest de sheet-links uit de versleutelde data.enc.json, zodat ze niet leesbaar in de repo staan."""
import base64, csv, hashlib, io, json, os, sys, time, urllib.request
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms

PEOPLE = ['Soof', 'Arnoud', 'Sarah', 'Nicole']
SHEETS = [('landen', 'Landen', 'Land', ['Kentekencode']),
          ('DE', 'DE', 'Letter op kenteken', ['Oorsprong naam', 'Oorsprong Naam']),
          ('PL', 'PL', 'Letter op kenteken', ['Oorsprong Naam']),
          ('RO', 'RO', 'Letter op kenteken', ['Oorsprong Naam']),
          ('BG', 'BG', 'Letter op kenteken', ['Oorsprong Naam']),
          ('CZ', 'CZ', 'Letter op kenteken', ['Oorsprong Naam'])]
CZ_NL = {'Praha': 'Praag', 'Karlovy Vary': 'Karlsbad', 'Plzeň': 'Pilsen', 'České Budějovice': 'Budweis'}

def pebble_key(pw):
    return hashlib.pbkdf2_hmac('sha256', pw.encode(), b'kentekenlovers-pebble', 200000, 32)

def payload(path, pw):
    e = json.load(open(path))
    key = hashlib.pbkdf2_hmac('sha256', pw.encode(), base64.b64decode(e['salt']), e['iter'], 32)
    return json.loads(AESGCM(key).decrypt(base64.b64decode(e['iv']), base64.b64decode(e['ct']), None))

DUO = ['PL', 'RO', 'BG', 'CZ']  # alleen Soof en Arnoud

def compact_sheet(text, code_col, label_cols, key=''):
    rows = list(csv.reader(io.StringIO(text)))
    hi = next(i for i, r in enumerate(rows) if any(c.strip() == 'Teamwork' for c in r))
    H = [c.strip() for c in rows[hi]]
    ci = H.index(code_col)
    ps = [p for p in PEOPLE if p in H and not (key in DUO and p not in ('Soof', 'Arnoud'))]
    li = [H.index(c) for c in label_cols if c in H]
    out = []
    for r in rows[hi + 1:]:
        cell = lambda i: r[i].strip() if i < len(r) else ''
        code = cell(ci)
        if not code: continue
        label = next((cell(i) for i in li if cell(i)), '')
        m = sum(1 << n for n, p in enumerate(ps) if cell(H.index(p)).upper() == 'TRUE')
        alt = []
        if 'Hoofdstad' in H:  # Tsjechië: "Regio / English" plus hoofdstad
            parts = [x.strip() for x in label.split(' / ')]
            label = parts[0]
            caps = [x.strip() for x in cell(H.index('Hoofdstad')).split(' / ') if x.strip()]
            for a in parts[1:] + caps + [CZ_NL.get(c) for c in caps] + [CZ_NL.get(label)]:
                if a and a != label and a not in alt: alt.append(a)
        out.append([code, label.replace(chr(9), ' '), m, alt, parts[1:] if 'Hoofdstad' in H else [], caps[0] if 'Hoofdstad' in H and caps else ''])
    labels = {r[1] for r in out}
    for r in out:  # hoofdstad die zelf een regio is (Praha bij Středočeský kraj): alleen de Engelse naam houden
        if r[5] and r[5] != r[1] and r[5] in labels: r[3] = r[4]
    return {'p': ps, 'r': '\n'.join(f'{c}\t{l}\t{m}' + ('\t' + ';'.join(a) if a else '') for c, l, m, a, _, _ in out)}

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'kentekenlovers-sync'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8')

def main(src, dst):
    pw = os.environ.get('KL_WACHTWOORD', '')
    if not pw:
        print('KL_WACHTWOORD ontbreekt; niets gedaan.'); return 0
    live = payload(src, pw)['live']
    s = {}
    for key, tab, code_col, labels in SHEETS:
        s[key] = compact_sheet(fetch(live['base'] + live['gids'][tab] + '&t=' + str(int(time.time()))), code_col, labels, key)
    body = json.dumps(s, ensure_ascii=False, sort_keys=True)
    h = hashlib.sha256(body.encode()).hexdigest()[:16]
    plain = json.dumps({'t': int(time.time() * 1000), 's': s}, ensure_ascii=False).encode()
    nonce = b'\0\0\0\0' + os.urandom(12)
    enc = Cipher(algorithms.ChaCha20(pebble_key(pw), nonce), mode=None).encryptor().update(plain)
    os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)
    json.dump({'h': h, 'n': base64.b64encode(nonce).decode(), 'c': base64.b64encode(enc).decode()}, open(dst, 'w'))
    print('pebble.json', len(plain), 'bytes, hash', h)
    return 0

if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:3]))
