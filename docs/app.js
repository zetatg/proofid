// ProofID web app. One UI for phones and desktops: check.js, proof.js and pixels.js do the checking.
// Helpers G(), ft(), chip(), segs(), hr(), row() and the icons and logos come from the v9 design file.
import { check, verdict } from "./check.js";
import * as P from "./proof.js";
import { tr, setLang, getLang } from "./i18n.js";
import { copymove, elaStats, loadImage, toGray, ela as elaImage } from "./pixels.js";

const root = document.getElementById("m");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const size = (n) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${(n / 1024).toFixed(0)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`);
const store = {
  get: (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const readBytes = async (f) => new Uint8Array(await f.arrayBuffer());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function download(name, data, type = "application/json") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------- design helpers (from proofid_mobile_v9.html) ----------
const LOGO = {"d": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-123 -1683 7574 1827\" role=\"img\" aria-label=\"ProofID\"><path transform=\"translate(0.0 0) scale(1 -1)\" d=\"M116 0H469V465H716C1058 465 1269 668 1269 975C1269 1280 1062 1490 726 1490H116ZM469 744V1204H651C817 1204 903 1115 903 975C903 837 817 744 652 744Z\" fill=\"#F5F4FA\"/><path transform=\"translate(1283.8 0) scale(1 -1)\" d=\"M115 0H464V610C464 744 559 834 688 834C730 834 793 827 826 816V1120C797 1127 760 1132 727 1132C604 1132 506 1061 466 914H454V1118H115Z\" fill=\"#F5F4FA\"/><circle cx=\"2726.1\" cy=\"-555.5\" r=\"576.5\" fill=\"#F5F4FA\"/><path d=\"M2402.2 -706.6A357.4 357.4 0 0 1 2633.6 -900.8\" fill=\"none\" stroke=\"#13121B\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><circle cx=\"3942.9\" cy=\"-555.5\" r=\"576.5\" fill=\"#F5F4FA\"/><path d=\"M3619.0 -706.6A357.4 357.4 0 0 1 3850.4 -900.8\" fill=\"none\" stroke=\"#13121B\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><path d=\"M3222.0 -699.6Q3334.5 -901.4 3447.0 -699.6\" fill=\"none\" stroke=\"#F5F4FA\" stroke-width=\"115.3\" stroke-linecap=\"round\"/><path transform=\"translate(4526.2 0) scale(1 -1)\" d=\"M779 1118H555V1181C555 1247 583 1287 666 1287C701 1287 741 1280 767 1273L823 1528C782 1540 687 1560 588 1560C364 1560 208 1434 208 1178V1118H20V859H208V0H555V859H779Z\" fill=\"#F5F4FA\"/><path transform=\"translate(5314.0 0) scale(1 -1)\" d=\"M469 1490H116V0H469Z\" fill=\"#A594FF\"/><path transform=\"translate(5847.8 0) scale(1 -1)\" d=\"M664 0C1117 0 1397 280 1397 745C1397 1210 1117 1490 664 1490H116V0ZM469 302V1188H644C905 1188 1044 1068 1044 745C1044 422 905 302 649 302Z\" fill=\"#A594FF\"/></svg>", "l": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-123 -1683 7574 1827\" role=\"img\" aria-label=\"ProofID\"><path transform=\"translate(0.0 0) scale(1 -1)\" d=\"M116 0H469V465H716C1058 465 1269 668 1269 975C1269 1280 1062 1490 726 1490H116ZM469 744V1204H651C817 1204 903 1115 903 975C903 837 817 744 652 744Z\" fill=\"#14121F\"/><path transform=\"translate(1283.8 0) scale(1 -1)\" d=\"M115 0H464V610C464 744 559 834 688 834C730 834 793 827 826 816V1120C797 1127 760 1132 727 1132C604 1132 506 1061 466 914H454V1118H115Z\" fill=\"#14121F\"/><circle cx=\"2726.1\" cy=\"-555.5\" r=\"576.5\" fill=\"#14121F\"/><path d=\"M2402.2 -706.6A357.4 357.4 0 0 1 2633.6 -900.8\" fill=\"none\" stroke=\"#F6F5FB\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><circle cx=\"3942.9\" cy=\"-555.5\" r=\"576.5\" fill=\"#14121F\"/><path d=\"M3619.0 -706.6A357.4 357.4 0 0 1 3850.4 -900.8\" fill=\"none\" stroke=\"#F6F5FB\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><path d=\"M3222.0 -699.6Q3334.5 -901.4 3447.0 -699.6\" fill=\"none\" stroke=\"#14121F\" stroke-width=\"115.3\" stroke-linecap=\"round\"/><path transform=\"translate(4526.2 0) scale(1 -1)\" d=\"M779 1118H555V1181C555 1247 583 1287 666 1287C701 1287 741 1280 767 1273L823 1528C782 1540 687 1560 588 1560C364 1560 208 1434 208 1178V1118H20V859H208V0H555V859H779Z\" fill=\"#14121F\"/><path transform=\"translate(5314.0 0) scale(1 -1)\" d=\"M469 1490H116V0H469Z\" fill=\"#6A4DF4\"/><path transform=\"translate(5847.8 0) scale(1 -1)\" d=\"M664 0C1117 0 1397 280 1397 745C1397 1210 1117 1490 664 1490H116V0ZM469 302V1188H644C905 1188 1044 1068 1044 745C1044 422 905 302 649 302Z\" fill=\"#6A4DF4\"/></svg>", "w": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-123 -1683 7574 1827\" role=\"img\" aria-label=\"ProofID\"><path transform=\"translate(0.0 0) scale(1 -1)\" d=\"M116 0H469V465H716C1058 465 1269 668 1269 975C1269 1280 1062 1490 726 1490H116ZM469 744V1204H651C817 1204 903 1115 903 975C903 837 817 744 652 744Z\" fill=\"#FFFFFF\"/><path transform=\"translate(1283.8 0) scale(1 -1)\" d=\"M115 0H464V610C464 744 559 834 688 834C730 834 793 827 826 816V1120C797 1127 760 1132 727 1132C604 1132 506 1061 466 914H454V1118H115Z\" fill=\"#FFFFFF\"/><circle cx=\"2726.1\" cy=\"-555.5\" r=\"576.5\" fill=\"#FFFFFF\"/><path d=\"M2402.2 -706.6A357.4 357.4 0 0 1 2633.6 -900.8\" fill=\"none\" stroke=\"#2E1785\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><circle cx=\"3942.9\" cy=\"-555.5\" r=\"576.5\" fill=\"#FFFFFF\"/><path d=\"M3619.0 -706.6A357.4 357.4 0 0 1 3850.4 -900.8\" fill=\"none\" stroke=\"#2E1785\" stroke-width=\"74.9\" stroke-linecap=\"round\"/><path d=\"M3222.0 -699.6Q3334.5 -901.4 3447.0 -699.6\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"115.3\" stroke-linecap=\"round\"/><path transform=\"translate(4526.2 0) scale(1 -1)\" d=\"M779 1118H555V1181C555 1247 583 1287 666 1287C701 1287 741 1280 767 1273L823 1528C782 1540 687 1560 588 1560C364 1560 208 1434 208 1178V1118H20V859H208V0H555V859H779Z\" fill=\"#FFFFFF\"/><path transform=\"translate(5314.0 0) scale(1 -1)\" d=\"M469 1490H116V0H469Z\" fill=\"#FFFFFF\"/><path transform=\"translate(5847.8 0) scale(1 -1)\" d=\"M664 0C1117 0 1397 280 1397 745C1397 1210 1117 1490 664 1490H116V0ZM469 302V1188H644C905 1188 1044 1068 1044 745C1044 422 905 302 649 302Z\" fill=\"#FFFFFF\"/></svg>"};
const I={
upload:'<path d="M12 16V5"/><path d="M7 9l5-5 5 5"/><path d="M5 19h14"/>',
file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
qr:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3h-3zM20 14v6h-4"/>',
link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
pen:'<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
shield:'<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
x:'<path d="M7 7l10 10M17 7L7 17"/>',
flash:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
share:'<path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/>',
chev:'<path d="M9 6l6 6-6 6"/>',
back:'<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
down:'<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>',
filter:'<path d="M4 7h16M7 12h10M10 17h4"/>',
wifi:'<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M12 20h.01"/><path d="M3 3l18 18"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
bell:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>',
copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
text:'<path d="M4 7V5h11v2M9.5 5v14M7 19h5"/><path d="M14 12h6M17 12v7"/>',
moon:'<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
card:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/>',
eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
face:'<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9.5v1M15 9.5v1M12 10v3h-1M9.5 15.5c1.4 1 3.6 1 5 0"/>',
grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17v.2"/>',
more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
scan:'<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M4 12h16"/>',
note:'<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/>',
};
I.sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
const ic = (n, s = 22, w = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const SV = "B";
const G = (k, s = 22) => {
  const w = s <= 16 ? 2.3 : s <= 24 ? 2 : 1.8, col = `var(--${k})`;
  const solid = SV === "C" && k !== "ok" && k !== "none";
  const st = solid ? `style="fill:${col};stroke:${col}" stroke-width="${w}" stroke-linejoin="round"` : `fill="none" style="stroke:${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  const mk = solid ? `fill="none" style="stroke:var(--mk)" stroke-width="${w + 0.3}" stroke-linecap="round"` : `fill="none" style="stroke:${col}" stroke-width="${w}" stroke-linecap="round"`;
  let p;
  if (k === "ok") p = `<circle cx="12" cy="12" r="9.2" fill="none" style="stroke:${col}" stroke-width="${w}"/><path d="M8.3 12.4l2.5 2.5 4.9-5.1" fill="none" style="stroke:${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  else if (k === "warn") p = `<path d="M10.3 4.6a2 2 0 0 1 3.4 0l7 12.2a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3z" ${st}/><path d="M12 9.6v3.8M12 16.6v.1" ${mk}/>`;
  else if (k === "bad") p = `<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" ${st}/><path d="M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4" ${mk}/>`;
  else p = `<circle cx="12" cy="12" r="9.2" fill="none" style="stroke:${col}" stroke-width="${w}" stroke-dasharray="${SV === "B" ? "3 3.2" : "none"}"/><path d="M8.6 12h6.8" fill="none" style="stroke:${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
};
const PDFT = `<svg width="100%" height="100%" viewBox="0 0 88 96"><rect width="88" height="96" fill="#FBFAFF"/><rect x="14" y="16" width="40" height="6" rx="3" fill="#6A4DF4"/><rect x="14" y="30" width="60" height="4" rx="2" fill="#D9D6E6"/><rect x="14" y="40" width="54" height="4" rx="2" fill="#D9D6E6"/><rect x="14" y="50" width="58" height="4" rx="2" fill="#D9D6E6"/><path d="M16 76c6-10 9 4 14-3s6 6 11 0 6-4 9-1" fill="none" stroke="#14121F" stroke-width="2" stroke-linecap="round"/><rect x="14" y="82" width="30" height="2" rx="1" fill="#D9D6E6"/></svg>`;
const thumb = (v, k) => {
  const inner = v.url ? `<img src="${v.url}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
    : v.r.file.kind === "pdf" ? PDFT
    : `<span style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--tb);color:var(--tbx)">${ic("image", 30, 1.7)}</span>`;
  return `<div style="position:relative;width:80px;height:88px;margin:0 auto"><div style="width:80px;height:88px;border-radius:22px;overflow:hidden;box-shadow:0 12px 28px rgba(0,0,0,.28),0 0 0 1px var(--line)">${inner}</div><span style="position:absolute;right:-12px;bottom:-10px;width:38px;height:38px;border-radius:19px;background:var(--s1);box-shadow:0 0 0 4px var(--${k}b);display:flex;align-items:center;justify-content:center">${G(k, 24)}</span></div>`;
};
const WORD = { ok: "Passed", warn: "Unclear", bad: "Failed", none: "None" };
const chip = (k, w) => `<span class="chip ${k}">${G(k, 15)}${w || WORD[k]}</span>`;
const segs = (a, h) => `<div class="segs">${a.map((k) => `<i style="${h ? `height:${h}px;` : ""}background:${k === "idle" ? "var(--s3)" : k === "acc" ? "var(--acc)" : `var(--${k})`}"></i>`).join("")}</div>`;
const logo = (h) => `<div class="lgo">${LOGO.d.replace("<svg ", `<svg class="d" style="height:${h}px;width:auto" `)}${LOGO.l.replace("<svg ", `<svg class="l" style="height:${h}px;width:auto" `)}</div>`;
const cb = (n, go, cls, st, label) => `<button type="button" class="cb ${cls || ""}" ${go ? `data-go="${go}"` : ""} ${st ? `style="${st}"` : ""} aria-label="${esc(label || n)}">${n.length <= 3 && !I[n] ? esc(n) : ic(n, 21, 1.9)}</button>`;
const hdr = (back, title, right) => `<div class="hdr">${back === null ? '<div style="width:46px"></div>' : `<button type="button" class="cb" data-back="${back}" aria-label="Back">${ic("back", 21, 1.9)}</button>`}<div class="tt">${title || ""}</div><div class="sp"></div>${right || '<div style="width:46px"></div>'}</div>`;
const rootTop = (left, right) => `<div class="hdr root" style="gap:8px">${left}<div class="sp"></div>${right || ""}</div>`;
const isSq = (l) => l.startsWith('<span class="sq') || l.startsWith('<span class="ci') || l.startsWith('<span class="doc');
const row = (left, t, s, v, vc, chev, go) => `<div class="row ${left ? (isSq(left) ? "ic" : "g") : ""}" ${go ? `data-go="${go}" role="button" tabindex="0"` : ""}>${left || ""}<div class="m"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</div>${v ? `<div class="v ${vc || ""}">${v}</div>` : ""}${chev ? `<span class="ch">${ic("chev", 18, 2.2)}</span>` : ""}</div>`;
const L = (...r) => `<div class="list">${r.filter(Boolean).join("")}</div>`;
const h2 = (t, x, go, c) => `<div class="h2">${t}${c ? `<span class="c">(${c})</span>` : ""}${x ? `<span class="x" ${go ? `data-go="${go}" role="button" tabindex="0"` : ""}>${x}</span>` : ""}</div>`;
const sec = (t) => `<div class="sec">${t}</div>`;
const sq = (c, inner, r) => `<span class="sq ${c ? "k-" + c : ""} ${r ? "r" : ""}">${I[inner] ? ic(inner, 21, 1.9) : inner}</span>`;
const DOCC = { PDF: ["--tb", "--tbx"], JPG: ["--tv", "--tvx"], PNG: ["--tg", "--tgx"], DOC: ["--tg", "--tgx"] };
const ft = (e) => { const c = DOCC[e] || DOCC.DOC; return `<span class="doc" style="width:46px;height:46px;flex:none;display:flex;align-items:center;justify-content:center"><svg width="38" height="46" viewBox="0 0 38 46" aria-hidden="true"><path d="M6 1h18l13 13v25a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6z" style="fill:var(${c[0]})"/><path d="M24 1v8a5 5 0 0 0 5 5h8" style="fill:var(${c[1]});opacity:.35"/><text x="18.5" y="33" text-anchor="middle" font-family="Inter,sans-serif" font-size="${e.length > 3 ? 9 : 10.5}" font-weight="800" letter-spacing=".3" style="fill:var(${c[1]})">${esc(e)}</text></svg></span>`; };
const av = (e) => sq("v", esc(e), 1);
const hr = (k, t, s, right, go) => `<div class="hr ${k}" ${go ? `data-go="${go}" role="button" tabindex="0"` : ""}>${G(k, 24)}<div class="m"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</div>${right || ""}${go ? `<span class="ch">${ic("chev", 18, 2.2)}</span>` : ""}</div>`;
const prow = (icn, t, s, v, go, extra = "") => `<div class="prow" ${go ? `data-go="${go}" role="button" tabindex="0"` : ""} ${extra}><span class="o">${ic(icn, 21, 1.8)}</span><div class="m"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</div>${v ? `<span class="v">${v}</span>` : ""}<span class="ch">${ic("chev", 18, 2.2)}</span></div>`;
const radr = (t, on, act, s) => `<div class="row" ${act ? `data-a="${act}" role="radio" aria-checked="${!!on}" tabindex="0"` : ""}><div class="m"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</div><div class="rad ${on ? "on" : ""}"></div></div>`;
const btn = (t, go, cls, st, act) => `<button type="button" class="btn ${cls || ""}" ${go ? `data-go="${go}"` : ""} ${act ? `data-a="${act}"` : ""} ${st ? `style="${st}"` : ""}>${t}</button>`;
const foot = (h, r) => `<div class="foot ${r ? "r" : ""}">${h}</div>`;
const isl = (on) => `<div class="fade"></div><nav class="isl">${[["shield", "Verify", "verify"], ["clock", "History", "history"], ["pen", "Sign", "sign"], ["gear", "Settings", "settings"]].map((x, i) => `<div class="${i === on ? "on" : ""}" data-tab="${x[2]}" role="button" tabindex="0">${ic(x[0], 22, i === on ? 2.1 : 1.8)}<span>${x[1]}</span></div>`).join("")}</nav>`;
const glyphTile = (k, s) => `<span style="width:${s}px;height:${s}px;border-radius:${s / 2}px;background:var(--${k}s);box-shadow:inset 0 0 0 1px var(--${k}b);display:flex;align-items:center;justify-content:center;flex:none">${G(k, Math.round(s * 0.5))}</span>`;
const radar = (center, col) => {
  let a = "";
  [[66, 0.9, "0 120"], [94, 0.6, "90 140"], [122, 0.38, "160 200"], [150, 0.2, "30 260"]].forEach(([r, o, d]) => {
    a += `<circle cx="160" cy="160" r="${r}" fill="none" stroke="${col}" stroke-opacity="${o}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${d.split(" ")[1]} ${Math.round(2 * Math.PI * r - +d.split(" ")[1])}" stroke-dashoffset="${-d.split(" ")[0]}"/><circle cx="160" cy="160" r="${r}" fill="none" stroke="${col}" stroke-opacity=".08" stroke-width="1"/>`;
  });
  return `<div class="radar" style="position:relative;width:320px;max-width:100%;aspect-ratio:1;margin:0 auto"><svg width="100%" height="100%" viewBox="0 0 320 320" aria-hidden="true">${a}<circle cx="262" cy="96" r="5" fill="${col}"/><circle cx="58" cy="230" r="4" fill="${col}" opacity=".6"/></svg><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">${center}</div></div>`;
};
const vhero = (k, word, sub, seg, th) => `<div class="card" style="background:var(--${k}s);border-color:var(--${k}b);padding:22px 20px 20px;text-align:center;position:relative;overflow:hidden">
${th || `<div style="display:flex;justify-content:center">${glyphTile(k, 76)}</div>`}
<div style="font-size:36px;font-weight:800;letter-spacing:-1.2px;margin-top:${th ? 18 : 16}px">${word}</div><div style="font-size:15px;color:var(--tx2);margin-top:4px;font-weight:500;overflow-wrap:anywhere">${sub}</div>
${seg ? `<div style="margin-top:18px">${segs(seg)}</div>` : ""}</div>`;
const illo = (a, b, c, d) => `<div class="illo"><span style="background:var(--tv);color:var(--tvx)">${ic(a, 28, 1.8)}</span><span style="background:var(--tb);color:var(--tbx)">${ic(b, 28, 1.8)}</span><span style="background:var(--tt);color:var(--ttx)">${ic(c, 28, 1.8)}</span><span style="background:var(--ta);color:var(--tax)">${ic(d, 28, 1.8)}</span></div>`;
const tl = (items) => `<div class="card" style="padding:6px 18px">${items.map((x, i) => `<div style="display:flex;gap:16px"><div style="display:flex;flex-direction:column;align-items:center;padding-top:18px">${G(x[0], 26)}${i < items.length - 1 ? '<div style="flex:1;width:2px;background:var(--s3);margin-top:6px;border-radius:1px"></div>' : ""}</div><div style="padding:17px 0 ${i < items.length - 1 ? "16px" : "18px"};min-width:0"><div style="font-weight:700;font-size:16px;overflow-wrap:anywhere">${x[1]}</div>${x[2] ? `<div style="font-size:13.5px;color:var(--tx2);margin-top:3px;overflow-wrap:anywhere">${x[2]}</div>` : ""}${x[3] ? `<div style="margin-top:10px">${x[3]}</div>` : ""}</div></div>`).join("")}</div>`;
const stateF = (icn, k, t, p, b1, g1, b2, g2, back, extra = "") => `<div class="body">${hdr(back || "verify", "")}<div class="empty" style="padding-top:min(110px,10vh)"><span style="width:112px;height:112px;border-radius:36px;background:var(--${k === "g" ? "tg" : k});color:var(--${k === "g" ? "tgx" : k + "x"});display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 12px var(--s1)">${ic(icn, 48, 1.6)}</span><h3 style="margin-top:34px">${t}</h3><p>${p}</p>${extra}</div></div>${foot(btn(b1, g1) + (b2 ? btn(b2, g2, "t") : ""))}`;
const kvr = (a, b, c) => `<div class="kv"><span>${a}</span><b ${c ? `style="color:${c}"` : ""}>${b}</b></div>`;
const call = (b, p, icn = "info") => `<div class="call" style="margin-top:12px"><b>${b}</b><p>${p}</p><span class="x">${ic(icn, 18, 2)}</span></div>`;
const note = (t) => `<p class="note">${t}</p>`;

// ---------- state ----------
const S = {
  arg: {}, caseN: 0, view: null, pending: null, cleanup: [],
  key: null, kid: "", pendingKey: null, signFile: null, signed: null,
  hist: store.get("proofid.m.history", []), signedList: store.get("proofid.m.signed", []), links: store.get("proofid.m.links", []),
  histQ: "", histF: 0, regQ: "", regF: 0, metaTab: 0, linkVal: "", badLink: "", unsupported: "", sigI: 0, regI: 0,
};
try { S.key = JSON.parse(localStorage.getItem("proofid.key")); } catch { S.key = null; }
const blobs = new Map(); // sha256 -> {blob, url, heat, thumbUrl}, for files opened in this session
let registryP = null;
const loadRegistry = () => (registryP ||= fetch("registry/registry.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const hasBD = "BarcodeDetector" in window;
let edOk = null;
const ed25519 = async () => (edOk ??= crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign"]).then(() => true, () => false));
const initials = (n) => (String(n || "").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "ID");
const extOf = (name, fmt) => { const e = (fmt || String(name).split(".").pop() || "").toUpperCase(); return e === "JPEG" ? "JPG" : e.slice(0, 4) || "DOC"; };
const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? String(iso || "") : d.toLocaleDateString(getLang() === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "short", year: "numeric" }); };
const fmtTime = (iso) => new Date(iso).toLocaleTimeString(getLang() === "ru" ? "ru-RU" : "en-GB", { hour: "2-digit", minute: "2-digit" });
const short = (h) => (h ? `${h.slice(0, 4)}…${h.slice(-4)}` : "");

// ---------- theme ----------
const theme = () => (document.documentElement.dataset.mt === "light" ? "light" : "dark");
function setTheme(t) { document.documentElement.dataset.mt = t; store.set("proofid.mtheme", t); const mc = document.querySelector('meta[name="theme-color"]'); if (mc) mc.content = t === "light" ? "#F6F5FB" : "#13121B"; }
setTheme(store.get("proofid.mtheme", "dark") === "light" ? "light" : "dark");

// ---------- checks: the six rows of a result ----------
const STAMPK = { VERIFIED: "ok", ALTERED: "bad", "AI-GENERATED": "warn", SUSPICIOUS: "warn", UNSIGNED: "none" };
const STAMPW = { VERIFIED: "Verified", ALTERED: "Altered", "AI-GENERATED": "AI-made", SUSPICIOUS: "Suspicious", UNSIGNED: "Unsigned" };
const STAMP_SUB = {
  VERIFIED: "A valid signature covers this exact file. Who signed it is in the findings below.",
  ALTERED: "A signature or proof exists, but the file no longer matches it.",
  "AI-GENERATED": "The file itself says an AI generator made it.",
  SUSPICIOUS: "Nothing vouches for this file, and some traces point to editing.",
  UNSIGNED: "No credentials, signature or proof. That's normal for most files: it just means nothing here can vouch for it.",
};
const LVK = { bad: "bad", warn: "warn", good: "ok", info: "none" };
const flagK = (f) => (f.code === "ai" || f.level === "high" ? "bad" : f.level === "medium" ? "warn" : f.level === "low" ? "warn" : "none");

function checksOf(r, pixPending = false) {
  const c = r.c2pa?.present ? r.c2pa : null, sigs = r.pdf || [], pr = r.proof, reg = r.registry || [];
  const isPdf = r.file.kind === "pdf";
  let integ = ["none", "Nothing to compare"], sig = ["none", "None found"], prov = ["none", "No history"], meta = ["none", "Not read for PDFs"], pix = ["none", "Not used for PDFs"], regi = ["none", "Not listed"];
  let ig = "", sg = "", pg = "", mg = "", xg = "", rg = "";
  if (pr) { integ = pr.file === "match" ? ["ok", "Matches the .proof"] : ["bad", "Differs from the .proof"]; ig = "proofs"; }
  else if (c) { integ = c.data_hash === "match" ? ["ok", "Unchanged"] : c.data_hash === "mismatch" ? ["bad", "Changed after signing"] : ["warn", "Not covered"]; ig = "provenance"; }
  else if (sigs.length) { integ = sigs.some((s) => s.integrity === "modified") ? ["bad", "Changed after signing"] : sigs.every((s) => s.integrity === "intact") ? ["ok", "Unchanged"] : ["warn", "Can't tell"]; ig = "pdfsig"; }
  else if (reg.length) { integ = ["ok", "Matches the registry"]; ig = "proofs"; }
  if (c) { sig = c.signature === "valid" ? ["ok", "Valid"] : c.signature === "invalid" ? ["bad", "Broken"] : ["warn", "Can't check"]; sg = "provenance"; }
  else if (sigs.length) { sig = sigs.some((s) => s.signature === "invalid") ? ["bad", "Broken"] : sigs.every((s) => s.signature === "valid") ? ["ok", sigs.length > 1 ? `${sigs.length} valid` : "Valid"] : ["warn", sigs.some((s) => s.signature === "unsupported-gost") ? "GOST: check with NCALayer" : "Can't check"]; sg = "pdfsig"; }
  else if (pr) { sig = pr.signature === "valid" ? ["ok", "Valid .proof"] : ["bad", "Broken .proof"]; sg = "proofs"; }
  else if (reg.length) { sig = reg.every((e) => e.signature === "valid") ? ["ok", "Valid"] : ["bad", "Broken"]; sg = "proofs"; }
  if (c) { prov = c.ai_generated ? ["warn", "Made by AI"] : c.assertions?.bad ? ["bad", "History altered"] : ["ok", (c.actions || []).length ? "Complete" : "Signed, no steps"]; pg = "provenance"; }
  else if (r.meta?.xmp?.history?.length || r.meta?.xmp?.creator_tool || r.meta?.xmp?.ancestors) { prov = ["warn", "Partial history"]; pg = "provenance"; }
  else if (!isPdf) prov = ["none", "No history"];
  if (r.meta) {
    const fl = r.meta.flags.filter((f) => f.code !== "none"), worst = fl.map(flagK);
    meta = worst.includes("bad") ? ["bad", fl.find((f) => flagK(f) === "bad").code === "ai" ? "AI traces" : "Problem found"] : worst.includes("warn") ? ["warn", fl.find((f) => flagK(f) === "warn").code === "edited" ? `Edited in ${r.meta.flags.find((f) => f.code === "edited").text.replace(/^Edited in /, "")}` : fl.length > 1 ? `${fl.length} notes` : "1 note"] : r.meta.flags.some((f) => f.code === "none") ? ["none", "No camera data"] : ["ok", "Consistent"];
    mg = "metadata";
  } else if (isPdf && sigs.length === 0) meta = ["none", "Not read for PDFs"];
  if (!isPdf) {
    if (pixPending) pix = ["acc", "Checking…"];
    else if (r.pixels) { pix = r.pixels.copymove?.found ? ["bad", "Copied patch found"] : ["ok", "No copies found"]; xg = "evidence"; }
    else pix = ["none", r.pixels_error ? "Skipped" : "Not run"];
  }
  if (r.registry == null) regi = ["none", "Couldn't load"];
  else if (reg.length) { regi = reg.some((e) => e.signature !== "valid") ? ["bad", "Broken entry"] : reg.every((e) => e.known) ? ["ok", "Listed"] : ["warn", "Unknown key"]; rg = "proofs"; }
  return [
    { n: "Integrity", k: integ[0], s: integ[1], go: ig },
    { n: "Signature", k: sig[0], s: sig[1], go: sg },
    { n: "Provenance", k: prov[0], s: prov[1], go: pg },
    { n: "Metadata", k: meta[0], s: meta[1], go: mg },
    { n: "Pixels", k: pix[0], s: pix[1], go: xg },
    { n: "Registry", k: regi[0], s: regi[1], go: rg },
  ];
}
const summary = (r) => {
  const cs = checksOf(r), k = STAMPK[r.verdict.stamp], bad = cs.filter((x) => x.k === "bad").length, ok = cs.filter((x) => x.k === "ok").length;
  return { cs, k, word: STAMPW[r.verdict.stamp], right: k === "bad" ? `${bad} of 6 failed` : `${ok} of 6 passed` };
};

// ---------- navigation ----------
const stack = ["verify"];
// Wider screens get a top bar instead of the tab island (see the min-width: 600px block in app.css).
const NAV = [["shield", "Verify", "verify"], ["clock", "History", "history"], ["pen", "Sign", "sign"], ["search", "Registry", "registry"], ["gear", "Settings", "settings"]];
const dtop = () => `<header class="dtop"><button type="button" class="dlogo" data-tab="verify" aria-label="ProofID">${logo(24)}</button><nav class="dnav">${NAV.map(([i, t, id]) => `<button type="button" data-tab="${id}" class="${stack[0] === id ? "on" : ""}" ${stack[0] === id ? 'aria-current="page"' : ""}>${ic(i, 19, stack[0] === id ? 2.2 : 1.9)}<span>${t}</span></button>`).join("")}</nav><div class="dact"><button type="button" class="cb" data-a="lang:toggle" aria-label="${getLang() === "ru" ? "English" : "Русский"}">${getLang() === "ru" ? "EN" : "RU"}</button><button type="button" class="cb" data-a="theme:toggle" aria-label="${theme() === "light" ? "Dark theme" : "Light theme"}">${ic(theme() === "light" ? "moon" : "sun", 21, 1.9)}</button></div></header>`;
function draw() {
  for (const f of S.cleanup.splice(0)) { try { f(); } catch { /* already gone */ } }
  const id = stack[stack.length - 1], fn = SCREENS[id] || SCREENS.verify, html = fn(S.arg[id]);
  const wide = /class="body(?: nofoot)? wide/.test(html);
  root.innerHTML = `${dtop()}<div class="scr${wide ? " wide" : ""}" data-screen="${id}">${html}</div><div class="mtoast" role="status" aria-live="polite"></div><div class="dropov" aria-hidden="true"><div>${ic("down", 40, 1.8)}<b></b></div></div>`;
  AFTER[id]?.(S.arg[id]);
}
function go(id, arg, replace = false) {
  if (arg !== undefined) S.arg[id] = arg;
  if (replace) { stack[stack.length - 1] = id; history.replaceState({ m: stack.length }, ""); }
  else { stack.push(id); history.pushState({ m: stack.length }, ""); }
  draw();
}
function tab(id) { stack.length = 0; stack.push(id); history.replaceState({ m: 1 }, ""); draw(); }
function back(target) {
  if (stack.length > 1 && stack[stack.length - 2] === target) history.back();
  else go(target, undefined, true);
}
addEventListener("popstate", (e) => {
  const n = e.state?.m;
  if (n && n < stack.length) { stack.length = n; draw(); }
  else if (!n && stack.length > 1) { stack.length = 1; draw(); }
});
history.replaceState({ m: 1 }, "");

let toastT;
function toast(msg) {
  const t = root.querySelector(".mtoast"); if (!t) return;
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600);
}
function openSheet(inner, cls = "") {
  closeSheet();
  const scr = root.querySelector(".scr");
  scr.insertAdjacentHTML("beforeend", `<div class="dim" data-a="closesheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div>`);
}
function closeSheet() { root.querySelectorAll(".scr > .dim, .scr > .sheet, .scr > .srcsheet").forEach((e) => e.remove()); }
function pick(accept, { multiple = false, capture = "" } = {}) {
  return new Promise((res) => {
    const i = Object.assign(document.createElement("input"), { type: "file", accept, multiple });
    if (capture) i.setAttribute("capture", capture);
    i.style.display = "none"; i.onchange = () => { res([...i.files]); i.remove(); };
    root.append(i); i.click();
  });
}

// ---------- verify flow ----------
async function takeFiles(files) {
  if (!files.length) return;
  const proofs = files.filter((f) => /\.proof$/i.test(f.name)), rest = files.filter((f) => !/\.proof$/i.test(f.name));
  let proof = null;
  if (proofs.length) { try { proof = JSON.parse(await proofs[0].text()); } catch { return toast(tr("That .proof file isn't valid JSON")); } }
  if (!rest.length) return toast(tr(proof ? `Now add the file this proof is for (${proof.file?.name || "unknown"})` : "Nothing to check"));
  const f = rest.find((x) => proof && x.name === proof.file?.name) || rest[0];
  runCase(await readBytes(f), f.name, f, proof);
}

async function runCase(bytes, name, blob, proof) {
  const n = ++S.caseN;
  closeSheet();
  S.pending = { name, ext: extOf(name), cs: null, pix: false };
  const t0 = Date.now();
  go("checking", undefined, stack[stack.length - 1] === "checking");
  const registry = await loadRegistry();
  let r;
  try { r = await check(bytes, { name, proof, registry }); }
  catch (err) { if (n === S.caseN) { S.unsupported = err.message; go("unsupported", undefined, true); } return; }
  if (n !== S.caseN) return;
  if (r.file.kind === "other") { S.unsupported = ""; S.arg.unsupported = name; go("unsupported", name, true); return; }
  S.pending.ext = extOf(name, r.file.format);
  const view = { r, blob, url: r.file.kind === "image" && blob ? URL.createObjectURL(blob) : null, heat: null, thumbUrl: r.thumb ? URL.createObjectURL(new Blob([r.thumb], { type: "image/jpeg" })) : null, mode: "original" };
  S.pending.cs = checksOf(r, r.file.kind === "image");
  await wait(Math.max(0, 500 - (Date.now() - t0)));
  if (n !== S.caseN) return;
  if (stack.at(-1) === "checking") draw();
  if (r.file.kind === "image") {
    try {
      const img = await loadImage(blob, 480);
      await wait(30);
      const gray = toGray(img.ctx.getImageData(0, 0, img.w, img.h).data);
      const px = { width: img.w, height: img.h, copymove: copymove(gray, img.w, img.h) };
      if (r.file.format === "JPEG") { const e = await elaImage(img); px.ela = elaStats(e.diff, img.w, img.h); view.heat = URL.createObjectURL(e.heat); }
      if (n !== S.caseN) return;
      r.pixels = px; r.verdict = verdict(r);
    } catch { r.pixels_error = "This browser can't decode the image, so the pixel checks were skipped"; }
    if (n !== S.caseN) return;
    S.pending.cs = checksOf(r); if (stack.at(-1) === "checking") draw();
    await wait(450);
    if (n !== S.caseN) return;
  }
  blobs.set(r.file.sha256, view);
  S.view = view;
  saveHistory(r);
  go("result", "verify", true);
}

function saveHistory(r) {
  const e = { id: `${r.file.sha256.slice(0, 12)}-${Date.now()}`, name: r.file.name, sha: r.file.sha256, stamp: r.verdict.stamp, at: new Date().toISOString(), r };
  S.hist = [e, ...S.hist.filter((x) => !(x.sha === e.sha && x.name === e.name))].slice(0, 30);
  for (let n = S.hist.length; n > 0; n = Math.floor(n / 2)) { if (store.set("proofid.m.history", S.hist.slice(0, n))) return; }
}
function openHistory(i) {
  const e = S.hist[i]; if (!e) return;
  const live = blobs.get(e.sha);
  S.view = live && live.r.file.name === e.name ? live : { r: e.r, blob: null, url: null, heat: null, thumbUrl: null, mode: "original", old: e.at };
  go("result", "history");
}

async function runLink(url) {
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  S.linkVal = url;
  S.links = [{ url, at: new Date().toISOString() }, ...S.links.filter((x) => x.url !== url)].slice(0, 6); store.set("proofid.m.links", S.links);
  if (!navigator.onLine) return go("offline");
  let name = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "download");
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (!/\.[a-z0-9]{2,5}$/i.test(name)) name += blob.type === "application/pdf" ? ".pdf" : blob.type.startsWith("image/") ? `.${blob.type.split("/")[1]}` : "";
    runCase(new Uint8Array(await blob.arrayBuffer()), name, blob, null);
  } catch { S.badLink = url; go("unreachable"); }
}

const SAMPLES = [
  ["c2pa-camera.jpg", "Camera photo with Content Credentials", "ok"],
  ["registered.jpg", "Photo in the public registry", "ok"],
  ["signed.pdf", "Signed diploma (PDF)", "ok"],
  ["c2pa-tampered.jpg", "Credentials, then edited", "bad"],
  ["signed-tampered.pdf", "Signed PDF, then changed", "bad"],
  ["c2pa-ai.jpg", "AI image with credentials", "warn"],
  ["ai-sd.png", "Stable Diffusion PNG", "warn"],
  ["exif-edited.jpg", "Photoshopped and cropped", "warn"],
  ["copymove.jpg", "Cloned patch", "warn"],
  ["signed-modified.pdf", "PDF changed after signing", "warn"],
];
async function openSample(f) {
  const res = await fetch(`samples/${f}`).catch(() => null);
  if (!res?.ok) return toast(tr("Couldn't load that sample"));
  const blob = await res.blob();
  runCase(new Uint8Array(await blob.arrayBuffer()), f, blob, null);
}

// ---------- screens ----------
const recentRows = (n) => S.hist.slice(0, n).map((e, i) => row(ft(extOf(e.name)), esc(e.name), dayLabel(e.at), chip(STAMPK[e.stamp], STAMPW[e.stamp]), "", 0, `hist:${i}`));
function dayLabel(iso) {
  const d = new Date(iso), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return `Today, ${fmtTime(iso)}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${fmtTime(iso)}`;
  return fmtDate(iso);
}
const topLeft = () => (S.key ? cb(initials(S.key.name), "settings", "a", "", "Settings") : `<div style="height:46px;display:flex;align-items:center;padding-left:4px">${logo(22)}</div>`);

const SCREENS = {
  verify: () => `<div class="herobg"></div><div class="body wide">${rootTop(topLeft() + cb("search", "registry", "", "", "Search the registry"), hasBD ? cb("scan", "scanner", "", "", "Scan QR") : "")}
<div class="cols"><div class="c1"><div class="vhead" style="text-align:center;margin-top:20px"><div class="big" style="font-size:36px">Is this file real?</div><p class="lead" style="margin-top:8px">Six checks on any photo or PDF. Nothing is uploaded.</p></div>
${btn(ic("upload", 20, 2.2) + "<span>Check a file</span>", "", "w", "margin:22px 0 0;width:100%", "source")}
<div style="display:flex;gap:10px;margin-top:10px">${hasBD ? `<button type="button" class="ltile" style="flex:1" data-go="scanner">${ic("qr", 24, 1.8)}<span>Scan QR</span></button>` : `<button type="button" class="ltile" style="flex:1" data-a="samples">${ic("grid", 24, 1.8)}<span>Samples</span></button>`}<button type="button" class="ltile" style="flex:1" data-go="link">${ic("link", 24, 1.8)}<span>Paste link</span></button></div>
<p class="dropnote">${ic("down", 18, 2)}<span>Or drop a photo, a PDF or its .proof anywhere on this page</span></p>
${navigator.onLine ? "" : call("You're offline", "Integrity, signature, metadata and pixel checks still work. The registry check runs when you reconnect.", "wifi")}</div><div class="c2">
${S.hist.length ? h2("Recent", "See all", "history") + L(...recentRows(3)) : ""}
${h2("Protect your files")}${L(row(sq("v", "pen"), "Sign a file", "Make a .proof for it", "", "", 1, "sign"), row(sq("t", "search"), "Search the registry", "Proofs published on this site", "", "", 1, "registry"), row(sq("a", "grid"), "Sample files", "Ten test cases to try", "", "", 1, "@samples"))}</div></div></div>${isl(0)}`,

  checking: () => {
    const p = S.pending || { name: "", ext: "DOC", cs: null };
    const cs = p.cs || ["Integrity", "Signature", "Provenance", "Metadata", "Pixels", "Registry"].map((n, i) => ({ n, k: i === 0 ? "acc" : "idle" }));
    const done = cs.filter((x) => x.k !== "acc" && x.k !== "idle").length;
    const isPdf = p.ext === "PDF";
    const tile = `<span style="width:96px;height:96px;border-radius:30px;background:var(${isPdf ? "--tb" : "--tv"});color:var(${isPdf ? "--tbx" : "--tvx"});display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-weight:800;font-size:13px;box-shadow:0 0 0 10px var(--bg)">${ic(isPdf ? "file" : "image", 32, 1.7)}${esc(p.ext)}</span>`;
    const rowOf = (x) => x.k === "acc" ? row('<span class="spin"></span>', x.n, "", "Checking…", "acc") : x.k === "idle" ? row('<span class="hol"></span>', x.n, "", "Waiting") : row(G(x.k, 24), x.n, "", "Done", x.k === "none" ? "" : x.k);
    return `<div class="body">${hdr(null, "")}
<div style="margin-top:-10px">${radar(tile, "var(--acc)")}</div>
<div style="text-align:center;margin-top:-6px"><div style="font-size:26px;font-weight:800;letter-spacing:-.7px;overflow-wrap:anywhere">${esc(`Checking ${p.name}`)}</div><div style="color:var(--tx2);font-size:15px;margin-top:4px"><span>${done} of 6 checks done</span> · <span>Not uploaded</span></div></div>
<div style="margin:18px 0 0">${segs(cs.map((x) => x.k))}</div>
<div style="margin-top:16px">${L(...cs.map(rowOf))}</div></div>${foot(btn("Cancel", "", "s", "", "cancel"))}`;
  },

  result: (from) => {
    const v = S.view; if (!v) return SCREENS.verify();
    const r = v.r, sm = summary(r), vd = r.verdict;
    const reasons = vd.reasons.map((x) => hr(LVK[x.level], esc(x.text), "")).join("");
    const evGo = r.file.kind === "image" ? "evidence" : r.pdf?.length ? "pdfsig" : "proofs";
    const fileSec = h2("File") + L(row("", "Size", "", size(r.file.size)), row("", "Type", "", esc(r.file.format || r.file.kind)), row("", "SHA-256", "", `<span class="num">${short(r.file.sha256)}</span>`, "acc", 0, "@copysha"));
    return `<div class="body wide">${hdr(from || "verify", "Result", cb("share", "@share", "", "", "Share"))}
<div class="cols"><div class="c1">${vhero(sm.k, sm.word, esc(`${sm.right} · ${r.file.name}`), sm.cs.map((x) => x.k), thumb(v, sm.k))}
${v.old ? note(`Checked ${fmtDate(v.old)}. Open the file again to see its pictures.`) : ""}<div class="donly">${fileSec}</div></div><div class="c2">
${h2("Checks", "How to read", "legend")}${sm.cs.map((x) => hr(x.k, x.n, x.s, "", x.go)).join("")}
${h2("Findings")}<p class="lead" style="font-size:15px;margin:-4px 2px 12px">${esc(vd.headline === "Signed, but with warnings" ? "A valid signature is here, but something else needs a look." : STAMP_SUB[vd.stamp])}</p>${reasons}
<div class="monly">${fileSec}</div></div></div></div>${foot(btn("Evidence", evGo, "s", "flex:1") + btn("Export report", "export", "", "flex:1.4"), 1)}`;
  },

  legend: () => `<div class="body nofoot">${hdr(stack.at(-2) || "verify", "How to read")}
<div class="call" style="margin-top:4px"><b>Six bars, six checks</b><p>Each bar on a result is one check, in the same order as the list.</p><div style="margin-top:14px">${segs(["ok", "none", "warn", "bad", "bad", "none"])}</div></div>
${h2("Status")}${hr("ok", "Passed", "No problem found")}${hr("warn", "Unclear", "Something is missing or unusual")}${hr("bad", "Failed", "A problem was found")}${hr("none", "None", "This check does not apply")}
${h2("The six checks")}${L(row(sq("v", "lock"), "Integrity", "Are the bytes unchanged?"), row(sq("b", "pen"), "Signature", "Who signed it?"), row(sq("t", "clock"), "Provenance", "Where did it come from?"), row(sq("a", "note"), "Metadata", "What do the hidden fields say?"), row(sq("", "image"), "Pixels", "Was part of the picture copied?"), row(sq("v", "search"), "Registry", "Is it in the public registry?"))}
${h2("Verdicts")}${L(row(G("ok", 24), "Verified", "Signed, and unchanged since it was signed"), row(G("bad", 24), "Altered", "Changed after it was signed"), row(G("warn", 24), "AI-made", "Marked as made by AI"), row(G("warn", 24), "Suspicious", "No valid signature, and signs of editing"), row(G("none", 24), "Unsigned", "Nothing here can vouch for this file"))}
${note("A verdict is evidence, not a ruling. Read the reasons.")}</div>`,

  evidence: () => {
    const v = S.view; if (!v) return SCREENS.verify();
    const r = v.r, p = r.pixels, cm = p?.copymove;
    const modes = [["original", "Original", !!v.url], ["ela", "Error level", !!v.heat], ["clone", "Clone map", !!(cm?.found && v.url)], ["thumb", "Thumbnail", !!v.thumbUrl]].filter((x) => x[2]);
    if (!modes.some((x) => x[0] === v.mode)) v.mode = modes[0]?.[0] || "original";
    const tag = v.mode === "clone" ? G("bad", 16) + "<span>1 copied patch</span>" : v.mode === "ela" ? "<span>Bright = saved differently</span>" : v.mode === "thumb" ? "<span>Stored inside the file</span>" : "";
    const pic = v.url ? `<div class="photo" style="margin-top:4px"><img id="mpv" alt="${esc(r.file.name)}"><canvas id="mov" aria-hidden="true"></canvas>${tag ? `<div class="ptag">${tag}</div>` : ""}</div>${modes.length > 1 ? `<div class="seg" style="margin-top:12px" role="tablist">${modes.map((x) => `<div class="${v.mode === x[0] ? "on" : ""}" data-a="mode:${x[0]}" role="tab" tabindex="0" aria-selected="${v.mode === x[0]}">${x[1]}</div>`).join("")}</div>` : ""}`
      : call("Picture not available", "This result was opened from History. Check the file again to see the picture and the error-level view.", "image");
    const modeNote = { original: "", ela: ["Treat this as a clue", "Bright areas changed more when re-saved. Edges and fine texture are always bright; look for a patch that glows differently from similar surroundings."], clone: ["Clone map", "The dashed boxes mark an area that appears twice in the image."], thumb: ["Hidden thumbnail", "The preview the camera stored inside the file. If it shows more than the photo, the photo was cropped."] }[v.mode];
    const thumbFlag = r.meta?.flags.find((f) => f.code === "thumbnail");
    const finds = [
      !p ? hr("none", "Pixel checks skipped", esc(r.pixels_error || "Not run")) : cm.found ? hr("bad", "A patch was copied", esc(`A ${cm.src[2] - cm.src[0]}×${cm.src[3] - cm.src[1]} px area appears twice`)) : hr("ok", "No copied patches", esc(`${cm.blocks.toLocaleString("en")} textured blocks compared`)),
      p?.ela ? hr("none", "Error levels", "Shown, not judged: compare by eye") : "",
      thumbFlag ? hr("bad", "Thumbnail differs", "The photo was cropped after capture", "", "metadata") : "",
    ].join("");
    return `<div class="body nofoot wide">${hdr("result", "Image check")}<div class="cols"><div class="c1">${pic}${modeNote ? call(modeNote[0], modeNote[1]) : ""}</div><div class="c2">
<div class="h2 first">Findings</div>${finds}
${p ? h2("Measurements") + L(cm.found ? row("", "Clone match", "", esc(`${cm.votes} blocks`), "bad") : row("", "Clone search", "", "None found", "ok"), cm.found ? row("", "Source", "", esc(`${cm.src[0]}, ${cm.src[1]}`)) : "", cm.found ? row("", "Copy", "", esc(`${cm.dst[0]}, ${cm.dst[1]}`)) : "", p.ela ? row("", "Error level", "", esc(`avg ${p.ela.mean} · ${p.ela.outliers} high`)) : "", r.meta?.jpeg ? row("", "JPEG quality", "", esc(`about ${r.meta.jpeg.quality}`)) : "", row("", "Scanned at", "", esc(`${p.width} × ${p.height}`))) : ""}
${note("Clone search finds a patch copied inside the same picture. It misses smooth areas like sky, and it can't see a patch pasted from another photo.")}
${h2("More evidence")}${L(row(sq("a", "note"), "Metadata", esc(metaCount(r)), "", "", 1, "metadata"), row(sq("t", "clock"), "Provenance", r.c2pa?.present ? "Content Credentials" : "From metadata", "", "", 1, "provenance"), row(sq("b", "key"), "Proofs and registry", r.proof || r.registry?.length ? "Found" : "None", "", "", 1, "proofs"))}</div></div></div>`;
  },

  metadata: () => {
    const v = S.view; if (!v?.r.meta) return SCREENS.verify();
    const m = v.r.meta, flags = m.flags.filter((f) => f.code !== "none");
    const LABELS = { make: "Camera make", model: "Model", software: "Software", modified: "Modified", taken: "Taken", offset: "Time zone", lens: "Lens", serial: "Body serial", lens_serial: "Lens serial", owner: "Owner", artist: "Artist", host_computer: "Computer", copyright: "Copyright", unique_id: "Image ID", width: "Recorded width", height: "Recorded height", lat: "Latitude", lon: "Longitude", alt: "Altitude (m)", direction: "Facing (°)", gps_time: "GPS time" };
    const ex = Object.entries(m.exif || {}).filter(([k]) => k !== "thumbnail");
    const x = m.xmp, texts = Object.entries(m.text || {});
    const all = ex.length + (m.pixels ? 1 : 0) + (m.jpeg ? 1 : 0);
    const fields = S.metaTab === 1 ? "" : `${h2("Fields")}${all ? L(m.pixels ? row("", "Pixels", "", esc(`${m.pixels[0]} × ${m.pixels[1]}`)) : "", ...ex.map(([k, val]) => row("", LABELS[k] || esc(k), "", esc(val), "wrap")), m.jpeg ? row("", "JPEG quality", "", esc(`about ${m.jpeg.quality}`)) : "") : note("No EXIF metadata. Normal for screenshots, messenger downloads and exports.")}
${x ? h2("XMP") + L(x.creator_tool ? row("", "Tool", "", esc(x.creator_tool), "wrap") : "", x.history?.length ? row("", "History", "", esc(x.history.join(" → ")), "wrap") : "", x.ancestors ? row("", "Sources", "", esc(`${x.ancestors} document(s)`)) : "", x.source_type ? row("", "Source type", "", esc(x.source_type), "wrap") : "") : ""}
${texts.length ? h2("PNG text") + texts.map(([k, val]) => `<pre class="raw"><b>${esc(k)}</b>\n${esc(val)}</pre>`).join("") : ""}
${v.thumbUrl ? h2("Thumbnail") + `<div class="photo auto"><img src="${v.thumbUrl}" alt="Embedded thumbnail"></div>` + note(`The thumbnail stored inside the file${m.thumbnail ? ` (${m.thumbnail[0]} × ${m.thumbnail[1]})` : ""}. Editors often forget to update it.`) : ""}`;
    return `<div class="body nofoot">${hdr(stack.at(-2) === "evidence" ? "evidence" : "result", "Metadata")}
<div class="seg" style="margin-top:4px" role="tablist"><div class="${S.metaTab === 0 ? "on" : ""}" data-a="metatab:0" role="tab" tabindex="0">${esc(`All ${all}`)}</div><div class="${S.metaTab === 1 ? "on" : ""}" data-a="metatab:1" role="tab" tabindex="0">${esc(`Flagged ${flags.length}`)}</div></div>
${h2("Flags")}${flags.length ? flags.map((f) => hr(flagK(f), esc(f.text), WORD[flagK(f)])).join("") : hr("ok", "Nothing unusual", "No edit traces in the metadata")}
${fields}</div>`;
  },

  provenance: () => {
    const v = S.view; if (!v) return SCREENS.verify();
    const r = v.r, c = r.c2pa?.present ? r.c2pa : null, x = r.meta?.xmp;
    const cn = (cc) => cc?.subject?.CN || cc?.subject?.O || "unknown";
    const date = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : "");
    if (c) {
      const acts = (c.actions || []).map((a) => [c.ai_generated && /created/i.test(a.action) ? "warn" : "ok", esc(a.action.replace(/^c2pa\./, "").replace(/^./, (c) => c.toUpperCase())), esc([a.agent, a.when, a.source].filter(Boolean).join(" · "))]);
      if (c.data_hash === "mismatch") acts.push(["bad", "Changed after signing", "The pixels no longer match the credentials", chip("bad", "Pixels changed")]);
      if (c.assertions?.bad) acts.push(["bad", "Statements altered", esc(`${c.assertions.bad} statement(s) were changed`)]);
      return `<div class="body nofoot">${hdr(stack.at(-2) || "result", "Provenance")}
<div class="big" style="font-size:28px;margin-top:6px">History of this file</div><p class="lead" style="font-size:15px">From Content Credentials signed by ${esc(cn(c.signer))}.</p>
<div style="margin-top:18px">${acts.length ? tl(acts) : note("The credentials list no editing steps.")}</div>
${h2("Credentials")}${L(row("", "Signature", "", c.signature === "valid" ? "Valid" : c.signature === "invalid" ? "Broken" : esc(c.signature), c.signature === "valid" ? "ok" : "bad"), row("", "Image", "", c.data_hash === "match" ? "Unchanged" : c.data_hash === "mismatch" ? "Changed" : "Not covered", c.data_hash === "match" ? "ok" : c.data_hash === "mismatch" ? "bad" : "warn"), row("", "Signed by", "", esc(cn(c.signer)), "wrap"), c.signer ? row("", "Issued by", "", esc(cn({ subject: c.signer.issuer })), "wrap") : "", c.signer ? row("", "Certificate", "", esc(`${date(c.signer.not_before)} – ${date(c.signer.not_after)}${c.signer.self_signed ? ", self-signed" : ""}`), "wrap") : "", c.alg ? row("", "Algorithm", "", esc(c.alg)) : "", c.generator ? row("", "Made with", "", esc(c.generator), "wrap") : "", c.title ? row("", "Title", "", esc(c.title), "wrap") : "", c.ingredients?.length ? row("", "Ingredients", "", esc(c.ingredients.map((i) => (typeof i === "string" ? i : i.title || "untitled")).join(", ")), "wrap") : "", c.authors?.length ? row("", "Author", "", esc(c.authors.join(", ")), "wrap") : "", row("", "Statements", "", esc(`${c.assertions?.ok ?? 0} intact${c.assertions?.bad ? `, ${c.assertions.bad} altered` : ""}`)), row("", "Timestamp", "", c.timestamped ? "Yes, not checked" : "None"))}
${note("ProofID checks the signature and the hashes. It doesn't check the signer against the official C2PA trust list, so read who signed it.")}</div>`;
    }
    const items = [];
    if (r.meta?.exif?.taken) items.push(["ok", "Captured", esc([r.meta.exif.make, r.meta.exif.model].filter(Boolean).join(" ") + (r.meta.exif.taken ? ` · ${r.meta.exif.taken}` : ""))]);
    for (const h of x?.history || []) items.push(["warn", esc(h), ""]);
    if (x?.creator_tool) items.push(["warn", "Saved with", esc(x.creator_tool)]);
    if (r.meta?.exif?.software && !x?.creator_tool) items.push(["warn", "Saved with", esc(r.meta.exif.software + (r.meta.exif.modified ? ` · ${r.meta.exif.modified}` : ""))]);
    if (items.length) items.push(["none", "Saved without credentials", "No Content Credentials in this file"]);
    return `<div class="body nofoot">${hdr(stack.at(-2) || "result", "Provenance")}
<div class="big" style="font-size:28px;margin-top:6px">History of this file</div><p class="lead" style="font-size:15px">Read from metadata. No Content Credentials found.</p>
<div style="margin-top:18px">${items.length ? tl(items) : `<div class="empty" style="padding-top:40px">${glyphTile("none", 76)}<h3>No history</h3><p>Most photos don't carry Content Credentials yet. Some newer cameras and phones, and editors like Adobe Photoshop, add them. Social networks often strip them on upload.</p></div>`}</div></div>`;
  },

  pdfsig: () => {
    const v = S.view; if (!v) return SCREENS.verify();
    const sigs = v.r.pdf || [];
    const k = (s) => (s.integrity === "modified" || s.signature === "invalid" ? "bad" : s.integrity === "intact" && s.signature === "valid" ? "ok" : "warn");
    const w = (s) => (s.integrity === "modified" ? "Content changed" : s.signature === "invalid" ? "Signature broken" : s.signature === "unsupported-gost" ? "GOST: check with NCALayer" : s.signature === "valid" ? "Valid" : "Can't check");
    return `<div class="body nofoot">${hdr("result", "Signatures")}
<div class="big" style="font-size:28px;margin-top:6px">${sigs.length === 1 ? "1 signature" : esc(`${sigs.length} signatures`)}</div><p class="lead" style="font-size:15px">${esc(`In ${v.r.file.name}`)}</p><div style="margin-top:18px">
${sigs.length ? sigs.map((s, i) => hr(k(s), esc(s.name || s.chain?.[0]?.subject?.CN || `Signature ${i + 1}`), esc(`${tr(w(s))}${s.signing_time ? ` · ${fmtDate(s.signing_time * 1000)}` : ""}`), "", `sig:${i}`)).join("") : `<div class="empty" style="padding-top:30px">${glyphTile("none", 76)}<h3>No signatures</h3><p>This PDF has no digital signatures. A scanned stamp or a drawn signature on the page is only a picture and proves nothing by itself.</p></div>`}</div>
${note("The signer's name comes from their certificate. Kazakh eGov (NCA) signatures use GOST, which browsers can't check: ProofID tells you when that's the case.")}</div>`;
  },

  signature: (i) => {
    const s = S.view?.r.pdf?.[i]; if (!s) return SCREENS.verify();
    const cn = (c) => c?.subject?.CN || c?.subject?.O || "unknown";
    const ik = s.integrity === "intact" ? "ok" : s.integrity === "modified" ? "bad" : "warn", sk = s.signature === "valid" ? "ok" : s.signature === "invalid" ? "bad" : "warn";
    const chk = (s.chain || []).length ? (s.chain_complete && (s.chain_links || []).every((l) => l === "valid") ? "ok" : "warn") : "none";
    const k = ik === "bad" || sk === "bad" ? "bad" : ik === "ok" && sk === "ok" ? "ok" : "warn";
    const word = { ok: "Valid", bad: ik === "bad" ? "Changed" : "Broken", warn: "Unclear" }[k];
    const sub = ik === "bad" ? "Changed after signing" : ik === "ok" ? "Not changed since signing" : "Can't tell if it changed";
    return `<div class="body nofoot wide">${hdr("pdfsig", "Signature")}
<div class="cols"><div class="c1">${vhero(k, word, sub, [ik, sk, chk])}</div><div class="c2">
<div class="h2 first">Signer</div>${L(row(av(initials(s.name || cn(s.chain?.[0]))), esc(s.name || cn(s.chain?.[0])), esc([s.reason, s.location].filter(Boolean).join(" · ") || [s.sig_alg, s.digest_alg].filter(Boolean).join(" + "))))}
${(s.chain || []).length ? h2("Trust chain") + s.chain.map((c, j) => hr(j < s.chain.length - 1 ? (s.chain_links?.[j] === "valid" ? "ok" : "warn") : s.chain_complete ? "ok" : "warn", esc(cn(c)), j < s.chain.length - 1 ? (s.chain_links?.[j] === "valid" ? "Signed by the next one" : "Link can't be checked") : s.chain_complete ? "Top of the chain" : "Issuer not in the file")).join("") : ""}
${h2("Details")}${L(s.date || s.signing_time ? row("", "Date", "", esc(s.date || new Date(s.signing_time * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC"), "wrap") : "", s.cert_valid_at_signing != null ? row("", "Cert at signing", "", s.cert_valid_at_signing ? "Valid" : "Not valid", s.cert_valid_at_signing ? "ok" : "bad") : "", s.sig_alg ? row("", "Algorithm", "", esc([s.sig_alg, s.digest_alg].filter(Boolean).join(" + ")), "wrap") : "", s.subfilter ? row("", "Format", "", esc(s.subfilter), "wrap") : "", s.byte_range ? row("", "Covers", "", s.covers_whole_file ? "The whole file" : esc(`Up to byte ${s.byte_range[2] + s.byte_range[3]}`), s.covers_whole_file ? "" : "warn") : "", s.added_after ? row("", "Added later", "", esc(`${s.added_after} B`), "warn") : "", s.error ? row("", "Error", "", esc(s.error), "bad wrap") : "")}</div></div></div>`;
  },

  proofs: () => {
    const v = S.view; if (!v) return SCREENS.verify();
    const r = v.r, p = r.proof, reg = r.registry || [];
    const block = (e, isReg) => `${hr(e.signature === "valid" ? "ok" : "bad", e.signature === "valid" ? "Signature valid" : "Signature broken", esc(e.signer || ""))}${isReg ? hr(e.known ? "ok" : "warn", e.known ? "Registered signer" : "Unknown key", esc(e.key_id || "")) : hr(e.file === "match" ? "ok" : "bad", e.file === "match" ? "Same file" : "Different file", esc(e.name || ""))}
${L(row("", "Signed by", "", esc(e.signer), "wrap"), row("", "Key", "", `<span class="mono">${esc(e.key_id)}</span>`, "wrap"), row("", "Signed at", "", esc(e.signed_at), "wrap"), e.note ? row("", "Note", "", esc(e.note), "wrap") : "", e.url ? `<a class="row" href="${esc(e.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><div class="m"><div class="t">Signer's page</div></div><div class="v acc wrap">${esc(e.url.replace(/^https?:\/\//, ""))}</div></a>` : "")}`;
    return `<div class="body nofoot">${hdr(stack.at(-2) || "result", "Proofs and registry")}
${p ? h2(".proof file") + block(p, false) : ""}
${reg.length ? h2("Registry") + reg.map((e) => block(e, true)).join("") : ""}
${!p && !reg.length ? `<div class="empty" style="padding-top:60px">${illo("key", "file", "search", "pen")}<h3>No proofs</h3><p>No .proof was added with this file, and the public registry has no entry for its fingerprint.</p>${r.registry == null ? note("The registry couldn't be loaded.") : ""}</div>` : ""}
${note("Add a .proof by choosing it together with the file in Files.")}</div>`;
  },

  export: () => {
    const v = S.view; if (!v) return SCREENS.verify();
    const r = v.r, sm = summary(r), col = { ok: "#0F9F65", warn: "#C27400", bad: "#E5364A", none: "" };
    return `<div class="body">${hdr("result", "Report preview", navigator.share ? cb("share", "@sharejson", "", "", "Share") : "")}
<div class="lt" style="background:#fff;color:#14121F;border-radius:26px;padding:22px 20px;margin-top:4px;box-shadow:0 10px 30px rgba(0,0,0,.3)">
<div style="display:flex;justify-content:space-between;align-items:center">${LOGO.l.replace("<svg ", '<svg style="height:18px;width:auto" ')}<span style="font-size:11.5px;color:#9491A8;font-weight:700">${esc(`RPT-${r.file.sha256.slice(0, 6).toUpperCase()}`)}</span></div>
<div style="font-size:23px;font-weight:800;letter-spacing:-.6px;margin-top:18px">Verification report</div><div style="font-size:12.5px;color:#5F5C73;margin-top:3px;overflow-wrap:anywhere">${esc(`${r.file.name} · ${fmtDate(v.old || Date.now())}`)}</div>
<div style="display:flex;align-items:center;gap:10px;margin-top:16px;padding:12px 14px;border-radius:16px;background:var(--${sm.k}s);border:1px solid var(--${sm.k}b)">${G(sm.k, 22)}<div style="font-weight:800;font-size:16px">${sm.word}</div><div style="margin-left:auto;font-size:13px;color:#5F5C73;font-weight:600">${esc(sm.right)}</div></div>
<div style="margin-top:8px">${sm.cs.map((x) => kvr(x.n, esc(x.s), col[x.k])).join("")}</div>
<div style="font-size:11px;color:#9491A8;margin-top:14px;line-height:1.5;overflow-wrap:anywhere">SHA-256 ${esc(r.file.sha256)}<br><span>Checked on device</span></div></div>
${note("The JSON report holds every field ProofID read. Print opens a one-page report you can save as PDF.")}</div>${foot(btn("Save JSON", "", "s", "flex:1", "json") + btn("Print", "", "", "flex:1.3", "print"), 1)}`;
  },

  history: () => {
    if (!S.hist.length) return `<div class="body">${rootTop(topLeft(), "")}<div class="big" style="margin-top:6px">History</div>
<div class="empty" style="padding-top:min(90px,8vh)">${illo("image", "file", "qr", "link")}<h3>Nothing checked yet</h3><p>Every file you check is saved here, so you can come back to it.</p>${btn(ic("plus", 20, 2.2) + "<span>Check a file</span>", "", "", "margin-top:26px;width:210px", "source")}</div></div>${isl(1)}`;
    const FIL = [["All", () => true], ["Verified", (e) => e.stamp === "VERIFIED"], ["Altered", (e) => e.stamp === "ALTERED"], ["Other", (e) => !["VERIFIED", "ALTERED"].includes(e.stamp)]];
    const q = S.histQ.toLowerCase();
    const list = S.hist.map((e, i) => [e, i]).filter(([e]) => FIL[S.histF][1](e) && (!q || e.name.toLowerCase().includes(q)));
    const groups = []; for (const [e, i] of list) { const d = new Date(e.at), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1); const g = d.toDateString() === now.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : fmtDate(e.at); const last = groups.at(-1); if (last?.[0] === g) last[1].push([e, i]); else groups.push([g, [[e, i]]]); }
    return `<div class="body">${rootTop(topLeft(), "")}<div class="big" style="margin-top:6px">History</div>
<label class="srch" style="margin-top:16px">${ic("search", 20, 2)}<input id="hq" type="search" placeholder="Search files" value="${esc(S.histQ)}" aria-label="Search files"></label>
<div class="chips" role="tablist">${FIL.map((x, i) => `<button type="button" class="fc ${i === S.histF ? "on" : ""}" data-a="histf:${i}" role="tab" aria-selected="${i === S.histF}">${x[0]}</button>`).join("")}</div>
<div id="hlist">${groups.length ? groups.map(([g, es]) => h2(g) + L(...es.map(([e, i]) => row(ft(extOf(e.name)), esc(e.name), fmtTime(e.at), chip(STAMPK[e.stamp], STAMPW[e.stamp]), "", 0, `hist:${i}`)))).join("") : `<div class="empty" style="padding-top:60px"><h3>No matches</h3><p>Try another name or filter.</p></div>`}</div></div>${isl(1)}`;
  },

  sign: () => {
    if (edOk === false) return `<div class="body">${rootTop(topLeft(), cb("help", "legend", "", "", "Help"))}<div class="big" style="margin-top:6px">Sign</div><div class="empty" style="padding-top:60px"><span style="width:112px;height:112px;border-radius:36px;background:var(--tb);color:var(--tbx);display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 12px var(--s1)">${ic("key", 48, 1.6)}</span><h3 style="margin-top:34px">Can't sign in this browser</h3><p>This browser can't make Ed25519 signatures. Use a recent Chrome, Edge, Firefox or Safari, or the proofid command line.</p></div></div>${isl(2)}`;
    const k = S.key;
    const setup = `<div class="card" style="margin-top:18px;padding:22px 20px 20px;background:radial-gradient(120% 80% at 50% 0%,var(--accs),transparent 70%),var(--s1)"><div style="display:flex;justify-content:center">${sq("v", "key")}</div><div style="font-size:23px;font-weight:800;letter-spacing:-.5px;margin-top:14px;text-align:center">Make your signing key</div><p class="lead" style="font-size:15px;margin-top:6px;text-align:center">Your name goes on every proof you sign. The key stays in this browser.</p>
<div class="field"><label for="kname">Name on your proofs</label><div class="inp"><input id="kname" maxlength="80" placeholder="e.g. Akylbek Turmakov" autocomplete="name"></div></div>
${btn("Create key", "", "", "margin-top:14px;width:100%", "kmake")}${btn("Import a .proofkey", "", "t", "width:100%", "kimp")}
${S.pendingKey ? `<div class="field"><label for="kpw">Passphrase for this key</label><div class="inp"><input id="kpw" type="password" autocomplete="current-password"></div></div>${btn("Unlock", "", "s", "margin-top:12px;width:100%", "kunlock")}` : ""}</div>`;
    const ready = `<div class="card" style="margin-top:18px;text-align:center;padding:26px 20px 20px;background:radial-gradient(120% 80% at 50% 0%,var(--accs),transparent 70%),var(--s1)"><div style="display:flex;justify-content:center">${sq("v", "pen")}</div><div style="font-size:23px;font-weight:800;letter-spacing:-.5px;margin-top:14px">Prove a file is yours</div><p class="lead" style="font-size:15px;margin-top:6px">Anyone can check your signature with ProofID.</p>${btn("Choose file to sign", "", "", "margin-top:18px;width:100%", "signpick")}</div>`;
    const right = (k ? h2("Your key") + hr("ok", esc(`Ed25519 · ${S.kid}`), esc(k.name), "", "key") : call("What a proof is", "A .proof records a file's SHA-256 fingerprint, your name and the time, signed with your key. Anyone can check it with ProofID, and you can publish it in the registry.", "shield")) +
      (S.signedList.length ? h2("Recently signed") + L(...S.signedList.slice(0, 5).map((e) => row(ft(extOf(e.name)), esc(e.name), fmtDate(e.at), chip("ok", "Signed")))) : "");
    return `<div class="body wide">${rootTop(topLeft(), cb("help", "legend", "", "", "Help"))}<div class="big" style="margin-top:6px">Sign</div>
<div class="cols"><div class="c1">${k ? ready : setup}</div><div class="c2 sidepad">${right}</div></div></div>${isl(2)}`;
  },

  signdetails: () => {
    const f = S.signFile; if (!f || !S.key) return SCREENS.sign();
    return `<div class="body">${hdr("sign", "Sign file")}
${L(row(ft(extOf(f.name)), esc(f.name), size(f.size), "Change", "acc", 0, "@signpick"))}
${h2("Signing as")}${L(row(av(initials(S.key.name)), esc(S.key.name), "Ed25519"), row(sq("", "key"), "Key", esc(S.kid), "", "", 1, "key"))}
<div class="field" style="margin-top:22px"><label for="snote">Note (optional, public)</label><div class="inp ta"><textarea id="snote" rows="2" maxlength="300" placeholder="e.g. Original photo, taken in Almaty">${esc(S.signNote || "")}</textarea></div></div>
${note("Your proof records the file's SHA-256 fingerprint, your name and the time. A .proof file is downloaded; the file itself never leaves your device.")}</div>${foot(btn("Sign file", "", "", "", "signconfirm"))}`;
  },

  signing: () => {
    const st = S.signStep || 1;
    return `<div class="body">${hdr(null, "")}
<div style="margin-top:-10px">${radar(`<span style="width:96px;height:96px;border-radius:30px;background:var(--tv);color:var(--tvx);display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 10px var(--bg)">${ic("pen", 36, 1.7)}</span>`, "var(--acc)")}</div>
<div style="text-align:center;margin-top:-6px"><div style="font-size:26px;font-weight:800;letter-spacing:-.7px;overflow-wrap:anywhere">${esc(`Signing ${S.signFile?.name || ""}`)}</div><div style="color:var(--tx2);font-size:15px;margin-top:4px">${esc(`Step ${st} of 3`)}</div></div>
<div style="margin:18px 0 0">${segs([0, 1, 2].map((i) => (i < st - 1 ? "ok" : i === st - 1 ? "acc" : "idle")))}</div>
<div style="margin-top:16px">${L(...[["Read file"], ["Sign with your key"], ["Save .proof file"]].map(([t], i) => i < st - 1 ? row(G("ok", 24), t, "", "Done", "ok") : i === st - 1 ? row('<span class="spin"></span>', t, "", "Working…", "acc") : row('<span class="hol"></span>', t, "", "Waiting")))}</div></div>`;
  },

  signed: () => {
    const s = S.signed; if (!s) return SCREENS.sign();
    return `<div class="body wide">${hdr("sign", "")}
<div class="cols"><div class="c1">${vhero("ok", "Signed", esc(`Just now · ${s.name}`), ["ok", "ok", "ok"])}</div><div class="c2">
<div class="h2 first">Details</div>${L(row("", "Signed by", "", esc(s.proof.signer.name), "wrap"), row("", "Time", "", esc(s.proof.signed_at), "wrap"), row("", "Key", "", esc(S.kid)), row("", "Proof file", "", esc(`${s.name}.proof`), "wrap"), row("", "SHA-256", "", `<span class="num">${short(s.proof.file.sha256)}</span>`), s.proof.note ? row("", "Note", "", esc(s.proof.note), "wrap") : "")}
${call("Publish it", `Put the .proof in your clone of this repository and run proofid registry add ${esc(s.name)}.proof, then commit and push. Anyone who checks this exact file will see your name.`, "globe")}</div></div></div>${foot(btn("Done", "", "s", "flex:1", "signdone") + btn("Share", "", "", "flex:1.4", "signshare"), 1)}`;
  },

  key: () => {
    const k = S.key; if (!k) return SCREENS.sign();
    const pub = String(k.public || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 24).match(/.{1,4}/g)?.join(" ") || "";
    return `<div class="body nofoot">${hdr(stack.at(-2) || "settings", "Signing key")}
<div class="card" style="margin-top:4px;background:radial-gradient(120% 80% at 100% 0%,var(--accs),transparent 70%),var(--s1)"><div style="display:flex;justify-content:space-between;align-items:center">${sq("v", "key")}${chip("ok", "Active")}</div><div style="font-size:24px;font-weight:800;letter-spacing:-.6px;margin-top:16px">${esc(`Ed25519 · ${S.kid}`)}</div><div style="font-size:14px;color:var(--tx2);margin-top:3px;overflow-wrap:anywhere">${esc(k.name)}</div>
<div class="num" style="margin-top:14px;padding:12px 14px;border-radius:14px;background:var(--s2);font-size:13.5px;color:var(--tx2);letter-spacing:.4px;font-weight:500;overflow-wrap:anywhere">${esc(pub)}</div></div>
<div style="margin-top:6px">${prow("upload", "Back up key", "Locked with a passphrase, to your files", "", "", 'data-a="kexport"')}${prow("copy", "Copy public key", "Share it with whoever runs a registry", "", "", 'data-a="kcopy"')}<div class="prow" data-a="kforget" role="button" tabindex="0"><span class="o" style="color:var(--bad);border-color:var(--badb)">${ic("trash", 21, 1.8)}</span><div class="m"><div class="t" style="color:var(--bad)">Forget key</div><div class="s">Without a backup you can't sign as this key again</div></div><span class="ch">${ic("chev", 18, 2.2)}</span></div></div>
${note("Stored in this browser only. Export a locked copy to keep it safe or to use it with the command line.")}</div>`;
  },

  registry: () => {
    const reg = S.reg;
    if (reg === undefined) return `<div class="body nofoot">${hdr(stack.at(-2) || "verify", "Registry")}<div style="display:flex;justify-content:center;padding-top:80px"><span class="spin"></span></div></div>`;
    if (!reg) return stateF("globe", "tb", "Registry not loaded", "The registry file (registry/registry.json) couldn't be loaded.", "Try again", "", "", "", stack.at(-2) || "verify").replace('class="btn "', 'class="btn " data-a="regretry"');
    const q = S.regQ.trim().toLowerCase();
    const items = (reg.proofs || []).map((p, i) => [p, i]).filter(([p, i]) => (S.regF === 0 || (S.regF === 1) === !!S.regOk[i]) && (!q || [p.file?.name, p.signer?.name, p.file?.sha256, p.note].some((x) => String(x || "").toLowerCase().includes(q))));
    const counts = {}; for (const p of reg.proofs || []) counts[p.signer?.id] = (counts[p.signer?.id] || 0) + 1;
    const T = ["t", "b", "a", "v"];
    return `<div class="body nofoot">${hdr(stack.at(-2) || "verify", "Registry")}
<label class="srch" style="margin-top:4px">${ic("search", 20, 2)}<input id="rq" type="search" placeholder="Name, signer or SHA-256" value="${esc(S.regQ)}" aria-label="Search the registry"></label>
<div class="chips" role="tablist">${["All", "Valid", "Broken"].map((x, i) => `<button type="button" class="fc ${i === S.regF ? "on" : ""}" data-a="regf:${i}" role="tab" aria-selected="${i === S.regF}">${x}</button>`).join("")}</div>
<div id="rlist">${items.length ? h2("Proofs", "", "", items.length) + L(...items.map(([p, i]) => row(ft(extOf(p.file?.name)), esc(p.file?.name), esc(p.signer?.name || "unknown"), chip(S.regOk[i] ? "ok" : "bad", S.regOk[i] ? "Valid" : "Broken"), "", 0, `reg:${i}`))) : `<div class="empty" style="padding-top:60px">${illo("search", "user", "file", "qr")}<h3>No matches</h3><p>Check the name for typos, or search by the signer's name or the file's SHA-256.</p>${q ? btn("Clear search", "", "s", "margin-top:26px;width:200px", "regclear") : ""}</div>`}</div>
${(reg.signers || []).length && !q ? h2("Trusted signers") + `<div style="display:flex;gap:10px;overflow-x:auto;margin:0 -16px;padding:0 16px;scrollbar-width:none">${reg.signers.map((s, j) => `<div class="hcard" style="width:132px;padding:0 8px;text-align:center">${sq(T[j % 4], esc(initials(s.name)), 1)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%">${esc(s.name)}</span><small style="color:var(--tx2)">${esc(`${counts[s.id] || 0} ${(counts[s.id] || 0) === 1 ? "file" : "files"}`)}</small></div>`).join("")}</div>` : ""}
${note("Proofs published by the people who run this page. Every file you check is looked up here automatically.")}</div>`;
  },

  regentry: (i) => {
    const p = S.reg?.proofs?.[i]; if (!p) return SCREENS.registry();
    const ok = S.regOk[i], s = (S.reg.signers || []).find((x) => x.id === p.signer?.id);
    return `<div class="body nofoot wide">${hdr("registry", "Registry entry")}
<div class="cols"><div class="c1">${vhero(ok ? "ok" : "bad", ok ? "Valid" : "Broken", esc(`${p.signer?.name || "unknown"} · ${(p.signed_at || "").slice(0, 10)}`), [ok ? "ok" : "bad", s && s.key === p.signer?.key ? "ok" : "warn"])}</div><div class="c2">
<div class="h2 first">Details</div>${L(row(ft(extOf(p.file?.name)), esc(p.file?.name), size(p.file?.size || 0)), row("", "Signed by", "", esc(p.signer?.name), "wrap"), row("", "Signed at", "", esc(p.signed_at), "wrap"), row("", "Key", "", `<span class="mono">${esc(p.signer?.id)}</span>`, "wrap"), row("", "SHA-256", "", `<span class="num">${short(p.file?.sha256)}</span>`, "acc", 0, `@copy:${p.file?.sha256}`), p.note ? row("", "Note", "", esc(p.note), "wrap") : "")}
${h2("Verified by")}${hr(ok ? "ok" : "bad", "Signature", ok ? "Valid" : "Broken")}${hr(s && s.key === p.signer?.key ? "ok" : "warn", "Signer", s ? "Registered signer" : "Unknown key")}
${s?.url ? `<a class="btn s" href="${esc(s.url)}" target="_blank" rel="noopener" style="margin-top:16px;text-decoration:none">${ic("globe", 19, 2)}<span>Signer's page</span></a>` : ""}
${note("To check a file against this entry, check the file itself: the registry is looked up by its SHA-256.")}</div></div></div>`;
  },

  settings: () => `<div class="body">${rootTop(`<div style="height:46px;display:flex;align-items:center;padding-left:4px">${logo(22)}</div>`, "")}<div class="big" style="margin-top:6px">Settings</div>
<div class="card" data-go="${S.key ? "key" : "sign"}" role="button" tabindex="0" style="display:flex;align-items:center;gap:14px;margin-top:16px;padding:16px">${S.key ? av(initials(S.key.name)) : sq("", "user", 1)}<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:16.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${S.key ? esc(S.key.name) : "No signing key yet"}</div><div style="font-size:13.5px;color:var(--tx2);margin-top:2px">${S.key ? "Key active" : "Make one to sign files"}</div></div><span style="color:var(--tx3)">${ic("chev", 18, 2.2)}</span></div>
<div style="margin-top:8px">${prow("moon", "Appearance", "Dark or light", theme() === "light" ? "Light" : "Dark", "appearance")}${prow("globe", "Language", "App and exported reports", getLang() === "ru" ? "Русский" : "English", "language")}${prow("key", "Signing key", "Back up, copy or forget", "", S.key ? "key" : "sign")}${prow("info", "About and privacy", "Version, source, your data", "", "about")}</div></div>${isl(3)}`,

  appearance: () => {
    const mm = (bg, a, b, acc) => `<div class="mm" style="background:${bg}"><i style="background:${a}"></i><i style="background:${b}"></i><i style="background:${b}"></i><i style="height:24px;width:60%;border-radius:12px;margin:auto auto 0;background:${acc}"></i></div>`;
    const t = theme();
    return `<div class="body nofoot">${hdr("settings", "Appearance")}
<div style="display:flex;gap:12px;margin-top:8px" role="radiogroup"><div class="pv ${t === "light" ? "on" : ""}" data-a="theme:light" role="radio" aria-checked="${t === "light"}" tabindex="0">${mm("#F6F5FB", "#E4E1F0", "#FFFFFF", "#6A4DF4")}<div class="rr"><div class="rad"></div></div>Light</div><div class="pv ${t === "dark" ? "on" : ""}" data-a="theme:dark" role="radio" aria-checked="${t === "dark"}" tabindex="0">${mm("#13121B", "#302F42", "#1C1B27", "#7C5CFF")}<div class="rr"><div class="rad"></div></div>Dark</div></div>
${note("Status colours shift slightly between themes to stay readable. Shapes never change.")}</div>`;
  },

  language: () => `<div class="body nofoot">${hdr("settings", "Language")}<div style="margin-top:4px">${L(radr("English", getLang() === "en", "lang:en", "English"), radr("Русский", getLang() === "ru", "lang:ru", "Russian"))}</div>${note("Reports you export use the same language.")}</div>`,

  about: () => `<div class="body nofoot">${hdr("settings", "About")}
<div style="display:flex;flex-direction:column;align-items:center;margin:18px 0 4px">${logo(32)}<div style="font-size:14px;color:var(--tx2);margin-top:10px;font-weight:500">Version 1.0</div></div>
${h2("Your privacy")}${hr("ok", "Checks run on this device", "Files are never uploaded")}${hr("ok", "No tracking", "No ads, no analytics")}${hr("none", "Stored on this device", "History, your key and settings")}
<div style="margin-top:4px"><a class="prow" href="https://github.com/zetatg/proofid" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span class="o">${ic("file", 21, 1.8)}</span><div class="m"><div class="t">Source code</div><div class="s">github.com/zetatg/proofid</div></div><span class="ch">${ic("chev", 18, 2.2)}</span></a><div class="prow" data-a="clearhist" role="button" tabindex="0"><span class="o" style="color:var(--bad);border-color:var(--badb)">${ic("trash", 21, 1.8)}</span><div class="m"><div class="t" style="color:var(--bad)">Clear history</div></div><span class="ch">${ic("chev", 18, 2.2)}</span></div></div>
${note("A verdict is evidence, not a ruling. Read the reasons.")}</div>`,

  scanner: () => `<video class="scanv" id="mvid" playsinline muted autoplay></video><div style="position:absolute;inset:0;background:rgba(5,4,10,.35);pointer-events:none"></div>
<div style="position:absolute;top:calc(10px + env(safe-area-inset-top,0px));left:16px;right:16px;display:flex;justify-content:space-between;z-index:5">${`<button type="button" class="cb" data-back="${stack.at(-2) || "verify"}" aria-label="Close" style="background:rgba(10,8,20,.5);color:#fff;border-color:rgba(255,255,255,.14)">${ic("x", 21, 1.9)}</button>`}</div>
<div style="position:absolute;left:0;right:0;top:calc(84px + env(safe-area-inset-top,0px));text-align:center;color:#fff;padding:0 16px"><div style="font-size:24px;font-weight:800;letter-spacing:-.5px">Scan a QR code</div><div style="font-size:15px;opacity:.75;margin-top:4px">With a link to a file</div></div>
<div class="vf" style="top:calc(50% - 137px)"><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></div>
<div style="position:absolute;left:16px;right:16px;bottom:calc(34px + env(safe-area-inset-bottom,0px));display:flex;gap:10px">${btn(ic("link", 19, 2) + "<span>Enter link</span>", "link", "", "flex:1;background:rgba(255,255,255,.16);backdrop-filter:blur(10px)")}${btn(ic("image", 19, 2) + "<span>From photos</span>", "", "", "flex:1;background:rgba(255,255,255,.16);backdrop-filter:blur(10px)", "qrphoto")}</div>`,

  link: () => `<div class="body">${hdr(stack.at(-2) || "verify", "Check a link")}
<div class="field" style="margin-top:4px"><label for="lurl">Link to a photo or PDF</label><div class="inp">${ic("link", 19, 2)}<input id="lurl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://example.org/file.pdf" value="${esc(S.linkVal)}"></div></div>
<div style="display:flex;gap:8px;margin-top:12px">${navigator.clipboard?.readText ? `<button type="button" class="fc" data-a="paste">${ic("copy", 16, 2)}<span>Paste</span></button>` : ""}${hasBD ? `<button type="button" class="fc" data-go="scanner">${ic("qr", 16, 2)}<span>Scan instead</span></button>` : ""}</div>
${S.links.length ? h2("Recent links") + L(...S.links.map((x, i) => row(sq("b", "globe"), esc(x.url.replace(/^https?:\/\//, "")), dayLabel(x.at), "", "", 1, `link:${i}`))) : ""}
${note("ProofID downloads the file to this device and checks it here. The website has to allow it: many don't, and then nothing is checked.")}</div>${foot(btn("Check link", "", "", "", "checklink"))}`,

  offline: () => stateF("wifi", "ta", "You're offline", "Integrity, signature, metadata and pixel checks still work on files you have. A link needs a connection.", "Check a file anyway", "@source", "Try again", "@checklink-retry", "link"),
  unsupported: (name) => stateF("file", "tb", "Can't check this file", S.unsupported ? esc(`Couldn't read this file: ${S.unsupported}`) : esc(`ProofID checks JPEG, PNG, WebP, HEIC and PDF files. This one is ${name ? `a .${String(name).split(".").pop()} file` : "something else"}.`), "Choose another file", "@source", "What files work?", "legend"),
  camdenied: () => stateF("cam", "tv", "Camera access is off", "Allow the camera for this site in your browser settings to scan QR codes.", "Enter a link instead", "link", "Try again", "scanner"),
  unreachable: () => stateF("link", "tt", "Can't reach the file", esc("The link may be wrong, the website is down, or it doesn't let other sites download its files. Nothing was checked."), "Try again", "@checklink-retry", "Edit link", "link", "link", S.badLink ? `<p class="mono" style="margin-top:14px;font-size:12.5px;color:var(--tx3)">${esc(S.badLink)}</p>` : ""),
};

function metaCount(r) {
  const m = r.meta; if (!m) return "None";
  const n = Object.keys(m.exif || {}).length, f = m.flags.filter((x) => x.code !== "none").length;
  return `${n} fields, ${f} flagged`;
}

// After-render hooks: bind inputs, start the camera, draw overlays.
const AFTER = {
  evidence: () => {
    const v = S.view, img = document.getElementById("mpv"), ov = document.getElementById("mov");
    if (!img) return;
    img.src = v.mode === "ela" ? v.heat : v.mode === "thumb" ? v.thumbUrl : v.url;
    const drawOv = () => {
      const box = img.getBoundingClientRect(); if (!box.width) return;
      const dpr = devicePixelRatio || 1; ov.width = box.width * dpr; ov.height = box.height * dpr;
      const ctx = ov.getContext("2d"); ctx.clearRect(0, 0, ov.width, ov.height);
      const cm = v.r.pixels?.copymove; if (v.mode !== "clone" || !cm?.found || !img.naturalWidth) return;
      const s = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      const ox = (box.width - dw) / 2, oy = (box.height - dh) / 2, k = (dw / v.r.pixels.width) * dpr;
      const css = getComputedStyle(root);
      const rect = ([x0, y0, x1, y1], color, dash) => { ctx.strokeStyle = color; ctx.lineWidth = 3 * dpr; ctx.setLineDash(dash ? [7 * dpr, 6 * dpr] : []); ctx.strokeRect(ox * dpr + x0 * k, oy * dpr + y0 * k, (x1 - x0) * k, (y1 - y0) * k); };
      ctx.fillStyle = "rgba(255,97,112,.28)"; const [a, b, c, d] = cm.dst; ctx.fillRect(ox * dpr + a * k, oy * dpr + b * k, (c - a) * k, (d - b) * k);
      rect(cm.src, "#fff", true); rect(cm.dst, css.getPropertyValue("--bad").trim() || "#FF6170", false);
    };
    img.onload = drawOv; if (img.complete) drawOv();
    const ro = new ResizeObserver(drawOv); ro.observe(img); S.cleanup.push(() => ro.disconnect());
  },
  history: () => {
    const q = document.getElementById("hq");
    q.oninput = () => { S.histQ = q.value; const pos = q.selectionStart; draw(); const n = document.getElementById("hq"); n.focus(); n.setSelectionRange(pos, pos); };
  },
  registry: async () => {
    if (S.reg === undefined) {
      const reg = await loadRegistry();
      S.regOk = reg ? await Promise.all((reg.proofs || []).map((p) => P.checkSig(p))) : [];
      S.reg = reg; if (stack.at(-1) === "registry") draw();
      return;
    }
    const q = document.getElementById("rq"); if (!q) return;
    q.oninput = () => { S.regQ = q.value; const pos = q.selectionStart; draw(); const n = document.getElementById("rq"); n.focus(); n.setSelectionRange(pos, pos); };
  },
  sign: async () => { if (edOk === null) { await ed25519(); if (edOk === false && stack.at(-1) === "sign") draw(); } },
  signdetails: () => { const t = document.getElementById("snote"); if (t) t.oninput = () => { S.signNote = t.value; }; },
  link: () => { const i = document.getElementById("lurl"); i.oninput = () => { S.linkVal = i.value; }; i.onkeydown = (e) => { if (e.key === "Enter") act("checklink"); }; },
  scanner: async () => {
    const vid = document.getElementById("mvid");
    let stream, stop = false, timer;
    S.cleanup.push(() => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); });
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
    catch (e) { if (!stop) go("camdenied", undefined, true); return; }
    if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
    vid.srcObject = stream; await vid.play().catch(() => {});
    const bd = new BarcodeDetector({ formats: ["qr_code"] });
    const tick = async () => {
      if (stop) return;
      try { const codes = await bd.detect(vid); if (codes.length) return onQR(codes[0].rawValue); } catch { /* frame not ready */ }
      timer = setTimeout(tick, 250);
    };
    tick();
  },
};
function onQR(val) {
  if (/^https?:\/\//i.test(val)) { S.linkVal = val; go("link", undefined, true); runLink(val); }
  else toast(tr(`Not a link: ${val.slice(0, 60)}`));
}

// ---------- sheets ----------
function sourceSheet() {
  closeSheet();
  const srcI = (icn, t, a) => `<button type="button" data-a="${a}" style="display:flex;flex-direction:column;align-items:center;gap:10px;color:#fff;font-weight:600;font-size:15px;min-width:0"><span style="width:76px;height:76px;border-radius:38px;border:1.5px solid rgba(255,255,255,.38);background:rgba(255,255,255,.06);display:flex;align-items:center;justify-content:center">${ic(icn, 26, 1.7)}</span><span>${t}</span></button>`;
  root.querySelector(".scr").insertAdjacentHTML("beforeend", `<div class="dim" data-a="closesheet" style="background:transparent"></div><div class="srcsheet" role="dialog" aria-modal="true" style="position:absolute;left:0;right:0;bottom:0;top:max(80px,calc(100% - 600px));z-index:45;border-radius:34px 34px 0 0;background:radial-gradient(100% 60% at 50% 0%,#8D6BFF 0%,rgba(141,107,255,0) 70%),linear-gradient(180deg,#5634E0,#3A1FA6);padding:34px 28px 0;overflow-y:auto">
<div style="color:#fff;text-align:center;font-size:24px;font-weight:800;letter-spacing:-.5px">Check a file</div><div style="color:rgba(255,255,255,.72);text-align:center;font-size:15px;margin-top:6px">Pick where the file is</div>
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:26px 8px;margin-top:34px">${srcI("file", "Files", "src:files")}${srcI("image", "Photos", "src:photos")}${srcI("cam", "Camera", "src:camera")}${hasBD ? srcI("qr", "Scan QR", "src:qr") : ""}${srcI("link", "Link", "src:link")}${srcI("grid", "Samples", "samples")}</div>
<p style="color:rgba(255,255,255,.66);text-align:center;font-size:13.5px;line-height:1.45;margin:26px 8px 0">Have a .proof? Choose it together with its file in Files.</p>
<div style="display:flex;justify-content:center;padding:26px 0 calc(38px + env(safe-area-inset-bottom,0px))"><button type="button" data-a="closesheet" aria-label="Close" style="width:52px;height:52px;border-radius:26px;background:rgba(255,255,255,.14);color:#fff;display:flex;align-items:center;justify-content:center">${ic("x", 22, 2.2)}</button></div></div>`);
}
function samplesSheet() {
  openSheet(`<h4>Sample files</h4><p class="lead">Test cases that ship with this site.</p>${SAMPLES.map(([f, l, k]) => row(ft(extOf(f)), esc(l), esc(f), G(k, 22), "", 0, `@sample:${f}`)).join("")}${btn("Cancel", "", "s", "margin-top:16px;width:100%", "closesheet")}`);
}

// ---------- actions ----------
async function act(a, el) {
  const [name, ...rest] = a.split(":"), arg = rest.join(":");
  const v = S.view;
  switch (name) {
    case "closesheet": return closeSheet();
    case "source": return sourceSheet();
    case "samples": return samplesSheet();
    case "sample": closeSheet(); return openSample(arg);
    case "src": {
      closeSheet();
      if (arg === "files") return takeFiles(await pick("", { multiple: true }));
      if (arg === "photos") return takeFiles(await pick("image/*"));
      if (arg === "camera") return takeFiles(await pick("image/*", { capture: "environment" }));
      if (arg === "qr") return go("scanner");
      if (arg === "link") return go("link");
      return;
    }
    case "cancel": S.caseN++; return back("verify");
    case "copysha": return copy(v.r.file.sha256, "SHA-256 copied");
    case "copy": return copy(arg, "Copied");
    case "mode": v.mode = arg; return draw();
    case "metatab": S.metaTab = +arg; return draw();
    case "histf": S.histF = +arg; return draw();
    case "regf": S.regF = +arg; return draw();
    case "regclear": S.regQ = ""; return draw();
    case "regretry": registryP = null; S.reg = undefined; return draw();
    case "theme": setTheme(arg === "toggle" ? (theme() === "light" ? "dark" : "light") : arg); return draw();
    case "lang": setLang(arg === "toggle" ? (getLang() === "ru" ? "en" : "ru") : arg); return draw();
    case "json": return download(`${v.r.file.name}.proofid.json`, JSON.stringify(v.r, null, 2));
    case "print": return printReport(v.r);
    case "share": return shareResult();
    case "sharejson": { const f = new File([JSON.stringify(v.r, null, 2)], `${v.r.file.name}.proofid.json`, { type: "application/json" }); return navigator.share(navigator.canShare?.({ files: [f] }) ? { files: [f] } : { title: "ProofID", text: shareText(v.r) }).catch(() => {}); }
    case "sendshare": closeSheet(); return navigator.share({ title: "ProofID", text: shareText(v.r) }).catch(() => {});
    case "copysummary": closeSheet(); return copy(shareText(v.r), "Summary copied");
    case "paste": try { S.linkVal = await navigator.clipboard.readText(); draw(); } catch { toast(tr("Couldn't read the clipboard")); } return;
    case "checklink": { const u = (document.getElementById("lurl")?.value ?? S.linkVal).trim(); if (!u) return toast(tr("Type or paste a link first")); return runLink(u); }
    case "checklink-retry": return S.linkVal ? (stack.pop(), runLink(S.linkVal)) : go("link", undefined, true);
    case "qrphoto": {
      const [f] = await pick("image/*"); if (!f) return;
      try { const bmp = await createImageBitmap(f); const codes = await new BarcodeDetector({ formats: ["qr_code"] }).detect(bmp); if (codes.length) return onQR(codes[0].rawValue); toast(tr("No QR code found in that picture")); }
      catch { toast(tr("No QR code found in that picture")); }
      return;
    }
    case "clearhist":
      return openSheet(`<h4>Clear history?</h4><p class="lead">Removes every saved result from this device. Your files and your key stay.</p>${btn("Clear history", "", "d", "margin-top:8px;width:100%", "clearhist2")}${btn("Cancel", "", "t", "margin-top:2px;width:100%", "closesheet")}`);
    case "clearhist2": S.hist = []; store.set("proofid.m.history", null); closeSheet(); return toast(tr("History cleared"));
    // signing
    case "kmake": {
      const n = document.getElementById("kname").value.trim(); if (!n) return toast(tr("Type the name that should appear on your proofs"));
      S.key = await P.generate(n); localStorage.setItem("proofid.key", JSON.stringify(S.key)); await keyId(); toast(tr("Key created. Export a locked backup")); return draw();
    }
    case "kimp": {
      const [f] = await pick(".proofkey,.json"); if (!f) return;
      let k; try { k = JSON.parse(await f.text()); } catch { return toast(tr("Not a .proofkey file")); }
      if (!k.public) return toast(tr("Not a .proofkey file"));
      if (k.private) { S.key = k; localStorage.setItem("proofid.key", JSON.stringify(k)); await keyId(); return draw(); }
      S.pendingKey = k; draw(); document.getElementById("kpw")?.focus(); return;
    }
    case "kunlock":
      try { S.key = await P.unlock(S.pendingKey, document.getElementById("kpw").value); S.pendingKey = null; localStorage.setItem("proofid.key", JSON.stringify(S.key)); await keyId(); toast(tr("Key unlocked")); draw(); }
      catch (err) { toast(tr(err.message)); }
      return;
    case "kexport":
      openSheet(`<h4>Back up key</h4><p class="lead">The backup is locked with a passphrase. Keep both safe.</p><div class="field"><label for="xpw">Passphrase for the backup</label><div class="inp"><input id="xpw" type="password" placeholder="at least 8 characters" autocomplete="new-password"></div></div>${btn("Export locked key", "", "", "margin-top:16px;width:100%", "kexport2")}${btn("Cancel", "", "t", "margin-top:2px;width:100%", "closesheet")}`);
      return document.getElementById("xpw")?.focus();
    case "kexport2": {
      const pw = document.getElementById("xpw").value; if (pw.length < 8) return toast(tr("Use a passphrase of at least 8 characters"));
      download(`${S.key.name.toLowerCase().replace(/[^a-z0-9а-яёәғқңөұүһі]+/gi, "-")}.proofkey`, JSON.stringify(await P.lock(S.key, pw), null, 2)); return closeSheet();
    }
    case "kcopy": return copy(S.key.public, "Public key copied");
    case "kforget":
      return openSheet(`<h4>Forget this key?</h4><p class="lead">Forget this key in this browser? Without a backup you can't sign as this key again.</p>${btn("Forget key", "", "d", "margin-top:8px;width:100%", "kforget2")}${btn("Cancel", "", "t", "margin-top:2px;width:100%", "closesheet")}`);
    case "kforget2": S.key = null; S.kid = ""; localStorage.removeItem("proofid.key"); closeSheet(); return tab("sign");
    case "signpick": { const [f] = await pick(""); if (!f) return; S.signFile = f; S.signNote = ""; return stack.at(-1) === "signdetails" ? draw() : go("signdetails"); }
    case "signconfirm":
      return openSheet(`<div style="display:flex;justify-content:center;margin:4px 0 16px"><span class="sq k-v" style="width:72px;height:72px;border-radius:24px">${ic("pen", 34, 1.9)}</span></div><h4 style="text-align:center;overflow-wrap:anywhere">${esc(`Sign ${S.signFile.name}?`)}</h4><p class="lead" style="text-align:center">You can't unsign it. The proof says you vouch for this exact file.</p>${L(row("", "Signing as", "", esc(S.key.name), "wrap"), row("", "Key", "", esc(S.kid)))}${btn("Sign now", "", "", "margin-top:16px;width:100%", "dosign")}${btn("Cancel", "", "t", "margin-top:2px;width:100%", "closesheet")}`);
    case "dosign": return doSign();
    case "signdone": S.signed = null; return tab("sign");
    case "signshare": {
      const s = S.signed;
      const canFile = navigator.canShare?.({ files: [new File([s.text], `${s.name}.proof`, { type: "application/json" })] });
      return openSheet(`<h4>Share signed file</h4><p class="lead">Send the .proof file with the document so others can check it.</p>${canFile ? row(sq("v", "share"), "Share .proof", "Messages, mail, other apps", "", "", 0, "@sharefile") : ""}${row(sq("b", "down"), "Download .proof again", esc(`${s.name}.proof`), "", "", 0, "@dlproof")}${row(sq("t", "copy"), "Copy proof JSON", "Paste it anywhere", "", "", 0, "@copyproof")}${row(sq("a", "shield"), "Verify it now", "Check the file with its proof", "", "", 0, "@verifysigned")}${btn("Cancel", "", "s", "margin-top:16px;width:100%", "closesheet")}`);
    }
    case "sharefile": closeSheet(); return navigator.share({ files: [new File([S.signed.text], `${S.signed.name}.proof`, { type: "application/json" })] }).catch(() => {});
    case "dlproof": closeSheet(); return download(`${S.signed.name}.proof`, S.signed.text);
    case "copyproof": closeSheet(); return copy(S.signed.text, "Copied");
    case "verifysigned": { closeSheet(); const s = S.signed; stack.length = 1; stack[0] = "verify"; return runCase(s.bytes, s.name, s.file, s.proof); }
  }
}
async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(tr(msg)); } catch { toast(tr("Couldn't copy")); } }
async function keyId() { S.kid = S.key ? await P.keyId(S.key.public) : ""; }
async function doSign() {
  closeSheet();
  const f = S.signFile, note = (S.signNote || "").trim();
  S.signStep = 1; go("signing", undefined, true);
  const bytes = await readBytes(f); await wait(350);
  S.signStep = 2; draw();
  const proof = await P.sign(bytes, f.name, S.key, note); await wait(350);
  S.signStep = 3; draw();
  const text = JSON.stringify(proof, null, 2);
  download(`${f.name}.proof`, text); await wait(300);
  S.signed = { name: f.name, proof, text, bytes, file: f };
  S.signedList = [{ name: f.name, at: new Date().toISOString(), sha: proof.file.sha256 }, ...S.signedList].slice(0, 10); store.set("proofid.m.signed", S.signedList);
  go("signed", undefined, true);
}
function shareText(r) {
  const sm = summary(r);
  return [`ProofID: ${tr(sm.word)} (${tr(sm.right)}) · ${r.file.name}`, ...sm.cs.map((x) => `${tr(x.n)}: ${tr(x.s)}`), `SHA-256 ${r.file.sha256}`].join("\n");
}
function shareResult() {
  openSheet(`<h4>Share report</h4><p class="lead">People see the result and findings, never your file.</p>${row(sq("v", "copy"), "Copy summary", "Result and six checks as text", "", "", 0, "@copysummary")}${navigator.share ? row(sq("b", "share"), "Send to…", "Messages, mail, other apps", "", "", 0, "@sendshare") : ""}${row(sq("a", "down"), "Report", "JSON or print to PDF", "", "", 1, "export")}${btn("Cancel", "", "s", "margin-top:16px;width:100%", "closesheet")}`);
}
function printReport(r) {
  const sm = summary(r), col = { ok: "#0F9F65", warn: "#C27400", bad: "#E5364A", none: "#5F5C73" };
  const t = (s) => esc(tr(s));
  const html = `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${esc(r.file.name)} · ProofID</title><style>body{font:14px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#14121F;margin:32px;max-width:640px}h1{font-size:22px;margin:16px 0 2px}.s{color:#5F5C73;font-size:12.5px}.v{margin:16px 0;padding:12px 14px;border-radius:12px;border:1px solid #ddd;font-weight:800;font-size:17px}table{width:100%;border-collapse:collapse;margin-top:8px}td{padding:8px 0;border-bottom:1px solid #ECEAF3}td+td{text-align:right;font-weight:700}li{margin:4px 0}.h{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;word-break:break-all;color:#5F5C73}</style></head><body>
${LOGO.l.replace("<svg ", '<svg style="height:20px;width:auto" ')}<h1>${t("Verification report")}</h1><div class="s">${esc(r.file.name)} · ${esc(size(r.file.size))} · ${esc(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</div>
<div class="v" style="color:${col[sm.k]}">${t(sm.word)} <span style="font-weight:600;color:#5F5C73;font-size:13px">· ${t(sm.right)} · ${t(r.verdict.headline)}</span></div>
<table>${sm.cs.map((x) => `<tr><td>${t(x.n)}</td><td style="color:${col[x.k] || "#5F5C73"}">${t(x.s)}</td></tr>`).join("")}</table>
<h3>${t("Findings")}</h3><ul>${r.verdict.reasons.map((x) => `<li>${esc(tr(x.text))}</li>`).join("")}</ul><p class="h">SHA-256 ${esc(r.file.sha256)}</p><p class="s">${t("A verdict is evidence, not a ruling. Read the reasons.")}</p></body></html>`;
  const fr = Object.assign(document.createElement("iframe"), { srcdoc: html });
  fr.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  fr.onload = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); };
  document.body.append(fr);
}

// ---------- events ----------
root.addEventListener("click", (e) => {
  const a = e.target.closest("[data-a]");
  if (a && root.contains(a)) { e.preventDefault(); return act(a.dataset.a, a); }
  const b = e.target.closest("[data-back]"); if (b) return back(b.dataset.back);
  const t = e.target.closest("[data-tab]"); if (t) return tab(t.dataset.tab);
  const g = e.target.closest("[data-go]"); if (!g || !g.dataset.go) return;
  const d = g.dataset.go;
  if (d.startsWith("@")) return act(d.slice(1), g);
  const [id, arg] = d.split(":");
  if (id === "hist") return openHistory(+arg);
  if (id === "sig") return go("signature", +arg);
  if (id === "reg") return go("regentry", +arg);
  if (id === "link" && arg !== undefined) { const l = S.links[+arg]; if (l) { S.linkVal = l.url; return runLink(l.url); } }
  if (id === "result") return back("result");
  go(id);
});
root.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"],[role="tab"],[role="radio"]')) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && root.querySelector(".sheet,.srcsheet")) closeSheet();
});
// Drag and drop: a file dropped anywhere is checked; on the Sign screens it is signed.
let dragN = 0;
const signing = () => ["sign", "signdetails"].includes(stack.at(-1)) && S.key;
addEventListener("dragenter", (e) => {
  if (!e.dataTransfer?.types?.includes("Files") || ["checking", "signing"].includes(stack.at(-1))) return;
  if (dragN++ === 0) { root.querySelector(".dropov b").textContent = tr(signing() ? "Drop to sign" : "Drop to check"); root.classList.add("dragging"); }
});
addEventListener("dragleave", () => { if (dragN && --dragN === 0) root.classList.remove("dragging"); });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault(); dragN = 0; root.classList.remove("dragging");
  const files = [...(e.dataTransfer?.files || [])], cur = stack.at(-1);
  if (!files.length || ["checking", "signing"].includes(cur)) return;
  if (signing()) { S.signFile = files[0]; S.signNote = ""; return cur === "signdetails" ? draw() : go("signdetails"); }
  takeFiles(files);
});
addEventListener("online", () => { if (stack.at(-1) === "verify") draw(); });
addEventListener("offline", () => { if (stack.at(-1) === "verify") draw(); });
// Redraw when the language changes, so dates and computed strings follow.
new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

(async () => {
  if (S.key) await keyId();
  draw();
})();
