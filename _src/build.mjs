// Node 18+, no runtime dependencies. Run from any directory.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const versioned = file => '/' + file + '?v=' + createHash('sha256').update(read(file).replaceAll('\r\n', '\n')).digest('hex').slice(0, 10);
const pad = n => String(n).padStart(2, '0');
const lines = parts => parts.join('\n');
const site = 'https://themarkest.art';
const languages = { en: 'en', ru: 'ru', kz: 'kk', ua: 'uk' };
const codes = Object.keys(languages);
const labels = json('_src/labels.json');
const paths = {
  tilt: 'M4 6l10-4 6 16-10 4zM13 17l2-.75M19 3q3 2 3 6M5 21q-3-2-3-6',
  diagonal: 'M5 19 19 5M5 5h14v14', down: 'M12 3v17m-8-8 8 8 8-8', up: 'M12 21V4l-8 8m8-8 8 8',
  right: 'M3 12h18m-8-8 8 8-8 8', left: 'M21 12H3m8-8-8 8 8 8', close: 'M5 5l14 14M5 19 19 5',
  menu: 'M2 8h20M2 16h20', chevron: 'M6 9l6 6 6-6', pause: 'M8 5v14m8 0V5', play: 'M6 4v16l13-8Z',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3a15 15 0 0 0 0 18 15 15 0 0 0 0-18',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', list: 'M3 5h18M3 12h18M3 19h18',
  instagram: 'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5Zm8 9a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm1-5h.4v.4H17Z',
  telegram: 'M2 11 22 3l-4 18-7-6 6-7-9 6Z', email: 'M2 5h20v14H2zM2 6l10 7L22 6',
  phone: 'm7 3 3 5-3 3q1 3 6 6l3-3 5 3q-1 7-9 3A19 19 0 0 1 4 12Q0 4 7 3Z',
  zoom: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
};
const icon = name => `<svg class="icon i-${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const contacts = {
  telegram: 'https://t.me/markestart', instagram: 'https://instagram.com/themarkest',
  email: 'mailto:markbogdanovofficial@gmail.com', phone: 'tel:+77051248743'
};
const gallery = json('enport.json');
const order = [13, 10, 1, 5, 7, 2, 12, 11, 9, 8, 6, 3, 0, 14, 4];
assert.equal(order.length, gallery.length);
assert.equal(new Set(order).size, gallery.length);
const paragraphs = text => text.split(/\n\n+/).map(p => `<p>${escape(p)}</p>`).join('\n');
const button = (id, title, content, extra = '') =>
  `<button type="button" id="${id}" aria-label="${escape(title)}" title="${escape(title)}" ${extra}>${content}</button>`;

function work(item, label, index) {
  const { mediaid, year, title, description, materials, status, btnlink, btnname } = item;
  const video = mediaid?.endsWith('.webm');
  const image = video ? mediaid.slice(0, -5) : mediaid;
  const source = image && `/assets/${video ? mediaid : image + '.webp'}`;
  const thumb = (video || image === '3ddress') ? `/assets/${image}.webp` : `/assets/thumbs/${image}.webp`;
  if (source) {
    for (const path of [source, thumb]) assert(existsSync('.' + path), path);
  }
  if (btnlink) assert.equal(new URL(btnlink).protocol, 'https:');
  const visual = source
    ? `<img loading="lazy" decoding="async" src="${thumb}" alt="">${video ? icon('play') : ''}`
    : '<img src="/assets/logo.svg" alt="" class="monogram" loading="lazy">';
  return `<article class="work" data-id="${image || 'cabaret'}">
  <h3><a class="open-work" href="${source || '#description-' + index}">
    <span class="preview">${visual}</span>
    <span class="work-title">${escape(title)}</span>
    <span class="year">${year}</span>${icon('diagonal')}
  </a></h3>
  <div class="description" id="description-${index}">
    <p>${escape(description)}</p>
    <dl><dt>${label.materials}</dt><dd>${escape(materials)}</dd>${status && status !== '-' ? `<dt>${label.status}</dt><dd>${escape(status)}</dd>` : ''}</dl>
    ${btnlink ? `<a class="external" href="${escape(btnlink)}" target="_blank" rel="noopener">${escape(btnname)} ${icon('diagonal')}</a>` : ''}
  </div>
</article>`;
}

function render(code, root) {
  const lang = languages[code];
  const text = json(code + 'text.json');
  const works = json(code + 'port.json');
  const label = labels[code];
  assert.deepEqual(works.map(w => [w.year, w.mediaid]), gallery.map(w => [w.year, w.mediaid]));
  const url = site + (root ? '/' : '/' + code + '/');
  const nav = { works: text.nav.portfolio, projects: label.projects, about: text.nav.about, contact: text.nav.contact };
  const projects = { crss: 'CRSS', sanyaclock: 'Sanya Clock', cybercape: 'CyberCape' };
  const links = Object.entries(contacts).map(([key, href]) =>
    `<a href="${href}" aria-label="${text.contactButtons[key]}">${icon(key)}<span>${text.contactButtons[key]}</span>${icon('diagonal')}</a>`);
  const sectionTitle = (id, num) => `<h2 id="${id}-heading"><span aria-hidden="true">/${pad(num)}</span>${nav[id]}</h2>`;
  const quotes = json(code + 'quote.json');
  const title = escape(text.title);
  const description = escape(text.metaDescription);
  const name = text.cover.heading.split(' ');
  return `<!doctype html>
<!-- Generated from _src/build.mjs and the localized JSON files. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#06090a">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  ${codes.map(c => `<link rel="alternate" hreflang="${languages[c]}" href="${site}/${c}/">`).join('\n  ')}
  <link rel="alternate" hreflang="x-default" href="${site}/">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${site}/assets/portrait.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/favicon/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/favicon/apple-touch-icon.png">
  <link rel="manifest" href="/assets/favicon/site.webmanifest">
  <link rel="preload" href="/fonts/handjet.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${versioned('assets/css/main.css')}">
  <script type="application/ld+json">
  {"@context":"https://schema.org","@type":"WebSite","name":"TheMarkest.art","url":"${site}/",
    "inLanguage":["en","ru","kk","uk"],"author":{"@type":"Person","name":"Mark Bogdanov","jobTitle":"Digital & Physical Artist",
    "image":"${site}/assets/portrait.png","sameAs":["${contacts.instagram}","${contacts.telegram}"]}}
  </script>
  ${root ? '<script>' + read('assets/js/locale.js').trim().replaceAll('\r\n', '\n') + '</script>' : ''}
  <script defer src="${versioned('assets/js/main.js')}"></script>
  <script defer src="${versioned('cover.js')}"></script>
</head>
<body>
  <a href="#works" class="skip">${label.skip}</a>
  <header>
    <div class="wrap bar">
      <a class="brand" href="#cover"><img src="/assets/logo.svg" alt="" width="44" height="44"><span>TheMarkest<b>.art</b></span></a>
      <nav id="nav">
        ${Object.entries(nav).map(([id, text]) => `<a href="#${id}">${text}</a>`).join('\n        ')}
      </nav>
      <details class="languages">
        <summary aria-label="${label.language} — ${code.toUpperCase()}">${icon('globe')} ${code.toUpperCase()} ${icon('chevron')}</summary>
        <div>${codes.map(c => `<a href="/${c}/" lang="${languages[c]}" hreflang="${languages[c]}"${c === code ? ' aria-current="page"' : ''}>${c.toUpperCase()}</a>`).join('')}</div>
      </details>
      ${button('menu', label.menu, icon('menu') + icon('close'), 'aria-expanded="false" aria-controls="nav"')}
    </div>
  </header>
  <main>
    <section id="cover" aria-labelledby="cover-heading">
      <div class="wrap hero">
        <div class="intro">
          <p class="eyebrow">${label.role}</p>
          <h1 id="cover-heading">${escape(name[0])} <span>${escape(name.slice(1).join(' '))}</span></h1>
          <p class="tagline">${escape(text.cover.subheading)}</p>
          <a href="#works" class="primary">${label.view}${icon('down')}</a>
        </div>
        <div class="art" aria-hidden="true">
          <canvas></canvas>
          <div class="portrait"><img src="/assets/portrait.webp" width="1500" height="1423" fetchpriority="high" alt=""></div>
          <div class="slices"></div>
        </div>
        <div class="socials">${links.slice(0,3).join('')}</div>
        <div class="switch" hidden>
          ${button('backdrop-prev',label.prevCover,icon('left'))}
          <span aria-live="polite">01 / 02</span>
          ${button('backdrop-next',label.nextCover,icon('right'))}
        </div>
        ${button('motion', label.animate, icon('pause') + icon('play'), 'aria-pressed="true" hidden')}
        ${button('tilt', label.tilt, icon('tilt'), 'aria-pressed="false" hidden')}
      </div>
    </section>
    <section id="works" class="wrap section" aria-labelledby="works-heading">
      <div class="section-head">
        ${sectionTitle('works',1)}
        <div class="views" hidden>
          ${button('grid',label.grid,icon('grid'),'aria-pressed="true"')}
          ${button('list',label.list,icon('list'),'aria-pressed="false"')}
        </div>
      </div>
      <div id="portfolio-container">
${lines(order.map((i, n) => work(works[i], label, n)))}
      </div>
    </section>
    <section id="projects" class="wrap section" aria-labelledby="projects-heading">
      ${sectionTitle('projects',2)}
      ${Object.entries(projects).map(([id, name]) =>
        `<a class="project" href="/${id === 'crss' ? id : id + '.html'}"><span>${name}</span><small>${label[id]}</small>${icon('diagonal')}</a>`).join('\n      ')}
    </section>
    <section id="about" class="wrap section" aria-labelledby="about-heading">
      ${sectionTitle('about',3)}
      <div class="bio">
        <div class="quotes">
          <figure aria-live="polite">
            <blockquote>${escape(quotes[0].text)}</blockquote>
            <figcaption>${escape(quotes[0].author)}</figcaption>
          </figure>
          ${button('next-quote', label.quote,icon('right'),'hidden')}
          <script type="application/json" id="quotes">${JSON.stringify(quotes).replaceAll('<', '\\u003c')}</script>
        </div>
        <div>
          <h3>${escape(text.about.bioTitle)}</h3>
          ${paragraphs(text.about.bioText)}
          <details>
            <summary>${escape(text.about.statementTitle)} ${icon('chevron')}</summary>
            ${paragraphs(text.about.statementText)}
          </details>
        </div>
      </div>
    </section>
    <section id="contact" class="wrap section" aria-labelledby="contact-heading">
      ${sectionTitle('contact',4)}
      <div class="contacts">${links.join('')}</div>
    </section>
  </main>
  <footer class="wrap"><small>${escape(text.footer)}</small><a href="#cover">${label.back} ${icon('up')}</a></footer>
  <dialog aria-labelledby="current-title">
    <div class="viewer">
      <div class="toolbar">
        <span id="count"></span>
        ${button('prev',label.previous,icon('left'))}
        ${button('next',label.next,icon('right'))}
        ${button('close',label.close,icon('close'),'autofocus')}
      </div>
      <div class="media"></div>
      <div class="caption" aria-live="polite">
        <span class="year"></span><h3 id="current-title"></h3>
        <div id="info"></div>
      </div>
      ${button('zoom',label.zoom,icon('zoom'),'aria-pressed="false"')}
    </div>
  </dialog>
</body>
</html>
`.replace(/[ \t]+$/gm, '');
}

function output(path, html) {
  if (process.argv.includes('--check')) {
    assert(read(path).replaceAll('\r\n', '\n') === html, 'Regenerate ' + path);
    return;
  }
  writeFileSync(path, html);
}

output('index.html', render('en', true));
for (const code of codes) {
  if (!process.argv.includes('--check')) mkdirSync(code, { recursive: true });
  output(code + '/index.html', render(code, false));
}

if (process.argv.includes('--check')) {
  // Match the directory indexes and extensionless URLs served by Pages.
  const pages = [...read('sitemap.xml').matchAll(/<loc>(.+?)<\/loc>/g)].map(match => match[1]);
  for (const url of [...pages, site + '/404.html']) {
    assert.equal(new URL(url).origin, site);
    const html = read(localFile(url));
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'Duplicate id on ' + url);
    for (const [, value] of html.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
      const target = new URL(value, url);
      if (target.origin !== site) continue;
      const file = localFile(target);
      assert(statSync(file, { throwIfNoEntry: false })?.isFile(), url + ' links to missing ' + file);
      if (target.hash) {
        assert(read(file).includes('id="' + target.hash.slice(1) + '"'), 'Missing anchor: ' + target.href);
      }
    }
  }
  console.log('Portfolio output, local links and anchors OK (' + pages.length + ' sitemap entries + 404).');
}

function localFile(url) {
  const path = '.' + new URL(url).pathname;
  if (path.endsWith('/')) return path + 'index.html';
  return existsSync(path + '.html') ? path + '.html' : path;
}
