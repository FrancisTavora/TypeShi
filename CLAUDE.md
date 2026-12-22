# CLAUDE.md

TypeShi (folder and repo were once called "typebook"): type through whole books page by page in a
minimal typing-test style. Static site, no build step: `index.html`, `style.css`, `app.js`, `sw.js`.
Live on GitHub Pages: https://francistavora.github.io/TypeShi/ (public repo `FrancisTavora/TypeShi`).

## Run

```bash
python -m http.server 8000   # then open http://localhost:8000/
```

No tests and no dependencies (JSZip comes from jsDelivr, cached by the service worker).

## Notes

- Books and progress live in the browser (IndexedDB); optional sync writes to a secret gist with
  the user's GitHub token, kept in the browser.
- **Keep the old "typebook" names in code**: the IndexedDB name, `META-INF/typebook.json` inside
  saved epubs, `app: 'typebook'` in progress files, `typebook-progress.json` in sync gists and the
  `typebook-v1` service-worker cache. Renaming them would lose users' saved progress.
- When changing `app.js` or `style.css`, raise its `?v=` number in `index.html`.
- `sw.js` is network-first for the app files, so updates show up; offline after one visit.
- Word of the day (`openWotd` in `app.js`): merriam-webster.com sends no CORS header, so its RSS feed is read
  through api.rss2json.com (free, no key). Backup: the word from the art19 podcast feed (31 MB, only the first entry
  is read), meaning/sentence from Wiktionary and Tatoeba. Never commit Merriam-Webster's text to the repo.
  It opens as a book outside the library (`cur.meta.wotd`), saved in localStorage `tb.wotd`, never synced.
