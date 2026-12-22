# TypeShi

Type through whole books page by page, in a minimal typing-test style. It's a static site (HTML, CSS and JS, no build step), so it runs on GitHub Pages.

## Features
- Load books from an **epub link**, a local **.epub / .txt / .html** file (open or drag-drop), or pasted text
- Paste an **archive.org** `details` or `download` link: if it holds several epubs, you get a list to pick from (no proxy needed for most items)
- Chapters come from the book's table of contents. Pick a chapter, jump to any page, and your place is saved
- Settings for page length (words per page), 7 themes, fonts, font size, visible lines, caret style, character simplification (curly quotes, dashes, accents), lowercase, no punctuation, stop on error, blind mode and focus mode
- Results after each page: wpm, raw, accuracy, consistency, a character breakdown and a per-second chart
- Per-book progress and stats. Books are stored in your browser (IndexedDB), so nothing is uploaded
- **Word of the day:** type Merriam-Webster's word of the day, then its meaning, then their example sentence. Their feed is read through rss2json.com, because their site doesn't let other sites read it. If that is down, the meaning and sentence come from Wiktionary (CC BY-SA) or Tatoeba (CC BY) instead
- Share links: `https://you.github.io/TypeShi/?epub=<link to an epub>` opens that book directly

## Using it
- **Fix a mistake:** click the letter in any word you typed, fix it, press `space` to go back to where you were. Arrow keys and backspace work too.
- **Skip:** double-click a later word, or `ctrl+down` (line) / `ctrl+shift+down` (paragraph). Click a skipped word to go back to it. With the keyboard: `backspace` or `left` walks onto it, `ctrl+up` jumps to the nearest skipped or wrong word before you, `enter` returns to where you were.
- **Start anywhere:** `ctrl+f`, type a phrase, pick a result.
- **Settings:** the gear, or `esc`. `esc` again goes back.
- **Restart a page:** `tab` twice. `ctrl+z` undoes it.
- **Save progress in the book:** `ctrl+s` downloads the epub with your progress inside. Open that file in TypeShi anywhere to resume. Other e-readers should ignore the extra file.
- Unfinished pages are saved in your browser as you type. After one online visit the app also opens offline.
- Pauses over 5 seconds don't count toward your wpm.

## On every device
Open https://francistavora.github.io/TypeShi/ in a modern browser. To share your place between devices, turn on **sync** in settings (it uses a secret gist in your GitHub account; "secret" means hidden, but anyone with its link can read it). Books are not uploaded. A book added from a link downloads itself on the next device; a book opened from a file must be opened once there too.

The token is kept in the browser. Other sites under the same `github.io` address could read it, so only host pages there that you trust.

## Put it on GitHub Pages
1. Make a new repository (for example `TypeShi`) and upload `index.html`, `style.css`, `app.js`, `sw.js` and this README to it.
2. In the repo, go to **Settings → Pages → Build and deployment**, set Source to **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. After a minute it's live at `https://<your-username>.github.io/TypeShi/`.

From the command line:
```bash
cd TypeShi
git init && git add . && git commit -m "TypeShi"
gh repo create TypeShi --public --source=. --push
gh api -X POST repos/{owner}/TypeShi/pages -f "source[branch]=main" -f "source[path]=/"
```

## Why some links won't load (CORS)
Browsers only let a page download a file from another site if that site allows it. Many book sites don't allow it, so loading their links directly fails. You have two fixes:

- **Download the epub** and use *open file*. This always works.
- **Use a CORS proxy.** Put its address in *settings → cors proxy*. A free one you control is a Cloudflare Worker: go to dash.cloudflare.com → Workers → Create, paste the code below, deploy, then set the proxy to `https://<name>.<you>.workers.dev/?url=`.

```js
export default {
  async fetch(req) {
    const target = new URL(req.url).searchParams.get('url');
    if (!target || !/^https?:\/\//.test(target)) return new Response('missing ?url=', { status: 400 });
    const r = await fetch(target, { redirect: 'follow' });
    const h = new Headers(r.headers);
    h.set('Access-Control-Allow-Origin', '*');
    return new Response(r.body, { status: r.status, headers: h });
  },
};
```
As written, anyone who finds this proxy can use it. To limit it to your own site, check `req.headers.get('Origin')` against your GitHub Pages address.

## Notes
- DRM-protected epubs (from stores like Kobo, Google Play Books or Apple Books) can't be read. DRM-free ones work.
- When you change `app.js` or `style.css`, raise the `?v=` number for it in `index.html` so browsers don't keep the old copy.
