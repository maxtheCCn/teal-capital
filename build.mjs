// TEAL Capital · static site generator (no dependencies).
// Usage: node build.mjs            -> site/ (preview: noindex)
//        node build.mjs --launch   -> site/ for production (indexable)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import en from './content/en.mjs';

const ORIGIN = 'https://www.tealcapital.se';
const LAUNCH = process.argv.includes('--launch');
// --base=/teal-capital: the site lives in a subfolder (GitHub Pages demo). Root-relative URLs get the prefix at the end of the build.
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7).replace(/\/+$/, '');
const AVIF = !process.argv.includes('--no-avif'); // AVIF decodes slower than WebP on weak CPUs; measured in _qa
const OUT = 'site';
const YEAR = 2026;
const LANGS = [en]; // English only since 14 Dec 2026 (client). Swedish content: _src/backup-fore-andringar-2026-12-14/content/sv.mjs

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('static', OUT, { recursive: true });

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const write = (path, body) => { const f = join(OUT, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, body); };
const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&shy;/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const attr = (s) => strip(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

// ---------- Assets: one CSS file, one JS module (hashed for immutable caching)
const brandCss = readFileSync('src/css/brand.css', 'utf8');
const css = ['brand', 'base', 'motion', 'site'].map((f) => readFileSync(`src/css/${f}.css`, 'utf8')).join('\n');
const cssFile = `/css/site.${hash(css)}.css`;
write(cssFile, css);
const js = [readFileSync('src/js/motion.js', 'utf8'), readFileSync('src/js/site.js', 'utf8')].join('\n');
const jsFile = `/js/motion.${hash(js)}.js`;
write(jsFile, js);
const token = (name) => brandCss.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{3,8})`))[1];
const ACCENT = token('accent');
const PAPER = token('paper');
const INLINE_JS = "document.documentElement.classList.add('js');['load','error'].forEach(function(t){document.addEventListener(t,function(e){var m=e.target.tagName==='IMG'&&e.target.closest('[data-media]');if(m)m.classList.add('is-loaded')},true)})" + (LAUNCH ? '' : ";try{if(/[?&](redigera|edit)(=|&|$)/.test(location.search)||sessionStorage.getItem('teal-edit')==='1')addEventListener('pagereveal',function(e){e.viewTransition&&e.viewTransition.skipTransition()})}catch(e){}"); // preview: no page transition over the editor intro
const INLINE_JS_HASH = `sha256-${createHash('sha256').update(INLINE_JS).digest('base64')}`;

// ---------- Images
const imgs = JSON.parse(readFileSync('static/img/bilder.json', 'utf8'));
const portraits = JSON.parse(readFileSync('static/img/portratt.json', 'utf8'));
function picture(name, { alt, sizes = '100vw', eager = false, cls = '' }) {
  const m = imgs[name];
  if (!m) throw new Error(`Bild saknas: ${name}`);
  const files = [...m.files].sort((a, b) => a.w - b.w);
  const fb = files.find((f) => f.w >= 1280) || files.at(-1);
  const set = (k) => files.map((f) => `/img/${f[k]} ${f.w}w`).join(', ');
  const load = eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
  return `<picture${cls ? ` class="${cls}"` : ''}>${AVIF ? `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">` : ''}<source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="/img/${fb.webp}" width="${fb.w}" height="${fb.h}" alt="${attr(alt)}" ${load}></picture>`;
}
function portrait(key, { alt = '', sizes = '240px', cls = 'portrait', eager = false } = {}) {
  const m = portraits[key];
  const files = [...m.files].sort((a, b) => a.w - b.w);
  const fb = files.at(-1);
  const set = (ext) => files.map((f) => `/img/portratt-${key}-${f.w}.${ext} ${f.w}w`).join(', ');
  return `<div class="${cls}"${cls.includes('reveal-clip') ? ' data-media' : ''}><picture>${AVIF ? `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">` : ''}<source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="/img/portratt-${key}-${fb.w}.webp" width="${fb.w}" height="${fb.h}" alt="${attr(alt)}" ${eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"'}></picture></div>`;
}

// ---------- Logo (outlined SVG, colour from currentColor)
const logoSvg = readFileSync('static/logo/teal-capital-logo-vit.svg', 'utf8')
  .replace(/<title>.*?<\/title>/, '')
  .replace(/ width="\d+" height="\d+" role="img" aria-label="[^"]*"/, ' aria-hidden="true" focusable="false"')
  .replace('fill="#FFFFFF"', 'fill="currentColor"')
  .trim();
const icon = {
  close: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 12.5l5 5 10-11" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
};

// ---------- Page registry (key -> path)
const KEYS = ['home', 'debt', 'team', 'contact', 'privacy', 'thanks', 'notFound'];

// ---------- Review edit mode (?redigera): preview builds only, never in --launch
const EDIT_LABELS = { home: 'Startsidan', debt: 'Finansiering / Debt offering', team: 'Team', contact: 'Kontakt / Contact', privacy: 'Integritetspolicy / Privacy', thanks: 'Tack-sidan (efter formuläret)', notFound: 'Sidan finns inte (404)' };
let editFile = null;
if (!LAUNCH) {
  const pages = LANGS.flatMap((t) => KEYS.map((k) => ({ path: BASE + (k === 'notFound' ? t.paths.notFound : t.paths[k]), lang: t.lang, label: EDIT_LABELS[k] })));
  const editJs = readFileSync('src/js/edit.js', 'utf8').replace('__PAGES__', JSON.stringify(pages));
  editFile = `/js/edit.${hash(editJs)}.js`;
  write(editFile, editJs);
}
// Careers was removed 14 Dec 2026 (client). Saved copy and how to restore it: _src/sparad-careers-sida/
const INDEXABLE = ['home', 'debt', 'team', 'contact', 'privacy'];
const tel = 'tel:+468995700';

// ---------- Layout
function head(t, key, page) {
  const path = t.paths[key];
  const isIndexable = INDEXABLE.includes(key);
  const robots = !LAUNCH || !isIndexable ? '<meta name="robots" content="noindex">\n' : '';
  const canonical = isIndexable ? `<link rel="canonical" href="${ORIGIN}${path}">\n` : '';
  return `<!doctype html>
<html lang="${t.lang}"${editFile ? ` data-edit-src="${editFile}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${strip(page.title)}</title>
<meta name="description" content="${attr(page.description)}">
${robots}${canonical}<meta property="og:type" content="website">
<meta property="og:site_name" content="TEAL Capital">
<meta property="og:title" content="${attr(page.title)}">
<meta property="og:description" content="${attr(page.description)}">
<meta property="og:url" content="${ORIGIN}${path}">
<meta property="og:image" content="${ORIGIN}${t.ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${t.ogLocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${ACCENT}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/schibsted-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<script>${INLINE_JS}</script>
<link rel="stylesheet" href="${cssFile}">
${jsonLd(t, key)}</head>`;
}

function jsonLd(t, key) {
  if (!['home', 'contact'].includes(key)) return '';
  const org = {
    '@context': 'https://schema.org',
    '@type': 'FinancialService',
    '@id': `${ORIGIN}/#organization`,
    name: 'TEAL Capital',
    legalName: 'TEAL Capital AB',
    url: `${ORIGIN}/`,
    logo: `${ORIGIN}/logo/teal-capital-logo-teal.svg`,
    image: `${ORIGIN}${t.ogImage}`,
    description: strip(t.pages.home.description),
    telephone: '+468995700',
    email: 'info@tealcapital.se',
    foundingDate: '2020',
    founder: { '@type': 'Person', name: 'Jakob Dahlstedt' },
    address: { '@type': 'PostalAddress', postOfficeBoxNumber: '5161', postalCode: '102 44', addressLocality: 'Stockholm', addressCountry: 'SE' },
    areaServed: [{ '@type': 'Country', name: 'Sweden' }, { '@type': 'Country', name: 'Finland' }, { '@type': 'Country', name: 'Denmark' }],
    sameAs: ['https://www.linkedin.com/company/teal-capital/'],
  };
  return `<script type="application/ld+json">${JSON.stringify(org)}</script>\n`;
}

function header(t, key) {
  const navItems = t.nav.map((n) => `<li><a class="u-line" href="${t.paths[n.key]}"${n.key === key ? ' aria-current="page"' : ''}>${n.label}</a></li>`).join('');
  const drawerItems = [...t.nav, { key: 'contact', label: t.ui.contact }]
    .map((n) => `<li><a href="${t.paths[n.key]}"${n.key === key ? ' aria-current="page"' : ''}>${n.label}</a></li>`).join('');
  const homeName = 'TEAL Capital, start page';
  return `<a class="skip-link" href="#main">${t.ui.skip}</a>
<header class="site-header" data-autohide>
  <div class="wrap site-header__inner">
    <a class="site-logo" href="${t.paths.home}" aria-label="${homeName}">${logoSvg}</a>
    <nav class="site-nav" aria-label="${t.ui.mainNav}"><ul>${navItems}</ul></nav>
    <div class="site-header__actions">
      <a class="btn btn--light btn--sm" href="${t.paths.contact}"${key === 'contact' ? ' aria-current="page"' : ''}>${t.ui.contact}</a>
      <button class="burger" type="button" data-open="menu" aria-controls="menu" aria-label="${t.ui.menu}"><span></span><span></span><span></span></button>
    </div>
  </div>
</header>
<dialog class="drawer" id="menu" aria-label="${t.ui.menu}" data-swipe="right">
  <div class="drawer__inner">
    <div class="drawer__top">
      <a class="site-logo" href="${t.paths.home}" aria-label="${homeName}">${logoSvg}</a>
      <button class="drawer__close" type="button" data-close aria-label="${t.ui.closeMenu}">${icon.close}</button>
    </div>
    <nav aria-label="${t.ui.mainNav}"><ul class="drawer__nav">${drawerItems}</ul></nav>
    <div class="drawer__foot">
      <a href="${tel}">${t.ui.phone}</a>
      <a href="mailto:info@tealcapital.se">info@tealcapital.se</a>
    </div>
  </div>
</dialog>`;
}

function footer(t) {
  const pages = [...t.nav, { key: 'contact', label: t.ui.contact }]
    .map((n) => `<li><a href="${t.paths[n.key]}">${n.label}</a></li>`).join('');
  const line = `“${t.ui.motto.replace(/\.$/, '')}”`; // the slogan closes every page (client, 26 Nov 2026)
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="site-footer__top">
      <a class="site-logo" href="${t.paths.home}" aria-label="TEAL Capital">${logoSvg}</a>
      <p class="site-footer__line">${line}</p>
    </div>
    <div class="site-footer__grid">
      <section aria-labelledby="f-contact">
        <h2 id="f-contact">${t.ui.footerContact}</h2>
        <ul><li><a href="${tel}">${t.ui.phone}</a></li><li><a href="mailto:info@tealcapital.se">info@tealcapital.se</a></li></ul>
        <address>${t.ui.postal.join('<br>')}</address>
      </section>
      <nav aria-labelledby="f-pages">
        <h2 id="f-pages">${t.ui.footerPages}</h2>
        <ul>${pages}</ul>
      </nav>
      <section aria-labelledby="f-company">
        <h2 id="f-company">${t.ui.footerCompany}</h2>
        <ul>
          <li>${t.ui.orgnr}</li>
          <li><a href="https://www.linkedin.com/company/teal-capital/">${t.ui.linkedinLong}</a></li>
          <li><a href="${t.paths.privacy}">${t.ui.privacy}</a></li>
        </ul>
      </section>
    </div>
    <p class="site-footer__legal">© ${YEAR} ${t.ui.copyright}</p>
  </div>
</footer>`;
}

function layout(t, key, body) {
  const page = t.pages[key];
  return `${head(t, key, page)}
<body class="page-${key}">
${header(t, key)}
<main id="main" tabindex="-1">
${body}
</main>
${footer(t)}
<script type="module" src="${jsFile}"></script>
</body>
</html>
`;
}

// ---------- Count-up: wrap a figure so site.js can count it (final text stays in the HTML)
const countable = (html) => html.replace(/\d+/, (n) => `<span data-count="${n}">${n}</span>`);

// ---------- Shared sections
function facts(t) {
  return `<section class="facts" aria-labelledby="facts-title">
  <div class="wrap">
    <h2 id="facts-title" class="visually-hidden">${t.facts.label}</h2>
    <ul class="facts__list stagger">${t.facts.items.map((f) => `
      <li class="facts__item rule reveal-scene"><p class="facts__value">${countable(f.value)}</p><p class="facts__title">${f.title}</p><p class="facts__text">${f.text}</p></li>`).join('')}
    </ul>
  </div>
</section>`;
}

function productList(t) {
  return `<ul class="products stagger">${t.products.map((p) => `
  <li class="product reveal"><p class="product__cat">${p.cat}</p><h3 class="product__name">${p.name}</h3><p class="product__text">${p.text}</p></li>`).join('')}
</ul>`;
}

function cta(t) {
  const c = t.cta;
  const j = t.people.jakob;
  return `<section class="cta section" aria-labelledby="cta-title">
  <div class="wrap cta__grid">
    <div>
      <h2 id="cta-title">${c.title}</h2>
      <p class="cta__text">${c.text}</p>
      <p class="cta__actions"><a class="btn btn--primary" href="${t.paths.contact}">${c.button}</a></p>
    </div>
    <div class="cta__person rule reveal-scene">
      ${portrait('jakob', { alt: '', sizes: '104px' })}
      <div>
        <p class="cta__name">${c.name}</p>
        <p class="cta__role">${c.role}</p>
        <ul><li><a href="mailto:${j.email}">${j.email}</a></li><li><a href="tel:${j.tel}">${j.phone}</a></li></ul>
      </div>
    </div>
  </div>
</section>`;
}

// No "Contact us" button in page heroes: it is already in the header and the closing CTA (client, 26 Nov 2026)
function pageHero(t, { h1, lead, image, alt, focal = '50% 50%', action = null }) {
  return `<section class="page-hero">
  <div class="page-hero__text"><div class="rule enter-group">
    <h1>${h1}</h1>
    <p class="lead" style="--d:90ms">${lead}</p>
    ${action ? `<p class="page-hero__actions" style="--d:160ms"><a class="btn btn--primary" href="${action.href}">${action.label}</a></p>` : ''}
  </div></div>
  <div class="page-hero__media media-wipe" data-media style="--focal:${focal}">${picture(image, { alt, sizes: '(min-width: 56rem) 50vw, 100vw', eager: true })}</div>
</section>`;
}

function pageHead(h1, lead, cls = '') {
  return `<section class="page-head${cls ? ` ${cls}` : ''}">
  <div class="wrap"><div class="rule enter-group"><h1>${h1}</h1>${lead ? `<p class="lead" style="--d:90ms">${lead}</p>` : ''}</div></div>
</section>`;
}

// Partner with portrait, bio, email and LinkedIn: the same card on the Team page and the start page (client, 14 Dec 2026)
function partner(t, k, { eager = false, reveal = false } = {}) {
  const x = t.people[k];
  return `<li class="partner${reveal ? ' reveal' : ''}">${portrait(k, { alt: '', sizes: '(min-width: 40rem) 272px, 240px', eager })}
        <div><h3>${x.name}</h3><p class="partner__role">${x.role}</p>
        <div class="partner__bio">${x.bio.map((b) => `<p>${b}</p>`).join('')}</div>
        <p class="partner__links"><a class="link-strong" href="mailto:${x.email}">${x.email}</a><a class="link-strong" href="${x.linkedin}">${t.pages.team.linkedinLabel}<span class="visually-hidden"> – ${x.name}</span></a></p></div></li>`;
}

// ---------- Pages
const render = {
  home(t) {
    const p = t.pages.home;
    return `<section class="hero">
  <div class="hero__media enter-settle">${picture('hav', { alt: p.heroAlt, sizes: '100vw', eager: true })}</div>
  <div class="wrap hero__body">
    <div class="hero__text rule enter-group">
      <h1>${p.h1}</h1>
      <p class="lead" style="--d:110ms">${p.lead}</p>
      <p class="hero__actions" style="--d:190ms"><a class="link-light" href="${t.paths.debt}">${p.secondary}</a></p>
    </div>
  </div>
</section>
${facts(t)}
<section class="section" aria-labelledby="offer-title">
  <div class="wrap offer__grid offer__grid--media">
    <figure class="offer__media reveal-clip" data-media>${picture('projekt', { alt: p.offer.imageAlt, sizes: '(min-width: 56rem) 40vw, 100vw' })}</figure>
    <div>
      <div class="offer__intro">
        <h2 id="offer-title">${p.offer.title}</h2>
        <p>${p.offer.text}</p>
        <a class="link-strong" href="${t.paths.debt}">${p.offer.link}</a>
      </div>
      ${productList(t)}
    </div>
  </div>
</section>
<section class="section section--tint" aria-labelledby="people-title">
  <div class="wrap">
    <div class="section-head"><h2 id="people-title">${p.team.title}</h2><p>${p.team.text}</p></div>
    <ul class="partners stagger">${partner(t, 'jakob', { reveal: true })}${partner(t, 'anders', { reveal: true })}</ul>
    <p class="people__more"><a class="link-strong" href="${t.paths.team}#advisors-title">${p.team.link}</a></p>
  </div>
</section>
${cta(t)}`;
  },

  debt(t) {
    const p = t.pages.debt;
    const s = p.stack;
    return `${pageHero(t, { h1: p.h1, lead: p.lead, image: 'sno', alt: p.imageAlt, focal: '60% 50%' })}
<section class="section" aria-labelledby="why-title">
  <div class="wrap">
    <div class="section-head"><h2 id="why-title">${p.why.title}</h2></div>
    <ul class="why__list stagger">${p.why.items.map((x) => `<li class="rule reveal"><h3>${x.title}</h3><p>${x.text}</p></li>`).join('')}</ul>
  </div>
</section>
<section class="section section--tint" aria-labelledby="products-title">
  <div class="wrap offer__grid">
    <div class="offer__intro">
      <h2 id="products-title">${p.products.title}</h2>
      <figure class="stack reveal-scene">
        <div class="stack__chart" aria-hidden="true">
          <span class="stack__layer stack__layer--equity">${s.equity}</span>
          <span class="stack__layer stack__layer--mezz">${s.mezz}</span>
          <span class="stack__layer stack__layer--senior">${s.senior}</span>
          <span class="stack__bracket stack__bracket--senior"><span>${s.labels.senior}</span></span>
          <span class="stack__bracket stack__bracket--whole"><span>${s.labels.whole}</span></span>
          <span class="stack__bracket stack__bracket--mezz"><span>${s.labels.mezz}</span></span>
          <svg class="stack__curve" viewBox="0 0 100 17" preserveAspectRatio="none" focusable="false"><path d="M0 17C50 17 50 3.5 100 3.5"/></svg>
          <span class="stack__dot"></span>
          <span class="stack__dev">${s.labels.dev}</span>
        </div>
        <figcaption><span class="visually-hidden">${s.title}: ${s.labels.senior} – ${s.senior}. ${s.labels.whole} – ${s.senior} + ${s.mezz}. ${s.labels.mezz} – ${s.mezz}. ${strip(s.labels.dev)} – ${s.devRange}. </span>${s.note}</figcaption>
      </figure>
    </div>
    <div>
      ${productList(t)}
    </div>
  </div>
</section>
${cta(t)}`;
  },

  team(t) {
    const p = t.pages.team;
    const advisor = (k) => {
      const x = t.people[k];
      return `<li class="advisor reveal">${portrait(k, { alt: '', sizes: '216px', cls: 'portrait reveal-clip' })}<div><h3>${x.name}</h3><p>${x.bio.join(' ')}</p></div></li>`;
    };
    return `${pageHead(p.h1, p.lead, 'page-head--compact')}
<section class="section" style="padding-top:var(--space-6)" aria-labelledby="partners-title">
  <div class="wrap">
    <h2 id="partners-title" class="visually-hidden">${p.partners}</h2>
    <ul class="partners enter-group">${partner(t, 'jakob', { eager: true })}${partner(t, 'anders')}</ul>
  </div>
</section>
<section class="section section--tint" aria-labelledby="advisors-title">
  <div class="wrap">
    <div class="section-head"><h2 id="advisors-title">${p.advisors}</h2></div>
    <ul class="advisors stagger">${advisor('lennart')}${advisor('per')}${advisor('peder')}</ul>
  </div>
</section>
${cta(t)}`;
  },

  contact(t) {
    const p = t.pages.contact;
    const f = p.form;
    const person = (k) => {
      const x = t.people[k];
      return `<li class="contact__person">${portrait(k, { alt: '', sizes: '72px' })}<div><p><strong>${x.name}</strong><br><span class="muted">${x.role}</span></p><p><a href="mailto:${x.email}">${x.email}</a></p></div></li>`;
    };
    return `${pageHead(p.h1, p.lead)}
<section class="section" style="padding-top:var(--space-6)">
  <div class="wrap contact__grid">
    <div class="contact__details">
      <section aria-labelledby="c-general"><h2 id="c-general">${p.general}</h2><p><a href="${tel}">${t.ui.phone}</a><br><a href="mailto:info@tealcapital.se">info@tealcapital.se</a></p></section>
      <section aria-labelledby="c-people"><h2 id="c-people">${p.people}</h2><ul class="contact__people">${person('jakob')}${person('anders')}</ul></section>
      <section aria-labelledby="c-postal"><h2 id="c-postal">${p.postalTitle}</h2><address>${t.ui.postal.join('<br>')}</address></section>
      <section aria-labelledby="c-company"><h2 id="c-company">${p.company}</h2><p>TEAL Capital AB<br>${t.ui.orgnr}<br><a href="https://www.linkedin.com/company/teal-capital/">${t.ui.linkedinLong}</a></p></section>
    </div>
    <form class="form" name="contact" method="POST" action="${t.paths.thanks}" data-netlify="true" netlify-honeypot="bot-field" novalidate aria-labelledby="form-title">
      <h2 id="form-title">${f.title}</h2>
      <input type="hidden" name="form-name" value="contact">
      <input type="hidden" name="language" value="${t.lang}">
      <p hidden><label>${f.honeypot} <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
      <div class="form__row">
        <div class="field"><label for="f-name">${f.name}</label><input id="f-name" name="name" required autocomplete="name" data-msg-required="${attr(f.errors.name)}"></div>
        <div class="field"><label for="f-company">${f.company} <span class="optional">${f.optional}</span></label><input id="f-company" name="company" autocomplete="organization"></div>
      </div>
      <div class="form__row">
        <div class="field"><label for="f-email">${f.email}</label><input id="f-email" name="email" type="email" required autocomplete="email" spellcheck="false" data-msg-required="${attr(f.errors.email)}"></div>
        <div class="field"><label for="f-phone">${f.phone} <span class="optional">${f.optional}</span></label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel"></div>
      </div>
      <fieldset><legend>${f.role}</legend><div class="choices">${f.roles.map((r, i) => `<label class="choice"><input type="radio" name="role" value="${attr(r)}"${i === 0 ? '' : ''}><span>${r}</span></label>`).join('')}</div></fieldset>
      <div class="field"><label for="f-message">${f.message}</label><textarea id="f-message" name="message" rows="6" required data-msg-required="${attr(f.errors.message)}"></textarea></div>
      <p class="form__privacy">${f.privacy}</p>
      <p class="form__submit"><button class="btn btn--primary" type="submit"><span class="btn-state"><span class="btn__label">${f.submit}</span><span class="btn__spinner" aria-hidden="true"></span><span class="btn__done" aria-hidden="true">${icon.check}</span></span></button></p>
      <p class="form__success" data-success hidden tabindex="-1">${f.success}</p>
      <p class="form__fail" data-fail hidden>${f.fail}</p>
    </form>
  </div>
</section>`;
  },

  privacy(t) {
    const p = t.pages.privacy;
    return `${pageHead(p.h1, '')}
<section class="section" style="padding-top:var(--space-4)">
  <div class="wrap"><div class="prose narrow">
    <p class="updated">${p.updated}</p>
    ${p.sections.map((s) => `<h2>${s.title}</h2>${s.paras.map((x) => `<p>${x}</p>`).join('')}`).join('\n    ')}
  </div></div>
</section>`;
  },

  thanks(t) {
    const p = t.pages.thanks;
    return `${pageHead(p.h1, p.text)}
<section class="section" style="padding-top:0"><div class="wrap"><p><a class="btn btn--primary" href="${t.paths.home}">${p.back}</a></p></div></section>`;
  },

  notFound(t) {
    const p = t.pages.notFound;
    const label = (k) => p.labels[k] || (t.nav.find((n) => n.key === k)?.label) || (k === 'contact' ? t.ui.contact : k);
    return `${pageHead(p.h1, p.text)}
<section class="section" style="padding-top:0"><div class="wrap"><ul class="link-list">${p.links.map((k) => `<li><a href="${t.paths[k]}">${label(k)}</a></li>`).join('')}</ul></div></section>`;
  },
};

// ---------- Write pages
for (const t of LANGS) {
  for (const key of KEYS) {
    const out = key === 'notFound' ? t.paths.notFound : `${t.paths[key]}index.html`;
    write(out, layout(t, key, render[key](t)));
  }
}

// ---------- Site files
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LANGS.flatMap((t) => INDEXABLE.map((k) => `  <url><loc>${ORIGIN}${t.paths[k]}</loc><lastmod>${today}</lastmod></url>`)).join('\n')}
</urlset>
`;
write('/sitemap.xml', sitemap);
write('/robots.txt', LAUNCH ? `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
write('/site.webmanifest', JSON.stringify({ name: 'TEAL Capital', short_name: 'TEAL', start_url: '/', display: 'browser', theme_color: ACCENT, background_color: PAPER, icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2));

// Old Wix addresses on www and sv.tealcapital.se. Pages that no longer exist lead to the start page.
const OLD = [
  ['/introduction-1', '/'], ['/copy-of-about-us', '/'], ['/introduction', '/'], ['/about-us', '/'], ['/for-credit-investors', '/'],
  ['/copy-of-debt-offering', en.paths.debt], ['/for-borrowers-2', en.paths.debt], ['/copy-of-team', en.paths.team], ['/career', '/'],
];
// sv.tealcapital.se also used the addresses that are unchanged on the new site
const SV_HOST = [...OLD, ['/debt-offering', en.paths.debt], ['/team', en.paths.team], ['/contact', en.paths.contact]];
const redirects = `# Gamla Wix-adresser på www.tealcapital.se -> nya sidor
${OLD.map(([from, to]) => `${from.padEnd(24)} ${to.padEnd(20)} 301`).join('\n')}

# Sidor som fanns i förhandsversionen men är borttagna (svenska, About, Credit investors, Careers)
/sv/*                    /                    302
/about/                  /                    302
/credit-investors/       /                    302
/careers/                /                    302

# sv.tealcapital.se (lägg till sv.tealcapital.se som domänalias i Netlify) -> engelska sidor
${SV_HOST.map(([from, to]) => `https://sv.tealcapital.se${from}  ${ORIGIN}${to}  301!`).join('\n')}
https://sv.tealcapital.se/*  ${ORIGIN}/  301!
`;
write('/_redirects', redirects);

const csp = `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' '${INLINE_JS_HASH}'; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'`;
const headers = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  X-Frame-Options: SAMEORIGIN
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: ${csp}
${LAUNCH ? '' : '  X-Robots-Tag: noindex\n'}/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=31536000, immutable
/css/*
  Cache-Control: public, max-age=31536000, immutable
/js/*
  Cache-Control: public, max-age=31536000, immutable
`;
write('/_headers', headers);

// Publish only images that a page uses (static/img keeps everything, including photos from removed pages)
const published = KEYS.map((k) => readFileSync(join(OUT, k === 'notFound' ? en.paths.notFound : `${en.paths[k]}index.html`), 'utf8')).join('') + css;
for (const f of readdirSync(join(OUT, 'img'))) if (!published.includes(`/img/${f}`)) rmSync(join(OUT, 'img', f));
rmSync(join(OUT, 'og-sv.png'), { force: true });

// Subfolder build: prefix every root-relative URL. Netlify-only files are dropped (GitHub Pages ignores them).
if (BASE) {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const prefix = (s) => s
    .replace(/(\s(?:href|src|action|data-edit-src|imagesrcset)=")\/(?!\/)/g, `$1${BASE}/`)
    .replace(/(\s(?:srcset|imagesrcset)=")([^"]*)"/g, (m, a, v) => `${a}${v.replace(/(^|,\s*)\/(?!\/)/g, `$1${BASE}/`)}"`)
    .replace(/url\("?\/(?!\/)/g, (m) => m.replace('/', `${BASE}/`))
    .replace(/("(?:start_url|src)":\s*")\/(?!\/)/g, `$1${BASE}/`);
  for (const f of walk(OUT).filter((f) => /\.(html|css|webmanifest)$/.test(f))) writeFileSync(f, prefix(readFileSync(f, 'utf8')));
  for (const f of ['_redirects', '_headers']) rmSync(join(OUT, f), { force: true });
}

console.log(`Klart: ${LANGS.length * KEYS.length} sidor -> ${OUT}/ (${LAUNCH ? 'lansering, indexerbar' : 'förhandsversion, noindex'})`);
console.log(`CSS ${(css.length / 1024).toFixed(1)} KB · JS ${(js.length / 1024).toFixed(1)} KB`);
