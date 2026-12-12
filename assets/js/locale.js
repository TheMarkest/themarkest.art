// Only the unlocalized root follows the browser. Explicit language links always win.
if (location.pathname === '/') {
  const language = navigator.language.toLowerCase().split('-')[0];
  const code = { ru: 'ru', kk: 'kz', kz: 'kz', uk: 'ua', ua: 'ua' }[language];
  if (code) location.replace('/' + code + '/' + location.search + location.hash);
}
