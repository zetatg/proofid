"""Metadata forensics: EXIF, XMP and PNG text, turned into plain-language flags.

docs/meta.js mirrors this file; tests check both give the same report.
"""
from __future__ import annotations

import datetime
import re
import struct
import time

from . import exif, pixels

EDITORS = re.compile(r"photoshop|lightroom|gimp|snapseed|picsart|vsco|canva|affinity|capture one|darktable|luminar|"
                     r"facetune|pixelmator|polarr|meitu|photopea|pixlr|paint\.net|fotor|remini|faceapp|picmonkey", re.I)
AI_TOOLS = re.compile(r"midjourney|niji|dall[·\- ]?e|stable ?diffusion|sdxl|firefly|imagen|novelai|comfyui|"
                      r"automatic1111|invokeai|leonardo\.ai|ideogram|flux\.1|gpt-image|chatgpt", re.I)
AI_SOURCE = re.compile(r"trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|compositeSynthetic")
AI_PNG_KEYS = ("parameters", "prompt", "workflow", "sd-metadata", "invokeai_metadata", "dream")


def _when(t):
    m = re.match(r"^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)(?::(\d\d))?", t or "")
    if not m:
        return None
    y, mo, d, h, mi = (int(x) for x in m.groups()[:5])
    s = int(m.group(6) or 0)
    try:
        return datetime.datetime(y, mo, d, h, mi, s, tzinfo=datetime.timezone.utc).timestamp(), y
    except ValueError:
        return None


def jpeg_size(b):
    """(width, height) from the SOF marker, or None."""
    if not b or b[:2] != b"\xff\xd8":
        return None
    i = 2
    while i + 9 < len(b):
        if b[i] != 0xFF:
            return None
        m, ln = b[i + 1], struct.unpack_from(">H", b, i + 2)[0]
        if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
            h, w = struct.unpack_from(">HH", b, i + 5)
            return w, h
        if m in (0xDA, 0xD9):
            return None
        i += 2 + ln
    return None


def image_size(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n" and b[12:16] == b"IHDR":
        return struct.unpack_from(">II", b, 16)
    return jpeg_size(b)


def png_text(b):
    """{keyword: text} from tEXt/iTXt chunks (compressed text is listed with an empty value)."""
    out = {}
    if b[:8] != b"\x89PNG\r\n\x1a\n":
        return out
    i = 8
    while i + 8 <= len(b):
        ln, typ = struct.unpack_from(">I4s", b, i)
        d = b[i + 8:i + 8 + ln]
        if typ in (b"tEXt", b"zTXt", b"iTXt") and b"\x00" in d:
            key, rest = d.split(b"\x00", 1)
            key = key.decode("latin-1")
            val = ""
            if typ == b"tEXt":
                val = rest.decode("latin-1")
            elif typ == b"iTXt" and len(rest) >= 2 and rest[0] == 0:
                parts = rest[2:].split(b"\x00", 2)
                val = parts[2].decode("utf-8", "replace") if len(parts) == 3 else ""
            if key != "XML:com.adobe.xmp":
                out[key] = val[:4000]
        if typ == b"IEND":
            break
        i += 12 + ln
    return out


def xmp_packet(b):
    s = b.find(b"<x:xmpmeta")
    if s < 0:
        return None
    e = b.find(b"</x:xmpmeta>", s)
    return b[s:e + 12].decode("utf-8", "replace") if e > 0 else None


def _field(x, name):
    m = re.search(name + r'="([^"]*)"', x) or re.search("<" + name + r">([^<]*)</" + name + ">", x)
    if m:
        return m.group(1).strip()
    m = re.search("<" + name + r">\s*<rdf:Alt>\s*<rdf:li[^>]*>([^<]*)</rdf:li>", x)
    return m.group(1).strip() if m else None


def xmp(b):
    x = xmp_packet(b)
    if not x:
        return None
    agents = []
    for a in re.findall(r'stEvt:softwareAgent="([^"]*)"', x) + re.findall(r"<stEvt:softwareAgent>([^<]*)<", x):
        a = a.strip()
        if a and a not in agents:
            agents.append(a)
    anc = re.search(r"<photoshop:DocumentAncestors>(.*?)</photoshop:DocumentAncestors>", x, re.S)
    return {"creator_tool": _field(x, "xmp:CreatorTool"), "create_date": _field(x, "xmp:CreateDate"),
            "modify_date": _field(x, "xmp:ModifyDate"), "source_type": _field(x, "Iptc4xmpExt:DigitalSourceType"),
            "history": agents, "ancestors": len(re.findall(r"<rdf:li", anc.group(1))) if anc else 0}


def inspect(b, now=None):
    """Full metadata report for an image's bytes."""
    now = time.time() if now is None else now
    ex = exif.read(b)
    thumb = ex.pop("_thumb", None)
    size = image_size(b)
    xm, text, jr = xmp(b), png_text(b), pixels.jpeg_report(b)
    flags = []

    def flag(code, level, msg):
        flags.append({"code": code, "level": level, "text": msg})

    tools = [t for t in [ex.get("software"), xm and xm["creator_tool"]] + (xm["history"] if xm else []) if t]
    ai = next((t for t in tools if AI_TOOLS.search(t)), None)
    if not ai:
        ai = next((f"{k} text chunk" for k in text if k.lower() in AI_PNG_KEYS), None)
    if not ai:
        ai = next((f"{k}: {v[:60]}" for k, v in text.items() if AI_TOOLS.search(v[:2000])), None)
    if not ai and xm and xm["source_type"] and AI_SOURCE.search(xm["source_type"]):
        ai = "IPTC source type " + xm["source_type"].rsplit("/", 1)[-1]
    if ai:
        flag("ai", "high", f"AI generator traces: {ai}")
    ed = next((t for t in tools if EDITORS.search(t)), None)
    if ed:
        flag("edited", "medium", f"Edited in {ed}")
    if xm and xm["ancestors"]:
        flag("composite", "medium", f"Built from other images: the file lists {xm['ancestors']} source document(s)")
    tw, mw = _when(ex.get("taken")), _when(ex.get("modified"))
    if tw and mw and abs(mw[0] - tw[0]) > 60:
        flag("resaved", "low", f"Saved again at {ex['modified']}, after it was taken at {ex['taken']}")
    if size and ex.get("width") and ex.get("height"):
        w, h = size
        if (w, h) not in ((ex["width"], ex["height"]), (ex["height"], ex["width"])):
            flag("resized", "low", f"Camera recorded {ex['width']}x{ex['height']}, the file is {w}x{h}")
    ts = jpeg_size(thumb) if thumb else None
    if ts and size and ts[1] and size[1]:
        a, r1, r2 = ts[0] / ts[1], size[0] / size[1], size[1] / size[0]
        if min(abs(a - r1) / r1, abs(a - r2) / r2) > 0.06:
            flag("thumbnail", "high", "The embedded thumbnail has a different shape from the image: it was cropped "
                                      "after capture, and the thumbnail may still show the original")
    if jr and jr["standard_tables"] and ex.get("make") and not ex.get("software"):
        flag("reencoded", "low", f"Camera tags from {ex['make']}, but generic libjpeg tables at quality "
                                 f"{jr['quality']}: the file may have been re-saved by software that kept the tags")
    if tw and (tw[1] < 1995 or tw[0] > now + 86400):
        flag("odd-date", "low", f"Unusual capture date {ex['taken']}: the clock was wrong or the date was edited")
    camera = any(ex.get(k) for k in ("make", "model", "taken"))
    if not camera and not xm and not text:
        flag("none", "info", "No camera metadata. Normal for screenshots, messenger downloads and exports; "
                             "it neither proves nor disproves anything")
    return {"format": ex.get("format"), "pixels": list(size) if size else None,
            "exif": {k: v for k, v in ex.items() if k != "format"}, "xmp": xm, "text": text, "jpeg": jr,
            "thumbnail": list(ts) if ts else None, "flags": flags}
