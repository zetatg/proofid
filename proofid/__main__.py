"""proofid command line: check, keygen, sign, verify, registry."""
from __future__ import annotations

import argparse
import getpass
import json
import os
import sys
import urllib.request
from pathlib import Path

from . import __version__, check as C, proof as P

EXIT = {"VERIFIED": 0, "ALTERED": 1, "AI-GENERATED": 2, "SUSPICIOUS": 2, "UNSIGNED": 3}
MARK = {"bad": "x", "warn": "!", "good": "+", "info": "-"}
COLOR = {"bad": "31", "warn": "33", "good": "32", "info": "2", "VERIFIED": "42;30", "ALTERED": "41;97",
         "AI-GENERATED": "45;97", "SUSPICIOUS": "43;30", "UNSIGNED": "47;30"}


def _c(code, s):
    return f"\033[{COLOR[code]}m{s}\033[0m" if sys.stdout.isatty() and not os.environ.get("NO_COLOR") else s


def _size(n):
    return f"{n} B" if n < 1024 else f"{n / 1024:.0f} KB" if n < 1 << 20 else f"{n / (1 << 20):.1f} MB"


def load_registry(where):
    if not where:
        return None
    if where.startswith(("http://", "https://")):
        with urllib.request.urlopen(where, timeout=15) as r:  # noqa: S310 - user-given URL
            return json.load(r)
    return json.loads(Path(where).read_text("utf-8"))


def render(r):
    f, v = r["file"], r["verdict"]
    out = [f"{f['name']}  ({f.get('format') or f['kind']}, {_size(f['size'])})", f"sha256 {f['sha256']}", "",
           f"{_c(v['stamp'], f' {v['stamp']} ')}  {v['headline']}", ""]
    for x in v["reasons"]:
        out.append(_c(x["level"], f"  {MARK[x['level']]} {x['text']}"))
    c = r.get("c2pa")
    if c and c.get("present"):
        out += ["", "Content Credentials"]
        if c.get("generator"):
            out.append(f"  made with   {c['generator']}")
        for a in c.get("actions", []):
            out.append(f"  action     {a['action']}" + (f" by {a['agent']}" if a.get("agent") else "") + (f" at {a['when']}" if a.get("when") else ""))
        for i in c.get("ingredients", []):
            out.append(f"  ingredient {i.get('title', 'untitled')}" + (f" ({i['relationship']})" if i.get("relationship") else "") if isinstance(i, dict) else f"  ingredient {i}")
        if c.get("authors"):
            out.append(f"  author     {', '.join(c['authors'])}")
    for i, s in enumerate(r.get("pdf") or []):
        out += ["", f"PDF signature {i + 1}"]
        for k in ("name", "reason", "location", "date", "subfilter", "sig_alg", "digest_alg", "integrity", "signature"):
            if s.get(k):
                out.append(f"  {k:<10} {s[k]}")
        if s.get("chain"):
            out.append("  chain      " + " <- ".join(x["subject"].get("CN", "?") for x in s["chain"]))
    m = r.get("meta")
    if m:
        ex = {k: v for k, v in m["exif"].items() if k not in ("thumbnail",)}
        if ex or m.get("jpeg"):
            out += ["", "Metadata"] + [f"  {k:<10} {v}" for k, v in ex.items()]
        if m.get("jpeg"):
            j = m["jpeg"]
            out.append(f"  jpeg       quality ~{j['quality']}" + (" (standard tables)" if j["standard_tables"] else " (custom tables)"))
    px = r.get("pixels")
    if px and px.get("ela"):
        out.append(f"  ela        mean {px['ela']['mean']}, {px['ela']['outliers']} unusual cell(s): look at the ELA view in the web app")
    return "\n".join(out)


def cmd_check(a):
    data = Path(a.file).read_bytes()
    proof = json.loads(Path(a.proof).read_text("utf-8")) if a.proof else None
    px = None if a.no_pixels or C.kind(data) != "image" else C.pixel_report(data)
    r = C.check(data, Path(a.file).name, proof=proof, registry=load_registry(a.registry), pixel_report=px)
    print(json.dumps(r, indent=2, ensure_ascii=False) if a.json else render(r))
    if C.kind(data) == "image" and px is None and not a.no_pixels and not a.json:
        print("\n  (pixel checks skipped: pip install 'proofid[pixels]' for copy-move and ELA)")
    return EXIT[r["verdict"]["stamp"]]


def _pass(prompt, confirm=False):
    p = os.environ.get("PROOFID_PASSPHRASE")
    if p is not None:
        return p
    p = getpass.getpass(prompt)
    if confirm and p != getpass.getpass("again: "):
        sys.exit("passphrases don't match")
    return p


def cmd_keygen(a):
    out = Path(a.out or f"{a.name.lower().replace(' ', '-')}.proofkey")
    if out.exists():
        sys.exit(f"{out} exists; pick another name with -o")
    key = P.generate(a.name)
    pw = "" if a.no_passphrase else _pass("passphrase for the new key: ", confirm=True)
    out.write_text(json.dumps(P.lock(key, pw) if pw else key, indent=2, ensure_ascii=False), "utf-8")
    print(f"wrote {out}  (key id {P.key_id(key['public'])})\nkeep it private; your public key is inside every proof you make")
    return 0


def _key(path):
    kf = json.loads(Path(path).read_text("utf-8"))
    try:
        return P.unlock(kf, None if "private" in kf else _pass(f"passphrase for {path}: "))
    except ValueError as e:
        sys.exit(str(e))


def cmd_sign(a):
    data = Path(a.file).read_bytes()
    pr = P.sign(data, Path(a.file).name, _key(a.key), a.note or "")
    out = Path(a.out or a.file + ".proof")
    out.write_text(json.dumps(pr, indent=2, ensure_ascii=False), "utf-8")
    print(f"wrote {out}\nsha256 {pr['file']['sha256']}\nshare it next to the file, or publish it: proofid registry add {out}")
    return 0


def cmd_verify(a):
    v = P.verify(json.loads(Path(a.proof).read_text("utf-8")), Path(a.file).read_bytes())
    ok = v["signature"] == "valid" and v["file"] == "match"
    print(json.dumps(v, indent=2, ensure_ascii=False) if a.json else
          (_c("good", f"+ matches: signed by {v['signer']} (key {v['key_id']}) on {v['signed_at']}") if ok else
           _c("bad", "x the signature is broken" if v["signature"] != "valid" else f"x this is not the file {v['signer']} signed")))
    return 0 if ok else 1


def cmd_registry(a):
    path = Path(a.registry)
    reg = json.loads(path.read_text("utf-8")) if path.exists() else P.empty_registry()
    if a.action == "list":
        for s in reg["signers"]:
            n = sum(p["signer"]["id"] == s["id"] for p in reg["proofs"])
            print(f"{s['id']}  {s['name']}  ({n} file(s))" + (f"  {s['url']}" if s.get("url") else ""))
        return 0
    for f in a.proofs:
        try:
            s, p = P.registry_add(reg, json.loads(Path(f).read_text("utf-8")), a.url)
        except ValueError as e:
            sys.exit(f"{f}: {e}")
        print(f"{f}: " + ", ".join(x for x in ["new signer" if s else "", "added" if p else "already listed"] if x))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", "utf-8")
    print(f"saved {path}: commit and push it to publish")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(prog="proofid", description="Check photos and PDFs for credentials, signatures and edits; sign your own files.")
    ap.add_argument("--version", action="version", version=f"proofid {__version__}")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check", help="every check on one file, with a verdict")
    c.add_argument("file"); c.add_argument("--proof", help="a .proof file to check against")
    c.add_argument("--registry", help="registry.json path or URL")
    c.add_argument("--json", action="store_true"); c.add_argument("--no-pixels", action="store_true")
    c.set_defaults(fn=cmd_check)
    k = sub.add_parser("keygen", help="make a signing key")
    k.add_argument("--name", required=True, help="your name as it should appear on proofs")
    k.add_argument("-o", "--out"); k.add_argument("--no-passphrase", action="store_true")
    k.set_defaults(fn=cmd_keygen)
    s = sub.add_parser("sign", help="sign a file -> FILE.proof")
    s.add_argument("file"); s.add_argument("--key", required=True); s.add_argument("--note"); s.add_argument("-o", "--out")
    s.set_defaults(fn=cmd_sign)
    v = sub.add_parser("verify", help="check a file against its .proof")
    v.add_argument("file"); v.add_argument("proof"); v.add_argument("--json", action="store_true")
    v.set_defaults(fn=cmd_verify)
    r = sub.add_parser("registry", help="add proofs to the public registry, or list signers")
    r.add_argument("action", choices=["add", "list"]); r.add_argument("proofs", nargs="*")
    r.add_argument("--registry", default="docs/registry/registry.json"); r.add_argument("--url", help="link for a new signer")
    r.set_defaults(fn=cmd_registry)
    a = ap.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
