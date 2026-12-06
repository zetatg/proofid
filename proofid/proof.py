"""Sign files with Ed25519 and check them against .proof files and the public registry.

A .proof is JSON: {"proofid": 1, "file": {name, size, sha256}, "signer": {name, key, id},
"signed_at", "note", "sig"}. The signature covers b"proofid-v1\\n" + the canonical JSON of
everything except "sig". docs/proof.js produces and checks the same files with WebCrypto.
"""
from __future__ import annotations

import base64
import datetime
import hashlib
import json
import os

from cryptography.exceptions import InvalidSignature, InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MAGIC = b"proofid-v1\n"
ITERATIONS = 310_000
RAW = dict(encoding=serialization.Encoding.Raw, format=serialization.PublicFormat.Raw)


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64u(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def key_id(public_b64):
    return hashlib.sha256(unb64u(public_b64)).hexdigest()[:16]


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# --- keys -------------------------------------------------------------------------------------
def generate(name):
    k = Ed25519PrivateKey.generate()
    seed = k.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption())
    return {"proofid-key": 1, "name": name, "public": b64u(k.public_key().public_bytes(**RAW)), "private": b64u(seed)}


def _kek(passphrase, salt, iterations):
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations)
    return kdf.derive(passphrase.encode())


def lock(key, passphrase, iterations=ITERATIONS):
    """Encrypt the private half with a passphrase (PBKDF2-SHA256 + AES-256-GCM)."""
    salt, iv = os.urandom(16), os.urandom(12)
    ct = AESGCM(_kek(passphrase, salt, iterations)).encrypt(iv, unb64u(key["private"]), None)
    return {"proofid-key": 1, "name": key["name"], "public": key["public"],
            "kdf": {"alg": "pbkdf2-sha256", "iter": iterations, "salt": b64u(salt)}, "iv": b64u(iv), "ct": b64u(ct)}


def unlock(keyfile, passphrase=None):
    if "private" in keyfile:
        return keyfile
    if not passphrase:
        raise ValueError("this key is locked: give the passphrase")
    k = keyfile["kdf"]
    try:
        seed = AESGCM(_kek(passphrase, unb64u(k["salt"]), k["iter"])).decrypt(unb64u(keyfile["iv"]), unb64u(keyfile["ct"]), None)
    except InvalidTag:
        raise ValueError("wrong passphrase") from None
    return {"proofid-key": 1, "name": keyfile["name"], "public": keyfile["public"], "private": b64u(seed)}


# --- proofs -----------------------------------------------------------------------------------
def message(proof):
    return MAGIC + canonical({k: v for k, v in proof.items() if k != "sig"})


def sign(data, filename, key, note="", signed_at=None):
    proof = {"proofid": 1, "file": {"name": filename, "size": len(data), "sha256": sha256(data)},
             "signer": {"name": key["name"], "key": key["public"], "id": key_id(key["public"])},
             "signed_at": signed_at or now_iso(), "note": note}
    priv = Ed25519PrivateKey.from_private_bytes(unb64u(key["private"]))
    proof["sig"] = b64u(priv.sign(message(proof)))
    return proof


def check_sig(proof):
    try:
        pub = Ed25519PublicKey.from_public_bytes(unb64u(proof["signer"]["key"]))
        pub.verify(unb64u(proof["sig"]), message(proof))
        return key_id(proof["signer"]["key"]) == proof["signer"]["id"]
    except (InvalidSignature, ValueError, KeyError, TypeError):
        return False


def verify(proof, data=None):
    """{"signature": "valid"|"invalid", "file": "match"|"mismatch"|None, ...}"""
    ok = check_sig(proof)
    out = {"signature": "valid" if ok else "invalid", "file": None, "signer": proof.get("signer", {}).get("name"),
           "key_id": proof.get("signer", {}).get("id"), "signed_at": proof.get("signed_at"), "note": proof.get("note", ""),
           "name": proof.get("file", {}).get("name")}
    if data is not None:
        out["file"] = "match" if sha256(data) == proof.get("file", {}).get("sha256") else "mismatch"
    return out


# --- registry ---------------------------------------------------------------------------------
def empty_registry():
    return {"proofid-registry": 1, "signers": [], "proofs": []}


def registry_add(reg, proof, url=None):
    """Add a valid proof (and its signer, if new). Returns (added_signer, added_proof)."""
    if not check_sig(proof):
        raise ValueError("the proof's signature is not valid")
    sid = proof["signer"]["id"]
    new_signer = not any(s["id"] == sid for s in reg["signers"])
    if new_signer:
        s = {"id": sid, "name": proof["signer"]["name"], "key": proof["signer"]["key"], "added": proof["signed_at"][:10]}
        if url:
            s["url"] = url
        reg["signers"].append(s)
    dup = any(p["file"]["sha256"] == proof["file"]["sha256"] and p["signer"]["id"] == sid for p in reg["proofs"])
    if not dup:
        reg["proofs"].append(proof)
    return new_signer, not dup


def registry_lookup(reg, digest):
    """Every registry proof for a file hash, checked: [{..verify(), "known": bool}]."""
    known = {s["id"]: s for s in reg.get("signers", [])}
    out = []
    for p in reg.get("proofs", []):
        if p.get("file", {}).get("sha256") == digest:
            v = verify(p)
            v["file"] = "match"
            s = known.get(v["key_id"])
            v["known"] = bool(s and s["key"] == p["signer"]["key"])
            if s and s.get("url"):
                v["url"] = s["url"]
            out.append(v)
    return out
