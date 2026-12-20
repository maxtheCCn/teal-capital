/* =====================================================================
   TEAL Capital · Redigeringsläge (finns bara i granskningsversionen)
   Öppna valfri sida med ?redigera på slutet av adressen.
   - Klicka på en text och skriv. Enter eller klick utanför = klart. Esc = ångra just den.
   - Kommentera: för det som inte är text (byt bild, flytta något, ta bort en sektion).
   - Allt sparas i den här webbläsaren, mellan sidor och dagar, tills det exporteras eller rensas.
   - Exportera: laddar ner en textfil. Överst läsbar för människor, sist ett JSON-block för Claude.
   build.mjs fyller i sajtens sidlista (PAGES) nedan.
   ===================================================================== */

const PAGES = __PAGES__; // [{ path, lang, label }]
const KEY = 'teal-edit-v1';
const HELP_KEY = 'teal-edit-help-seen';
const html = document.documentElement;
const LANG = html.lang;
const PATH = location.pathname.replace(/index\.html$/, '') || '/';
const PAGE_LABEL = PAGES.find((p) => p.path === PATH)?.label || document.title;

/* ---------- Storage (wrapped: private windows can block it) ---------- */
const empty = () => ({ changes: [], comments: [], meta: [] });
function load() { try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return empty(); } }
let store = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* in-memory only */ } renderBar(); }

/* ---------- Which elements are editable ---------- */
const BLOCK = 'h1,h2,h3,h4,p,li,blockquote,figcaption,dt,dd,legend,label,address,blockquote > footer';
const INLINE = 'a[href], .btn, .choice span, .stack__layer, .stack__bracket';
const SCOPE = 'header.site-header, main, footer.site-footer, dialog.drawer';
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
const hiddenFromView = (el) => el.closest('.visually-hidden, [hidden]') || (el.closest('[aria-hidden="true"]') && !el.closest('.stack__chart'));

function isEditable(el) {
  if (el.closest('.edit-ui') || hiddenFromView(el) || !el.textContent.trim()) return false;
  if (el.matches(BLOCK)) {
    if (el.querySelector(BLOCK)) return false; // a container of other blocks: edit the inner ones
    if (el.querySelector('input, textarea, select')) return false; // a label wrapping a control
    if (!ownText(el) && [...el.children].length && [...el.children].every((c) => c.matches('a, button, .btn, br'))) return false; // only links: edit the links
    return true;
  }
  if (el.matches(INLINE)) {
    const host = el.parentElement?.closest(BLOCK);
    return !(host && isEditable(host)); // a link inside running text is edited with its paragraph
  }
  return false;
}

const norm = (s) => String(s || '').replace(/­/g, '').replace(/\s+/g, ' ').trim();
const NAMES = { H1: 'Huvudrubrik', H2: 'Rubrik', H3: 'Underrubrik', H4: 'Underrubrik', P: 'Text', LI: 'Listpunkt', BLOCKQUOTE: 'Citat', FIGCAPTION: 'Bildtext', DT: 'Term', DD: 'Beskrivning', LEGEND: 'Rubrik för val', LABEL: 'Fältnamn', ADDRESS: 'Adress', A: 'Länk', SPAN: 'Etikett', BUTTON: 'Knapp', IMG: 'Bild', FIGURE: 'Bild', PICTURE: 'Bild' };
const kind = (el) => (el.matches('.btn') ? 'Knapp' : NAMES[el.tagName] || el.tagName.toLowerCase());
function sectionOf(el) {
  if (el.closest('header.site-header')) return 'Sidhuvud (menyn)';
  if (el.closest('dialog.drawer')) return 'Mobilmenyn';
  if (el.closest('footer.site-footer')) return 'Sidfot';
  // Walk outwards until a block with a heading is found; name the section by its heading as originally written
  let sec = el.closest('section, article, form, figure');
  while (sec) {
    const h = sec.querySelector('h1, h2, h3');
    if (h && h !== el) return `sektionen ”${(original.get(h)?.text || norm(h.textContent)).slice(0, 70)}”`;
    if (h === el) return sec.closest('.hero, .page-hero, .page-head') ? 'första sektionen' : `sektionen ”${original.get(h)?.text.slice(0, 70)}”`;
    sec = sec.parentElement?.closest('section, article, form, figure');
  }
  return 'sidan';
}

/* ---------- Setup: show everything, number the editable elements ---------- */
html.classList.add('edit-mode', 'no-intro');
document.querySelectorAll('.reveal, .reveal-clip, .reveal-scene').forEach((e) => e.classList.add('is-in'));
document.querySelectorAll('[data-media]').forEach((e) => e.classList.add('is-loaded'));
const editables = [...document.querySelectorAll(SCOPE)].flatMap((r) => [...r.querySelectorAll(`${BLOCK}, ${INLINE}`)]).filter(isEditable);
const original = new Map();
editables.forEach((el, i) => { el.dataset.editI = i; original.set(el, { html: el.innerHTML, text: norm(el.textContent) }); });
const plainOnly = (() => { const d = document.createElement('div'); d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only'; })();

/* Re-apply this page's saved changes */
for (const c of store.changes.filter((c) => c.page === PATH && !c.hidden)) {
  const el = editables[c.i];
  if (el && norm(el.textContent) === c.before) { el.innerHTML = c.afterHtml; el.classList.add('edit-changed'); }
  else c.misplaced = true;
}
for (const c of store.comments.filter((c) => c.page === PATH)) {
  const el = c.i != null ? editables[c.i] : document.querySelector(`[data-edit-c="${c.cid}"]`);
  el?.classList.add('edit-commented');
}

/* ---------- Editing ---------- */
let mode = 'edit'; // 'edit' | 'comment'
let active = null; let startHtml = '';
document.addEventListener('pointerdown', (e) => {
  if (mode !== 'edit' || e.target.closest('.edit-ui')) return;
  const el = e.target.closest('[data-edit-i]');
  if (!el || el === active) return;
  if (active) finish(active);
  active = el; startHtml = el.innerHTML;
  el.contentEditable = plainOnly ? 'plaintext-only' : 'true';
  el.classList.add('edit-active');
}, true);
document.addEventListener('click', (e) => {
  if (e.target.closest('.edit-ui')) return;
  if (mode === 'comment') { e.preventDefault(); e.stopPropagation(); openComment(e.target); return; }
  if (e.target.closest('a[href]') || e.target.closest('button[type="submit"]')) e.preventDefault(); // links don't navigate in edit mode
  const el = e.target.closest('[data-edit-i]');
  if (el && document.activeElement !== el) el.focus();
}, true);
document.addEventListener('submit', (e) => { if (!e.target.closest('.edit-ui')) e.preventDefault(); }, true); // the site's own forms never send in edit mode
document.addEventListener('keydown', (e) => {
  if (!active || e.target !== active) return;
  if (e.key === 'Enter') { e.preventDefault(); active.blur(); }
  if (e.key === 'Escape') { e.preventDefault(); active.innerHTML = startHtml; active.blur(); }
});
document.addEventListener('paste', (e) => {
  if (!active || !active.contains(e.target)) return;
  e.preventDefault();
  const text = (e.clipboardData?.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ');
  document.execCommand('insertText', false, text);
});
document.addEventListener('focusout', (e) => { if (active && e.target === active) finish(active); });

function finish(el) {
  el.contentEditable = 'false'; el.removeAttribute('contenteditable');
  el.classList.remove('edit-active');
  const o = original.get(el); const i = Number(el.dataset.editI);
  const now = norm(el.textContent);
  store.changes = store.changes.filter((c) => !(c.page === PATH && c.i === i));
  if (now !== o.text) {
    store.changes.push({ page: PATH, lang: LANG, pageLabel: PAGE_LABEL, section: sectionOf(el), element: kind(el), tag: el.tagName.toLowerCase(), i, before: o.text, after: now, beforeHtml: o.html.trim(), afterHtml: el.innerHTML.trim(), at: new Date().toISOString() });
    el.classList.add('edit-changed');
  } else { el.innerHTML = o.html; el.classList.remove('edit-changed'); }
  if (active === el) active = null;
  save();
}

/* ---------- Comments (for anything that isn't text) ---------- */
let commentTarget = null;
function openComment(target) {
  const el = target.closest('[data-edit-i]') || target.closest('figure, picture, .portrait, .page-hero__media, .hero__media, .motto, section, footer, header') || target;
  commentTarget = el;
  const what = el.matches('[data-edit-i]') ? `${kind(el)}: ”${norm(el.textContent).slice(0, 60)}”` : (el.querySelector('img') ? `Bild: ${el.querySelector('img').alt || 'utan beskrivning'}` : `Del av sidan i ${sectionOf(el)}`);
  dlg.querySelector('.edit-what').textContent = what;
  dlg.querySelector('textarea').value = '';
  dlg.showModal();
  dlg.querySelector('textarea').focus();
}
function saveComment(text) {
  const el = commentTarget; if (!el || !text.trim()) return;
  const cid = `c${Date.now().toString(36)}`;
  const i = el.dataset.editI != null ? Number(el.dataset.editI) : null;
  if (i == null) el.dataset.editC = cid;
  const img = el.matches('img') ? el : el.querySelector?.('img');
  store.comments.push({ cid, page: PATH, lang: LANG, pageLabel: PAGE_LABEL, section: sectionOf(el), target: el.matches('[data-edit-i]') ? `${kind(el)}: ${norm(el.textContent).slice(0, 120)}` : img ? `Bild: ${img.alt || img.currentSrc.split('/').pop()}` : `Område: ${sectionOf(el)}`, image: img ? (img.currentSrc || img.src).split('/').pop() : null, i, comment: text.trim(), at: new Date().toISOString() });
  el.classList.add('edit-commented');
  save();
}

/* ---------- Search engine texts (title + description) ---------- */
function metaValue(field) {
  const saved = store.meta.find((m) => m.page === PATH && m.field === field);
  if (saved) return saved.after;
  return field === 'title' ? document.title : document.querySelector('meta[name="description"]')?.content || '';
}
function saveMeta(field, value) {
  const before = field === 'title' ? document.title : document.querySelector('meta[name="description"]')?.content || '';
  store.meta = store.meta.filter((m) => !(m.page === PATH && m.field === field));
  if (norm(value) && norm(value) !== norm(before)) store.meta.push({ page: PATH, lang: LANG, pageLabel: PAGE_LABEL, field, before: norm(before), after: norm(value), at: new Date().toISOString() });
  save();
}

/* ---------- Hidden texts: image descriptions, screen-reader texts, form messages ---------- */
function hiddenTexts() {
  const items = []; const seen = new Set();
  const add = (o) => { o.before = norm(o.before); const key = `${o.attr}|${o.before}`; if (!o.before || seen.has(key)) return; seen.add(key); items.push({ ...o, key }); };
  document.querySelectorAll('main img[alt], header img[alt], footer img[alt]').forEach((img) => add({ attr: 'alt', label: 'Bildbeskrivning (för skärmläsare och Google)', ctx: sectionOf(img), before: img.alt }));
  const skip = document.querySelector('.skip-link');
  if (skip) add({ attr: 'text', label: 'Hoppa-länk (syns när man tabbar med tangentbordet)', ctx: 'överst på sidan', before: skip.textContent });
  document.querySelectorAll('.visually-hidden').forEach((v) => { if (!v.closest('.edit-ui')) add({ attr: 'text', label: 'Text bara för skärmläsare', ctx: sectionOf(v), before: v.textContent }); });
  document.querySelectorAll('[aria-label]').forEach((e) => { if (!e.closest('.edit-ui')) add({ attr: 'aria-label', label: 'Skärmläsarnamn på knapp, meny eller sektion', ctx: sectionOf(e), before: e.getAttribute('aria-label') }); });
  document.querySelectorAll('[data-msg-required]').forEach((f) => add({ attr: 'data-msg-required', label: `Felmeddelande när fältet ”${norm(f.labels?.[0]?.textContent).replace(/\(.*\)/, '').trim()}” är tomt`, ctx: 'kontaktformuläret', before: f.dataset.msgRequired }));
  document.querySelectorAll('[data-success], [data-fail]').forEach((m) => add({ attr: 'text', label: m.hasAttribute('data-success') ? 'Bekräftelse när meddelandet har skickats' : 'Meddelande om att det inte gick att skicka', ctx: 'kontaktformuläret', before: m.textContent }));
  return items;
}
function savedHidden(key) { return store.changes.find((c) => c.page === PATH && c.hidden && c.key === key); }
function saveHidden(item, value) {
  store.changes = store.changes.filter((c) => !(c.page === PATH && c.hidden && c.key === item.key));
  if (norm(value) && norm(value) !== item.before) store.changes.push({ page: PATH, lang: LANG, pageLabel: PAGE_LABEL, section: item.ctx, element: item.label, hidden: true, attr: item.attr, key: item.key, i: null, before: item.before, after: norm(value), beforeHtml: item.before, afterHtml: norm(value), at: new Date().toISOString() });
}

/* ---------- Export ---------- */
function exportFile() {
  if (active) finish(active);
  const now = new Date();
  const stamp = now.toLocaleString('sv-SE', { dateStyle: 'long', timeStyle: 'short' });
  const byPage = (list) => PAGES.map((p) => ({ p, items: list.filter((x) => x.page === p.path) })).filter((g) => g.items.length);
  const lines = [];
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  lines.push('TEAL CAPITAL – ÄNDRINGAR FRÅN GRANSKNINGEN', `Exporterad: ${stamp}`, `Innehåll: ${count(store.changes.length, 'textändring', 'textändringar')}, ${count(store.meta.length, 'sökmotortext', 'sökmotortexter')}, ${count(store.comments.length, 'kommentar', 'kommentarer')}`, '',
    'Till Claude: JSON-blocket längst ner är den exakta datan. "before" är texten som den står på sajten i dag, "after" är den nya texten. "page" är sidans adress och "i" elementets nummer på sidan.', '');
  for (const { p, items } of byPage(store.changes)) {
    lines.push(`=== ${p.label} (${p.path}) ===`);
    items.sort((a, b) => (a.i ?? 1e9) - (b.i ?? 1e9)).forEach((c, n) => {
      lines.push(`${n + 1}. ${c.hidden ? '[Dold text] ' : ''}${c.element} i ${c.section}${c.misplaced ? '  [OBS: texten hittades inte på samma plats vid senaste besöket]' : ''}`, `   FÖRE:  ${c.before}`, `   EFTER: ${c.after}`, '');
    });
  }
  if (store.meta.length) {
    lines.push('=== SÖKMOTORTEXTER (syns i Google, inte på sidan) ===');
    store.meta.forEach((m, n) => lines.push(`${n + 1}. ${m.pageLabel} (${m.page}), ${m.field === 'title' ? 'titel' : 'beskrivning'}`, `   FÖRE:  ${m.before}`, `   EFTER: ${m.after}`, ''));
  }
  if (store.comments.length) {
    lines.push('=== KOMMENTARER ===');
    for (const { p, items } of byPage(store.comments)) items.forEach((c, n) => lines.push(`${n + 1}. ${p.label} (${p.path}) · ${c.target} · i ${c.section}`, `   ”${c.comment}”`, ''));
  }
  if (!store.changes.length && !store.meta.length && !store.comments.length) lines.push('(Inga ändringar gjorda.)', '');
  lines.push('---- DATA FÖR CLAUDE (JSON) ----', JSON.stringify({ site: 'TEAL Capital', format: 'teal-edit-v1', exported: now.toISOString(), changes: store.changes, meta: store.meta, comments: store.comments }, null, 2));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.className = 'edit-ui'; // our own link: the edit-mode click guard must let it through
  a.href = URL.createObjectURL(blob);
  const pad = (n) => String(n).padStart(2, '0');
  a.download = `teal-capital-andringar-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.txt`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  flash('Filen är nedladdad. Mejla den till Max.');
}

/* ---------- UI ---------- */
const css = `
html.edit-mode .reveal, html.edit-mode .reveal-clip, html.edit-mode .reveal-scene *, html.edit-mode .bridge__side { opacity: 1 !important; transform: none !important; }
html.edit-mode .media-wipe::after { display: none; }
html.edit-mode body { padding-bottom: 96px; }
html.edit-mode .site-header { transform: none !important; }
[data-edit-i] { cursor: text; border-radius: 2px; }
@media (hover: hover) { [data-edit-i]:hover { outline: 1px dashed currentColor; outline-offset: 4px; } }
[data-edit-i].edit-active { outline: 2px solid #2C7DA0 !important; outline-offset: 4px; background: rgb(255 255 255 / 0.12); }
[data-edit-i].edit-changed { outline: 2px solid #E0A100; outline-offset: 4px; }
.edit-commented { outline: 2px dotted #7A5CC2 !important; outline-offset: 4px; }
html.edit-commenting * { cursor: crosshair !important; }
html.edit-commenting .edit-ui, html.edit-commenting .edit-ui * { cursor: auto !important; }
.edit-bar { position: fixed; z-index: 2147483000; left: 0; right: 0; margin: 0 auto; width: max-content; bottom: max(12px, env(safe-area-inset-bottom)); display: flex; justify-content: center; flex-wrap: wrap; align-items: center; gap: 6px; max-width: calc(100vw - 16px); padding: 8px; background: #13262D; border-radius: 12px; box-shadow: 0 10px 30px rgb(0 0 0 / 0.35); font: 500 14px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff; }
.edit-bar .dot { width: 8px; height: 8px; border-radius: 50%; background: #E0A100; margin: 0 4px 0 6px; }
.edit-bar .ttl { font-weight: 700; margin-right: 6px; white-space: nowrap; }
.edit-bar button, .edit-bar select { font: inherit; color: #fff; background: #23414B; border: 0; border-radius: 8px; min-height: 40px; padding: 0 12px; cursor: pointer; }
.edit-bar button:hover, .edit-bar select:hover { background: #2E5562; }
.edit-bar button[aria-pressed="true"] { background: #7A5CC2; }
.edit-bar .primary { background: #3D758B; font-weight: 700; }
.edit-bar .primary:hover { background: #4C8CA4; }
.edit-bar :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.edit-bar select { max-width: 210px; }
@media (max-width: 600px) { .edit-bar .ttl, .edit-bar .dot { display: none; } .edit-bar select { flex: 1 1 100%; max-width: none; } }
.edit-panel, .edit-help, .edit-dialog { font: 400 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #13262D; }
.edit-panel { position: fixed; z-index: 2147483001; right: 12px; bottom: 76px; width: min(460px, calc(100vw - 24px)); max-height: 70vh; overflow: auto; background: #fff; border-radius: 12px; box-shadow: 0 12px 40px rgb(0 0 0 / 0.3); padding: 16px; }
.edit-panel h3 { font: 700 15px/1.3 system-ui, sans-serif; margin: 12px 0 6px; }
.edit-panel h3:first-child { margin-top: 0; }
.edit-panel .row { border-top: 1px solid #E3E8EA; padding: 8px 0; }
.edit-panel .b { color: #7A3B3B; text-decoration: line-through; }
.edit-panel .a { color: #1F5E3A; }
.edit-panel small { color: #5A6A70; display: block; }
.edit-panel button { font: inherit; border: 1px solid #C7D3D8; background: #fff; border-radius: 6px; padding: 2px 8px; cursor: pointer; margin-top: 4px; }
.edit-panel label { display: block; font-weight: 700; margin-top: 10px; }
.edit-panel input, .edit-panel textarea { width: 100%; box-sizing: border-box; font: inherit; padding: 8px; border: 1px solid #9AAAB0; border-radius: 6px; margin-top: 4px; }
.edit-help { position: fixed; z-index: 2147483002; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 24px)); background: #fff; border-radius: 14px; box-shadow: 0 20px 60px rgb(0 0 0 / 0.35); padding: 22px 24px; }
.edit-help h2 { font: 700 19px/1.25 system-ui, sans-serif; margin: 0 0 10px; }
.edit-help ol { padding-left: 20px; margin: 0 0 14px; } .edit-help li { margin: 6px 0; }
.edit-help button, .edit-dialog button { font: 700 14px system-ui, sans-serif; background: #3D758B; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; cursor: pointer; }
.edit-dialog { border: 0; border-radius: 14px; padding: 20px; width: min(440px, calc(100vw - 24px)); box-shadow: 0 20px 60px rgb(0 0 0 / 0.35); }
.edit-dialog::backdrop { background: rgb(0 0 0 / 0.35); }
.edit-dialog textarea { width: 100%; box-sizing: border-box; min-height: 110px; font: inherit; padding: 10px; border: 1px solid #9AAAB0; border-radius: 8px; margin: 10px 0 12px; }
.edit-dialog .edit-what { color: #5A6A70; font-size: 13px; }
.edit-dialog .ghost { background: #fff; color: #13262D; border: 1px solid #C7D3D8; margin-left: 6px; }
.edit-bar { transition: transform 520ms cubic-bezier(0.16, 1, 0.3, 1), opacity 520ms ease; }
.edit-bar.mes-hidden { transform: translateY(160%); opacity: 0; }
.mes-intro { position: fixed; inset: 0; z-index: 2147483600; display: grid; place-items: center; overflow: hidden; cursor: pointer;
  background: radial-gradient(70% 55% at 50% 58%, rgb(61 117 139 / 0.38), rgb(61 117 139 / 0) 70%), #071114; color: #EAF1F3;
  font-family: "Schibsted Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif; transition: transform 760ms cubic-bezier(0.77, 0, 0.175, 1); }
.mes-intro.is-leaving { transform: translateY(-100%); }
.mes-stage { width: min(1180px, calc(100vw - 48px)); transition: opacity 320ms ease, transform 420ms cubic-bezier(0.77, 0, 0.175, 1); }
.mes-intro.is-leaving .mes-stage { opacity: 0; transform: translateY(-18px); }
.mes-word { margin: 0; font-weight: 600; font-size: clamp(44px, 8.4vw, 116px); line-height: 0.92; letter-spacing: -0.05em; }
.mes-word .w { display: inline-block; overflow: hidden; padding-bottom: 0.24em; margin-bottom: -0.18em; vertical-align: top; } /* room for descenders (g) inside the mask */
.mes-word .ch { display: inline-block; transform: translateY(108%); animation: mes-rise 900ms cubic-bezier(0.16, 1, 0.3, 1) both; animation-delay: var(--d); }
.mes-line { height: 1px; margin: 34px 0 0; background: linear-gradient(90deg, #6FA3B5, rgb(111 163 181 / 0.15)); transform: scaleX(0); transform-origin: left; animation: mes-draw 1000ms cubic-bezier(0.77, 0, 0.175, 1) 520ms both; }
.mes-skip { position: absolute; right: 24px; bottom: 22px; font: 500 12px system-ui, sans-serif; color: #6F8D96; letter-spacing: 0.04em; opacity: 0; animation: mes-fade 400ms ease 1200ms both; }
.mes-scan { position: fixed; left: 0; right: 0; top: 0; height: 2px; z-index: 2147483500; pointer-events: none; background: #6FA3B5; box-shadow: 0 0 18px 4px rgb(111 163 181 / 0.55); animation: mes-scan 950ms cubic-bezier(0.65, 0, 0.35, 1) both; }
[data-edit-i].edit-scan { animation: edit-scan 900ms ease-out both; animation-delay: var(--sd, 0ms); }
@keyframes mes-rise { to { transform: translateY(0); } }
@keyframes mes-draw { to { transform: scaleX(1); } }
@keyframes mes-fade { to { opacity: 1; } }
@keyframes mes-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes mes-scan { from { transform: translateY(0); opacity: 1; } 90% { opacity: 1; } to { transform: translateY(100vh); opacity: 0; } }
@keyframes edit-scan { 0% { outline: 2px solid rgb(111 163 181 / 0); outline-offset: 8px; } 25% { outline: 2px solid rgb(111 163 181 / 0.95); outline-offset: 4px; } 100% { outline: 2px solid rgb(111 163 181 / 0); outline-offset: 4px; } }
@media (prefers-reduced-motion: reduce) {
  .mes-intro { transition: opacity 300ms ease; } .mes-intro.is-leaving { transform: none; opacity: 0; }
  .mes-word .ch { transform: none; animation: none; } .mes-line { transform: none; animation: none; }
  .mes-skip { animation: mes-fade 300ms ease both; }
  .mes-scan, [data-edit-i].edit-scan { animation: none; display: none; }
  .edit-bar { transition: opacity 300ms ease; } .edit-bar.mes-hidden { transform: none; }
}
.edit-toast { position: fixed; z-index: 2147483003; left: 50%; bottom: 84px; transform: translateX(-50%); background: #1F5E3A; color: #fff; padding: 10px 14px; border-radius: 10px; font: 600 14px system-ui, sans-serif; }
`;
const style = document.createElement('style'); style.textContent = css; document.head.append(style);

const ui = document.createElement('div'); ui.className = 'edit-ui';
ui.innerHTML = `
<div class="edit-bar" role="toolbar" aria-label="Redigeringsläge">
  <span class="dot" aria-hidden="true"></span><span class="ttl">Max Editing Software</span>
  <select aria-label="Gå till sida">${PAGES.map((p) => `<option value="${p.path}"${p.path === PATH ? ' selected' : ''}>${p.label}</option>`).join('')}</select>
  <button type="button" data-act="comment" aria-pressed="false">Kommentera</button>
  <button type="button" data-act="meta">Sökmotortext</button>
  <button type="button" data-act="hidden">Dolda texter</button>
  <button type="button" data-act="list">Ändringar <span class="n">0</span></button>
  <button type="button" data-act="export" class="primary">Exportera</button>
  <button type="button" data-act="help" aria-label="Hjälp">?</button>
  <button type="button" data-act="quit">Avsluta</button>
</div>`;
document.body.append(ui);
const bar = ui.querySelector('.edit-bar');

const dlg = document.createElement('dialog'); dlg.className = 'edit-dialog edit-ui';
dlg.innerHTML = `<form method="dialog"><strong>Kommentar</strong><div class="edit-what"></div><textarea placeholder="Till exempel: Kan vi byta den här bilden mot ett foto på vårt kontor?"></textarea><button value="save">Spara kommentaren</button><button value="cancel" class="ghost">Avbryt</button></form>`;
document.body.append(dlg);
dlg.addEventListener('close', () => { html.classList.remove('has-modal'); if (dlg.returnValue === 'save') saveComment(dlg.querySelector('textarea').value); setMode('edit'); });

let panel = null;
function closePanel() { panel?.remove(); panel = null; }
function openList() {
  closePanel(); panel = document.createElement('div'); panel.className = 'edit-panel edit-ui';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const changes = store.changes.map((c, k) => `<div class="row"><small>${esc(c.pageLabel)} · ${esc(c.element)} i ${esc(c.section)}</small><div class="b">${esc(c.before)}</div><div class="a">${esc(c.after)}</div><button data-undo="${k}">Ångra</button></div>`).join('');
  const meta = store.meta.map((m, k) => `<div class="row"><small>${esc(m.pageLabel)} · sökmotor${m.field === 'title' ? 'titel' : 'beskrivning'}</small><div class="b">${esc(m.before)}</div><div class="a">${esc(m.after)}</div><button data-undometa="${k}">Ångra</button></div>`).join('');
  const comments = store.comments.map((c, k) => `<div class="row"><small>${esc(c.pageLabel)} · ${esc(c.target)}</small><div>”${esc(c.comment)}”</div><button data-delc="${k}">Ta bort</button></div>`).join('');
  panel.innerHTML = `<h3>Textändringar (${store.changes.length})</h3>${changes || '<small>Inga ännu. Klicka på en text på sidan för att ändra den.</small>'}
    ${meta ? `<h3>Sökmotortexter (${store.meta.length})</h3>${meta}` : ''}
    <h3>Kommentarer (${store.comments.length})</h3>${comments || '<small>Inga ännu.</small>'}
    <p style="margin-top:14px"><button data-clear>Rensa allt</button> <button data-close>Stäng</button></p>`;
  panel.addEventListener('click', (e) => {
    const t = e.target;
    if (t.dataset.undo != null) {
      const c = store.changes[Number(t.dataset.undo)];
      if (c.page === PATH) { const el = editables[c.i]; if (el) { el.innerHTML = original.get(el).html; el.classList.remove('edit-changed'); } }
      store.changes.splice(Number(t.dataset.undo), 1); save(); openList();
    }
    if (t.dataset.undometa != null) { store.meta.splice(Number(t.dataset.undometa), 1); save(); openList(); }
    if (t.dataset.delc != null) { store.comments.splice(Number(t.dataset.delc), 1); save(); openList(); document.querySelectorAll('.edit-commented').forEach((e2) => e2.classList.remove('edit-commented')); }
    if (t.hasAttribute('data-clear') && confirm('Ta bort alla ändringar och kommentarer på alla sidor? Exportera först om du vill spara dem.')) { store = empty(); save(); location.reload(); }
    if (t.hasAttribute('data-close')) closePanel();
  });
  document.body.append(panel);
}
function openMeta() {
  closePanel(); panel = document.createElement('div'); panel.className = 'edit-panel edit-ui';
  panel.innerHTML = `<h3>Sökmotortext för ”${PAGE_LABEL}”</h3><small>Visas i Google och när sidan delas, inte på själva sidan.</small>
    <label>Titel <input data-field="title"></label><label>Beskrivning <textarea data-field="description" rows="4"></textarea></label>
    <p style="margin-top:12px"><button data-save>Spara</button> <button data-close>Stäng</button></p>`;
  panel.querySelector('[data-field="title"]').value = metaValue('title');
  panel.querySelector('[data-field="description"]').value = metaValue('description');
  panel.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-save')) { panel.querySelectorAll('[data-field]').forEach((f) => saveMeta(f.dataset.field, f.value)); flash('Sökmotortexten är sparad.'); closePanel(); }
    if (e.target.hasAttribute('data-close')) closePanel();
  });
  document.body.append(panel);
}
function openHidden() {
  closePanel(); panel = document.createElement('div'); panel.className = 'edit-panel edit-ui';
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const items = hiddenTexts();
  panel.innerHTML = `<h3>Dolda texter på ”${esc(PAGE_LABEL)}”</h3><small>Text som inte syns på sidan men läses av skärmläsare och Google, och formulärets meddelanden.</small>
    ${items.map((it, k) => `<label>${esc(it.label)}<small>${esc(it.ctx)}</small><textarea data-k="${k}" rows="${it.before.length > 70 ? 3 : 1}">${esc(savedHidden(it.key)?.after || it.before)}</textarea></label>`).join('')}
    <p style="margin-top:12px"><button data-save>Spara</button> <button data-close>Stäng</button></p>`;
  panel.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-save')) { panel.querySelectorAll('textarea[data-k]').forEach((t) => saveHidden(items[Number(t.dataset.k)], t.value)); save(); flash('De dolda texterna är sparade.'); closePanel(); }
    if (e.target.hasAttribute('data-close')) closePanel();
  });
  document.body.append(panel);
}
function openHelp() {
  const h = document.createElement('div'); h.className = 'edit-help edit-ui'; h.setAttribute('role', 'dialog'); h.setAttribute('aria-label', 'Så här redigerar du');
  h.innerHTML = `<h2>Så här ändrar du texterna</h2><ol>
    <li><strong>Klicka på en text och skriv.</strong> Tryck Enter eller klicka utanför när du är klar. Esc ångrar.</li>
    <li><strong>Byt sida</strong> med listan längst ner. Länkarna på sidan går att redigera, så de leder inte vidare här.</li>
    <li><strong>Vill du något annat än text</strong>, till exempel byta en bild? Klicka <em>Kommentera</em> och sedan på det du menar.</li>
    <li><em>Sökmotortext</em> och <em>Dolda texter</em> innehåller det som inte syns på sidan: Google-texter, bildbeskrivningar och formulärets meddelanden.</li>
    <li>Allt sparas i den här webbläsaren. Du kan stänga och fortsätta senare.</li>
    <li><strong>Klicka Exportera</strong> när du är klar och mejla filen till Max.</li></ol>
    <button type="button">Jag förstår</button>`;
  h.querySelector('button').addEventListener('click', () => { h.remove(); try { localStorage.setItem(HELP_KEY, '1'); } catch { /* ok */ } });
  document.body.append(h); h.querySelector('button').focus();
}
function setMode(m) {
  mode = m; html.classList.toggle('edit-commenting', m === 'comment');
  bar.querySelector('[data-act="comment"]').setAttribute('aria-pressed', String(m === 'comment'));
  if (m === 'comment') flash('Klicka på det du vill kommentera.');
}
function flash(msg) {
  const t = document.createElement('div'); t.className = 'edit-toast edit-ui'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}
function renderBar() {
  const n = store.changes.length + store.meta.length + store.comments.length;
  bar.querySelector('.n').textContent = String(n);
}
bar.addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act; if (!act) return;
  if (act === 'comment') setMode(mode === 'comment' ? 'edit' : 'comment');
  if (act === 'meta') (panel ? closePanel() : openMeta());
  if (act === 'list') (panel ? closePanel() : openList());
  if (act === 'hidden') (panel ? closePanel() : openHidden());
  if (act === 'export') exportFile();
  if (act === 'help') openHelp();
  if (act === 'quit') { try { sessionStorage.removeItem('teal-edit'); } catch { /* ok */ } location.href = PATH; }
});
bar.querySelector('select').addEventListener('change', (e) => { if (active) finish(active); location.href = e.target.value; });
renderBar();

/* ---------- Intro: Max Editing Software (plays on every page load in edit mode) ---------- */
const motionOK = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function afterIntro() { try { if (!localStorage.getItem(HELP_KEY)) openHelp(); } catch { openHelp(); } }
function playIntro() {
  bar.classList.add('mes-hidden');
  let k = 0;
  const letters = 'Max Editing Software'.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="ch" style="--d:${140 + (k++) * 24}ms">${c}</span>`).join('')}</span>`).join(' ');
  const intro = document.createElement('div');
  intro.className = 'mes-intro edit-ui';
  intro.setAttribute('role', 'status');
  intro.setAttribute('aria-label', 'Max Editing Software startar redigeringsläget');
  intro.innerHTML = `<div class="mes-stage" aria-hidden="true"><div class="mes-word">${letters}</div><div class="mes-line"></div></div>
    <span class="mes-skip" aria-hidden="true">Klicka för att hoppa över</span>`;
  document.body.append(intro);
  let left = false;
  const leave = (fast) => {
    if (left) return;
    left = true;
    intro.classList.add('is-leaving');
    if (motionOK && !fast) scan();
    setTimeout(() => bar.classList.remove('mes-hidden'), motionOK ? 380 : 0);
    setTimeout(() => { intro.remove(); afterIntro(); }, motionOK ? 820 : 320);
  };
  const timer = setTimeout(() => leave(false), motionOK ? 2350 : 1400);
  intro.addEventListener('click', () => { clearTimeout(timer); leave(true); });
  addEventListener('keydown', () => { clearTimeout(timer); leave(true); }, { once: true });
}
/* After the intro: a light sweeps down the screen and every editable text it passes lights up once */
function scan() {
  const line = document.createElement('div');
  line.className = 'mes-scan edit-ui';
  document.body.append(line);
  setTimeout(() => line.remove(), 1100);
  const vh = innerHeight;
  editables.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh || !r.width) return;
    el.style.setProperty('--sd', `${Math.round(60 + (Math.max(0, r.top) / vh) * 820)}ms`);
    el.classList.add('edit-scan');
    setTimeout(() => { el.classList.remove('edit-scan'); el.style.removeProperty('--sd'); }, 2000);
  });
}
playIntro(); // every page load in edit mode, refresh included
