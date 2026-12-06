"""Builds tests/fixtures/ (all synthetic, signed with TEST-ONLY keys made here).

  c2pa-camera.jpg     valid Content Credentials, "captured by a camera"
  c2pa-ai.jpg         valid Content Credentials that say "made by an AI model", with an ingredient
  c2pa-tampered.jpg   pixels changed after signing  -> file hash mismatch
  c2pa-forged.jpg     manifest text changed after signing -> signature invalid
  c2pa.png            valid Content Credentials in a PNG (caBX chunk)
  signed.pdf          valid PDF signature (CMS, RSA)
  signed-ec.pdf       valid PDF signature (CMS, ECDSA)
  signed-modified.pdf content added after signing (incremental update)
  signed-tampered.pdf a signed byte changed
  copymove.jpg        part of the image cloned onto another spot
  spliced.jpg         a patch pasted in from a differently-compressed photo
  plain.jpg, plain.png  no credentials, no edits
Run from the repo root: python tests/make_fixtures.py
"""
import datetime
import hashlib
import io
import json
import random
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa, utils
from cryptography.x509.oid import NameOID
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from proofid import cbor  # noqa: E402

OUT = ROOT / "tests" / "fixtures"
NOW = datetime.datetime(2026, 12, 1, tzinfo=datetime.timezone.utc)
UUID_SUFFIX = bytes.fromhex("00110010800000aa00389b71")


# --- test PKI --------------------------------------------------------------------------------------
def name(cn, o="ProofID Test"):
    return x509.Name([x509.NameAttribute(NameOID.COUNTRY_NAME, "KZ"), x509.NameAttribute(NameOID.ORGANIZATION_NAME, o),
                      x509.NameAttribute(NameOID.COMMON_NAME, cn)])


def make_cert(subject, issuer, key, issuer_key, ca, years=10):
    b = (x509.CertificateBuilder().subject_name(subject).issuer_name(issuer).public_key(key.public_key())
         .serial_number(x509.random_serial_number()).not_valid_before(NOW - datetime.timedelta(days=30))
         .not_valid_after(NOW + datetime.timedelta(days=365 * years))
         .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True))
    return b.sign(issuer_key, hashes.SHA256())


def pki():
    root_key = ec.generate_private_key(ec.SECP256R1())
    root = make_cert(name("ProofID Test Root CA"), name("ProofID Test Root CA"), root_key, root_key, True, 20)
    leaf_key = ec.generate_private_key(ec.SECP256R1())
    leaf = make_cert(name("ProofID Test Camera", "ProofID Test Devices"), root.subject, leaf_key, root_key, False)
    rsa_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    rsa_cert = make_cert(name("Test University Registrar", "Test University"), root.subject, rsa_key, root_key, False)
    return root_key, root, leaf_key, leaf, rsa_key, rsa_cert


# --- C2PA writer (tests only) ---------------------------------------------------------------------
def box(typ, payload):
    return struct.pack(">I4s", 8 + len(payload), typ.encode()) + payload


def jumd(uuid4, label):
    return box("jumd", uuid4.encode() + UUID_SUFFIX + b"\x03" + label.encode() + b"\x00")


def superbox(uuid4, label, *content):
    return box("jumb", jumd(uuid4, label) + b"".join(content))


def assertion(label, value, kind="cbor"):
    data = cbor.dumps(value) if kind == "cbor" else json.dumps(value).encode()
    return superbox(kind, label, box(kind, data))


def build_store(assertions, claim_extra, sign_key, chain, data_hash, exclusion):
    asr = [assertion(l, v, k) for l, v, k in assertions]
    dh = assertion("c2pa.hash.data", {"exclusions": [{"start": exclusion[0], "length": exclusion[1]}], "name": "jumbf manifest",
                                      "alg": "sha256", "hash": data_hash, "pad": b""})
    asr.append(dh)
    labels = [l for l, _, _ in assertions] + ["c2pa.hash.data"]
    refs = [{"url": f"self#jumbf=c2pa.assertions/{l}", "hash": hashlib.sha256(a[8:]).digest()} for l, a in zip(labels, asr)]
    claim = {"claim_generator": "ProofID-fixtures/1.0", "dc:format": "image/jpeg", "instanceID": "xmp:iid:7f0c1d2e-test",
             "signature": "self#jumbf=c2pa.signature", "assertions": refs, "alg": "sha256", **claim_extra}
    claim_b = cbor.dumps(claim)
    prot = cbor.dumps({1: -7, 33: [c.public_bytes(serialization.Encoding.DER) for c in chain]})
    der_sig = sign_key.sign(cbor.dumps(["Signature1", prot, b"", claim_b]), ec.ECDSA(hashes.SHA256()))
    r, s = utils.decode_dss_signature(der_sig)
    cose = cbor.Tag(18, [prot, {}, None, r.to_bytes(32, "big") + s.to_bytes(32, "big")])
    manifest = superbox("c2ma", "urn:uuid:5c1b0e6a-proofid-test",
                        superbox("c2as", "c2pa.assertions", *asr),
                        superbox("c2cl", "c2pa.claim", box("cbor", claim_b)),
                        superbox("c2cs", "c2pa.signature", box("cbor", cbor.dumps(cose))))
    return superbox("c2pa", "c2pa", manifest)


def app11(store):
    seg = b"JP" + struct.pack(">HI", 1, 1) + store
    return b"\xff\xeb" + struct.pack(">H", len(seg) + 2) + seg


def c2pa_jpeg(jpeg, assertions, claim_extra, key, chain, tamper_claim=False):
    # two passes: sizes are fixed (32-byte hashes, 64-byte signature), so build, measure, rebuild
    store = build_store(assertions, claim_extra, key, chain, b"\x00" * 32, (2, 0xFFFF))
    seg_len = len(app11(store))
    final = None
    for _ in range(2):
        body = jpeg[:2] + b"\x00" * seg_len + jpeg[2:]
        h = hashlib.sha256(body[:2] + body[2 + seg_len:]).digest()
        store = build_store(assertions, claim_extra, key, chain, h, (2, seg_len))
        assert len(app11(store)) == seg_len, "size drifted"
        final = jpeg[:2] + app11(store) + jpeg[2:]
    if tamper_claim:   # same-length text change inside the signed claim
        final = final.replace(b"ProofID-fixtures/1.0", b"ProofID-fixtures/9.9", 1)
    return final


def c2pa_png(png, assertions, claim_extra, key, chain):
    def chunk(typ, data):
        import zlib
        return struct.pack(">I", len(data)) + typ + data + struct.pack(">I", zlib.crc32(typ + data))
    at = png.index(b"IDAT") - 4
    store = build_store(assertions, {**claim_extra, "dc:format": "image/png"}, key, chain, b"\x00" * 32, (at, 0xFFFF))
    n = len(chunk(b"caBX", store))
    body = png[:at] + png[at:]
    h = hashlib.sha256(body).digest()
    store = build_store(assertions, {**claim_extra, "dc:format": "image/png"}, key, chain, h, (at, n))
    return png[:at] + chunk(b"caBX", store) + png[at:]


# --- images ---------------------------------------------------------------------------------------
def photo(seed=1, size=(640, 427)):
    rnd = random.Random(seed)
    im = Image.new("RGB", size)
    d = ImageDraw.Draw(im)
    for y in range(size[1]):   # sky-to-ground gradient
        t = y / size[1]
        d.line([(0, y), (size[0], y)], fill=(int(90 + 120 * t), int(140 + 60 * t), int(200 - 120 * t)))
    for _ in range(40):
        x, y, r = rnd.randrange(size[0]), rnd.randrange(size[1] // 2, size[1]), rnd.randrange(8, 40)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(rnd.randrange(40, 120), rnd.randrange(80, 160), rnd.randrange(30, 90)))
    d.rectangle([380, 180, 520, 330], fill=(170, 60, 50)); d.polygon([(370, 180), (450, 120), (530, 180)], fill=(90, 40, 40))
    noise = Image.effect_noise(size, 18).convert("RGB")
    return Image.blend(im, noise, 0.08).filter(ImageFilter.SMOOTH)


def textured(seed):
    """Like a real photo: the synthetic scene plus sensor-like grain."""
    base = photo(seed)
    return Image.blend(base, Image.effect_noise(base.size, 40).convert("RGB"), 0.22).filter(ImageFilter.GaussianBlur(0.6))


def jpeg_bytes(im, q):
    b = io.BytesIO(); im.save(b, "JPEG", quality=q); return b.getvalue()


# --- signed PDFs ------------------------------------------------------------------------------------
def pdf_with_signature(key_pem, cert_pem, root_pem, md="sha256", modify_after=False, tamper=False, name_="Test University Registrar"):
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [4 0 R] /SigFlags 3 >> >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 6 0 R /Annots [4 0 R] >>",
        b"<< /FT /Sig /T (Signature1) /V 5 0 R /Type /Annot /Subtype /Widget /Rect [0 0 0 0] /P 3 0 R >>",
        None,  # signature dictionary
        b"<< /Length 72 >>\nstream\nBT /F1 18 Tf 72 760 Td (Diploma: Test Student, BSc Information Systems) Tj ET\nendstream",
    ]
    placeholder = 16384
    sigdict = (b"<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /Name (" + name_.encode() +
               b") /Reason (Diploma issued) /Location (Almaty) /M (D:20261201120000+05'00')"
               b" /ByteRange [0000000000 0000000000 0000000000 0000000000] /Contents <" + b"0" * placeholder + b"> >>")
    objs[4] = sigdict
    out = bytearray(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    c0 = out.index(b"/Contents <") + len(b"/Contents ")
    c1 = c0 + placeholder + 2
    br = [0, c0, c1, len(out) - c1]
    br_text = b"[" + b" ".join(f"{x:010d}".encode() for x in br) + b"]"
    i = out.index(b"[0000000000 0000000000 0000000000 0000000000]")
    out[i:i + len(br_text)] = br_text
    signed = bytes(out[:c0]) + bytes(out[c1:])
    with tempfile.TemporaryDirectory() as d:
        Path(d, "in").write_bytes(signed)
        Path(d, "k").write_bytes(key_pem); Path(d, "c").write_bytes(cert_pem); Path(d, "r").write_bytes(root_pem)
        subprocess.run(["openssl", "cms", "-sign", "-binary", "-in", f"{d}/in", "-signer", f"{d}/c", "-inkey", f"{d}/k", "-certfile", f"{d}/r",
                        "-outform", "DER", "-out", f"{d}/sig", "-md", md, "-nosmimecap"], check=True)
        cms = Path(d, "sig").read_bytes()
    hexsig = cms.hex().encode().ljust(placeholder, b"0")
    out[c0 + 1:c1 - 1] = hexsig
    pdf = bytes(out)
    if tamper:
        k = pdf.index(b"Diploma: Test Student")
        pdf = pdf[:k] + b"Diploma: Fake Student" + pdf[k + len(b"Diploma: Test Student"):]
    if modify_after:
        pdf += (b"7 0 obj\n<< /Length 60 >>\nstream\nBT /F1 18 Tf 72 700 Td (Grade changed to: A+) Tj ET\nendstream\nendobj\n"
                b"%%EOF\n")
    return pdf


# --- EXIF / XMP / PNG text ------------------------------------------------------------------------
def _ifd(entries, base, nxt=0):
    """entries: [(tag, type, bytes, count)] -> IFD bytes placed at offset `base` (little-endian)."""
    entries = sorted(entries)
    head = struct.pack("<H", len(entries)); data = b""
    dstart = base + 2 + 12 * len(entries) + 4
    for tag, typ, raw, cnt in entries:
        if len(raw) <= 4:
            head += struct.pack("<HHI", tag, typ, cnt) + raw.ljust(4, b"\0")
        else:
            head += struct.pack("<HHII", tag, typ, cnt, dstart + len(data)); data += raw + (b"\0" if len(raw) % 2 else b"")
    return head + struct.pack("<I", nxt) + data


def _ifd_len(entries):
    return 2 + 12 * len(entries) + 4 + sum(len(r) + len(r) % 2 for _, _, r, _ in entries if len(r) > 4)


def _a(tag, s):
    r = s.encode() + b"\0"; return (tag, 2, r, len(r))


def _l(tag, v):
    return (tag, 4, struct.pack("<I", v), 1)


def exif_block(ifd0, exif, thumb=None):
    ifd0 = list(ifd0) + [_l(0x8769, 0)]
    o0 = 8; oe = o0 + _ifd_len(ifd0); o1 = oe + _ifd_len(exif)
    ifd0 = [e if e[0] != 0x8769 else _l(0x8769, oe) for e in ifd0]
    ifd1 = [_l(0x0201, 0), _l(0x0202, len(thumb))] if thumb else []
    ot = o1 + _ifd_len(ifd1)
    ifd1 = [_l(0x0201, ot), _l(0x0202, len(thumb))] if thumb else []
    out = b"II*\0" + struct.pack("<I", o0) + _ifd(ifd0, o0, o1 if thumb else 0) + _ifd(exif, oe)
    if thumb:
        out += _ifd(ifd1, o1) + thumb
    return out


def with_app(jpeg, *segments):
    """Insert APPn segments [(marker, payload)] right after SOI."""
    return jpeg[:2] + b"".join(bytes([0xFF, m]) + struct.pack(">H", len(p) + 2) + p for m, p in segments) + jpeg[2:]


def png_chunk(typ, data):
    return struct.pack(">I", len(data)) + typ + data + struct.pack(">I", zlib.crc32(typ + data) & 0xFFFFFFFF)


def png_with_text(png, items):
    i = png.index(b"IDAT") - 4
    return png[:i] + b"".join(png_chunk(b"tEXt", k.encode("latin-1") + b"\0" + v.encode("latin-1")) for k, v in items) + png[i:]


XMP_EDITED = """<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/"
 xmlns:stEvt="http://ns.adobe.com/xap/1.0/sType/ResourceEvent#" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
 xmp:CreatorTool="Adobe Photoshop 25.0 (Windows)" xmp:CreateDate="2026-11-20T10:02:11+05:00" xmp:ModifyDate="2026-11-21T22:40:57+05:00">
<xmpMM:History><rdf:Seq>
<rdf:li stEvt:action="created" stEvt:softwareAgent="Adobe Photoshop 25.0 (Windows)"/>
<rdf:li stEvt:action="saved" stEvt:softwareAgent="Adobe Photoshop 25.0 (Windows)"/>
<rdf:li stEvt:action="saved" stEvt:softwareAgent="Adobe Photoshop Lightroom Classic 13.0"/>
</rdf:Seq></xmpMM:History>
<photoshop:DocumentAncestors><rdf:Bag><rdf:li>xmp.did:0b1c2d3e</rdf:li><rdf:li>xmp.did:4f5a6b7c</rdf:li></rdf:Bag></photoshop:DocumentAncestors>
</rdf:Description></rdf:RDF></x:xmpmeta>"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    root_key, root, leaf_key, leaf, rsa_key, rsa_cert = pki()
    chain = [leaf, root]
    pem = lambda k: k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    cpem = lambda c: c.public_bytes(serialization.Encoding.PEM)
    (OUT / "test-root-ca.pem").write_bytes(cpem(root))

    base = photo(1)
    jpg = jpeg_bytes(base, 90)
    (OUT / "plain.jpg").write_bytes(jpg)
    b = io.BytesIO(); base.save(b, "PNG"); png = b.getvalue()
    (OUT / "plain.png").write_bytes(png)

    camera = [("c2pa.actions", {"actions": [{"action": "c2pa.created", "when": "2026-11-28T09:14:02Z",
               "softwareAgent": {"name": "ProofID Test Camera", "version": "2.1"},
               "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture"}]}, "cbor"),
              ("stds.schema-org.CreativeWork", {"@context": "https://schema.org", "@type": "CreativeWork",
               "author": [{"@type": "Person", "name": "Aigerim Test"}]}, "json")]
    cam = c2pa_jpeg(jpg, camera, {"dc:title": "c2pa-camera.jpg"}, leaf_key, chain)
    (OUT / "c2pa-camera.jpg").write_bytes(cam)

    ai = [("c2pa.ingredient", {"dc:title": "prompt-reference.png", "relationship": "inputTo"}, "cbor"),
          ("c2pa.actions", {"actions": [{"action": "c2pa.created", "softwareAgent": {"name": "Test Image Model"},
           "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"},
           {"action": "c2pa.converted", "softwareAgent": "Test Exporter"}]}, "cbor")]
    (OUT / "c2pa-ai.jpg").write_bytes(c2pa_jpeg(jpeg_bytes(photo(2), 88), ai, {"dc:title": "c2pa-ai.jpg"}, leaf_key, chain))

    t = bytearray(cam)
    sos = t.index(b"\xff\xda")
    for k in range(sos + 400, sos + 460):
        t[k] ^= 0x5A
    (OUT / "c2pa-tampered.jpg").write_bytes(bytes(t))
    (OUT / "c2pa-forged.jpg").write_bytes(c2pa_jpeg(jpg, camera, {"dc:title": "c2pa-camera.jpg"}, leaf_key, chain, tamper_claim=True))
    (OUT / "c2pa.png").write_bytes(c2pa_png(png, camera, {"dc:title": "c2pa.png"}, leaf_key, chain))

    # PDFs
    (OUT / "signed.pdf").write_bytes(pdf_with_signature(pem(rsa_key), cpem(rsa_cert), cpem(root)))
    (OUT / "signed-ec.pdf").write_bytes(pdf_with_signature(pem(leaf_key), cpem(leaf), cpem(root), name_="ProofID Test Camera"))
    (OUT / "signed-modified.pdf").write_bytes(pdf_with_signature(pem(rsa_key), cpem(rsa_cert), cpem(root), modify_after=True))
    (OUT / "signed-tampered.pdf").write_bytes(pdf_with_signature(pem(rsa_key), cpem(rsa_cert), cpem(root), tamper=True))

    # pixel forensics
    im = textured(11)
    (OUT / "texture.jpg").write_bytes(jpeg_bytes(im, 92))
    cm = im.copy(); cm.paste(im.crop((80, 260, 180, 340)), (420, 40))
    (OUT / "copymove.jpg").write_bytes(jpeg_bytes(cm, 92))
    other = Image.open(io.BytesIO(jpeg_bytes(textured(4), 55)))
    sp = Image.open(io.BytesIO(jpeg_bytes(textured(5), 95))).convert("RGB")
    sp.paste(other.crop((100, 100, 260, 220)), (60, 60))
    (OUT / "spliced.jpg").write_bytes(jpeg_bytes(sp, 95))
    # metadata forensics
    cam_im = textured(21)
    custom = [[max(1, min(255, int(v * 0.55 + (i % 7)))) for i, v in enumerate(range(2, 130, 2))]] * 2
    raw = io.BytesIO(); cam_im.save(raw, "JPEG", qtables=custom); raw = raw.getvalue()
    th = io.BytesIO(); cam_im.resize((160, 107)).save(th, "JPEG", quality=70)
    base0 = [_a(0x010F, "Canon"), _a(0x0110, "Canon EOS R6"), _a(0x0132, "2026:11:20 10:02:11")]
    ex0 = [_a(0x9003, "2026:11:20 10:02:11"), _a(0xA431, "032021001234"), _l(0xA002, 640), _l(0xA003, 427)]
    (OUT / "exif-camera.jpg").write_bytes(with_app(raw, (0xE1, b"Exif\0\0" + exif_block(base0, ex0, th.getvalue()))))
    crop = cam_im.crop((40, 0, 540, 427))          # cropped later, old thumbnail kept
    ed = jpeg_bytes(crop, 88)
    ed0 = [_a(0x010F, "Canon"), _a(0x0110, "Canon EOS R6"), _a(0x0131, "Adobe Photoshop 25.0 (Windows)"), _a(0x0132, "2026:11:21 22:40:57")]
    (OUT / "exif-edited.jpg").write_bytes(with_app(ed, (0xE1, b"Exif\0\0" + exif_block(ed0, ex0, th.getvalue())),
                                                   (0xE1, b"http://ns.adobe.com/xap/1.0/\0" + XMP_EDITED.encode())))
    (OUT / "ai-sd.png").write_bytes(png_with_text(png, [("parameters", "a cozy cabin in the mountains, golden hour\n"
        "Steps: 30, Sampler: DPM++ 2M Karras, CFG scale: 7, Seed: 1234567, Model: sdxl_base_1.0")]))
    print("wrote", len(list(OUT.iterdir())), "fixtures")


if __name__ == "__main__":
    main()
