# TheMarkest.art

Mark Bogdanov's portfolio and interactive artworks. GitHub Pages publishes the repository root on `main` to [themarkest.art](https://themarkest.art/). There is no server-side rendering, package install or build step on Pages.

## Edit and preview

1. Edit the localized datasets and source files below. Never edit the generated portfolio HTML by hand.
2. Regenerate and check with Node.js 18+ from the repository root:

   ```sh
   node _src/build.mjs
   node _src/build.mjs --check
   ```

3. Preview over HTTP, for example `py -3 -m http.server 8000 --bind 127.0.0.1` on Windows or `python3 -m http.server 8000 --bind 127.0.0.1` elsewhere. Open [localhost:8000](http://localhost:8000/). Use `/crss.html` with this server. Pages also serves `/crss`.
4. Commit the regenerated `index.html` and all four language directories with the sources. The check compares the output, checks gallery order and matching media across languages, and rejects missing local media.

## Portfolio

- `_src/build.mjs` contains the shared template, gallery order, contact links and versioning for the CSS and scripts. `_src/labels.json` contains interface labels. Regenerate after changing these, the datasets, the cover or shared JS/CSS.
- `{en,ru,kz,ua}text.json`, `*port.json` and `*quote.json` supply text, works and quotes. Keep entries in the same order in all four datasets. When adding a work, add its zero-based index to `order`.
- Still images use `assets/<mediaid>.webp` and `assets/thumbs/<mediaid>.webp`. For video use the full `.webm` filename as the ID and a matching WebP poster in `assets/`. Leave media empty for a text-only entry.
- Only `/` detects the browser language. `/en/`, `/ru/`, `/kz/` and `/ua/` always honor the explicit choice. Content is readable without JavaScript. `assets/js/main.js` handles navigation, the viewer and quotes. `cover.js` renders the animated cover in Canvas 2D.

## Standalone pages

`crss.html` and `sanyaclock.html` load Three.js for WebGL. `cybercape.html` controls a Bluetooth LED installation and can use microphone input. Its device features require a compatible browser, a secure context and user consent. Each has its own styles and scripts in `assets/css` and `assets/js`. `404.html` and `sitemap.xml` are maintained separately.

Before publishing, check mobile and desktop navigation, cover pause/resume and reduced motion, grid/list, photo zoom, video, keyboard navigation, and language changes from a section. Check CRSS without WebGL and stop/restart the clock. Use a simulated controller when testing CyberCape without hardware.
