/* =====================================================================
   TEAL Capital · site.js (bundled after motion.js, shares its scope)
   Count-up for real figures: counts once when the figure is seen.
   - Without JS the final figure is plain text (and stays that way).
   - Screen readers only ever get the final figure (visually hidden copy);
     the counting digits are aria-hidden.
   - Width is locked to the final figure, so nothing around it moves.
   - prefers-reduced-motion: the final figure, no counting.
   ===================================================================== */

function countUp(selector = '[data-count]') {
  const els = [...document.querySelectorAll(selector)];
  if (!els.length || reduced()) return;
  const fmt = new Intl.NumberFormat(document.documentElement.lang === 'sv' ? 'sv-SE' : 'en-GB', { maximumFractionDigits: 0 });
  const DURATION = 1600;
  const ease = (t) => 1 - Math.pow(1 - t, 4); // fast start, long gentle landing (ease-out family)

  const items = els.map((el) => {
    const to = Number(el.dataset.count);
    const final = el.textContent;
    const at = final.indexOf(String(to));
    const pre = final.slice(0, at);
    const post = final.slice(at + String(to).length);
    el.textContent = '';
    const sr = document.createElement('span');
    sr.className = 'visually-hidden';
    sr.textContent = final;
    const vis = document.createElement('span');
    vis.className = 'count';
    vis.setAttribute('aria-hidden', 'true');
    vis.textContent = final;
    el.append(sr, vis);
    // Inside running text (a headline) lock the width to the final figure so the line never reflows;
    // stand-alone figures (the facts) need no lock, nothing around them can move.
    if (!el.closest('.facts__value')) { vis.style.minWidth = `${vis.getBoundingClientRect().width}px`; vis.style.textAlign = 'end'; }
    vis.textContent = pre + fmt.format(0) + post;
    return { el, vis, to, pre, post, final, done: false };
  });

  const run = (item, delay = 0) => {
    if (item.done) return;
    item.done = true;
    setTimeout(() => {
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / DURATION);
        // Update the existing text node (no node insertion, so no extra style invalidation per frame)
        item.vis.firstChild.data = t < 1 ? item.pre + fmt.format(Math.round(ease(t) * item.to)) + item.post : item.final;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, delay);
  };

  if (!('IntersectionObserver' in window)) { items.forEach((i) => { i.vis.textContent = i.final; }); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const item = items.find((i) => i.el === e.target);
      // Figures in the first screen wait for the hero entrance before they count.
      run(item, performance.now() < 1200 ? 450 : 120);
      io.unobserve(e.target);
    }
  }, { threshold: 0.6 });
  items.forEach((i) => io.observe(i.el));
}

/* ---------- Review edit mode (preview builds only) ----------
   build.mjs sets <html data-edit-src> only in preview builds. ?redigera turns the mode on for this tab. */
const EDIT_SRC = document.documentElement.dataset.editSrc;
const EDIT = (() => {
  if (!EDIT_SRC) return false;
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('redigera') || q.has('edit')) sessionStorage.setItem('teal-edit', '1');
    return sessionStorage.getItem('teal-edit') === '1';
  } catch { return /[?&](redigera|edit)/.test(location.search); }
})();

if (EDIT) import(EDIT_SRC); // the editor shows every text as written, so no counting
else countUp();

/* ---------- Images animate in only once they have loaded ----------
   The head script marks [data-media] containers .is-loaded on the image's load event.
   Catch images that were already complete (cache). */
document.querySelectorAll('[data-media]').forEach((m) => {
  const img = m.querySelector('img');
  if (img && img.complete && img.naturalWidth) m.classList.add('is-loaded');
});
