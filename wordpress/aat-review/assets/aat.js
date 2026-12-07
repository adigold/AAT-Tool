/*
 * AAT Review by Dots™, built by Tzur Rupin (linkedin.com/in/tzrupin).
 * The in-page tool. Adapted from AAT (github.com/adigold/AAT-Tool): same tray, pin, pen,
 * comment box, pins, notes panel and prompt, but notes are saved in WordPress and shared with the
 * team and with anyone who has the review link. Loaded by loader.js only for those people.
 * The UI sits in a shadow root so the site's CSS cannot touch it.
 */
(() => {
  const C = window.AAT_REVIEW;
  if (!C || window.__aatReviewApp) return;
  window.__aatReviewApp = true;

  const RED = "#ef4444";
  const HOST_ID = "aat-review-host";
  const MAX_SHOT_BYTES = 1900000;
  const K = { token: "aat-review.token", name: "aat-review.name", client: "aat-review.client" };
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };
  const token = ls.get(K.token);
  let client = ls.get(K.client);
  if (!client || !/^[a-z0-9]{8,40}$/.test(client)) {
    client = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
    ls.set(K.client, client);
  }

  /* ---------- server ---------- */
  async function api(path, method = "GET", body) {
    const h = { "X-AAT-Client": client };
    if (C.team && C.nonce) h["X-WP-Nonce"] = C.nonce;
    if (token) h["X-AAT-Token"] = token;
    if (body !== undefined) h["Content-Type"] = "application/json";
    const res = await fetch(C.rest + path, { method, headers: h, credentials: "same-origin", body: body !== undefined ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) { const e = new Error((data && data.message) || `The server said no (${res.status}).`); e.status = res.status; throw e; }
    return data;
  }

  /* ---------- facts about elements (describe.ts) ---------- */
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const oneLine = (s) => (s ?? "").replace(/\s+/g, " ").trim();
  const stableId = (id) => id && !/[:«»]|^r\d|[0-9a-f]{8,}/i.test(id);
  const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);

  function selectorFor(el) {
    const d = el.ownerDocument;
    if (el.id && stableId(el.id) && d.querySelectorAll(`#${esc(el.id)}`).length === 1) return `#${esc(el.id)}`;
    const parts = [];
    let cur = el;
    while (cur && cur !== d.body && cur !== d.documentElement && parts.length < 8) {
      if (cur.id && stableId(cur.id)) { parts.unshift(`#${esc(cur.id)}`); break; }
      const testId = cur.getAttribute("data-testid");
      if (testId) { parts.unshift(`[data-testid="${testId}"]`); break; }
      const tag = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      const same = parent ? Array.from(parent.children).filter((c) => c.tagName === cur.tagName) : [];
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(cur) + 1})` : tag);
      cur = parent;
    }
    if (cur === d.body) parts.unshift("body");
    return parts.join(" > ");
  }
  function hex(rgb) {
    const m = rgb.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    if (!m) return rgb;
    const h = [m[1], m[2], m[3]].map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("");
    return m[4] !== undefined && Number(m[4]) < 1 ? `#${h} at ${Math.round(Number(m[4]) * 100)}% opacity` : `#${h}`;
  }
  function styleOf(el) {
    const s = getComputedStyle(el);
    const font = s.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    const o = [`font: ${font} ${s.fontSize}, weight ${s.fontWeight}, line-height ${s.lineHeight}`, `color: ${hex(s.color)}`];
    if (!/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) o.push(`background: ${hex(s.backgroundColor)}`);
    if (s.backgroundImage && s.backgroundImage !== "none") o.push(`background-image: ${clip(s.backgroundImage, 90)}`);
    if (s.padding !== "0px") o.push(`padding: ${s.padding}`);
    if (s.margin !== "0px") o.push(`margin: ${s.margin}`);
    if (s.borderRadius !== "0px") o.push(`radius: ${parseFloat(s.borderRadius) > 9999 ? "full (pill)" : s.borderRadius}`);
    if (s.borderTopWidth !== "0px" && s.borderTopStyle !== "none") o.push(`border: ${s.borderTopWidth} ${s.borderTopStyle} ${hex(s.borderTopColor)}`);
    if (s.display === "flex" || s.display === "grid") o.push(`layout: ${s.display}, gap ${s.gap}, align ${s.alignItems}, justify ${s.justifyContent}`);
    if (s.textAlign !== "start") o.push(`text-align: ${s.textAlign}`);
    return o;
  }
  function describe(el) {
    const r = el.getBoundingClientRect();
    const attrs = [];
    for (const a of ["aria-label", "placeholder", "alt", "title", "href", "name", "type", "role", "src"]) {
      const v = el.getAttribute(a);
      if (v) attrs.push(`${a}="${clip(oneLine(v), 80)}"`);
    }
    return {
      tag: el.tagName.toLowerCase(),
      text: clip(oneLine(el.innerText ?? el.textContent), 120),
      selector: selectorFor(el),
      attrs,
      classes: clip(oneLine(typeof el.className === "string" ? el.className : el.getAttribute("class")), 220),
      box: `${Math.round(r.width)}x${Math.round(r.height)}px at x ${Math.round(r.left + scrollX)}, y ${Math.round(r.top + scrollY)} (page)`,
      style: styleOf(el),
    };
  }
  const innermost = (els) => { const u = Array.from(new Set(els)); return u.filter((a) => !u.some((b) => b !== a && a.contains(b))); };
  function commonAncestor(els) {
    if (!els.length) return null;
    let anc = els[0];
    while (anc && !els.every((e) => anc.contains(e))) anc = anc.parentElement;
    return anc;
  }
  function elBlock(e, label) {
    const lines = [`${label}: <${e.tag}>${e.text ? ` "${e.text}"` : ""}`, `  Selector: ${e.selector}`];
    if (e.attrs && e.attrs.length) lines.push(`  Attributes: ${e.attrs.join(", ")}`);
    if (e.classes) lines.push(`  Classes: ${e.classes}`);
    lines.push(`  Size: ${e.box}`, `  Current style: ${(e.style || []).join("; ")}`);
    return lines.join("\n");
  }
  function buildPrompt(note, hasImage) {
    const els = note.elements || [];
    const head = note.kind === "pin"
      ? "One element on the page was pinned with a comment."
      : `An area of the page was marked with a pen. The stroke went over ${els.length} element${els.length === 1 ? "" : "s"}.`;
    const parts = [`[AAT note ${note.n}] Change request for ${location.host}`, "", head, "", `Comment from ${note.author || "a reviewer"}${note.team ? " (site team)" : " (outside reviewer)"}: ${note.comment}`, "",
      `Page: ${note.url}${note.title ? ` ("${note.title}")` : ""}`, `Viewport: ${note.viewport}`];
    if (hasImage) parts.push("Screenshot: I am pasting an image of the marked spot (the mark drawn in red) with this prompt.");
    parts.push("");
    els.forEach((e, i) => parts.push(elBlock(e, els.length === 1 ? "Element" : `Element ${i + 1}`), ""));
    if (note.section) parts.push(elBlock(note.section, "Section that holds the marked elements"), "");
    parts.push("This is a WordPress site. Find these elements on that page (match the visible text first, then the classes and the selector), make the change the comment asks for, and keep everything else exactly as it is. If the comment is unclear, ask me before changing anything.");
    return parts.join("\n");
  }

  /* ---------- the UI host: a shadow root on <html>, outside <body> ---------- */
  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483000; pointer-events: none;";
  const root = host.attachShadow({ mode: "open" });
  const isOurs = (n) => n === host || (n && host.contains(n));

  /* ---------- screenshot of the marked spot (shot.ts) ---------- */
  let shotLib = null;
  const loadShot = () => (shotLib ??= import(C.shotLib).catch(() => null));
  /* Alpine/Vue attributes such as :href, @click or x-transition:enter are not valid in XML and make
     the whole screenshot come out blank, so they are removed from the clone (never from the page). */
  const XML_NAME = /^(?:(?:xml|xmlns|xlink):)?[A-Za-z_][\w.\-]*$/;
  function scrubAttrs(clone) {
    const all = [clone, ...(clone.querySelectorAll ? clone.querySelectorAll("*") : [])];
    for (const n of all) {
      if (!n.attributes) continue;
      for (const a of Array.from(n.attributes)) if (!XML_NAME.test(a.name)) n.removeAttribute(a.name);
    }
  }
  async function captureMark(targets, stroke) {
    try {
      const lib = await loadShot();
      if (!lib || !targets.length) return null;
      const PAD = 48;
      const rects = stroke && stroke.length ? stroke.map((p) => ({ left: p.x, top: p.y, right: p.x, bottom: p.y })) : targets.map((t) => t.getBoundingClientRect());
      const mark = rects.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
      const want = { left: mark.left - PAD, top: mark.top - PAD, right: mark.right + PAD, bottom: mark.bottom + PAD };
      let box = commonAncestor(targets) || document.body;
      while (box && box.parentElement && box !== document.body) {
        const r = box.getBoundingClientRect();
        if (r.left <= want.left && r.top <= want.top && r.right >= want.right && r.bottom >= want.bottom) break;
        box = box.parentElement;
      }
      const hr = box.getBoundingClientRect();
      const full = await lib.domToCanvas(box, { scale: Math.min(2, devicePixelRatio || 1), backgroundColor: "#ffffff", timeout: 4000, filter: (n) => !isOurs(n), onCloneNode: scrubAttrs });
      const k = full.width / Math.max(1, hr.width);
      const cx = Math.max(0, want.left - hr.left), cy = Math.max(0, want.top - hr.top);
      const cw = Math.min(hr.width, want.right - hr.left) - cx, ch = Math.min(hr.height, want.bottom - hr.top) - cy;
      if (cw < 4 || ch < 4) return null;
      const c = document.createElement("canvas");
      c.width = Math.round(cw * k); c.height = Math.round(ch * k);
      const g = c.getContext("2d");
      g.drawImage(full, cx * k, cy * k, cw * k, ch * k, 0, 0, c.width, c.height);
      const ox = hr.left + cx, oy = hr.top + cy;
      g.strokeStyle = RED; g.lineCap = "round"; g.lineJoin = "round";
      if (stroke && stroke.length) {
        g.lineWidth = 5 * k; g.beginPath();
        stroke.forEach((p, i) => (i ? g.lineTo((p.x - ox) * k, (p.y - oy) * k) : g.moveTo((p.x - ox) * k, (p.y - oy) * k)));
        g.stroke();
      } else {
        g.lineWidth = 3 * k; g.beginPath();
        g.roundRect((mark.left - ox - 4) * k, (mark.top - oy - 4) * k, (mark.right - mark.left + 8) * k, (mark.bottom - mark.top + 8) * k, 6 * k);
        g.stroke();
      }
      return await new Promise((res) => c.toBlob((b) => res(b), "image/png"));
    } catch (err) { console.warn("[AAT] screenshot failed:", err); return null; }
  }
  const blobToDataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(b); });

  /* ---------- state ---------- */
  let ready = false, session = null;
  let open = !!window.__aatReviewArrived, mode = "off", panel = false, draft = null, scope = "page";
  let composer = null, panelEl = null, pts = [], drawing = false;
  let notes = [];
  const shots = new Map();
  const here = () => notes.filter((x) => x.path === location.pathname);
  const nextN = () => notes.reduce((m, x) => Math.max(m, x.n), 0) + 1;
  const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
  const copyImage = async (b) => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); return true; } catch { return false; } };
  const ago = (t) => {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return "just now";
    const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24); return d < 30 ? `${d} d ago` : new Date(t).toLocaleDateString();
  };
  async function getShot(note) {
    if (shots.has(note.id)) return shots.get(note.id);
    if (!note.hasShot) return null;
    try {
      const r = await api(`notes/${note.id}/shot`);
      const b = await (await fetch(r.data)).blob();
      shots.set(note.id, b);
      return b;
    } catch { return null; }
  }

  /* ---------- DOM ---------- */
  const CSS_TEXT = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    @keyframes aat-pop { from { opacity: 0; transform: translateY(4px); } }
    .aat-layer { position: fixed; inset: 0; pointer-events: none; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; color: #18181b; font-size: 13px; line-height: 1.4; -webkit-font-smoothing: antialiased; }
    .aat-layer > * { pointer-events: auto; }
    .aat-layer .hov, .aat-layer .hintpill, .aat-layer .aat-pins, .aat-layer .aat-toasts { pointer-events: none; }
    button, input, textarea { font-family: inherit; margin: 0; }
    .aat-pen { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; display: none; }
    .aat-pen-on .aat-pen { display: block; }
    .aat-pins { position: fixed; inset: 0; }
    .aat-dot { pointer-events: auto; cursor: pointer; padding: 0; }
    .aat-tray { position: fixed; right: 12px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; align-items: center; gap: 4px; background: #18181b; border-radius: 99px; padding: 4px; box-shadow: 0 10px 30px -10px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.1); }
    .aat-tray:empty { display: none; }
    .aat-tray button { position: relative; width: 36px; height: 36px; border: 0; border-radius: 50%; display: grid; place-items: center; background: transparent; color: rgba(255,255,255,.85); cursor: pointer; padding: 0; }
    .aat-tray button:hover { background: rgba(255,255,255,.12); color: #fff; }
    .aat-tray button[aria-pressed="true"] { background: #fff; color: #18181b; }
    .aat-div { width: 20px; height: 1px; background: rgba(255,255,255,.15); margin: 2px 0; }
    .tray-n { position: absolute; right: -2px; top: -2px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 99px; background: ${RED}; color: #fff; font-size: 10px; font-weight: 600; display: grid; place-items: center; }
    .hintpill { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); white-space: nowrap; background: #18181b; color: #fff; font-size: 12.5px; font-weight: 500; padding: 6px 12px; border-radius: 99px; box-shadow: 0 8px 24px -10px rgba(0,0,0,.5); }
    .hintpill.low { top: 46px; }
    .hov { position: fixed; outline: 2px solid ${RED}; background: rgba(239,68,68,.07); border-radius: 3px; display: none; }
    .hov span { position: absolute; left: -2px; top: -21px; background: ${RED}; color: #fff; font: 500 10.5px Inter, system-ui, sans-serif; padding: 1px 6px; border-radius: 4px; white-space: nowrap; }
    .dot { position: absolute; width: 24px; height: 24px; margin: -12px 0 0 -12px; border-radius: 50%; background: ${RED}; border: 2px solid #fff; color: #fff; font: 600 11px Inter, system-ui, sans-serif; display: grid; place-items: center; box-shadow: 0 4px 12px rgba(239,68,68,.45); }
    .composer { position: fixed; width: 340px; background: #fff; border: 1px solid #ececef; border-radius: 14px; box-shadow: 0 18px 50px -18px rgba(24,24,27,.45); overflow: hidden; animation: aat-pop .14s ease-out; }
    .composer .hd { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid #ececef; font-size: 12px; color: #52525b; }
    .composer .hd .n { width: 20px; height: 20px; border-radius: 50%; background: ${RED}; color: #fff; font-size: 10px; font-weight: 600; display: grid; place-items: center; flex: 0 0 20px; }
    .composer .hd span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .composer .x { margin-left: auto; width: 24px; height: 24px; border: 0; border-radius: 6px; background: transparent; color: #a1a1aa; display: grid; place-items: center; cursor: pointer; flex: 0 0 24px; padding: 0; }
    .composer .x:hover { background: #f4f4f5; color: #18181b; }
    .composer .nm { display: block; width: 100%; border: 0; border-bottom: 1px solid #ececef; padding: 9px 12px; font-size: 13px; color: #18181b; background: #fafafa; outline: none; }
    .composer .nm.bad { background: #fef2f2; }
    .composer textarea { display: block; width: 100%; border: 0; resize: none; padding: 10px 12px; font: 13.5px/20px Inter, system-ui, sans-serif; color: #18181b; background: #fff; outline: none; }
    .composer .ft { border-top: 1px solid #ececef; background: #fafafa; padding: 6px 12px; font-size: 11px; color: #a1a1aa; display: flex; align-items: center; gap: 6px; }
    .composer .ft.err { color: #dc2626; }
    .spin { width: 11px; height: 11px; border: 2px solid #e4e4e7; border-top-color: #52525b; border-radius: 50%; animation: aat-spin .7s linear infinite; flex: none; }
    @keyframes aat-spin { to { transform: rotate(360deg); } }
    .aat-panel { position: fixed; right: 60px; top: 50%; transform: translateY(-50%); width: min(360px, calc(100vw - 76px)); max-height: min(640px, 80vh); display: flex; flex-direction: column; background: #fff; color: #18181b; border: 1px solid #ececef; border-radius: 16px; box-shadow: 0 24px 60px -20px rgba(24,24,27,.45); overflow: hidden; animation: aat-pop .14s ease-out; }
    .aat-panel .hd { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #ececef; font-size: 13px; }
    .aat-panel .seg { margin-left: auto; display: flex; background: #f4f4f5; border-radius: 9px; padding: 2px; }
    .aat-panel .seg button { border: 0; background: transparent; font: 500 11.5px Inter, system-ui, sans-serif; color: #52525b; padding: 3px 8px; border-radius: 7px; cursor: pointer; }
    .aat-panel .seg button.on { background: #fff; color: #18181b; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
    .aat-panel .x { width: 26px; height: 26px; border: 0; border-radius: 6px; background: transparent; color: #a1a1aa; display: grid; place-items: center; cursor: pointer; padding: 0; }
    .aat-panel .x:hover { background: #f4f4f5; color: #18181b; }
    .aat-panel .list { overflow-y: auto; min-height: 0; flex: 1; scrollbar-width: thin; scrollbar-color: #e4e4e7 transparent; }
    .aat-panel .empty { padding: 32px 16px; text-align: center; font-size: 13px; color: #a1a1aa; }
    .aat-panel .row { display: flex; gap: 10px; padding: 12px 14px; border-bottom: 1px solid #ececef; }
    .aat-panel .row.done { opacity: .55; }
    .aat-panel .row.done .n { background: #a1a1aa; }
    .aat-panel .row .n { flex: 0 0 20px; height: 20px; border-radius: 50%; background: ${RED}; color: #fff; font-size: 10px; font-weight: 600; display: grid; place-items: center; }
    .aat-panel .row .m { min-width: 0; flex: 1; }
    .aat-panel .row .c { font-size: 13px; line-height: 1.45; word-break: break-word; white-space: pre-wrap; }
    .aat-panel .row .k { margin-top: 2px; font-size: 11.5px; color: #a1a1aa; word-break: break-word; }
    .aat-panel .acts { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    .aat-panel .sb { display: inline-flex; align-items: center; gap: 4px; border: 1px solid #ececef; background: #fff; border-radius: 8px; padding: 3px 8px; font: 500 11.5px Inter, system-ui, sans-serif; color: #52525b; cursor: pointer; }
    .aat-panel .sb:hover { background: #fafafa; color: #18181b; }
    .aat-panel .sb.ok:hover { color: #15803d; background: #f0fdf4; border-color: #bbf7d0; }
    .aat-panel .sb.danger:hover { color: #dc2626; background: #fef2f2; border-color: #fecaca; }
    .aat-panel .ft { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-top: 1px solid #ececef; background: #fafafa; }
    .aat-panel .dark { display: inline-flex; align-items: center; gap: 6px; border: 0; background: #18181b; color: #fff; border-radius: 9px; padding: 6px 10px; font: 500 12px Inter, system-ui, sans-serif; cursor: pointer; }
    .aat-panel .dark:disabled { opacity: .4; cursor: default; }
    .aat-panel .clr { margin-left: auto; border: 0; background: transparent; font: 12px Inter, system-ui, sans-serif; color: #a1a1aa; cursor: pointer; }
    .aat-panel .clr:hover { color: #18181b; }
    .aat-panel .who { display: flex; align-items: center; gap: 8px; padding: 7px 12px; border-top: 1px solid #ececef; font-size: 11.5px; color: #71717a; background: #fff; }
    .aat-panel .lnk { margin-left: auto; border: 0; background: transparent; padding: 0; font: 500 11.5px Inter, system-ui, sans-serif; color: #18181b; text-decoration: underline; cursor: pointer; }
    .aat-toasts { position: fixed; right: 64px; bottom: 16px; display: flex; justify-content: flex-end; }
    .aat-toast { pointer-events: auto; width: 340px; max-width: calc(100vw - 80px); background: #fff; border: 1px solid #ececef; border-radius: 12px; box-shadow: 0 16px 40px -16px rgba(24,24,27,.4); padding: 12px 14px; animation: aat-pop .14s ease-out; }
    .aat-toast b { font-size: 13.5px; font-weight: 600; }
    .aat-toast p { margin: 2px 0 0; font-size: 12.5px; color: #52525b; line-height: 1.4; overflow-wrap: anywhere; }
    .aat-toast p:empty { display: none; }
    .aat-toast .copy { margin-top: 8px; border: 0; background: #18181b; color: #fff; border-radius: 8px; padding: 5px 10px; font: 500 12px Inter, system-ui, sans-serif; cursor: pointer; }
  `;
  const icon = {
    open: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>',
    pin: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    pen: '<path d="M12 20h9"/><path d="M16.4 3.6a1 1 0 0 1 3 3L7.4 18.6a2 2 0 0 1-.9.5l-2.9.8a.5.5 0 0 1-.6-.6l.8-2.9a2 2 0 0 1 .5-.9z"/>',
    list: '<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  };
  const svg = (p, s = 17) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  const style = el("style"); style.textContent = CSS_TEXT;
  const layer = el("div", "aat-layer");
  const hov = el("div", "hov", "<span></span>");
  const pinsLayer = el("div", "aat-pins");
  const pen = el("canvas", "aat-pen");
  const hint = el("div", "hintpill");
  const tray = el("div", "aat-tray");
  const toastBox = el("div", "aat-toasts");
  layer.append(pen, hov, pinsLayer, hint, tray, toastBox);
  root.append(style, layer);
  document.documentElement.append(host);

  const cursorStyle = document.createElement("style");
  cursorStyle.textContent = `html, html *:not(#${HOST_ID}) { cursor: crosshair !important; }`;
  document.head.appendChild(cursorStyle);
  cursorStyle.disabled = true;

  function renderTray() {
    tray.innerHTML = "";
    if (!ready) return;
    const btn = (label, ic, on, fn, extra = "") => {
      const b = el("button", "", svg(ic) + extra);
      b.type = "button"; b.title = label; b.setAttribute("aria-label", label);
      if (on !== undefined) b.setAttribute("aria-pressed", String(on));
      b.onclick = fn; tray.append(b); return b;
    };
    const openHere = here().filter((x) => !x.resolved).length;
    const badge = openHere ? `<span class="tray-n">${openHere}</span>` : "";
    if (!open) { btn("AAT Review: comments on this page", icon.open, undefined, () => { open = true; refresh(); render(); }, badge); return; }
    btn("Pin a comment on an element", icon.pin, mode === "pin", () => choose("pin"));
    btn("Draw with the pen", icon.pen, mode === "pen", () => choose("pen"));
    btn("Comments", icon.list, panel, () => { panel = !panel; if (panel) refresh(); render(); }, badge);
    if (session.team) btn("Copy review link for this page", icon.link, undefined, copyPageLink);
    tray.append(el("span", "aat-div"));
    btn("Close", icon.x, undefined, () => { draft = null; mode = "off"; panel = false; open = false; render(); });
  }
  function choose(m) { draft = null; mode = mode === m ? "off" : m; render(); }

  /* Editors: copy a link that opens this page with the review tool on, ready to send to anyone. */
  async function copyPageLink() {
    if (!session.link) { toast("The review link is turned off", "Turn it on in WordPress under AAT Review → Settings."); return; }
    const u = new URL(location.href);
    u.hash = "";
    u.searchParams.delete("aat-review");
    u.searchParams.set("aat-review", session.link);
    const link = u.toString();
    if (await copyText(link)) toast("Review link for this page copied", `Anyone who opens it can comment here, without a WordPress account. ${link}`);
    else toast("Copy the review link for this page", link, "Copy", () => copyText(link));
  }

  function renderHint() {
    const show = open && mode !== "off" && !draft;
    hint.style.display = show ? "" : "none";
    hint.classList.toggle("low", document.body.classList.contains("admin-bar"));
    hint.textContent = mode === "pin" ? "Click any element to pin a comment · Esc to stop" : "Draw over anything, release to comment · Esc to stop";
  }

  /* ---------- pins that follow their element ---------- */
  function visible(node) {
    for (let n = node; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === "hidden" || s.display === "none" || s.opacity === "0") return false;
    }
    return true;
  }
  function measurePins() {
    pinsLayer.innerHTML = "";
    if (!open || !ready) return;
    for (const note of here()) {
      if (note.resolved || !note.anchor) continue;
      let t = null;
      try { t = document.querySelector(note.anchor.selector); } catch {}
      if (!t || isOurs(t) || !visible(t)) continue;
      const r = t.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const d = el("button", "dot aat-dot", String(note.n));
      d.type = "button"; d.title = `${note.n}. ${note.author}${note.team ? "" : " (guest)"}: ${note.comment}`;
      Object.assign(d.style, { left: `${r.left + r.width * note.anchor.rx}px`, top: `${r.top + r.height * note.anchor.ry}px` });
      d.onclick = () => { panel = true; scope = "page"; render(); };
      pinsLayer.append(d);
    }
    if (draft && draft.kind === "pin") {
      const d = el("div", "dot", String(nextN()));
      Object.assign(d.style, { left: `${draft.at.x}px`, top: `${draft.at.y}px` });
      pinsLayer.append(d);
    }
  }

  /* ---------- pen ---------- */
  function paint(list) {
    const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    if (pen.width !== W * dpr || pen.height !== H * dpr) { pen.width = W * dpr; pen.height = H * dpr; }
    const g = pen.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!list || !list.length) return;
    g.strokeStyle = RED; g.globalAlpha = 0.85; g.lineWidth = 7; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); list.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
  }
  const local = (e) => ({ x: e.clientX, y: e.clientY });
  const inside = (p, poly) => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit; } return hit; };
  pen.addEventListener("pointerdown", (e) => { if (draft) return; pen.setPointerCapture(e.pointerId); drawing = true; pts = [local(e)]; paint(pts); });
  pen.addEventListener("pointermove", (e) => { if (!drawing) return; pts.push(local(e)); paint(pts); });
  const finish = () => {
    if (!drawing) return;
    drawing = false;
    const stroke = pts;
    if (stroke.length < 3) { paint([]); return; }
    const hits = [];
    for (let i = 0; i < stroke.length; i++) {
      const a = stroke[i], b = stroke[i + 1] ?? a;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
      for (let s = 0; s < steps; s++) { const h = elementAt(a.x + ((b.x - a.x) * s) / steps, a.y + ((b.y - a.y) * s) / steps); if (h) hits.push(h); }
    }
    const first = stroke[0], last = stroke[stroke.length - 1];
    if (stroke.length > 12 && Math.hypot(last.x - first.x, last.y - first.y) < 60) {
      const xs = stroke.map((p) => p.x), ys = stroke.map((p) => p.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      for (let y = y0 + 10; y < y1; y += 24) for (let x = x0 + 10; x < x1; x += 24) if (inside({ x, y }, stroke)) { const h = elementAt(x, y); if (h) hits.push(h); }
    }
    const targets = innermost(hits);
    if (!targets.length) { paint([]); return; }
    draft = { kind: "pen", targets, anchorEl: elementAt(first.x, first.y) ?? targets[0], at: first, stroke };
    render();
  };
  pen.addEventListener("pointerup", finish);
  pen.addEventListener("pointercancel", finish);

  /* ---------- pin picking on the page ---------- */
  function elementAt(x, y) {
    for (const e of document.elementsFromPoint(x, y)) {
      if (isOurs(e)) continue;
      return e !== document.body && e !== document.documentElement ? e : null;
    }
    return null;
  }
  function outline(t) {
    if (!t) { hov.style.display = "none"; return; }
    const r = t.getBoundingClientRect();
    Object.assign(hov.style, { display: "block", left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    const c = typeof t.className === "string" ? t.className.trim().split(/\s+/)[0] : "";
    hov.firstChild.textContent = `${t.tagName.toLowerCase()}${c ? `.${c}` : ""}`;
  }
  const picking = (e) => ready && open && mode === "pin" && !draft && !isOurs(e.target);
  const cap = { capture: true };
  const onMove = (e) => { if (picking(e)) outline(elementAt(e.clientX, e.clientY)); else if (isOurs(e.target) && open && mode === "pin" && !draft) outline(null); };
  const swallow = (e) => { if (picking(e)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
  const onClick = (e) => {
    /* Only real mouse clicks pin. Scripts on the page can fire click() at position 0,0 (detail 0),
       which would otherwise open a stray comment box on the top-left element. */
    if (!e.isTrusted || e.detail === 0) return;
    if (!picking(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const t = elementAt(e.clientX, e.clientY);
    if (t) { draft = { kind: "pin", targets: [t], anchorEl: t, at: { x: e.clientX, y: e.clientY } }; outline(null); render(); }
  };
  const SWALLOW = ["pointerdown", "mousedown", "pointerup", "mouseup", "dblclick", "contextmenu", "auxclick"];
  const onScroll = () => { if (open) { measurePins(); if (draft) render(); } };
  addEventListener("mousemove", onMove, cap);
  for (const t of SWALLOW) addEventListener(t, swallow, cap);
  addEventListener("click", onClick, cap);
  addEventListener("scroll", onScroll, true);
  addEventListener("resize", onScroll);

  /* ---------- comment box ---------- */
  function renderComposer() {
    if (composer && composer.__draft === draft) return;
    if (composer) { composer.remove(); composer = null; }
    if (!draft) return;
    const W = Math.min(340, innerWidth - 24);
    const first = draft.targets[0];
    const count = innermost(draft.targets).length;
    const what = draft.kind === "pin"
      ? `<${first.tagName.toLowerCase()}>${oneLine(first.innerText) ? ` "${oneLine(first.innerText).slice(0, 40)}"` : ""}`
      : `${count} marked element${count === 1 ? "" : "s"}`;
    const needName = !session.team && !ls.get(K.name);
    composer = el("div", "composer", `<div class="hd"><span class="n">${nextN()}</span><span dir="auto"></span><button type="button" class="x" aria-label="Cancel">${svg(icon.x, 14)}</button></div>${needName ? '<input class="nm" type="text" dir="auto" maxlength="60" placeholder="Your name (shown with your comments)" aria-label="Your name">' : ""}<textarea rows="3" dir="auto" placeholder="What should change here?" aria-label="What should change here?"></textarea><div class="ft">Enter to save and copy the prompt · Shift+Enter for a new line</div>`);
    composer.__draft = draft;
    composer.querySelector(".hd span:nth-child(2)").textContent = what;
    Object.assign(composer.style, { width: `${W}px`, left: `${Math.min(Math.max(12, draft.at.x + 14), innerWidth - W - 60)}px`, top: `${Math.min(Math.max(12, draft.at.y + 14), innerHeight - (needName ? 210 : 170))}px` });
    composer.querySelector(".x").onclick = () => { draft = null; render(); };
    const ta = composer.querySelector("textarea");
    const nm = composer.querySelector(".nm");
    const ft = composer.querySelector(".ft");
    for (const f of [ta, nm]) if (f) for (const t of ["keydown", "keyup", "keypress"]) f.addEventListener(t, (k) => { if (k.key !== "Escape") k.stopPropagation(); });
    let busy = false;
    const submit = async () => {
      const c = ta.value.trim();
      if (!c || busy) return;
      let name = session.team ? session.name : ls.get(K.name);
      if (nm) {
        name = nm.value.trim();
        if (!name) { nm.classList.add("bad"); nm.focus(); return; }
      }
      /* Blur before disabling: a focused, disabled field swallows the keyboard (Esc would not work). */
      ta.blur(); if (nm) nm.blur();
      busy = true; ta.disabled = true; if (nm) nm.disabled = true;
      ft.classList.remove("err");
      ft.innerHTML = '<span class="spin"></span> Taking the screenshot and saving…';
      try {
        await save(draft, c, name);
        if (nm) ls.set(K.name, name);
      } catch (err) {
        busy = false; ta.disabled = false; if (nm) nm.disabled = false;
        ft.classList.add("err");
        ft.textContent = `Not saved: ${err.message}`;
        ta.focus({ preventScroll: true });
      }
    };
    ta.addEventListener("keydown", (k) => {
      if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); draft = null; render(); return; }
      if (k.key !== "Enter" || k.shiftKey || k.isComposing) return;
      k.preventDefault(); submit();
    });
    if (nm) nm.addEventListener("keydown", (k) => {
      nm.classList.remove("bad");
      if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); draft = null; render(); return; }
      if (k.key === "Enter") { k.preventDefault(); if (ta.value.trim()) submit(); else ta.focus(); }
    });
    layer.append(composer);
    const box = composer, guardUntil = Date.now() + 2500, field = nm || ta;
    /* Embeds on the page (such as a Storylane demo) can grab focus while they load. For the first
       couple of seconds, take the focus back to the comment box so typing does not go astray. */
    const refocus = () => { if (composer === box && !busy && Date.now() < guardUntil) setTimeout(() => field.focus({ preventScroll: true }), 0); };
    const onFocusIn = (e) => { if (!isOurs(e.target)) refocus(); };
    addEventListener("blur", refocus);
    document.addEventListener("focusin", onFocusIn, true);
    setTimeout(() => { removeEventListener("blur", refocus); document.removeEventListener("focusin", onFocusIn, true); }, 2600);
    /* Focus right away (inside the click), so the first keys typed land in the box, not on the page. */
    field.focus({ preventScroll: true });
  }

  async function save(d, comment, name) {
    const els = innermost(d.targets).slice(0, 12);
    const section = d.kind === "pen" && els.length > 1 ? commonAncestor(els) : null;
    const ar = d.anchorEl.getBoundingClientRect();
    const blob = await captureMark(els, d.stroke);
    const shot = blob && blob.size <= MAX_SHOT_BYTES ? await blobToDataUrl(blob) : null;
    const note = await api("notes", "POST", {
      kind: d.kind, url: location.href, title: document.title, viewport: `${innerWidth}x${innerHeight}`,
      comment, author: name || "",
      elements: els.map(describe), section: section && section !== document.body ? describe(section) : null,
      anchor: { selector: selectorFor(d.anchorEl), rx: ar.width ? (d.at.x - ar.left) / ar.width : 0.5, ry: ar.height ? (d.at.y - ar.top) / ar.height : 0.5 },
      shot,
    });
    if (blob) shots.set(note.id, blob);
    notes = [...notes.filter((x) => x.id !== note.id), note];
    draft = null;
    const prompt = buildPrompt(note, Boolean(blob));
    const copied = await copyText(prompt);
    if (copied && blob) toast(`Comment ${note.n} saved and copied`, "Everyone with access can see it now. The prompt is on your clipboard; copy the screenshot too and paste both into Claude.", "Copy image", () => copyImage(blob));
    else if (copied) toast(`Comment ${note.n} saved and copied`, "Everyone with access can see it now. The prompt is on your clipboard.");
    else toast(`Comment ${note.n} saved`, "Everyone with access can see it now. The clipboard was blocked; copy the prompt from the comments list.", "Copy", () => copyText(prompt));
    render();
  }

  /* ---------- toast ---------- */
  function toast(title, desc, actionLabel, action) {
    const t = el("div", "aat-toast", `<b dir="auto"></b><p dir="auto"></p>`);
    t.querySelector("b").textContent = title;
    t.querySelector("p").textContent = desc;
    if (actionLabel) {
      const b = el("button", "copy", actionLabel); b.type = "button";
      b.onclick = async () => { const ok = await action(); b.textContent = ok === false ? "Blocked" : "Copied"; };
      t.append(b);
    }
    toastBox.innerHTML = ""; toastBox.append(t);
    setTimeout(() => t.remove(), actionLabel ? 9000 : 5000);
  }

  /* ---------- comments panel ---------- */
  function renderPanel() {
    if (panelEl) { panelEl.remove(); panelEl = null; }
    if (!panel || !open || !ready) return;
    const onPage = here();
    const pool = scope === "page" ? onPage : notes;
    const byNew = (a, b) => b.createdAt - a.createdAt;
    const list = [...pool.filter((x) => !x.resolved).sort(byNew), ...pool.filter((x) => x.resolved).sort(byNew)];
    const openCount = (arr) => arr.filter((x) => !x.resolved).length;
    panelEl = el("div", "aat-panel", `<div class="hd"><b>Comments</b><div class="seg"><button type="button" data-s="page">This page ${openCount(onPage)}</button><button type="button" data-s="all">All ${openCount(notes)}</button></div><button type="button" class="x" aria-label="Close comments">${svg(icon.x, 15)}</button></div><div class="list"></div>`);
    panelEl.querySelectorAll(".seg button").forEach((b) => { b.classList.toggle("on", b.dataset.s === scope); b.onclick = () => { scope = b.dataset.s; renderPanel(); }; });
    panelEl.querySelector(".x").onclick = () => { panel = false; render(); };
    const box = panelEl.querySelector(".list");
    if (!list.length) box.append(el("div", "empty", scope === "page" ? "No comments on this page yet. Use the pin or the pen to add one." : "No comments yet."));
    for (const x of list) {
      const row = el("div", `row${x.resolved ? " done" : ""}`, `<span class="n">${Number(x.n) || ""}</span><div class="m"><div class="c" dir="auto"></div><div class="k" dir="auto"></div><div class="acts"></div></div>`);
      row.querySelector(".c").textContent = x.comment;
      const els = (x.elements || []).length;
      row.querySelector(".k").textContent = [x.resolved ? "Resolved" : null, x.team ? `${x.author} (team)` : `${x.author || "Guest"} (guest)`, ago(x.createdAt), `${x.kind === "pin" ? "Pin" : "Pen"} · ${els} element${els === 1 ? "" : "s"}`, scope === "all" ? x.path : null].filter(Boolean).join(" · ");
      const acts = row.querySelector(".acts");
      const small = (html, title, fn, cls = "") => { const b = el("button", `sb ${cls}`, html); b.type = "button"; b.title = title; b.onclick = fn; acts.append(b); return b; };
      small(`${svg(icon.copy, 12)} Copy prompt`, "Copy this comment as a prompt for Claude", async () => { const p = buildPrompt(x, x.hasShot); toast(await copyText(p) ? `Comment ${x.n} prompt copied` : "The clipboard was blocked", x.hasShot ? "Use Copy image for the screenshot." : ""); });
      if (x.hasShot) small(`${svg(icon.img, 12)} Copy image`, "Copy the screenshot", async () => { const b = await getShot(x); toast(b && (await copyImage(b)) ? `Comment ${x.n} screenshot copied` : "The screenshot could not be copied", ""); });
      small(x.resolved ? `${svg(icon.undo, 12)} Reopen` : `${svg(icon.check, 12)} Resolve`, x.resolved ? "Mark as open again" : "Mark as done", async () => {
        try { const u = await api(`notes/${x.id}`, "POST", { resolved: !x.resolved }); notes = notes.map((y) => (y.id === x.id ? u : y)); render(); }
        catch (err) { toast("Could not update the comment", err.message); }
      }, "ok");
      if (session.canDelete || x.mine) small(svg(icon.trash, 12), "Delete this comment for everyone", async () => {
        if (!confirm(`Delete comment ${x.n} for everyone?`)) return;
        try { await api(`notes/${x.id}`, "DELETE"); notes = notes.filter((y) => y.id !== x.id); render(); }
        catch (err) { toast("Could not delete the comment", err.message); }
      }, "danger");
      box.append(row);
    }
    const ft = el("div", "ft");
    const openList = list.filter((x) => !x.resolved);
    const all = el("button", "dark", `${svg(icon.copy, 13)} Copy all open as one prompt`); all.type = "button";
    all.disabled = !openList.length;
    all.onclick = async () => {
      const ordered = openList.slice().sort((a, b) => a.n - b.n);
      const text = [`Here are ${ordered.length} AAT comments. Handle each one, in order.`, ...ordered.map((x) => buildPrompt(x, x.hasShot))].join("\n\n----------\n\n");
      toast(await copyText(text) ? `${ordered.length} comment${ordered.length === 1 ? "" : "s"} copied as one prompt` : "The clipboard was blocked", "");
    };
    ft.append(all);
    if (!session.team) {
      const stop = el("button", "clr", "Stop reviewing"); stop.type = "button"; stop.title = "Remove the review tool from this browser";
      stop.onclick = () => { ls.del(K.token); destroy(); };
      ft.append(stop);
    }
    panelEl.append(ft);
    /* Who you are commenting as. Guests can change the name they typed; editors show their WordPress name. */
    const who = el("div", "who");
    const myName = session.team ? session.name : ls.get(K.name);
    const label = el("span");
    label.textContent = session.team ? `Commenting as ${myName} (team)` : myName ? `Commenting as ${myName} (guest)` : "You will be asked for your name with your first comment.";
    who.append(label);
    if (!session.team && myName) {
      const ch = el("button", "lnk", "Change name"); ch.type = "button";
      ch.onclick = () => {
        const n = (prompt("Your name (shown with your new comments):", myName) || "").trim().slice(0, 60);
        if (n) { ls.set(K.name, n); renderPanel(); }
      };
      who.append(ch);
    }
    panelEl.append(who);
    layer.append(panelEl);
  }

  /* ---------- keys: Esc steps back ---------- */
  function onKey(e) {
    if (e.key !== "Escape" || !open) return;
    if (draft) draft = null;
    else if (mode !== "off") mode = "off";
    else if (panel) panel = false;
    else return;
    e.preventDefault(); e.stopPropagation();
    render();
  }
  addEventListener("keydown", onKey, true);

  function render() {
    try {
      layer.classList.toggle("aat-pen-on", ready && open && mode === "pen");
      cursorStyle.disabled = !(ready && open && mode === "pin" && !draft);
      if (!(open && mode === "pin") || draft) outline(draft && draft.kind === "pin" ? draft.targets[0] : null);
      paint(draft && draft.stroke ? draft.stroke : []);
      renderTray(); renderHint(); renderComposer(); renderPanel(); measurePins();
    } catch (err) { console.error("[AAT] stopped:", err); destroy(); }
  }

  /* ---------- live updates ---------- */
  let loading = false;
  async function refresh() {
    if (loading || !ready) return;
    loading = true;
    try { notes = await api("notes"); if (!draft) render(); else measurePins(); }
    catch (err) { if (err.status === 401) lostAccess(); }
    finally { loading = false; }
  }
  const pinTimer = setInterval(() => { if (open && ready) measurePins(); }, 700);
  const pollTimer = setInterval(() => { if (open && document.visibilityState === "visible") refresh(); }, 30000);

  function lostAccess() {
    ls.del(K.token);
    ready = false; render();
    toast("This review link no longer works", "Ask the person who sent it for a new link.");
    setTimeout(destroy, 6000);
  }

  function destroy() {
    clearInterval(pinTimer); clearInterval(pollTimer);
    removeEventListener("mousemove", onMove, cap);
    for (const t of SWALLOW) removeEventListener(t, swallow, cap);
    removeEventListener("click", onClick, cap);
    removeEventListener("scroll", onScroll, true);
    removeEventListener("resize", onScroll);
    removeEventListener("keydown", onKey, true);
    cursorStyle.remove();
    host.remove();
    window.__aatReviewApp = false;
    window.__aatReviewLoaded = false;
  }

  /* ---------- start ---------- */
  (async () => {
    try {
      session = await api("session");
    } catch (err) {
      // A cached page from a logged-in editor can carry a stale nonce: fall back to the review link.
      if (C.team && token) { C.team = false; try { session = await api("session"); } catch {} }
      if (!session) {
        if (token && err.status === 401) lostAccess(); else destroy();
        return;
      }
    }
    ready = true;
    try { notes = await api("notes"); } catch {}
    render();
    if (open && !session.team && !here().length) toast("You can comment on this page", "Click the pin, then any element. Or use the pen to circle an area. Everyone with the link sees your comments.");
  })();
})();
