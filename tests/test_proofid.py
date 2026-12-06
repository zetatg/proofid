import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from proofid import c2pa, cbor, check as C, der, meta, pdfsig, pixels, proof as P  # noqa: E402
from proofid.__main__ import main  # noqa: E402

FX = ROOT / "tests" / "fixtures"
PAR = json.loads((ROOT / "tests" / "parity.json").read_text("utf-8"))


def fx(name):
    return (FX / name).read_bytes()


class TestC2PA(unittest.TestCase):
    def test_valid_camera_photo(self):
        r = c2pa.verify(fx("c2pa-camera.jpg"))
        self.assertEqual((r["signature"], r["data_hash"], r["assertions"]["bad"]), ("valid", "match", 0))
        self.assertEqual(r["signer"]["subject"]["CN"], "ProofID Test Camera")
        self.assertEqual(r["authors"], ["Aigerim Test"])
        self.assertFalse(r["ai_generated"])

    def test_png_and_ai(self):
        self.assertEqual(c2pa.verify(fx("c2pa.png"))["signature"], "valid")
        self.assertTrue(c2pa.verify(fx("c2pa-ai.jpg"))["ai_generated"])

    def test_tampered_pixels_and_forged_claim(self):
        self.assertEqual(c2pa.verify(fx("c2pa-tampered.jpg"))["data_hash"], "mismatch")
        self.assertEqual(c2pa.verify(fx("c2pa-forged.jpg"))["signature"], "invalid")

    def test_absent(self):
        self.assertEqual(c2pa.verify(fx("plain.jpg")), {"present": False})

    def test_cbor_round_trip(self):
        v = {"a": 1, "b": [True, None, -5, "текст"], "c": b"\x01\x02", "d": 70000, "e": 1.5, "t": cbor.Tag(18, [1])}
        back = cbor.loads(cbor.dumps(v))
        self.assertEqual(back["t"].tag, 18)
        self.assertEqual({k: back[k] for k in "abcde"}, {k: v[k] for k in "abcde"})


class TestPDF(unittest.TestCase):
    def test_signed(self):
        for n in ("signed.pdf", "signed-ec.pdf"):
            (s,) = pdfsig.verify(fx(n))
            self.assertEqual((s["integrity"], s["signature"], s["covers_whole_file"], s["chain_complete"]), ("intact", "valid", True, True), n)

    def test_changes(self):
        (m,) = pdfsig.verify(fx("signed-modified.pdf"))
        self.assertEqual((m["integrity"], m["signature"]), ("intact", "valid"))
        self.assertGreater(m["added_after"], 0)
        (t,) = pdfsig.verify(fx("signed-tampered.pdf"))
        self.assertEqual(t["integrity"], "modified")

    def test_unsigned(self):
        self.assertEqual(pdfsig.verify(b"%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF"), [])

    @unittest.skipUnless(shutil.which("openssl"), "needs openssl")
    def test_openssl_agrees(self):
        b = fx("signed.pdf")
        (s,) = pdfsig.find(b)
        a, l1, c, l2 = s["byte_range"]
        with tempfile.TemporaryDirectory() as d:
            cms = s["_cms"]
            n = cms[1] & 0x7F                                  # trim the zero padding after the DER
            size = 2 + n + int.from_bytes(cms[2:2 + n], "big") if cms[1] & 0x80 else 2 + cms[1]
            Path(d, "cms.der").write_bytes(cms[:size])
            Path(d, "data").write_bytes(b[a:a + l1] + b[c:c + l2])
            r = subprocess.run(["openssl", "cms", "-verify", "-binary", "-inform", "DER", "-in", Path(d, "cms.der"),
                                "-content", Path(d, "data"), "-CAfile", FX / "test-root-ca.pem", "-purpose", "any", "-out", os.devnull],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)

    def test_gost_oids_named(self):
        self.assertIn("gost", " ".join(der.OIDS.values()).lower())


class TestMeta(unittest.TestCase):
    def codes(self, n):
        return [f["code"] for f in meta.inspect(fx(n), now=PAR["now"])["flags"]]

    def test_flags(self):
        self.assertEqual(self.codes("exif-edited.jpg"), ["edited", "composite", "resaved", "resized", "thumbnail"])
        self.assertEqual(self.codes("ai-sd.png"), ["ai"])
        self.assertEqual(self.codes("exif-camera.jpg"), [])
        self.assertEqual(self.codes("plain.jpg"), ["none"])

    def test_fields(self):
        m = meta.inspect(fx("exif-edited.jpg"))
        self.assertEqual(m["exif"]["model"], "Canon EOS R6")
        self.assertEqual(m["xmp"]["history"], ["Adobe Photoshop 25.0 (Windows)", "Adobe Photoshop Lightroom Classic 13.0"])
        self.assertEqual(m["xmp"]["ancestors"], 2)
        self.assertEqual((m["pixels"], m["thumbnail"]), ([500, 427], [160, 107]))

    def test_bad_dates_ignored(self):
        self.assertIsNone(meta._when("2026:02:30 10:00:00"))
        self.assertIsNone(meta._when("0000:00:00 00:00:00"))


class TestPixels(unittest.TestCase):
    def test_jpeg_quality(self):
        self.assertEqual(pixels.jpeg_report(fx("plain.jpg"))["quality"], 90)
        self.assertEqual(pixels.jpeg_report(fx("copymove.jpg"))["quality"], 92)
        self.assertTrue(pixels.jpeg_report(fx("plain.jpg"))["standard_tables"])
        self.assertFalse(pixels.jpeg_report(fx("exif-camera.jpg"))["standard_tables"])
        self.assertIsNone(pixels.jpeg_report(fx("plain.png")))

    def test_ijg_tables(self):
        self.assertEqual(pixels.estimate_quality(pixels.ijg_table(75)), (75, True))
        self.assertEqual(pixels.ijg_table(50)[:3], [16, 11, 10])

    def test_copymove(self):
        cm = C.pixel_report(fx("copymove.jpg"))["copymove"]
        self.assertTrue(cm["found"])
        self.assertEqual(cm["shift"], [255, -165])
        for n in ("plain.jpg", "texture.jpg", "spliced.jpg", "c2pa-camera.jpg", "exif-camera.jpg"):
            self.assertFalse(C.pixel_report(fx(n))["copymove"]["found"], n)

    def test_ela_stats_finds_hot_patch(self):
        w, h = 160, 120
        d = [((i * 7919) % 13) + (40 if (60 <= i % w < 92 and 40 <= i // w < 72) else 0) for i in range(w * h)]
        s = pixels.ela_stats(d, w, h)
        self.assertEqual(s["box"], [64, 48, 96, 64])  # the cells fully inside the hot patch
        self.assertEqual(s, PAR["ela_synthetic"])


class TestProof(unittest.TestCase):
    def test_sign_verify(self):
        k = P.generate("Тест")
        data = b"hello"
        pr = P.sign(data, "a.txt", k, "note")
        self.assertEqual(P.verify(pr, data)["signature"], "valid")
        self.assertEqual(P.verify(pr, data)["file"], "match")
        self.assertEqual(P.verify(pr, b"hello!")["file"], "mismatch")
        for field, val in (("note", "x"), ("signed_at", "2000-01-01T00:00:00Z")):
            self.assertEqual(P.verify({**pr, field: val})["signature"], "invalid")
        bad_id = json.loads(json.dumps(pr)); bad_id["signer"]["id"] = "0" * 16
        self.assertFalse(P.check_sig(bad_id))

    def test_deterministic_and_matches_js(self):
        again = P.sign(fx("plain.jpg"), "plain.jpg", PAR["key"], PAR["proof"]["note"], PAR["proof"]["signed_at"])
        self.assertEqual(again, PAR["proof"])

    def test_lock_unlock(self):
        k = P.generate("me")
        locked = P.lock(k, "pass phrase", 1000)
        self.assertNotIn("private", locked)
        self.assertEqual(P.unlock(locked, "pass phrase")["private"], k["private"])
        with self.assertRaises(ValueError):
            P.unlock(locked, "nope")
        self.assertEqual(P.unlock(PAR["locked"], "parity pass")["private"], PAR["key"]["private"])

    def test_registry(self):
        reg = P.empty_registry()
        k = P.generate("me")
        pr = P.sign(b"x", "x", k)
        self.assertEqual(P.registry_add(reg, pr, "https://e.org"), (True, True))
        self.assertEqual(P.registry_add(reg, pr), (False, False))
        hit, = P.registry_lookup(reg, P.sha256(b"x"))
        self.assertTrue(hit["known"]); self.assertEqual(hit["url"], "https://e.org")
        with self.assertRaises(ValueError):
            P.registry_add(reg, {**pr, "note": "forged"})
        stranger = P.sign(b"x", "x", P.generate("other"))
        reg["proofs"].append(stranger)
        self.assertEqual(sorted(h["known"] for h in P.registry_lookup(reg, P.sha256(b"x"))), [False, True])

    def test_published_registry(self):
        reg = json.loads((ROOT / "docs" / "registry" / "registry.json").read_text("utf-8"))
        self.assertTrue(all(P.check_sig(p) for p in reg["proofs"]))
        hits = P.registry_lookup(reg, P.sha256((ROOT / "docs" / "samples" / "registered.jpg").read_bytes()))
        self.assertEqual([h["known"] for h in hits], [True])


class TestVerdicts(unittest.TestCase):
    def test_parity_reports_are_current(self):
        for n, want in PAR["check"].items():
            got = C.check(fx(n), n, proof=PAR["proof"] if n in ("plain.jpg", "texture.jpg") else None,
                          registry=PAR["registry"], pixel_report=PAR["pixels"][n], now=PAR["now"])
            self.assertEqual(json.loads(json.dumps(got)), want, n)

    def test_stamps(self):
        def stamp(n, **kw):
            b = fx(n)
            return C.check(b, n, pixel_report=C.pixel_report(b), **kw)["verdict"]["stamp"]
        self.assertEqual(stamp("c2pa-camera.jpg"), "VERIFIED")
        self.assertEqual(stamp("c2pa-tampered.jpg"), "ALTERED")
        self.assertEqual(stamp("c2pa-ai.jpg"), "AI-GENERATED")
        self.assertEqual(stamp("exif-edited.jpg"), "SUSPICIOUS")
        self.assertEqual(stamp("copymove.jpg"), "SUSPICIOUS")
        self.assertEqual(stamp("plain.jpg"), "UNSIGNED")
        self.assertEqual(stamp("signed.pdf"), "VERIFIED")
        self.assertEqual(stamp("signed-tampered.pdf"), "ALTERED")
        self.assertEqual(stamp("plain.jpg", proof=PAR["proof"]), "VERIFIED")
        self.assertEqual(stamp("texture.jpg", proof=PAR["proof"]), "ALTERED")

    def test_samples_are_fixtures(self):
        for s in (ROOT / "docs" / "samples").iterdir():
            src = "exif-camera.jpg" if s.name == "registered.jpg" else s.name
            self.assertEqual(s.read_bytes(), fx(src), s.name)


class TestCLI(unittest.TestCase):
    def run_cli(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = main(list(args))
        return code, out.getvalue()

    def test_check_exit_codes(self):
        self.assertEqual(self.run_cli("check", str(FX / "signed.pdf"))[0], 0)
        self.assertEqual(self.run_cli("check", str(FX / "c2pa-tampered.jpg"), "--no-pixels")[0], 1)
        self.assertEqual(self.run_cli("check", str(FX / "exif-edited.jpg"), "--no-pixels")[0], 2)
        code, out = self.run_cli("check", str(FX / "plain.jpg"), "--json", "--no-pixels")
        self.assertEqual((code, json.loads(out)["verdict"]["stamp"]), (3, "UNSIGNED"))

    def test_key_sign_verify_registry(self):
        with tempfile.TemporaryDirectory() as d:
            os.environ["PROOFID_PASSPHRASE"] = "secret words"
            try:
                key, reg = str(Path(d, "me.proofkey")), str(Path(d, "registry.json"))
                self.assertEqual(self.run_cli("keygen", "--name", "Me", "-o", key)[0], 0)
                self.assertIn("ct", json.loads(Path(key).read_text()))
                target = Path(d, "photo.jpg"); target.write_bytes(fx("plain.jpg"))
                self.assertEqual(self.run_cli("sign", str(target), "--key", key, "--note", "hi")[0], 0)
                pr = str(target) + ".proof"
                self.assertEqual(self.run_cli("verify", str(target), pr)[0], 0)
                self.assertEqual(self.run_cli("verify", str(FX / "plain.png"), pr)[0], 1)
                self.assertEqual(self.run_cli("registry", "add", pr, "--registry", reg)[0], 0)
                code, out = self.run_cli("check", str(target), "--registry", reg, "--no-pixels")
                self.assertEqual(code, 0); self.assertIn("public registry", out)
            finally:
                del os.environ["PROOFID_PASSPHRASE"]


if __name__ == "__main__":
    unittest.main()
