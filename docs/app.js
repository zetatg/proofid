// ProofID web app: Verify, Sign, Registry. Every check runs here, in the browser.
import { check, verdict, kind } from "./check.js";
import * as P from "./proof.js";
import { tr } from "./i18n.js";
import { copymove, elaStats, loadImage, toGray, ela as elaImage } from "./pixels.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const size = (n) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${(n / 1024).toFixed(0)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } } };
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); }
function download(name, data, type = "application/json") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const readBytes = async (f) => new Uint8Array(await f.arrayBuffer());

// --- theme + tabs ----------------------------------------------------------------------------
$("#theme").onclick = () => {
  const t = document.documentElement.dataset.theme === "paper" ? "darkroom" : "paper";
  document.documentElement.dataset.theme = t; store.set("proofid.theme", t);
};
function route() {
  const tab = (location.hash.slice(1) || "verify").split("/")[0];
  const known = ["verify", "sign", "registry"].includes(tab) ? tab : "verify";
  for (const el of document.querySelectorAll(".tab")) el.hidden = el.id !== `tab-${known}`;
  for (const a of document.querySelectorAll(".tabs a")) a.setAttribute("aria-selected", a.dataset.tab === known);
  if (known === "registry") renderRegistry();
  if (known === "sign") renderSign();
}
addEventListener("hashchange", route);

// --- registry --------------------------------------------------------------------------------
let registryP = null;
const loadRegistry = () => (registryP ||= fetch("registry/registry.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));

// --- verify ----------------------------------------------------------------------------------
const SAMPLES = [
  ["c2pa-camera.jpg", "Camera photo with Content Credentials", "--ok"],
  ["registered.jpg", "Photo in the public registry", "--ok"],
  ["signed.pdf", "Signed diploma (PDF)", "--ok"],
  ["c2pa-tampered.jpg", "Credentials, then edited", "--bad"],
  ["signed-tampered.pdf", "Signed PDF, then changed", "--bad"],
  ["c2pa-ai.jpg", "AI image with credentials", "--ai"],
  ["ai-sd.png", "Stable Diffusion PNG", "--ai"],
  ["exif-edited.jpg", "Photoshopped and cropped", "--warn"],
  ["copymove.jpg", "Cloned patch", "--warn"],
  ["signed-modified.pdf", "PDF changed after signing", "--warn"],
];
$("#samples").innerHTML = SAMPLES.map(([f, l, c]) => `<button class="chip" data-f="${f}" style="--c: var(${c})"><i></i>${esc(l)}</button>`).join("");
$("#samples").onclick = async (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  const res = await fetch(`samples/${b.dataset.f}`);
  if (!res.ok) return toast("Couldn't load that sample");
  const blob = await res.blob();
  openCase(new Uint8Array(await blob.arrayBuffer()), b.dataset.f, blob, null);
};

const drop = $("#drop");
for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); takeFiles([...e.dataTransfer.files]); });
$("#pick").onchange = (e) => { takeFiles([...e.target.files]); e.target.value = ""; };
// Dropping anywhere on the Verify tab works too.
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { if (!e.defaultPrevented && !$("#tab-verify").hidden) { e.preventDefault(); takeFiles([...e.dataTransfer.files]); } });

async function takeFiles(files) {
  if (!files.length) return;
  const proofs = files.filter((f) => /\.proof$/i.test(f.name)), rest = files.filter((f) => !/\.proof$/i.test(f.name));
  let proof = null;
  if (proofs.length) {
    try { proof = JSON.parse(await proofs[0].text()); } catch { return toast("That .proof file isn't valid JSON"); }
  }
  if (!rest.length) return toast(proof ? `Now add the file this proof is for (${proof.file?.name || "unknown"})` : "Nothing to check");
  const f = rest.find((x) => proof && x.name === proof.file?.name) || rest[0];
  openCase(await readBytes(f), f.name, f, proof);
  if (rest.length > 1) toast(`Checked ${f.name}. Drop the others one at a time`);
}

let caseN = 0;
async function openCase(bytes, name, blob, proof) {
  const n = ++caseN, el = $("#case");
  el.innerHTML = `<div class="case"><div class="sheet"><p class="scanning">Examining ${esc(name)}</p></div></div>`;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  const registry = await loadRegistry();
  let r;
  try { r = await check(bytes, { name, proof, registry }); }
  catch (err) { el.innerHTML = `<div class="case"><div class="sheet"><p>Couldn't read this file: ${esc(err.message)}</p></div></div>`; return; }
  const view = { r, blob, url: r.file.kind === "image" ? URL.createObjectURL(blob) : null, heat: null, thumbUrl: r.thumb ? URL.createObjectURL(new Blob([r.thumb], { type: "image/jpeg" })) : null, mode: "original", scanning: r.file.kind === "image" };
  renderCase(view);
  if (r.file.kind !== "image") return;
  try {
    const img = await loadImage(blob, 480);
    await new Promise((res) => setTimeout(res, 30)); // let the page paint first
    const gray = toGray(img.ctx.getImageData(0, 0, img.w, img.h).data);
    const px = { width: img.w, height: img.h, copymove: copymove(gray, img.w, img.h) };
    if (r.file.format === "JPEG") {
      const e = await elaImage(img);
      px.ela = elaStats(e.diff, img.w, img.h);
      view.heat = URL.createObjectURL(e.heat);
    }
    if (n !== caseN) return;
    r.pixels = px; r.verdict = verdict(r);
  } catch { r.pixels_error = "This browser can't decode the image, so the pixel checks were skipped"; }
  if (n !== caseN) return;
  view.scanning = false;
  renderCase(view);
}

const LABELS = { make: "Camera make", model: "Model", software: "Software", modified: "Modified", taken: "Taken", offset: "Time zone", lens: "Lens", serial: "Body serial", lens_serial: "Lens serial", owner: "Owner", artist: "Artist", host_computer: "Computer", copyright: "Copyright", unique_id: "Image ID", width: "Recorded width", height: "Recorded height", lat: "Latitude", lon: "Longitude", alt: "Altitude (m)", direction: "Facing (°)", gps_time: "GPS time", thumbnail: "Thumbnail" };
const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
const kv = (rows) => `<table class="kv">${rows.filter((x) => x && x[1] !== undefined && x[1] !== null && x[1] !== "").map(([k, v, raw, mono]) => `<tr><th>${esc(k)}</th><td${mono ? ' class="mono"' : ""}>${raw ? v : esc(v)}</td></tr>`).join("")}</table>`;
const cn = (c) => c?.subject?.CN || c?.subject?.O || "unknown";
const org = (c) => [c?.subject?.O, c?.subject?.C].filter(Boolean).join(", ");
const date = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : "");
const MARK = { bad: "✗", warn: "!", good: "✓", info: "·" };
const STAMP_SUB = {
  VERIFIED: "A valid signature covers this exact file. Who signed it is in the reasons below.",
  ALTERED: "A signature or proof exists, but the file no longer matches it.",
  "AI-GENERATED": "The file itself says an AI generator made it.",
  SUSPICIOUS: "Nothing vouches for this file, and some traces point to editing.",
  UNSIGNED: "No credentials, signature or proof. That's normal for most files: it just means nothing here can vouch for it.",
};

function exhibit(n, title, meta, body, open = false) {
  return `<details class="ex"${open ? " open" : ""}><summary><span class="n">Exhibit ${n}</span><h3>${esc(title)}</h3><span class="meta">${meta}</span></summary><div class="ex-body">${body}</div></details>`;
}

function renderCase(v) {
  const { r } = v, vd = r.verdict, el = $("#case");
  const isImg = r.file.kind === "image";
  const views = isImg ? [["original", "Original"], v.heat && ["ela", "Error levels"], r.pixels?.copymove?.found && ["clone", "Clone map"], v.thumbUrl && ["thumb", "Hidden thumbnail"]].filter(Boolean) : [];
  const seal = { VERIFIED: "--ok", ALTERED: "--bad", "AI-GENERATED": "--ai", SUSPICIOUS: "--warn", UNSIGNED: "--none" }[vd.stamp];
  const left = isImg
    ? `<div class="photo"><div class="frame"><img id="pv" alt="Preview of ${esc(r.file.name)}"><canvas class="over" id="ov"></canvas></div><div class="cap">${esc(r.file.name)}</div></div>
       ${views.length > 1 ? `<div class="views" id="views">${views.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${v.mode === k}">${l}</button>`).join("")}</div>` : ""}<div class="views-note" id="vnote"></div>`
    : `<div class="doc" style="--c: var(${seal})">${"<i></i>".repeat(14)}<span class="seal"></span></div>`;
  const reasons = vd.reasons.map((x) => `<li class="${x.level}"><b>${MARK[x.level]}</b><span>${esc(x.text)}</span></li>`).join("");
  let n = 0; const L = () => "ABCDEFGH"[n++];
  const ex = [];
  if (isImg) ex.push(c2paExhibit(L(), r.c2pa));
  if (r.file.kind === "pdf") ex.push(pdfExhibit(L(), r.pdf));
  if (isImg) ex.push(metaExhibit(L(), r.meta, v.thumbUrl));
  if (isImg) ex.push(pixelExhibit(L(), r, v.scanning));
  ex.push(proofExhibit(L(), r));
  ex.push(fileExhibit(L(), r));
  el.innerHTML = `<div class="case${v.shown ? " still" : ""}">
    <div class="folder-tab">Case ${esc(r.file.sha256.slice(0, 8))} <span>${new Date().toISOString().slice(0, 10)} · ${esc(r.file.format || r.file.kind)} · ${size(r.file.size)}</span></div>
    <div class="sheet">
      <div class="head">
        <div class="exhibit">${left}</div>
        <div class="verdict">
          <div class="stamp" data-s="${vd.stamp}">${vd.stamp}</div>
          <p class="headline">${esc(vd.headline)}</p>
          <p class="sub">${esc(vd.headline === "Signed, but with warnings" ? "A valid signature is here, but something else needs a look." : STAMP_SUB[vd.stamp])}</p>
          <ul class="reasons">${reasons}</ul>
          ${v.scanning ? `<p class="scanning">Scanning pixels for cloned areas</p>` : ""}
        </div>
      </div>
      <div class="exhibits">${ex.join("")}</div>
    </div></div>`;
  const stampChanged = v.shown && v.shown !== vd.stamp;
  if (v.shown && !stampChanged) $(".stamp", el).classList.add("still");
  v.shown = vd.stamp;
  if (isImg) { setView(v, v.mode); const vs = $("#views"); if (vs) vs.onclick = (e) => { const b = e.target.closest("button"); if (b) setView(v, b.dataset.v); }; }
  $("#dl-report")?.addEventListener("click", () => download(`${r.file.name}.proofid.json`, JSON.stringify(r, null, 2)));
  $("#print")?.addEventListener("click", () => { for (const d of document.querySelectorAll("details.ex")) d.open = true; print(); });
}

function setView(v, mode) {
  v.mode = mode;
  const img = $("#pv"), ov = $("#ov"), note = $("#vnote");
  if (!img) return;
  img.src = mode === "ela" ? v.heat : mode === "thumb" ? v.thumbUrl : v.url;
  for (const b of document.querySelectorAll("#views button")) b.setAttribute("aria-pressed", b.dataset.v === mode);
  const ctx = ov.getContext("2d");
  const draw = () => {
    ov.width = img.clientWidth * devicePixelRatio; ov.height = img.clientHeight * devicePixelRatio;
    ctx.clearRect(0, 0, ov.width, ov.height);
    const cm = v.r.pixels?.copymove;
    if (mode !== "clone" || !cm?.found) return;
    const k = ov.width / v.r.pixels.width, css = getComputedStyle(document.documentElement);
    const box = ([x0, y0, x1, y1], color, label) => {
      ctx.strokeStyle = color; ctx.lineWidth = 3 * devicePixelRatio; ctx.setLineDash([8 * devicePixelRatio, 5 * devicePixelRatio]);
      ctx.strokeRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k);
      ctx.setLineDash([]); ctx.fillStyle = color; ctx.font = `700 ${13 * devicePixelRatio}px "Anonymous Pro", monospace`;
      ctx.fillText(label, x0 * k + 4, y0 * k - 6 * devicePixelRatio < 12 ? y1 * k + 16 * devicePixelRatio : y0 * k - 6 * devicePixelRatio);
    };
    box(cm.src, css.getPropertyValue("--warn").trim() || "#a35f00", tr("SOURCE"));
    box(cm.dst, css.getPropertyValue("--bad").trim() || "#b3261e", tr("COPY"));
  };
  img.onload = draw; if (img.complete) draw();
  note.textContent = { original: "", ela: "Error levels: bright areas changed more when re-saved. Edges and fine texture are always bright; look for a patch that glows differently from similar surroundings.", clone: "The dashed boxes mark an area that appears twice in the image.", thumb: "The preview the camera stored inside the file. If it shows more than the photo, the photo was cropped." }[mode];
}

function c2paExhibit(n, c) {
  if (!c?.present) return exhibit(n, "Content Credentials", "none", `<p class="muted">No Content Credentials (C2PA) in this file. Most photos don't have them yet. Some newer cameras and phones, and editors like Adobe Photoshop, add them. Social networks often strip them on upload.</p>`);
  const sp = c.signature === "valid" ? pill("ok", "signature valid") : c.signature === "invalid" ? pill("bad", "signature broken") : pill("warn", `signature ${c.signature}`);
  const hp = c.data_hash === "match" ? pill("ok", "image unchanged") : c.data_hash === "mismatch" ? pill("bad", "image changed") : pill("warn", "image not covered");
  const acts = (c.actions || []).map((a) => `${esc(a.action)}${a.agent ? ` <span class="muted">by</span> ${esc(a.agent)}` : ""}${a.when ? ` <span class="muted">at ${esc(a.when)}</span>` : ""}${a.source ? ` <span class="muted">(${esc(a.source)})</span>` : ""}`).join("<br>");
  const body = kv([
    ["Status", `${sp} ${hp}${c.assertions?.bad ? " " + pill("bad", `${c.assertions.bad} statement(s) altered`) : ""}${c.ai_generated ? " " + pill("ai", "AI-generated") : ""}`, true],
    ["Signed by", c.signer ? `${cn(c.signer)}${org(c.signer) ? ` (${org(c.signer)})` : ""}` : "no certificate"],
    ["Issued by", c.signer ? cn({ subject: c.signer.issuer }) : ""],
    ["Certificate", c.signer ? `${date(c.signer.not_before)} to ${date(c.signer.not_after)}${c.signer.self_signed ? ", self-signed" : ""}` : ""],
    ["Algorithm", c.alg, false, true],
    ["Made with", c.generator],
    ["Title", c.title],
    ["History", acts, true],
    ["Ingredients", (c.ingredients || []).map((i) => (typeof i === "string" ? i : `${i.title || "untitled"}${i.relationship ? ` (${i.relationship})` : ""}`)).join(", ")],
    ["Author", (c.authors || []).join(", ")],
    ["Statements", `${c.assertions?.ok ?? 0} intact${c.assertions?.bad ? `, ${c.assertions.bad} altered` : ""}`],
    ["Timestamp", c.timestamped ? "yes (not checked)" : "none"],
  ]) + `<p class="note">ProofID checks the signature and the hashes. It doesn't check the signer against the official C2PA trust list, so read who signed it.</p>`;
  return exhibit(n, "Content Credentials", `${esc(c.alg || "")} · ${esc(cn(c.signer))}`, body, true);
}

function pdfExhibit(n, sigs) {
  if (!sigs?.length) return exhibit(n, "Digital signatures", "none", `<p class="muted">This PDF has no digital signatures. A scanned stamp or a drawn signature on the page is only a picture and proves nothing by itself.</p>`, true);
  const cards = sigs.map((s, i) => {
    const status = (s.integrity === "intact" ? pill("ok", "content intact") : s.integrity === "modified" ? pill("bad", "content changed") : pill("warn", "content unknown")) + " " +
      (s.signature === "valid" ? pill("ok", "signature valid") : s.signature === "invalid" ? pill("bad", "signature broken") : pill("warn", s.signature === "unsupported-gost" ? "GOST: check with NCALayer" : "can't check")) +
      (s.added_after ? " " + pill("warn", `${s.added_after} B added later`) : "");
    const chain = (s.chain || []).map((c, k) => `<span>${esc(cn(c))}</span>${k < s.chain.length - 1 ? `<em>${s.chain_links?.[k] === "valid" ? "← signed by" : "← ?"}</em>` : ""}`).join("");
    return `<div class="sigcard">${sigs.length > 1 ? `<h3 style="font-size:17px;margin-bottom:6px">Signature ${i + 1}</h3>` : ""}${kv([
      ["Status", status, true], ["Signer", s.name || cn(s.chain?.[0])], ["Reason", s.reason], ["Location", s.location], ["Date", s.date || (s.signing_time ? new Date(s.signing_time * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "")],
      ["Chain", chain ? `<div class="chain">${chain}</div>${s.chain_complete ? "" : '<span class="muted">incomplete: the issuer is not in the file</span>'}` : "", true],
      ["Cert at signing", s.cert_valid_at_signing === false ? "not valid" : s.cert_valid_at_signing ? "valid" : ""],
      ["Algorithm", [s.sig_alg, s.digest_alg].filter(Boolean).join(" + "), false, true], ["Format", s.subfilter, false, true],
      ["Covers", s.covers_whole_file ? "the whole file" : `the file up to byte ${s.byte_range[2] + s.byte_range[3]}`],
      ["Error", s.error],
    ])}</div>`;
  }).join("");
  return exhibit(n, "Digital signatures", `${sigs.length} signature${sigs.length > 1 ? "s" : ""}`, cards + `<p class="note">The signer's name comes from their certificate. Kazakh eGov (NCA) signatures use GOST, which browsers can't check: ProofID tells you when that's the case.</p>`, true);
}

function metaExhibit(n, m, thumbUrl) {
  if (!m) return "";
  const ex = Object.entries(m.exif).filter(([k]) => k !== "thumbnail");
  const rows = ex.map(([k, v]) => [LABELS[k] || k, v]);
  if (m.pixels) rows.unshift(["Pixels", `${m.pixels[0]} × ${m.pixels[1]}`]);
  if (m.jpeg) rows.push(["JPEG quality", `about ${m.jpeg.quality}${m.jpeg.standard_tables ? " (standard libjpeg tables)" : " (custom tables, typical of cameras)"}`]);
  const x = m.xmp;
  if (x) rows.push(["XMP tool", x.creator_tool], ["XMP history", (x.history || []).join(" → ")], ["XMP sources", x.ancestors ? `${x.ancestors} document(s)` : ""], ["Source type", x.source_type]);
  const texts = Object.entries(m.text || {});
  const flagList = m.flags.filter((f) => f.code !== "none").map((f) => `<li class="${f.level === "high" || f.level === "medium" ? "warn" : f.code === "ai" ? "bad" : "info"}"><b>${f.level === "info" || f.level === "low" ? "·" : "!"}</b><span>${esc(f.text)}</span></li>`).join("");
  const body = (rows.length ? kv(rows) : `<p class="muted">No EXIF or XMP metadata.</p>`) +
    (texts.length ? `<h3 style="font-size:16px;margin:14px 0 6px">PNG text</h3>${texts.map(([k, v]) => `<pre class="raw"><b>${esc(k)}</b>\n${esc(v)}</pre>`).join("")}` : "") +
    (thumbUrl ? `<div class="thumbwrap"><img src="${thumbUrl}" alt="Embedded thumbnail"><p class="muted">The thumbnail stored inside the file${m.thumbnail ? ` (${m.thumbnail[0]} × ${m.thumbnail[1]})` : ""}. Editors often forget to update it.</p></div>` : "") +
    (flagList ? `<ul class="reasons" style="margin-top:14px">${flagList}</ul>` : "");
  const camName = m.exif.model && m.exif.make && m.exif.model.toLowerCase().startsWith(m.exif.make.toLowerCase()) ? m.exif.model : [m.exif.make, m.exif.model].filter(Boolean).join(" ");
  const metaLine = camName ? esc(camName) : x?.creator_tool ? esc(x.creator_tool) : texts.length ? "PNG text" : "none";
  return exhibit(n, "Metadata", metaLine, body);
}

function pixelExhibit(n, r, scanning) {
  if (scanning) return exhibit(n, "Pixel analysis", "scanning", `<p class="scanning">Looking for cloned areas</p>`);
  const p = r.pixels;
  if (!p) return exhibit(n, "Pixel analysis", "skipped", `<p class="muted">${esc(r.pixels_error || "Not run.")}</p>`);
  const cm = p.copymove;
  const body = kv([
    ["Clone search", cm.found ? `${pill("warn", "found")} a ${cm.src[2] - cm.src[0]}×${cm.src[3] - cm.src[1]} area at ${cm.src[0]},${cm.src[1]} repeats at ${cm.dst[0]},${cm.dst[1]} (${cm.votes} matching blocks)` : `${pill("ok", "none found")} <span class="muted">${cm.blocks.toLocaleString()} textured blocks compared</span>`, true],
    ["Error levels", p.ela ? `average ${p.ela.mean}, ${p.ela.outliers} cell(s) far above it. Open the Error levels view to judge by eye.` : "JPEG only"],
    ["Scanned at", `${p.width} × ${p.height}`],
  ]) + `<p class="note">Clone search finds a patch copied inside the same picture. It misses smooth areas like sky, and it can't see a patch pasted from another photo. Error levels are shown, not judged: they mislead too often to decide anything alone.</p>`;
  return exhibit(n, "Pixel analysis", cm.found ? "clone found" : "nothing found", body, cm.found);
}

function proofExhibit(n, r) {
  const rows = [];
  if (r.proof) {
    const p = r.proof;
    rows.push(`<div class="sigcard">${kv([
      ["Proof", (p.signature === "valid" ? pill("ok", "signature valid") : pill("bad", "signature broken")) + " " + (p.file === "match" ? pill("ok", "same file") : pill("bad", "different file")), true],
      ["Signed by", p.signer], ["Key", p.key_id, false, true], ["Signed at", p.signed_at], ["For file", p.name], ["Note", p.note],
    ])}</div>`);
  }
  for (const e of r.registry || []) {
    rows.push(`<div class="sigcard">${kv([
      ["Registry", (e.signature === "valid" ? pill("ok", "signature valid") : pill("bad", "signature broken")) + " " + (e.known ? pill("ok", "registered signer") : pill("warn", "unknown key")), true],
      ["Signed by", e.url ? `<a href="${esc(e.url)}" rel="noopener" target="_blank">${esc(e.signer)}</a>` : esc(e.signer), true], ["Key", e.key_id, false, true], ["Signed at", e.signed_at], ["Note", e.note],
    ])}</div>`);
  }
  const meta = r.proof ? ".proof given" : r.registry?.length ? `${r.registry.length} registry match` : "none";
  const body = rows.length ? rows.join("") : `<p class="muted">No <code>.proof</code> was dropped with this file, and the public registry has no entry for its fingerprint.${r.registry == null ? " (The registry couldn't be loaded.)" : ""}</p>`;
  return exhibit(n, "Proofs and registry", meta, body, rows.length > 0);
}

function fileExhibit(n, r) {
  const body = kv([["Name", r.file.name], ["Size", `${size(r.file.size)} (${r.file.size.toLocaleString()} bytes)`], ["Type", r.file.format || r.file.kind], ["SHA-256", `<span class="hash">${r.file.sha256}</span>`, true]]) +
    `<div class="row" style="margin-top:12px"><button class="btn ghost" id="dl-report" type="button">Download report (JSON)</button><button class="btn ghost" id="print" type="button">Print case file</button></div>`;
  return exhibit(n, "Fingerprint", `sha256 ${r.file.sha256.slice(0, 12)}…`, body);
}

// --- sign ------------------------------------------------------------------------------------
const KEY = "proofid.key";
let myKey = null;
try { myKey = JSON.parse(store.get(KEY)); } catch { myKey = null; }
let edOk = null;
const ed25519 = async () => (edOk ??= crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign"]).then(() => true, () => false));

async function renderSign() {
  const kc = $("#keycard"), sc = $("#signcard");
  if (!(await ed25519())) {
    kc.innerHTML = `<h2>Your key</h2><p>This browser can't make Ed25519 signatures. Use a recent Chrome, Edge, Firefox or Safari, or the <code>proofid</code> command line.</p>`;
    sc.innerHTML = ""; return;
  }
  if (!myKey) {
    kc.innerHTML = `<h2>Your key</h2><p>Make a signing key once. Your name goes on every proof you sign.</p>
      <label class="field"><span>Name on your proofs</span><input id="kname" maxlength="80" placeholder="e.g. Akylbek Turmakov"></label>
      <div class="row"><button class="btn" id="kmake" type="button">Create key</button><span class="muted">or</span>
      <label class="btn ghost" style="position:relative">Import a .proofkey<input type="file" id="kimp" accept=".proofkey,.json" style="position:absolute;inset:0;opacity:0"></label></div>
      <div id="kpass" hidden><label class="field"><span>Passphrase for this key</span><input id="kpw" type="password"></label><button class="btn" id="kunlock" type="button">Unlock</button></div>`;
    $("#kmake").onclick = async () => {
      const name = $("#kname").value.trim(); if (!name) return toast("Type the name that should appear on your proofs");
      myKey = await P.generate(name); store.set(KEY, JSON.stringify(myKey)); toast("Key created. Export a locked backup"); renderSign();
    };
    let pending = null;
    $("#kimp").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { pending = JSON.parse(await f.text()); } catch { return toast("Not a .proofkey file"); }
      if (!pending.public) return toast("Not a .proofkey file");
      if (pending.private) { myKey = pending; store.set(KEY, JSON.stringify(myKey)); renderSign(); return; }
      $("#kpass").hidden = false; $("#kpw").focus();
    };
    $("#kunlock").onclick = async () => {
      try { myKey = await P.unlock(pending, $("#kpw").value); store.set(KEY, JSON.stringify(myKey)); toast("Key unlocked"); renderSign(); }
      catch (err) { toast(err.message); }
    };
  } else {
    kc.innerHTML = `<h2>Your key</h2>
      <div class="keyid"><img src="logo.svg" width="36" height="36" alt=""><div><b>${esc(myKey.name)}</b><small>key ${await P.keyId(myKey.public)}</small></div></div>
      <p>Stored in this browser only. Export a locked copy to keep it safe or to use it with the command line.</p>
      <label class="field"><span>Passphrase for the backup</span><input id="xpw" type="password" placeholder="at least 8 characters"></label>
      <div class="row"><button class="btn" id="kexp" type="button">Export locked key</button><button class="btn ghost" id="kforget" type="button">Forget key</button></div>`;
    $("#kexp").onclick = async () => {
      const pw = $("#xpw").value; if (pw.length < 8) return toast("Use a passphrase of at least 8 characters");
      download(`${myKey.name.toLowerCase().replace(/[^a-z0-9а-яёәғқңөұүһі]+/gi, "-")}.proofkey`, JSON.stringify(await P.lock(myKey, pw), null, 2)); $("#xpw").value = "";
    };
    $("#kforget").onclick = () => { if (confirm(tr("Forget this key in this browser? Without a backup you can't sign as this key again."))) { myKey = null; store.set(KEY, null); renderSign(); } };
  }
  sc.innerHTML = `<h2>Sign a file</h2><p>Your proof records the file's SHA-256 fingerprint, your name and the time. The file itself never leaves your computer.</p>
    <label class="field"><span>Note (optional, public)</span><textarea id="snote" rows="2" maxlength="300" placeholder="e.g. Original photo, taken in Almaty"></textarea></label>
    <label class="mini-drop" id="sdrop"><input type="file" id="spick" multiple ${myKey ? "" : "disabled"}>${myKey ? "Drop files to sign, or click to choose" : "Create or import a key first"}</label>`;
  const sd = $("#sdrop");
  for (const ev of ["dragenter", "dragover"]) sd.addEventListener(ev, (e) => { e.preventDefault(); sd.classList.add("over"); });
  for (const ev of ["dragleave", "drop"]) sd.addEventListener(ev, () => sd.classList.remove("over"));
  sd.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); signFiles([...e.dataTransfer.files]); });
  $("#spick").onchange = (e) => { signFiles([...e.target.files]); e.target.value = ""; };
}

async function signFiles(files) {
  if (!myKey) return toast("Create or import a key first");
  const note = $("#snote").value.trim(), out = $("#signed");
  for (const f of files) {
    const bytes = await readBytes(f), proof = await P.sign(bytes, f.name, myKey, note);
    const text = JSON.stringify(proof, null, 2);
    download(`${f.name}.proof`, text);
    const card = document.createElement("div"); card.className = "card proofcard";
    card.innerHTML = `<h2>${esc(f.name)}.proof</h2><p>Signed as ${esc(proof.signer.name)} at ${esc(proof.signed_at)}. Share it next to the file, or publish it in the registry.</p>
      ${kv([["SHA-256", `<span class="hash">${proof.file.sha256}</span>`, true], ["Size", `${size(proof.file.size)}`], ["Note", proof.note]])}
      <div class="row" style="margin-top:12px"><button class="btn" data-a="dl" type="button">Download again</button><button class="btn ghost" data-a="copy" type="button">Copy proof JSON</button><button class="btn ghost" data-a="check" type="button">Verify it now</button></div>
      <p class="note">To publish: put the .proof in your clone of this repository and run <code>proofid registry add ${esc(f.name)}.proof</code>, then commit and push. Anyone who drops this exact file on the Verify page will see your name.</p>`;
    card.onclick = async (e) => {
      const a = e.target.closest("button")?.dataset.a;
      if (a === "dl") download(`${f.name}.proof`, text);
      if (a === "copy") { await navigator.clipboard.writeText(text); toast("Copied"); }
      if (a === "check") { location.hash = "verify"; openCase(bytes, f.name, f, proof); }
    };
    out.prepend(card);
  }
}

// --- registry tab ----------------------------------------------------------------------------
async function renderRegistry() {
  const reg = await loadRegistry(), list = $("#reglist");
  if (!reg) { list.innerHTML = `<p class="empty">The registry file (registry/registry.json) couldn't be loaded.</p>`; return; }
  const checks = await Promise.all((reg.proofs || []).map((p) => P.checkSig(p)));
  const draw = () => {
    const q = $("#regsearch").value.trim().toLowerCase();
    const match = (p) => !q || [p.file?.name, p.signer?.name, p.file?.sha256, p.note].some((x) => String(x || "").toLowerCase().includes(q));
    const known = new Set((reg.signers || []).map((s) => s.id));
    const groups = (reg.signers || []).map((s) => [s, reg.proofs.map((p, i) => [p, i]).filter(([p]) => p.signer?.id === s.id && match(p))]);
    const strays = reg.proofs.map((p, i) => [p, i]).filter(([p]) => !known.has(p.signer?.id) && match(p));
    if (strays.length) groups.push([{ name: "Unregistered keys", id: "" }, strays]);
    const html = groups.filter(([s, ps]) => ps.length || (!q && s.id)).map(([s, ps]) => `<div class="card signer"><div class="signer-head"><h3>${esc(s.name)}</h3>${s.id ? `<span class="mono muted">key ${esc(s.id)}</span>` : ""}${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https?:\/\//, ""))}</a>` : ""}<span class="muted">${ps.length} file${ps.length === 1 ? "" : "s"}</span></div>
      ${ps.length ? `<table class="list"><tr><th>File</th><th>Signed</th><th>SHA-256</th><th>Note</th><th></th></tr>${ps.map(([p, i]) => `<tr><td>${esc(p.file?.name)}</td><td class="mono">${esc((p.signed_at || "").slice(0, 10))}</td><td class="mono" title="${esc(p.file?.sha256)}">${esc((p.file?.sha256 || "").slice(0, 16))}…</td><td>${esc(p.note)}</td><td>${checks[i] ? pill("ok", "valid") : pill("bad", "broken")}</td></tr>`).join("")}</table>` : ""}</div>`).join("");
    list.innerHTML = html || `<p class="empty">${q ? "No matches." : "The registry is empty."}</p>`;
  };
  $("#regsearch").oninput = draw;
  draw();
}

route();
