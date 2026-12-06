# ProofID

**Is this file what it claims to be?** Drop a photo or a PDF and ProofID reads its Content Credentials and digital signatures, looks for editing traces in the metadata and the pixels, and checks a public registry of signed files. Then it stamps a verdict on the case file and shows you why.

Everything runs in your browser. Nothing is uploaded.

**Web app:** https://zetatg.github.io/proofid/ · **CLI:** `pip install -e ".[pixels]"`

![ProofID case file for an edited photo](docs/screenshot.jpg)

## What it checks

| Exhibit | What ProofID looks at |
|---|---|
| **Content Credentials (C2PA)** | Finds the manifest in JPEG (APP11) and PNG (`caBX`), verifies the COSE signature and certificate, re-hashes the image and every statement, and reads the history: which camera or app made it, edits, ingredients, author, and whether it says *made by AI*. |
| **Digital signatures (PDF)** | Every signature field: verifies the CMS signature, checks that the signed bytes are unchanged, walks the certificate chain, and notices content added after signing. Kazakh/Russian **GOST** signatures (eGov, NCALayer) are detected and reported as not checkable here. |
| **Metadata** | EXIF, XMP and PNG text: editing software, Photoshop history, composites built from other files, re-saves, resizing, a **cropped photo whose embedded thumbnail still has the old shape**, odd dates, and AI generator traces (Stable Diffusion `parameters`, ComfyUI workflows, IPTC *trainedAlgorithmicMedia*). |
| **Pixels** | JPEG quality from the quantization tables, a **clone search** for a patch copied inside the same picture, and an **error level** view to judge by eye. |
| **Proofs and registry** | A `.proof` dropped next to the file, and the public registry (`docs/registry/registry.json`), matched by SHA-256. |

## Verdicts

| Stamp | Meaning |
|---|---|
| **VERIFIED** | A valid signature, credential or registered proof covers this exact file, and nothing contradicts it. |
| **ALTERED** | Something signed this file, but the file no longer matches it. |
| **AI-GENERATED** | The file itself says an AI generator made it. |
| **SUSPICIOUS** | No valid signature and signs of editing, or a valid signature with warnings (like bytes added after it). |
| **UNSIGNED** | Nothing vouches for the file either way. That's normal for most files. |

A verdict is evidence, not a ruling. Every one comes with its reasons.

## Sign your own files

Make a key once (in the **Sign** tab or with `proofid keygen`), then sign any file: a photo, a diploma, a contract. The `.proof` records the file's SHA-256, your name, the time and an optional note, signed with Ed25519. Anyone can drop the file and its proof on the Verify page.

To **publish** a proof so the file verifies on its own:

```sh
proofid registry add photo.jpg.proof      # adds it (and you, as a signer) to docs/registry/registry.json
git commit -am "Register photo.jpg" && git push
```

Keys are interchangeable between the browser and the CLI. Exported keys are locked with a passphrase (PBKDF2-SHA256, AES-256-GCM).

## Command line

```sh
pip install -e ".[pixels]"                # Pillow is optional: it adds the clone search and ELA
proofid check photo.jpg                   # verdict + reasons + details
proofid check diploma.pdf --json
proofid check photo.jpg --proof photo.jpg.proof --registry https://zetatg.github.io/proofid/registry/registry.json
proofid keygen --name "Akylbek Turmakov"
proofid sign photo.jpg --key akylbek-turmakov.proofkey --note "Original, Almaty"
proofid verify photo.jpg photo.jpg.proof
proofid registry list
```

`check` exits with 0 VERIFIED, 1 ALTERED, 2 SUSPICIOUS or AI-GENERATED, 3 UNSIGNED, so it fits in scripts.

## `.proof` format

```json
{
  "proofid": 1,
  "file": { "name": "photo.jpg", "size": 32751, "sha256": "f495…" },
  "signer": { "name": "Akylbek Turmakov", "key": "<Ed25519 public key, base64url>", "id": "<first 16 hex of sha256(key)>" },
  "signed_at": "2026-12-07T09:00:00Z",
  "note": "Original, Almaty",
  "sig": "<Ed25519 over 'proofid-v1\\n' + canonical JSON of everything except sig>"
}
```

## Limits (read these)

- **No official trust list.** ProofID proves a credential or PDF signature is intact and shows who the certificate names. It doesn't check that certificate against the C2PA trust list or Adobe's AATL, so read the signer's name.
- **GOST signatures** (Kazakhstan eGov / NCA) can't be verified in a browser. Use NCALayer or ezSigner for those; ProofID tells you when that's the case.
- **Clone search** only finds a patch copied within the same picture, only in textured areas, and works on a 480 px preview. It misses smooth sky and anything pasted from another photo. It's tuned to stay quiet rather than cry wolf.
- **Error levels** are shown, never judged. They mislead too often.
- **Missing metadata proves nothing.** Messengers and social networks strip it, and anyone can write fake EXIF.
- The registry proves *who registered* a file's fingerprint, not that the content is true.
- My C2PA reader and the test files are my own. Try real Content Credentials files too (for example from https://contentcredentials.org/verify) and open an issue if one reads wrong.

## Development

```sh
python tests/make_fixtures.py   # test PKI, C2PA/PDF/EXIF fixtures (needs openssl + Pillow)
python tests/make_parity.py     # Python results the JS must match
python -m unittest discover -s tests -v
node --test tests/*.test.mjs
```

The Python package (`proofid/`) and the browser modules (`docs/*.js`) implement the same checks and give byte-identical reports; the tests compare them on every fixture. The C2PA and PDF code is independently checked with OpenSSL and the `cryptography` package. The EXIF reader comes from [geotrace](https://github.com/zetatg/geotrace).

Fonts: Bitter, Source Sans 3 and Anonymous Pro, under the SIL Open Font License (`docs/fonts/OFL.txt`).

## Contributors

- [zetatg](https://github.com/zetatg)
- [dshikiy](https://github.com/dshikiy)

## License

MIT
