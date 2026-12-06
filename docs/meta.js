// Metadata forensics: mirrors proofid/meta.py.
import { readWithThumb } from "./exif.js";
import { jpegReport } from "./pixels.js";

const EDITORS = /photoshop|lightroom|gimp|snapseed|picsart|vsco|canva|affinity|capture one|darktable|luminar|facetune|pixelmator|polarr|meitu|photopea|pixlr|paint\.net|fotor|remini|faceapp|picmonkey/i;
const AI_TOOLS = /midjourney|niji|dall[·\- ]?e|stable ?diffusion|sdxl|firefly|imagen|novelai|comfyui|automatic1111|invokeai|leonardo\.ai|ideogram|flux\.1|gpt-image|chatgpt/i;
const AI_SOURCE = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|compositeSynthetic/;
const AI_PNG_KEYS = ["parameters", "prompt", "workflow", "sd-metadata", "invokeai_metadata", "dream"];
const latin1 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const utf8 = (b) => new TextDecoder("utf-8").decode(b);
const be32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];

export function indexOf(b, needle, from = 0) {
  const n = typeof needle === "string" ? [...needle].map((c) => c.charCodeAt(0)) : needle;
  outer: for (let i = from; i <= b.length - n.length; i++) { for (let k = 0; k < n.length; k++) if (b[i + k] !== n[k]) continue outer; return i; }
  return -1;
}
function when(t) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)(?::(\d\d))?/.exec(t || "");
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => +(x || 0));
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  if (new Date(ms).getUTCDate() !== d) return null; // same as Python: no Feb 30
  return [ms / 1000, y];
}
export function jpegSize(b) {
  if (!b || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1], ln = (b[i + 2] << 8) + b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) + b[i + 8], (b[i + 5] << 8) + b[i + 6]];
    if (m === 0xda || m === 0xd9) return null;
    i += 2 + ln;
  }
  return null;
}
const isPng = (b) => b.length > 24 && latin1(b.subarray(0, 8)) === "\x89PNG\r\n\x1a\n";
export const imageSize = (b) => (isPng(b) && latin1(b.subarray(12, 16)) === "IHDR" ? [be32(b, 16), be32(b, 20)] : jpegSize(b));

export function pngText(b) {
  const out = {};
  if (!isPng(b)) return out;
  let i = 8;
  while (i + 8 <= b.length) {
    const ln = be32(b, i), typ = latin1(b.subarray(i + 4, i + 8)), d = b.subarray(i + 8, i + 8 + ln);
    const z = d.indexOf(0);
    if ((typ === "tEXt" || typ === "zTXt" || typ === "iTXt") && z >= 0) {
      const key = latin1(d.subarray(0, z)), rest = d.subarray(z + 1);
      let val = "";
      if (typ === "tEXt") val = latin1(rest);
      else if (typ === "iTXt" && rest.length >= 2 && rest[0] === 0) {
        const p = rest.subarray(2), a = p.indexOf(0), c = a >= 0 ? p.indexOf(0, a + 1) : -1;
        val = c >= 0 ? utf8(p.subarray(c + 1)) : "";
      }
      if (key !== "XML:com.adobe.xmp") out[key] = val.slice(0, 4000);
    }
    if (typ === "IEND") break;
    i += 12 + ln;
  }
  return out;
}
export function xmpPacket(b) {
  const s = indexOf(b, "<x:xmpmeta");
  if (s < 0) return null;
  const e = indexOf(b, "</x:xmpmeta>", s);
  return e > 0 ? utf8(b.subarray(s, e + 12)) : null;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function field(x, name) {
  const n = esc(name);
  let m = new RegExp(n + '="([^"]*)"').exec(x) || new RegExp("<" + n + ">([^<]*)</" + n + ">").exec(x);
  if (m) return m[1].trim();
  m = new RegExp("<" + n + ">\\s*<rdf:Alt>\\s*<rdf:li[^>]*>([^<]*)</rdf:li>").exec(x);
  return m ? m[1].trim() : null;
}
export function xmp(b) {
  const x = xmpPacket(b);
  if (!x) return null;
  const agents = [];
  for (const a of [...[...x.matchAll(/stEvt:softwareAgent="([^"]*)"/g)].map((m) => m[1]), ...[...x.matchAll(/<stEvt:softwareAgent>([^<]*)</g)].map((m) => m[1])]) {
    const t = a.trim(); if (t && !agents.includes(t)) agents.push(t);
  }
  const anc = /<photoshop:DocumentAncestors>([\s\S]*?)<\/photoshop:DocumentAncestors>/.exec(x);
  return { creator_tool: field(x, "xmp:CreatorTool"), create_date: field(x, "xmp:CreateDate"), modify_date: field(x, "xmp:ModifyDate"),
    source_type: field(x, "Iptc4xmpExt:DigitalSourceType"), history: agents, ancestors: anc ? (anc[1].match(/<rdf:li/g) || []).length : 0 };
}

export function inspect(b, now = Date.now() / 1000) {
  const [ex, thumb] = readWithThumb(b);
  delete ex.thumbnail; if (thumb) ex.thumbnail = true;
  const size = imageSize(b), xm = xmp(b), text = pngText(b), jr = jpegReport(b), flags = [];
  const flag = (code, level, t) => flags.push({ code, level, text: t });
  const tools = [ex.software, xm && xm.creator_tool, ...(xm ? xm.history : [])].filter(Boolean);
  let ai = tools.find((t) => AI_TOOLS.test(t)) || null;
  if (!ai) { const k = Object.keys(text).find((k) => AI_PNG_KEYS.includes(k.toLowerCase())); if (k) ai = `${k} text chunk`; }
  if (!ai) { const e = Object.entries(text).find(([, v]) => AI_TOOLS.test(v.slice(0, 2000))); if (e) ai = `${e[0]}: ${e[1].slice(0, 60)}`; }
  if (!ai && xm && xm.source_type && AI_SOURCE.test(xm.source_type)) ai = "IPTC source type " + xm.source_type.split("/").pop();
  if (ai) flag("ai", "high", `AI generator traces: ${ai}`);
  const ed = tools.find((t) => EDITORS.test(t));
  if (ed) flag("edited", "medium", `Edited in ${ed}`);
  if (xm && xm.ancestors) flag("composite", "medium", `Built from other images: the file lists ${xm.ancestors} source document(s)`);
  const tw = when(ex.taken), mw = when(ex.modified);
  if (tw && mw && Math.abs(mw[0] - tw[0]) > 60) flag("resaved", "low", `Saved again at ${ex.modified}, after it was taken at ${ex.taken}`);
  if (size && ex.width && ex.height) {
    const [w, h] = size;
    if (!((w === ex.width && h === ex.height) || (w === ex.height && h === ex.width))) flag("resized", "low", `Camera recorded ${ex.width}x${ex.height}, the file is ${w}x${h}`);
  }
  const ts = thumb ? jpegSize(thumb) : null;
  if (ts && size && ts[1] && size[1]) {
    const a = ts[0] / ts[1], r1 = size[0] / size[1], r2 = size[1] / size[0];
    if (Math.min(Math.abs(a - r1) / r1, Math.abs(a - r2) / r2) > 0.06)
      flag("thumbnail", "high", "The embedded thumbnail has a different shape from the image: it was cropped after capture, and the thumbnail may still show the original");
  }
  if (jr && jr.standard_tables && ex.make && !ex.software)
    flag("reencoded", "low", `Camera tags from ${ex.make}, but generic libjpeg tables at quality ${jr.quality}: the file may have been re-saved by software that kept the tags`);
  if (tw && (tw[1] < 1995 || tw[0] > now + 86400)) flag("odd-date", "low", `Unusual capture date ${ex.taken}: the clock was wrong or the date was edited`);
  const camera = ["make", "model", "taken"].some((k) => ex[k]);
  if (!camera && !xm && !Object.keys(text).length) flag("none", "info", "No camera metadata. Normal for screenshots, messenger downloads and exports; it neither proves nor disproves anything");
  const exo = { ...ex }; delete exo.format;
  return { format: ex.format, pixels: size, exif: exo, xmp: xm, text, jpeg: jr, thumbnail: ts, flags, _thumb: thumb };
}
