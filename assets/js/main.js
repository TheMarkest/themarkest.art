(() => {
  const find = selector => document.querySelector(selector);
  const menu = find('#menu');
  const bar = find('.bar');
  const languages = find('.languages');
  const setMenu = open => {
    menu.setAttribute('aria-expanded', String(open));
    bar.classList.toggle('expanded', open);
  };
  menu.addEventListener('click', () => {
    languages.open = false;
    setMenu(!bar.classList.contains('expanded'));
    if (bar.classList.contains('expanded')) find('nav a').focus();
  });
  languages.addEventListener('toggle', () => {
    if (languages.open) setMenu(false);
  });
  const dismiss = target => {
    if (!languages.contains(target)) languages.open = false;
    if (!menu.contains(target) && !find('nav').contains(target)) setMenu(false);
  };
  document.addEventListener('click', e => dismiss(e.target));
  document.addEventListener('focusin', e => dismiss(e.target));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (languages.open) {
      languages.open = false;
      languages.querySelector('summary').focus();
    } else if (bar.classList.contains('expanded')) {
      setMenu(false);
      menu.focus();
    }
  });
  find('nav').addEventListener('click', () => setMenu(false));
  const sections = [...document.querySelectorAll('main > section')];
  const anchors = document.querySelectorAll('nav a');
  const languageLinks = languages.querySelectorAll('a');
  let reading = '';
  function trackSection() {
    const section = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2
      ? sections.at(-1)
      : sections.findLast(s => s.getBoundingClientRect().top < innerHeight * .33);
    if (!section || reading === section.id) return;
    reading = section.id;
    for (const a of anchors) {
      if (a.hash === '#' + reading) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
    for (const a of languageLinks) a.hash = reading === 'cover' ? '' : reading;
  }
  window.addEventListener('scroll', trackSection, { passive: true });
  window.addEventListener('resize', trackSection);
  document.documentElement.classList.add('enhanced');
  trackSection();

  const quotes = JSON.parse(find('#quotes').textContent);
  let quote = 0;
  const more = find('#next-quote');
  more.hidden = quotes.length < 2;
  more.addEventListener('click', () => {
    quote = (quote + 1) % quotes.length;
    find('blockquote').textContent = quotes[quote].text;
    find('figcaption').textContent = quotes[quote].author;
  });

  const gallery = find('#portfolio-container');
  const works = [...gallery.children];
  const dialog = find('dialog');
  const media = find('.media');
  const zoom = find('#zoom');
  let index = 0;
  find('.views').hidden = false;
  for (const mode of ['grid', 'list']) {
    find('#' + mode).addEventListener('click', () => {
      gallery.classList.toggle('list', mode === 'list');
      find('#grid').setAttribute('aria-pressed', String(mode === 'grid'));
      find('#list').setAttribute('aria-pressed', String(mode === 'list'));
    });
  }

  if (!dialog.showModal) return;
  gallery.classList.add('interactive');
  function setZoom(value) {
    dialog.classList.toggle('enlarged', value);
    zoom.setAttribute('aria-pressed', String(value));
  }
  zoom.addEventListener('click', () => setZoom(!dialog.classList.contains('enlarged')));
  media.addEventListener('click', e => {
    if (e.target.matches('img') && !zoom.hidden) zoom.click();
  });
  function show(position) {
    index = (position + works.length) % works.length;
    const work = works[index];
    const link = work.querySelector('a');
    const video = link.pathname.endsWith('.webm');
    const title = work.querySelector('.work-title').textContent;
    setZoom(false);
    zoom.hidden = !!link.hash || video;
    find('#count').textContent = `${String(index + 1).padStart(2, '0')} / ${works.length}`;
    find('#current-title').textContent = title;
    find('.caption .year').textContent = work.querySelector('.year').textContent;
    const info = work.querySelector('.description').cloneNode(true);
    info.removeAttribute('id');
    find('#info').replaceChildren(info);
    find('.caption').scrollTop = 0;
    dialog.scrollTop = 0;
    const source = document.createElement(video ? 'video' : 'img');
    if (video) {
      source.playsInline = source.controls = true;
      source.poster = link.querySelector('img').src;
    } else {
      source.alt = link.hash ? '' : title;
      if (link.hash) source.className = 'monogram';
    }
    source.src = link.hash ? '/assets/logo.svg' : link.href;
    media.replaceChildren(source);
    if (!dialog.open) dialog.showModal();
    if (video) source.play().catch(() => {}); // Native controls remain available.
  }
  works.forEach((work, i) => {
    const link = work.querySelector('a');
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show(i);
    });
  });
  find('#next').addEventListener('click', () => show(index + 1));
  find('#prev').addEventListener('click', () => show(index - 1));
  find('#close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'Escape' && dialog.classList.contains('enlarged')) {
      e.preventDefault();
      setZoom(false);
    }
    if (e.target.matches('video')) return;
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) media.replaceChildren();
  });
})();
