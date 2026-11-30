"""Versleutel data.json tot data.enc.json (AES-GCM, sleutel via PBKDF2-SHA256).
Gebruik: python3 tools/encrypt.py pad/naar/data.json data.enc.json
Het wachtwoord wordt gevraagd (het antwoord op de inlogvraag, hoofdlettergevoelig)."""
import sys,os,json,base64,getpass
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
src,dst=sys.argv[1],sys.argv[2]
pw=(sys.argv[3] if len(sys.argv)>3 else getpass.getpass('Wachtwoord: ')).strip()
it=250000;salt=os.urandom(16);iv=os.urandom(12)
key=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=salt,iterations=it).derive(pw.encode())
ct=AESGCM(key).encrypt(iv,open(src,'rb').read(),None)
b=lambda x:base64.b64encode(x).decode()
json.dump({'v':1,'iter':it,'salt':b(salt),'iv':b(iv),'ct':b(ct)},open(dst,'w'))
print('geschreven:',dst)
