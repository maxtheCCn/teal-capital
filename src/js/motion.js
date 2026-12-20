/* =====================================================================
   MJ Webdesign · motion.js  (no dependencies, ES module) – TEAL Capital: EN/SV messages
   Progressive enhancement: the site works without this file.
   In <head> before CSS:  <script>document.documentElement.classList.add('js')</script>
   At the end of <body>:   <script type="module" src="/js/motion.js"></script>
   Every helper respects prefers-reduced-motion. Rules: MJSKill/motion/.
   ===================================================================== */

const mq = (q) => window.matchMedia(q);
export const reduced = () => mq('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => mq('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- View Transitions (same-document) ---------- */
export function withTransition(update) {
  if (!document.startViewTransition || reduced()) { update(); return null; }
  return document.startViewTransition(update);
}

/* ---------- Reveal once (rule: 2-4 per page, fire early, once) ---------- */
export function reveal(selector = '.reveal, .reveal-clip', rootMargin = '0px 0px -10% 0px') {
  const els = [...document.querySelectorAll(selector)];
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin });
  els.forEach((el) => {
    // Already in view on load (e.g. reload mid-page): show without animating.
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.9 && r.bottom > 0 && document.readyState !== 'loading' && performance.now() < 1500) el.classList.add('is-in');
    else io.observe(el);
  });
}

/* ---------- Non-uniform stagger (~30ms average, capped at 140ms) ---------- */
const STEPS = [0, 40, 70, 95, 115, 130, 140];
export function stagger(container, { from = 0 } = {}) {
  [...container.children].forEach((child, i) => {
    const d = STEPS[Math.min(Math.abs(i - from), STEPS.length - 1)];
    child.style.setProperty('--d', reduced() ? '0ms' : `${d}ms`);
  });
}

/* ---------- Skip the hero intro on repeat page views this visit ---------- */
export function introOnce() {
  try {
    const key = `mj-intro:${location.pathname}`; // TEAL: once per page per visit, not once per site
    if (sessionStorage.getItem(key)) document.documentElement.classList.add('no-intro');
    else sessionStorage.setItem(key, '1');
  } catch { /* storage blocked: play the intro */ }
}

/* ---------- Popovers: origin at the trigger (+ fallback positioning) ---------- */
const anchorSupported = CSS.supports?.('anchor-name: --a');
export function originFromTrigger(pop, trigger, gap = 8) {
  const t = trigger.getBoundingClientRect();
  const p = pop.getBoundingClientRect();
  const below = innerHeight - t.bottom >= p.height + gap || t.top < p.height + gap;
  const alignRight = t.left + p.width > innerWidth - 8;
  pop.style.setProperty('--origin', `${below ? 'top' : 'bottom'} ${alignRight ? 'right' : 'left'}`);
  if (!anchorSupported) {
    pop.style.position = 'fixed';
    pop.style.margin = '0';
    pop.style.top = below ? `${t.bottom + gap}px` : `${t.top - p.height - gap}px`;
    pop.style.left = alignRight ? `${Math.max(8, t.right - p.width)}px` : `${t.left}px`;
  }
}
export function popovers() {
  document.querySelectorAll('[popover].pop').forEach((pop) => {
    const trigger = document.querySelector(`[popovertarget="${pop.id}"]`);
    if (!trigger) return;
    pop.addEventListener('beforetoggle', (e) => {
      trigger.setAttribute('aria-expanded', String(e.newState === 'open'));
      if (e.newState === 'open') requestAnimationFrame(() => originFromTrigger(pop, trigger));
    });
  });
}

/* ---------- Tooltips: first delayed, neighbours instant ---------- */
export function tooltipGroup(selector = '[data-tip]', { delay = 500, grace = 300 } = {}) {
  let warmUntil = 0; let timer;
  document.querySelectorAll(selector).forEach((el) => {
    const tip = document.getElementById(el.dataset.tip);
    if (!tip) return;
    const show = () => {
      const warm = performance.now() < warmUntil;
      clearTimeout(timer);
      timer = setTimeout(() => { tip.toggleAttribute('data-instant', warm); tip.classList.add('is-open'); }, warm ? 0 : delay);
    };
    const hide = () => { clearTimeout(timer); if (tip.classList.contains('is-open')) warmUntil = performance.now() + grace; tip.classList.remove('is-open'); };
    el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show());
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', show); el.addEventListener('blur', hide);
    el.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
  });
}

/* ---------- Header: hide on scroll down, show on scroll up ---------- */
export function headerAutoHide(header = document.querySelector('.site-header'), { threshold = 8, topZone = 120 } = {}) {
  if (!header) return;
  let lastY = scrollY; let ticking = false; let hidden = false;
  // TEAL: track focus with events instead of matches(':focus-within') every frame (that forced a style recalc per scroll frame)
  let focusInside = false;
  header.addEventListener('focusin', () => { focusInside = true; });
  header.addEventListener('focusout', () => { focusInside = false; });
  const set = (h) => { if (h !== hidden) { hidden = h; header.classList.toggle('is-hidden', h); } };
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY; const dy = y - lastY;
      const locked = focusInside || document.documentElement.classList.contains('has-modal');
      if (y < topZone || locked) set(false);
      else if (Math.abs(dy) > threshold) set(dy > 0);
      if (Math.abs(dy) > threshold) lastY = y;
      ticking = false;
    });
  }, { passive: true });
}

/* ---------- Dialogs: backdrop click closes, focus returns ---------- */
export function dialogs() {
  document.querySelectorAll('dialog.modal, dialog.drawer').forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => document.documentElement.classList.remove('has-modal')); // TEAL: scroll lock as a class
  });
  // TEAL: lock page scroll while a modal dialog is open (replaces html:has(dialog[open]:modal))
  const showModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function (...a) { document.documentElement.classList.add('has-modal'); return showModal.apply(this, a); };
  document.querySelectorAll('[data-open]').forEach((btn) => {
    const d = document.getElementById(btn.dataset.open);
    if (!d) return;
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => { d.showModal(); btn.setAttribute('aria-expanded', 'true'); });
    d.addEventListener('close', () => { btn.setAttribute('aria-expanded', 'false'); btn.focus({ preventScroll: true }); });
  });
  document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => btn.closest('dialog')?.close()));
  // Same-page anchor links inside a menu close it.
  document.querySelectorAll('dialog.drawer a[href^="#"], dialog.drawer a[href^="/#"]').forEach((a) => a.addEventListener('click', () => a.closest('dialog')?.close()));
}

/* ---------- Drag: 1:1 while held, rubber band, velocity, optional stretch ---------- */
export function rubber(value, min, max) {
  if (value < min) { const o = min - value; return min - (o * 100) / (o + 100); }
  if (value > max) { const o = value - max; return max + (o * 100) / (o + 100); }
  return value;
}
export function drag(el, { axis = 'x', min = -Infinity, max = Infinity, threshold = 10, onMove, onRelease, stretch = false } = {}) {
  let start = null; let dragging = false; let history = [];
  const pos = (e) => (axis === 'x' ? e.clientX : e.clientY);
  el.style.touchAction = axis === 'x' ? 'pan-y' : 'pan-x';
  el.addEventListener('pointerdown', (e) => {
    if (start || e.button !== 0 || e.target.closest('[data-no-drag], a, button, input, textarea, select')) return;
    start = { p: pos(e), id: e.pointerId }; history = [{ p: pos(e), t: e.timeStamp }]; dragging = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return; // ignore extra touch points
    const raw = pos(e) - start.p;
    if (!dragging) {
      if (Math.abs(raw) < threshold) return;
      dragging = true; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; el.style.userSelect = 'none';
    }
    history.push({ p: pos(e), t: e.timeStamp }); if (history.length > 6) history.shift();
    const v = velocity();
    const value = rubber(raw, min, max);
    let t = axis === 'x' ? `translateX(${value}px)` : `translateY(${value}px)`;
    if (stretch && !reduced()) { const s = Math.min(0.12, Math.abs(v) * 0.4); t += axis === 'x' ? ` scaleX(${1 + s}) scaleY(${1 - s / 2})` : ` scaleY(${1 + s}) scaleX(${1 - s / 2})`; }
    if (onMove) onMove(value, v); else el.style.transform = t;
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const wasDragging = dragging; const raw = pos(e) - start.p; const v = velocity();
    start = null; dragging = false; el.style.userSelect = '';
    if (!wasDragging) return;
    el.style.transition = '';
    onRelease?.(rubber(raw, min, max), v); // v in px/ms; dismiss if |v| > 0.11
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  function velocity() {
    if (history.length < 2) return 0;
    const a = history[0]; const b = history[history.length - 1];
    return (b.p - a.p) / Math.max(1, b.t - a.t);
  }
}

/* Swipe a drawer/sheet closed in the direction it entered. */
export function swipeToClose(dialog, direction = 'right') {
  const axis = direction === 'left' || direction === 'right' ? 'x' : 'y';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  drag(dialog, {
    axis,
    min: sign > 0 ? 0 : -Infinity, max: sign > 0 ? Infinity : 0,
    onMove: (v) => { dialog.style.transform = axis === 'x' ? `translateX(${v}px)` : `translateY(${v}px)`; },
    onRelease: (v, vel) => {
      const size = axis === 'x' ? dialog.offsetWidth : dialog.offsetHeight;
      const dismiss = (v * sign) / size > 0.4 || vel * sign > 0.11;
      dialog.style.transition = `transform ${dismiss ? 200 : 220}ms var(--ease-out)`;
      dialog.style.transform = dismiss ? (axis === 'x' ? `translateX(${sign * 100}%)` : `translateY(${sign * 100}%)`) : '';
      if (dismiss) setTimeout(() => { dialog.close(); dialog.style.transform = ''; dialog.style.transition = ''; }, 200);
      else setTimeout(() => { dialog.style.transition = ''; }, 240);
    },
  });
}

/* ---------- Comparison slider (before/after) ---------- */
export function compare(root) {
  const handle = root.querySelector('.compare__handle');
  const set = (pct) => { pct = clamp(pct, 0, 100); root.style.setProperty('--x', `${pct}%`); handle.setAttribute('aria-valuenow', Math.round(pct)); };
  handle.setAttribute('role', 'slider'); handle.tabIndex = 0;
  handle.setAttribute('aria-valuemin', '0'); handle.setAttribute('aria-valuemax', '100');
  handle.setAttribute('aria-label', handle.getAttribute('aria-label') || 'Jämför före och efter');
  set(50);
  const fromEvent = (e) => { const r = root.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
  root.addEventListener('pointerdown', (e) => { root.setPointerCapture(e.pointerId); fromEvent(e); root.onpointermove = fromEvent; });
  root.addEventListener('pointerup', () => { root.onpointermove = null; });
  handle.addEventListener('keydown', (e) => {
    const now = parseFloat(root.style.getPropertyValue('--x')) || 50;
    if (e.key === 'ArrowLeft') { set(now - 5); e.preventDefault(); }
    if (e.key === 'ArrowRight') { set(now + 5); e.preventDefault(); }
    if (e.key === 'Home') set(0); if (e.key === 'End') set(100);
  });
}

/* ---------- Tabs: sliding indicator (FLIP-free: transform only) ---------- */
export function tabs(tablist) {
  const ind = tablist.querySelector('.tab-ind');
  const tabsEls = [...tablist.querySelectorAll('[role="tab"]')];
  const move = (tab) => {
    if (!ind) return;
    const l = tablist.getBoundingClientRect(); const r = tab.getBoundingClientRect();
    ind.style.setProperty('--x', `${r.left - l.left}px`); ind.style.setProperty('--w', r.width);
  };
  tabsEls.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (n) { const next = tabsEls[(i + n + tabsEls.length) % tabsEls.length]; next.focus(); select(next); }
    });
  });
  function select(tab) {
    tabsEls.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; document.getElementById(t.getAttribute('aria-controls'))?.toggleAttribute('hidden', !on); });
    move(tab);
  }
  const current = tabsEls.find((t) => t.getAttribute('aria-selected') === 'true') || tabsEls[0];
  if (current) { select(current); addEventListener('resize', () => move(tablist.querySelector('[aria-selected="true"]'))); }
}

/* ---------- Marquee: pause button + pause off-screen ---------- */
export function marquees() {
  document.querySelectorAll('.marquee').forEach((m) => {
    const btn = m.parentElement.querySelector('[data-marquee-toggle]');
    btn?.addEventListener('click', () => { const p = m.classList.toggle('is-paused'); btn.setAttribute('aria-pressed', String(p)); btn.textContent = p ? 'Spela' : 'Pausa'; });
    new IntersectionObserver(([e]) => m.classList.toggle('is-offscreen', !e.isIntersecting)).observe(m);
  });
}

/* ---------- Copy to clipboard with icon crossfade ---------- */
export function copyButtons() {
  document.querySelectorAll('[data-copy]').forEach((btn) => btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); } catch { return; }
    const swap = btn.querySelector('.swap'); const live = btn.querySelector('[data-copy-status]');
    swap?.setAttribute('data-state', 'b'); if (live) live.textContent = EN ? 'Copied' : 'Kopierat';
    setTimeout(() => { swap?.setAttribute('data-state', 'a'); if (live) live.textContent = ''; }, 1600);
  }));
}

/* ---------- Forms: Swedish validation, loading, success (Netlify) ---------- */
const EN = document.documentElement.lang === 'en';
const label = (f, fallback) => (f.labels?.[0]?.textContent || fallback).replace(/\(.*\)/, '').trim().toLowerCase();
const MESSAGES = EN ? {
  valueMissing: (f) => f.dataset.msgRequired || `Please enter your ${label(f, 'details')}.`,
  typeMismatch: (f) => (f.type === 'email' ? 'Please check the email address, it seems to be missing something (such as @).' : 'Please check the format.'),
  patternMismatch: (f) => f.dataset.msgPattern || 'Please check the format.',
  tooShort: (f) => `Please write at least ${f.minLength} characters.`,
} : {
  valueMissing: (f) => f.dataset.msgRequired || `Fyll i ${label(f, 'fältet')}.`,
  typeMismatch: (f) => (f.type === 'email' ? 'Kontrollera e-postadressen, den ser ut att sakna något (till exempel @).' : 'Kontrollera formatet.'),
  patternMismatch: (f) => f.dataset.msgPattern || 'Kontrollera formatet.',
  tooShort: (f) => `Skriv minst ${f.minLength} tecken.`,
};
export function form(formEl) {
  formEl.noValidate = true;
  const fields = [...formEl.querySelectorAll('input, textarea, select')].filter((f) => f.name && f.type !== 'hidden' && f.name !== 'bot-field');
  const errorEl = (f) => {
    let el = document.getElementById(`${f.id}-fel`);
    if (!el) { el = document.createElement('p'); el.id = `${f.id}-fel`; el.className = 'field__error'; el.hidden = true; f.insertAdjacentElement('afterend', el); }
    return el;
  };
  const check = (f) => {
    f.value = f.type === 'file' ? f.value : f.value.trimStart();
    const v = f.validity; const err = errorEl(f);
    const key = Object.keys(MESSAGES).find((k) => v[k]);
    if (key) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); // TEAL: explicit "true" (an empty value means false)
    if (key) { err.textContent = MESSAGES[key](f); err.hidden = false; f.setAttribute('aria-describedby', err.id); }
    else { err.hidden = true; err.textContent = ''; }
    return !key;
  };
  fields.forEach((f) => {
    f.addEventListener('blur', () => { if (f.value) check(f); });
    f.addEventListener('input', () => { if (f.hasAttribute('aria-invalid')) check(f); }); // clear errors as they're fixed, never add while typing
  });
  formEl.addEventListener('submit', async (e) => {
    const invalid = fields.filter((f) => !check(f));
    if (invalid.length) {
      e.preventDefault(); invalid[0].focus();
      if (!reduced()) { formEl.querySelector('[type="submit"]')?.classList.remove('shake-once'); void formEl.offsetWidth; formEl.querySelector('[type="submit"]')?.classList.add('shake-once'); }
      return;
    }
    if (!formEl.hasAttribute('data-netlify') || !window.fetch) return; // plain POST fallback
    e.preventDefault();
    const btn = formEl.querySelector('[type="submit"]');
    const slow = setTimeout(() => btn?.classList.add('is-loading'), 300); // spinner only if > 300ms
    btn?.setAttribute('aria-busy', 'true'); if (btn) btn.disabled = true;
    try {
      const body = new URLSearchParams(new FormData(formEl)).toString();
      const res = await fetch(formEl.getAttribute('action') || '/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!res.ok) throw new Error(res.status);
      clearTimeout(slow); btn?.classList.remove('is-loading'); btn?.classList.add('is-done', 'pulse-once');
      const ok = formEl.querySelector('[data-success]');
      if (ok) { ok.hidden = false; ok.setAttribute('role', 'status'); ok.focus?.(); formEl.reset(); }
      else window.location.href = formEl.getAttribute('action') || '/tack/';
    } catch {
      clearTimeout(slow); btn?.classList.remove('is-loading'); if (btn) btn.disabled = false;
      const fail = formEl.querySelector('[data-fail]');
      if (fail) { fail.hidden = false; fail.setAttribute('role', 'alert'); }
    } finally { btn?.removeAttribute('aria-busy'); }
  });
}

/* ---------- Lightbox with shared-element transition ---------- */
export function lightbox(gallerySelector = '[data-lightbox]') {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal lightbox';
  dlg.innerHTML = '<button class="lightbox__close" data-close aria-label="Stäng">×</button><img alt=""><p class="lightbox__cap"></p><button class="lightbox__prev" aria-label="Föregående bild">‹</button><button class="lightbox__next" aria-label="Nästa bild">›</button>';
  document.body.append(dlg);
  const img = dlg.querySelector('img'); const cap = dlg.querySelector('.lightbox__cap');
  let items = []; let index = 0; let opener = null;
  const show = (i) => {
    index = (i + items.length) % items.length; const a = items[index];
    img.src = a.href; img.alt = a.querySelector('img')?.alt || ''; cap.textContent = a.dataset.caption || '';
  };
  document.querySelectorAll(gallerySelector).forEach((g) => {
    const links = [...g.querySelectorAll('a[href]')];
    links.forEach((a, i) => a.addEventListener('click', (e) => {
      e.preventDefault(); items = links; opener = a;
      const thumb = a.querySelector('img');
      if (thumb) thumb.style.viewTransitionName = 'lightbox-img';
      withTransition(() => { if (thumb) thumb.style.viewTransitionName = ''; img.style.viewTransitionName = 'lightbox-img'; show(i); dlg.showModal(); });
    }));
  });
  dlg.querySelector('.lightbox__prev').addEventListener('click', () => show(index - 1));
  dlg.querySelector('.lightbox__next').addEventListener('click', () => show(index + 1));
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(index - 1); if (e.key === 'ArrowRight') show(index + 1); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => {
    const thumb = items[index]?.querySelector('img');
    img.style.viewTransitionName = '';
    if (thumb && !reduced() && document.startViewTransition) { thumb.style.viewTransitionName = 'lightbox-img'; document.startViewTransition(() => {}).finished.finally(() => { thumb.style.viewTransitionName = ''; }); }
    (items[index] || opener)?.focus({ preventScroll: true });
  });
  drag(img, { axis: 'y', onMove: (v) => { img.style.transform = `translateY(${v}px)`; dlg.style.setProperty('--fade', 1 - Math.min(Math.abs(v) / 300, 0.6)); },
    onRelease: (v, vel) => { if (Math.abs(v) > 120 || Math.abs(vel) > 0.11) dlg.close(); img.style.transition = 'transform 220ms var(--ease-out)'; img.style.transform = ''; } });
}

/* ---------- Auto-init from markup ---------- */
export function init() {
  document.documentElement.classList.add('js');
  introOnce();
  popovers();
  dialogs();
  tooltipGroup();
  copyButtons();
  marquees();
  document.querySelectorAll('.stagger[data-stagger]').forEach((c) => stagger(c));
  document.querySelectorAll('.compare').forEach(compare);
  document.querySelectorAll('[role="tablist"]').forEach(tabs);
  document.querySelectorAll('form[data-validate], form[data-netlify]').forEach(form);
  document.querySelectorAll('dialog.drawer[data-swipe]').forEach((d) => swipeToClose(d, d.dataset.swipe || 'right'));
  if (document.querySelector('[data-lightbox]')) lightbox();
  if (document.querySelector('.site-header[data-autohide]')) headerAutoHide();
  // TEAL: fire a little earlier than the house default (-10%) so content never lags behind a scroll
  reveal(undefined, '0px 0px -4% 0px');
  reveal('.reveal-scene', '0px 0px -4% 0px'); // scenes that animate their children (the bridge)
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
