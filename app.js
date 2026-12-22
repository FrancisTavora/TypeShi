'use strict';
/* TypeShi: type through books, one page at a time.
   Saved data still uses the old name "typebook", so nobody loses progress. */

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeJSON = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString();

/* ---------------- settings ---------------- */

const THEMES = ['ink', 'paper', 'moss', 'dusk', 'ember', 'slate', 'contrast'];
const DEFAULTS = {
  theme: 'ink', font: 'mono', customFont: '', fontSize: 28, lines: 0, lineSpacing: 'normal', width: 1100,
  caret: 'line', smoothCaret: true, showBreaks: true,
  wordsPerPage: 150, paraBoundaries: true, autoNext: false,
  normalize: true, lowercase: false, stripPunct: false,
  stopOnError: 'off', blind: false, liveStats: true, focusMode: true,
  blurText: false, restartKey: 'double', freeBack: true, review: true,
  proxy: '',
};
const settings = Object.assign({}, DEFAULTS, safeJSON(localStorage.getItem('tb.settings'), {}));
// one-time change of old defaults: show more lines and longer pages
if (!settings.v) {
  if (settings.lines === 3) settings.lines = 0;
  if (settings.wordsPerPage === 60) settings.wordsPerPage = 150;
  settings.v = 2;
}
const saveSettings = () => localStorage.setItem('tb.settings', JSON.stringify(settings));

const ON_OFF = [[true, 'on'], [false, 'off']];
const SCHEMA = [
  { section: 'appearance' },
  { key: 'theme', label: 'theme', options: THEMES.map(t => [t, t]) },
  { key: 'font', label: 'font', options: [['mono', 'mono'], ['serif', 'serif'], ['sans', 'sans'], ['custom', 'custom']] },
  { key: 'customFont', label: 'custom font', desc: 'name of any font installed on your computer, e.g. JetBrains Mono. used when font is "custom".', type: 'text', placeholder: 'font name' },
  { key: 'fontSize', label: 'font size', desc: 'pixels', type: 'number', min: 12, max: 80, presets: [20, 24, 28, 34, 42] },
  { key: 'lines', label: 'visible lines', desc: '"fill" shows as many lines as your screen fits', type: 'number', min: 0, max: 30, presets: [[0, 'fill'], 3, 6, 10] },
  { key: 'lineSpacing', label: 'line spacing', options: [['tight', 'tight'], ['normal', 'normal'], ['wide', 'wide']] },
  { key: 'width', label: 'page width', desc: 'pixels', type: 'number', min: 500, max: 2400, presets: [800, 1100, 1400, 1800] },
  { key: 'caret', label: 'caret', options: [['line', 'line'], ['block', 'block'], ['underline', 'underline'], ['off', 'off']] },
  { key: 'smoothCaret', label: 'smooth caret', options: ON_OFF },
  { key: 'showBreaks', label: 'paragraph breaks', desc: 'start each paragraph on a new line', options: ON_OFF },
  { section: 'pages' },
  { key: 'wordsPerPage', label: 'words per page', desc: 'how long one test is', type: 'number', min: 5, max: 3000, presets: [60, 150, 300, 500] },
  { key: 'paraBoundaries', label: 'end pages at paragraphs', desc: 'pages stretch or shrink a bit so they don\'t cut a paragraph in half', options: ON_OFF },
  { key: 'autoNext', label: 'auto next page', desc: 'skip the results screen and go straight to the next page', options: ON_OFF },
  { section: 'text' },
  { key: 'normalize', label: 'simplify characters', desc: 'curly quotes become straight, dashes become -, … becomes ..., accents are removed (é → e)', options: ON_OFF },
  { key: 'lowercase', label: 'lowercase only', options: ON_OFF },
  { key: 'stripPunct', label: 'remove punctuation', options: ON_OFF },
  { section: 'behaviour' },
  { key: 'stopOnError', label: 'stop on error', desc: 'letter: wrong keys are ignored. word: you can\'t press space until the word is right.', options: [['off', 'off'], ['letter', 'letter'], ['word', 'word']] },
  { key: 'blurText', label: 'blur text when you click away', options: ON_OFF },
  { key: 'restartKey', label: 'tab key', desc: 'what tab does while typing. a restart can be undone with ctrl+z.', options: [['off', 'nothing'], ['double', 'press twice to restart'], ['single', 'restart']] },
  { key: 'freeBack', label: 'backspace into correct words', desc: 'off: backspace only goes back to a word that has a mistake', options: ON_OFF },
  { key: 'review', label: 'fix mistakes before finishing', desc: 'at the end of a page, stop so you can click wrong words and fix them. press enter to finish anyway. blind mode turns this off.', options: ON_OFF },
  { key: 'blind', label: 'blind mode', desc: 'don\'t show mistakes while typing', options: ON_OFF },
  { key: 'liveStats', label: 'live stats', desc: 'show wpm, accuracy and progress while typing', options: ON_OFF },
  { key: 'focusMode', label: 'focus mode', desc: 'hide everything else once you start typing (move the mouse to bring it back)', options: ON_OFF },
  { section: 'loading books' },
  { key: 'proxy', label: 'cors proxy', desc: 'most sites block other websites from downloading their files. if a link fails, it is retried through this proxy: the book link is added to the end, or replaces {url}. leave empty to turn off. the proxy can see which links you load. see the readme for a free one you can run yourself.', type: 'text', placeholder: 'https://your-proxy.workers.dev/?url=' },
];
const TEXT_KEYS = new Set(['wordsPerPage', 'paraBoundaries', 'normalize', 'lowercase', 'stripPunct']);
const RENDER_KEYS = new Set(['showBreaks', 'fontSize', 'lines', 'font', 'customFont', 'blind', 'lineSpacing', 'width']);

const FONTS = {
  mono: 'ui-monospace, "JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, Consolas, monospace',
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Noto Serif", Georgia, serif',
  sans: 'system-ui, -apple-system, "Segoe UI", "Noto Sans", Roboto, sans-serif',
};

function applyVisual() {
  const b = document.body;
  document.documentElement.dataset.theme = settings.theme;
  b.dataset.caret = settings.caret;
  b.classList.toggle('smooth', settings.smoothCaret);
  const custom = settings.customFont.replace(/["\\;{}]/g, '').trim();
  b.style.setProperty('--font', settings.font === 'custom' && custom ? `"${custom}", ${FONTS.mono}` : (FONTS[settings.font] || FONTS.mono));
  b.dataset.spacing = settings.lineSpacing;
  b.style.setProperty('--width', clamp(+settings.width || 1100, 500, 2400) + 'px');
  b.style.setProperty('--size', `min(${clamp(+settings.fontSize || 28, 12, 80)}px, 7vw)`);
}

/* ---------------- storage ---------------- */

// Book metadata + progress lives in localStorage; the full text in IndexedDB.
let library = safeJSON(localStorage.getItem('tb.lib'), []);
const saveLib = quiet => { if (cur?.meta.wotd) saveWotd(); localStorage.setItem('tb.lib', JSON.stringify(library)); if (!quiet) queueSync(); };
const metaOf = id => library.find(b => b.id === id);

const db = (() => {
  let conn;
  const open = () => conn ||= new Promise((res, rej) => {
    const r = indexedDB.open('typebook', 1);
    const timer = setTimeout(() => {
      conn = null;
      rej(new Error('browser storage is not responding. close other TypeShi tabs and reload.'));
    }, 8000);
    r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' });
    r.onsuccess = () => {
      clearTimeout(timer);
      const d = r.result;
      d.onversionchange = () => { d.close(); conn = null; };  // never block another tab
      res(d);
    };
    r.onerror = () => { clearTimeout(timer); conn = null; rej(r.error || new Error('could not open browser storage')); };
    r.onblocked = () => console.warn('TypeShi storage is blocked by another tab');
  });
  const run = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction('books', mode);
      const req = fn(t.objectStore('books'));
      t.oncomplete = () => res(req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('storage aborted (out of space?)'));
    });
  };
  return {
    put: b => run('readwrite', s => s.put(b)),
    get: id => run('readonly', s => s.get(id)),
    del: id => run('readwrite', s => s.delete(id)),
  };
})();

/* ---------------- parsing ---------------- */

const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'section', 'article', 'pre',
  'tr', 'td', 'th', 'dd', 'dt', 'figcaption', 'table', 'ul', 'ol', 'dl', 'header', 'footer', 'aside', 'hr', 'nav', 'figure', 'main', 'body']);
const SKIP = new Set(['script', 'style', 'head', 'title', 'svg', 'math', 'noscript', 'template']);

// Walks a DOM tree and emits one string per block of text, with the tag of the block it came from.
function extractBlocks(root, emit) {
  let buf = '';
  const stack = ['body'];
  const flush = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    if (t) emit(t, stack[stack.length - 1]);
    buf = '';
  };
  (function walk(n) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) buf += c.nodeValue;
      else if (c.nodeType === 1) {
        const tag = (c.localName || '').toLowerCase();
        if (SKIP.has(tag)) continue;
        if (tag === 'br') { buf += ' '; continue; }
        const blk = BLOCK.has(tag);
        if (blk) { flush(); stack.push(tag); }
        walk(c);
        if (blk) { flush(); stack.pop(); }
      }
    }
  })(root);
  flush();
}

function resolvePath(base, href) {
  const out = [];
  for (const p of (base + href.split('#')[0]).split('/')) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  const s = out.join('/');
  try { return decodeURIComponent(s); } catch { return s; }
}
const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
const parseXML = s => new DOMParser().parseFromString(s, 'application/xml');
const countWords = paras => paras.reduce((n, p) => n + p.split(/\s+/).filter(Boolean).length, 0);

async function parseEpub(buf) {
  if (!window.JSZip) throw new Error('the zip library didn\'t load (are you offline?)');
  const zip = await JSZip.loadAsync(buf);
  const byName = {};
  zip.forEach((p, f) => { try { byName[decodeURIComponent(p)] = f; } catch { byName[p] = f; } });
  const read = p => { const f = zip.file(p) || byName[p]; return f ? f.async('string') : Promise.resolve(null); };

  const container = await read('META-INF/container.xml');
  if (!container) throw new Error('this doesn\'t look like an epub (no META-INF/container.xml)');
  const opfPath = parseXML(container).getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('epub is missing its package file');
  const opfText = await read(opfPath);
  if (!opfText) throw new Error('epub package file not found: ' + opfPath);
  const opf = parseXML(opfText);
  const base = dirOf(opfPath);

  const meta = tag => opf.getElementsByTagNameNS('*', tag)[0]?.textContent.replace(/\s+/g, ' ').trim() || '';
  const manifest = {};
  for (const it of opf.getElementsByTagNameNS('*', 'item')) {
    manifest[it.getAttribute('id')] = { href: it.getAttribute('href') || '', type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
  }
  const spineEl = opf.getElementsByTagNameNS('*', 'spine')[0];
  const spine = [...opf.getElementsByTagNameNS('*', 'itemref')].filter(r => r.getAttribute('linear') !== 'no').map(r => r.getAttribute('idref'));
  const toc = await readToc(manifest, base, read, spineEl);

  const chapters = [];
  let lastTitle = '';
  for (const idref of spine) {
    const item = manifest[idref];
    if (!item || !/html|xml/.test(item.type)) continue;
    const path = resolvePath(base, item.href);
    const src = await read(path);
    if (!src) continue;
    let doc = new DOMParser().parseFromString(src, 'application/xhtml+xml');
    if (doc.getElementsByTagName('parsererror').length) doc = new DOMParser().parseFromString(src, 'text/html');
    const body = doc.body || doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;
    const paragraphs = [];
    extractBlocks(body, t => paragraphs.push(t));
    if (!paragraphs.length) continue;
    const heading = doc.querySelector('h1, h2, h3')?.textContent.replace(/\s+/g, ' ').trim();
    const title = toc[path] || (heading && heading.length < 100 ? heading : '') || (lastTitle ? lastTitle + ' (cont.)' : `section ${chapters.length + 1}`);
    lastTitle = title.replace(/ \(cont\.\)$/, '');
    chapters.push({ title, paragraphs });
  }
  return { title: meta('title'), author: meta('creator'), chapters, progress: safeJSON(await read('META-INF/typebook.json'), null) };
}

async function readToc(manifest, base, read, spineEl) {
  const map = {};
  const add = (k, t) => { t = (t || '').replace(/\s+/g, ' ').trim(); if (t && !(k in map)) map[k] = t; };
  try {
    const nav = Object.values(manifest).find(m => /\bnav\b/.test(m.props));
    if (nav) {
      const p = resolvePath(base, nav.href);
      const src = await read(p);
      if (src) {
        const doc = new DOMParser().parseFromString(src, 'text/html');
        const el = [...doc.querySelectorAll('nav')].find(n => (n.getAttribute('epub:type') || '').includes('toc')) || doc.querySelector('nav');
        el?.querySelectorAll('a[href]').forEach(a => add(resolvePath(dirOf(p), a.getAttribute('href')), a.textContent));
      }
    }
    if (!Object.keys(map).length) {
      const id = spineEl?.getAttribute('toc');
      const ncx = (id && manifest[id]) || Object.values(manifest).find(m => m.type === 'application/x-dtbncx+xml');
      if (ncx) {
        const p = resolvePath(base, ncx.href);
        const src = await read(p);
        if (src) {
          for (const np of parseXML(src).getElementsByTagNameNS('*', 'navPoint')) {
            const label = np.getElementsByTagNameNS('*', 'text')[0]?.textContent;
            const s = np.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('src');
            if (s) add(resolvePath(dirOf(p), s), label);
          }
        }
      }
    }
  } catch (e) { console.warn('could not read table of contents', e); }
  return map;
}

function chunkParagraphs(paras, size = 2000) {
  const out = [];
  let c = [], n = 0;
  for (const p of paras) {
    c.push(p); n += p.split(' ').length;
    if (n >= size) { out.push(c); c = []; n = 0; }
  }
  if (c.length) out.push(c);
  return out.map((paragraphs, i) => ({ title: `part ${i + 1}`, paragraphs }));
}

const HEADING_RE = /^(chapter|book|part|section|prologue|epilogue|preface|introduction|act|letter|canto)\b.{0,70}$/i;

function parseText(text, name) {
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(b => b.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let chapters = [], cur = { title: 'start', paragraphs: [] };
  for (const b of blocks) {
    if (b.length < 80 && HEADING_RE.test(b)) {
      if (cur.paragraphs.length) chapters.push(cur);
      cur = { title: b, paragraphs: [] };
    } else cur.paragraphs.push(b);
  }
  if (cur.paragraphs.length) chapters.push(cur);
  if (chapters.length < 2) chapters = chunkParagraphs(blocks);
  return { title: name, author: '', chapters };
}

function parseHtml(html, name) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let chapters = [], cur = { title: 'start', paragraphs: [] };
  extractBlocks(doc.body, (t, tag) => {
    if ((tag === 'h1' || tag === 'h2') && t.length < 120) {
      if (cur.paragraphs.length) chapters.push(cur);
      cur = { title: t, paragraphs: [] };
    } else cur.paragraphs.push(t);
  });
  if (cur.paragraphs.length) chapters.push(cur);
  if (chapters.length < 2) chapters = chunkParagraphs(chapters.flatMap(c => c.paragraphs));
  const author = doc.querySelector('meta[name=author]')?.content || '';
  return { title: doc.title.trim() || name, author, chapters };
}

async function parseAny(buf, name) {
  const head = new Uint8Array(buf.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) return parseEpub(buf);
  const text = new TextDecoder('utf-8').decode(buf);
  if (/^\s*(<\?xml[^>]*>\s*)?<(!doctype html|html)/i.test(text)) return parseHtml(text, name);
  if (/\0/.test(text.slice(0, 2000))) throw new Error('unsupported file type (only epub, txt and html work)');
  return parseText(text, name);
}

/* ---------------- library ---------------- */

function setStatus(msg, kind = '') {
  const el = $('#status');
  el.textContent = msg;
  el.className = 'status ' + kind;
}

async function addBook(buf, { name = '', source = '' } = {}) {
  const parsed = await parseAny(buf, name.replace(/\.(epub|txt|html?)$/i, ''));
  const chapters = parsed.chapters.filter(c => c.paragraphs.length);
  if (!chapters.length) throw new Error('no readable text found in that file');
  const info = chapters.map(c => ({ title: c.title, wc: countWords(c.paragraphs) }));
  const progress = cleanProgress(parsed.progress, info);
  const title = parsed.title || name || 'untitled';
  const file = isZip(buf) ? buf : undefined;
  // the same book again: keep one copy, and use whichever progress is newer
  const old = library.find(b => sameBook(b, title, info));
  if (old) {
    await db.put({ id: old.id, chapters, file });
    const newer = progress && progress.updated > (old.updated || 0);
    if (cur && cur.meta.id === old.id) { saveDraft(); closeBook(); }
    if (newer) applyProgress(old, progress);
    if (!old.source) old.source = source;
    saveLib(); renderLibrary();
    old.note = newer ? 'resumed from the progress in the file' : 'already in your library, kept your progress';
    return old;
  }
  const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await db.put({ id, chapters, file });
  // skip the cover / title page / license front matter: start at the first chapter with real length
  let startCh = info.findIndex(c => c.wc >= 300);
  if (startCh < 0) startCh = 0;
  const meta = {
    id, title, author: parsed.author || '', source,
    chapters: info, total: info.reduce((a, c) => a + c.wc, 0), added: Date.now(),
    pos: { ch: startCh, w: 0 }, stats: { tests: 0, words: 0, best: 0, recent: [] },
  };
  if (progress) applyProgress(meta, progress);
  library.unshift(meta);
  saveLib();
  renderLibrary();
  return meta;
}

async function fetchBytes(url) {
  let direct;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('the server answered ' + r.status);
    return await r.arrayBuffer();
  } catch (e) { direct = e; }
  if (settings.proxy.trim()) {
    const p = settings.proxy.trim();
    const purl = p.includes('{url}') ? p.replace('{url}', encodeURIComponent(url)) : p + encodeURIComponent(url);
    setStatus('direct download blocked, trying your proxy…');
    const r = await fetch(purl);
    if (!r.ok) throw new Error('the proxy answered ' + r.status);
    return r.arrayBuffer();
  }
  throw new Error(`couldn't download that link (${direct.message}).\nthe site probably blocks downloads from other websites (CORS). either set a cors proxy in settings, or download the file and use "open file".`);
}

// archive.org: item links hold many files. /cors/ is its address that lets other sites download.
function archiveLink(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^(www\.)?archive\.org$/.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(details|download|cors)\/([^/]+)\/?(.*)$/);
  if (!m) return null;
  let id, file;
  try { id = decodeURIComponent(m[2]); file = decodeURIComponent(m[3]); } catch { return null; }
  return { id, file: m[1] !== 'details' && /\.(epub|txt|html?)$/i.test(file) ? file : '' };
}
const archiveFileUrl = (id, file) =>
  `https://archive.org/cors/${encodeURIComponent(id)}/${file.split('/').map(encodeURIComponent).join('/')}`;

async function pickFromArchive(id) {
  setStatus('looking for books in that archive.org item…');
  const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(id));
  if (!r.ok) throw new Error('archive.org answered ' + r.status);
  const files = ((await r.json()).files || [])
    .filter(f => /\.epub$/i.test(f.name) && String(f.private) !== 'true')
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  // if every name has "Vol. 3" in it, order by that number
  const vol = f => +(f.name.match(/vol(?:ume)?\.?\s*(\d+)/i)?.[1] ?? NaN);
  if (files.every(f => !isNaN(vol(f)))) files.sort((a, b) => vol(a) - vol(b));
  if (!files.length) throw new Error('no downloadable epubs in that archive.org item');
  if (files.length === 1) return archiveFileUrl(id, files[0].name);
  $('#picker').innerHTML = files.map(f =>
    `<div class="pick"><span>${esc(f.name)}</span><span class="hint">${+f.size > 0 ? (f.size / 1e6).toFixed(1) + ' MB' : ''}</span>
     <button class="btn" data-url="${esc(archiveFileUrl(id, f.name))}">load</button></div>`).join('');
  setStatus(`found ${files.length} books. pick one:`);
  return null;
}

// Words instead of a link: search archive.org for epubs anyone may download.
async function searchBooks(text) {
  const q = text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!q) throw new Error('type a title, an author or a link');
  setStatus('searching archive.org…');
  const query = `(title:(${q}) OR creator:(${q})) AND mediatype:texts AND format:EPUB AND NOT access-restricted-item:true`;
  const r = await fetch('https://archive.org/advancedsearch.php?' + new URLSearchParams([['q', query], ['fl[]', 'identifier'], ['fl[]', 'title'], ['fl[]', 'creator'], ['sort[]', 'downloads desc'], ['rows', '30'], ['output', 'json']]));
  if (!r.ok) throw new Error('archive.org answered ' + r.status);
  const docs = (await r.json()).response?.docs || [];
  setStatus(docs.length ? 'results from archive.org:' : 'nothing found on archive.org');
  $('#picker').innerHTML = docs.map(d => `<div class="pick"><span>${esc([].concat(d.title).join(' '))}</span><span class="hint">${esc([].concat(d.creator || '').slice(0, 2).join(', '))}</span>
    <button class="btn" data-url="${esc('https://archive.org/details/' + encodeURIComponent(d.identifier))}">load</button></div>`).join('');
}

$('#picker').addEventListener('click', async e => {
  const b = e.target.closest('button[data-url]');
  if (!b || b.disabled) return;
  const all = [...$('#picker').querySelectorAll('button')];
  all.forEach(x => { x.disabled = true; });
  b.textContent = 'loading…';
  try { const m = await addFromUrl(b.dataset.url); b.textContent = 'load'; if (m) openBook(m.id); }
  catch (err) { console.error(err); b.textContent = 'retry'; setStatus(err.message, 'err'); }
  all.forEach(x => { x.disabled = false; });
});

// Returns the book, or null if the link has several books and the user has to pick one.
async function addFromUrl(url) {
  const ar = archiveLink(url);
  if (ar) {
    url = ar.file ? archiveFileUrl(ar.id, ar.file) : await pickFromArchive(ar.id);
    if (!url) return null;
  }
  const existing = library.find(b => b.source === url);
  if (existing) { setStatus('already in your library', 'ok'); return existing; }
  setStatus('downloading…');
  const buf = await fetchBytes(url);
  setStatus('reading book…');
  const name = decodeURIComponent(url.split('?')[0].split('/').pop() || 'book');
  const meta = await addBook(buf, { name, source: url });
  setStatus(addedMsg(meta), 'ok');
  return meta;
}

// What addBook did, for the status line. The note is only for this message, so it is not saved.
function addedMsg(meta) {
  const msg = `${meta.title}: ${meta.note || (meta.stats.tests ? 'added, resumed from the progress in the file' : 'added')}`;
  delete meta.note;
  return msg;
}

async function addFiles(files) {
  for (const f of files) {
    try {
      setStatus(`reading ${f.name}…`);
      const meta = await addBook(await f.arrayBuffer(), { name: f.name });
      setStatus(addedMsg(meta), 'ok');
    } catch (e) { console.error(e); setStatus(`${f.name}: ${e.message}`, 'err'); }
  }
}

const wordsBefore = b => b.chapters.slice(0, b.pos.ch).reduce((a, c) => a + c.wc, 0) + b.pos.w;
const bookPct = b => b.total ? clamp(100 * wordsBefore(b) / b.total, 0, 100) : 0;
const avgOf = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;

function renderLibrary() {
  const el = $('#books');
  if (!library.length) {
    el.innerHTML = `<div class="empty">your library is empty.<br>
      paste a link to an epub above, open one from your computer, or paste some text.<br>
      free public-domain epubs: Project Gutenberg, Standard Ebooks, Wikisource.</div>`;
    return;
  }
  el.innerHTML = library.map(b => {
    const pct = bookPct(b);
    const ch = b.chapters[b.pos.ch];
    const avg = avgOf(b.stats.recent);
    return `<div class="book" data-id="${b.id}">
      <div class="b-main">
        <div class="b-title">${esc(b.title)}</div>
        <div class="b-author">${esc(b.author || '')}</div>
        <div class="b-meta">${b.chapters.length} chapters · ${fmt(b.total)} words · now at: ${esc(ch ? ch.title : '')}</div>
        <div class="bar" role="progressbar" aria-label="read" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(1)}"><div></div></div>
      </div>
      <div class="b-side">
        <div class="b-stat big">${pct.toFixed(1)}%</div>
        <div class="b-stat">${b.stats.tests ? `${Math.round(avg)} wpm avg · best ${Math.round(b.stats.best)} · ${fmt(b.stats.words)} words typed` : 'not started'}</div>
        <div class="b-actions">
          <button data-act="open" class="go">${b.stats.tests ? 'continue' : 'start'}</button>
          ${b.source ? '<button data-act="share" title="copy a link that opens this book">copy link</button>' : ''}
          <button data-act="save" title="download the epub with your progress inside">save epub</button>
          <button data-act="restart">start over</button>
          <button data-act="del">delete</button>
        </div>
      </div>
    </div>`;
  }).join('');
  // set from script: the page's security policy blocks inline style attributes
  el.querySelectorAll('.bar').forEach(b => { b.firstElementChild.style.width = b.getAttribute('aria-valuenow') + '%'; });
}

$('#books').addEventListener('click', async e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('.book').dataset.id;
  const b = metaOf(id);
  const act = btn.dataset.act;
  if (act === 'open') openBook(id);
  else if (act === 'save') exportEpub(id);
  else if (act === 'share') {
    const link = location.origin + location.pathname + '?epub=' + encodeURIComponent(b.source);
    try { await navigator.clipboard.writeText(link); toast('link copied'); } catch { prompt('copy this link:', link); }
  } else if (act === 'restart') {
    if (!confirm(`reset your progress and stats for "${b.title}"?`)) return;
    b.pos = { ch: Math.max(0, b.chapters.findIndex(c => c.wc >= 300)), w: 0 };
    b.stats = { tests: 0, words: 0, best: 0, recent: [] };
    b.updated = Date.now();
    if (cur && cur.meta.id === id) closeBook();
    localStorage.removeItem(draftsKey(id));
    saveLib(); renderLibrary();
  } else if (act === 'del') {
    if (!confirm(`delete "${b.title}" from your library? your progress for it is deleted too.`)) return;
    if (cur && cur.meta.id === id) { closeBook(); localStorage.removeItem('tb.last'); }
    if (sync.token) { tombs[bookKey(b)] = Date.now(); localStorage.setItem('tb.tombs', JSON.stringify(tombs)); }
    await db.del(id);
    localStorage.removeItem(draftsKey(id));
    library = library.filter(x => x.id !== id);
    saveLib(); renderLibrary();
  }
});

$('#url-form').addEventListener('submit', async e => {
  e.preventDefault();
  const url = $('#url-input').value.trim();
  try { $('#picker').innerHTML = ''; if (!/^https?:\/\//i.test(url)) { await searchBooks(url); return; } const m = await addFromUrl(url); $('#url-input').value = ''; if (m) openBook(m.id); }
  catch (err) { console.error(err); setStatus(err.message, 'err'); }
});
$('#file-input').addEventListener('change', async e => { await addFiles([...e.target.files]); e.target.value = ''; });
$('#paste-toggle').addEventListener('click', () => { $('#paste-box').hidden = !$('#paste-box').hidden; });
$('#paste-add').addEventListener('click', async () => {
  const text = $('#paste-text').value;
  if (!text.trim()) return;
  const title = $('#paste-title').value.trim() || 'pasted text';
  try {
    const m = await addBook(new TextEncoder().encode(text).buffer, { name: title });
    m.epubTitle ||= m.title; m.title = title; saveLib(); renderLibrary();
    $('#paste-text').value = ''; $('#paste-title').value = ''; $('#paste-box').hidden = true;
    setStatus(`added "${title}"`, 'ok');
  } catch (e) { setStatus(e.message, 'err'); }
});

let dragDepth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { dragDepth++; document.body.classList.add('dragging'); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
  const files = [...(e.dataTransfer?.files || [])];
  if (files.length) { show('library'); addFiles(files); }
});

/* ---------------- pages ---------------- */

function normWord(w) {
  if (settings.normalize) {
    w = w.replace(/[\u2018\u2019\u201A\u201B\u2032\u0060\u00B4]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/[\u200B-\u200D\u00AD\uFEFF]/g, '')
      .replace(/\u00E6/g, 'ae').replace(/\u00C6/g, 'AE').replace(/\u0153/g, 'oe').replace(/\u0152/g, 'OE').replace(/\u00DF/g, 'ss')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  }
  if (settings.lowercase) w = w.toLowerCase();
  if (settings.stripPunct) w = w.replace(/[^\p{L}\p{N}']/gu, '').replace(/^'+|'+$/g, '');
  return w;
}

// A page is a list of {w: word, i: index of that word in the chapter, p: starts a paragraph (or the label to show above it)}.
// Positions are saved as word indexes, so changing page size never loses your place.
function buildPages(chapter) {
  const N = chapter.labels ? 3000 : clamp(+settings.wordsPerPage || 60, 5, 3000);   // the word of the day stays on one page
  const pages = [];
  let cur = [], i = 0;
  for (const [n, para] of chapter.paragraphs.entries()) {
    let first = chapter.labels?.[n] || true;
    for (const raw of para.split(/\s+/)) {
      if (!raw) continue;
      const w = normWord(raw);
      if (w) { cur.push({ w, i, p: first }); first = false; }
      i++;
      if (cur.length >= (settings.paraBoundaries ? Math.ceil(N * 1.6) : N)) { pages.push(cur); cur = []; }
    }
    if (settings.paraBoundaries && cur.length >= N) { pages.push(cur); cur = []; }
  }
  if (cur.length) {
    if (pages.length && cur.length < N * 0.3) pages[pages.length - 1].push(...cur);
    else pages.push(cur);
  }
  if (!pages.length) pages.push([{ w: '(empty)', i: 0, p: true }]);
  return pages;
}

let cur = null;   // open book: { meta, content, cache, ch, page }
let T = null;     // current test
function closeBook() {
  if (T) clearInterval(T.timer);
  clearTimeout(draftTimer); draftTimer = null;
  cur = null; T = null;
}
const showPct = () => { $('#book-pct').textContent = bookPct(cur.meta).toFixed(1) + '% of book'; };
let view = 'library';

async function openBook(id, pos) {
  const meta = metaOf(id);
  if (!meta) return;
  saveDraft();
  const content = await db.get(id);
  if (!content) {
    show('library');
    if (!meta.source) { setStatus(`to continue "${meta.title}" here, open its epub once (or load its link). your place is saved.`, 'err'); return; }
    try {
      setStatus('downloading the book…');
      const got = await addBook(await fetchBytes(meta.source), { name: meta.title, source: meta.source });
      setStatus(''); delete got.note;
      if (got.id !== id) setStatus('the file at that link changed, so it was added as a separate book', 'err');
      return openBook(got.id);
    } catch (e) { console.error(e); setStatus(e.message, 'err'); return; }
  }
  saveDraft();
  if (T) clearInterval(T.timer);
  T = null;   // the old page must not be saved under the new book
  cur = { meta, content, cache: {} };
  localStorage.setItem('tb.last', id);
  renderChapterSelect();
  show('type', true);
  const p = pos || meta.pos;
  loadPosition(p.ch, p.w);
}

const pagesFor = ch => cur.cache[ch] ||= buildPages(cur.content.chapters[ch]);

function loadPosition(ch, w) {
  ch = clamp(ch | 0, 0, cur.content.chapters.length - 1);
  const pages = pagesFor(ch);
  let idx = pages.findIndex((pg, k) => k === pages.length - 1 || pages[k + 1][0].i > w);
  loadPage(ch, Math.max(0, idx), null, w);
}

function loadPage(ch, idx, draft, from) {
  saveDraft();
  ch = clamp(ch, 0, cur.content.chapters.length - 1);
  const pages = pagesFor(ch);
  idx = clamp(idx, 0, pages.length - 1);
  cur.ch = ch; cur.page = idx;
  renderNav();
  const pg = pages[idx];
  startTest(pg, draft || takeCells(getDrafts(cur.meta.id), ch, pg[0].i, pg[pg.length - 1].i), from);
  markPlace();
}

function nextPos() {
  const pages = pagesFor(cur.ch);
  if (cur.page < pages.length - 1) return { ch: cur.ch, page: cur.page + 1 };
  if (cur.ch < cur.content.chapters.length - 1) return { ch: cur.ch + 1, page: 0 };
  return null;
}
const lastPageMsg = () => cur.meta.wotd ? 'that was today\'s word. a new one comes tomorrow' : 'that was the last page of the book';
function nextPage() {
  const n = nextPos();
  if (n) loadPage(n.ch, n.page);
  else toast(lastPageMsg());
}
function prevPage() {
  if (cur.page > 0) loadPage(cur.ch, cur.page - 1);
  else if (cur.ch > 0) loadPage(cur.ch - 1, pagesFor(cur.ch - 1).length - 1);
}

function renderChapterSelect() {
  $('#chapter-select').innerHTML = cur.meta.chapters.map((c, i) =>
    `<option value="${i}">${i + 1}. ${esc(c.title.length > 60 ? c.title.slice(0, 58) + '…' : c.title)} (${fmt(c.wc)} words)</option>`).join('');
}

function renderNav() {
  const m = cur.meta;
  $('#book-title').innerHTML = `<b>${esc(m.title)}</b>${m.author ? ' · ' + esc(m.author) : ''}`;
  $('#nav-row').hidden = !!m.wotd;
  $('#wotd-info').hidden = !m.wotd;
  $('#wotd-info').innerHTML = m.wotd ? wotdInfo(m.wotd) : '';
  if (m.wotd) toggleSearch(false);
  $('#chapter-select').value = cur.ch;
  $('#page-input').value = cur.page + 1;
  $('#page-input').max = pagesFor(cur.ch).length;
  $('#page-count').textContent = pagesFor(cur.ch).length;
  showPct();
}

$('#chapter-select').addEventListener('change', e => { loadPage(+e.target.value, 0); e.target.blur(); });
$('#page-input').addEventListener('change', e => { loadPage(cur.ch, (+e.target.value || 1) - 1); e.target.blur(); });
$('#page-input').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); });
$('#prev-page').addEventListener('click', e => { prevPage(); e.currentTarget.blur(); });
$('#next-page').addEventListener('click', e => { nextPage(); e.currentTarget.blur(); });
$('#r-retry').addEventListener('click', () => loadPage(cur.ch, cur.page));
$('#save-epub').addEventListener('click', e => { e.currentTarget.blur(); exportEpub(cur.meta.id); });
$('#r-next').addEventListener('click', () => nextPage());

/* ---------------- word of the day ---------------- */

// Word, meaning and sentence come from Merriam-Webster's own feed. Their site doesn't let other sites read it,
// so it goes through rss2json.com. If that fails: the word from their podcast feed (which has no meaning or
// sentence), the rest from Wiktionary, with Tatoeba for more sentences.
// It opens like a small book that is not in the library: cur.meta.wotd marks it.
const MW_FEED = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent('https://www.merriam-webster.com/wotd/feed/rss2');
const WOTD_FEED = 'https://rss.art19.com/merriam-websters-word-of-the-day';
const DAY_MS = 864e5;
let wotd = safeJSON(localStorage.getItem('tb.wotd'), null);   // { meta, content }
const saveWotd = () => localStorage.setItem('tb.wotd', JSON.stringify(wotd));

async function merriamWord() {
  const r = await fetch(MW_FEED, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('rss2json answered ' + r.status);
  const item = (await r.json()).items?.[0];
  const at = Date.parse(String(item?.pubDate).replace(' ', 'T') + 'Z');
  const lines = [...new DOMParser().parseFromString(item?.description || '', 'text/html').querySelectorAll('p')]
    .map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // "word \how to say it\ noun", then the meaning, then sentences that start with //
  const head = lines.findIndex(x => /\\.+\\/.test(x));
  const first = lines.findIndex((x, i) => i > head && x.startsWith('//'));
  const m = lines[head]?.match(/(\\.+\\)(.*)$/);
  const def = lines.slice(head + 1, first).join(' ');
  if (!item?.title || !at || !m || first < 0 || !def) throw new Error('could not read Merriam-Webster\'s feed');
  return {
    mw: true, word: item.title.trim(), at, say: m[1], pos: m[2].replace(/[^\p{L} ,]/gu, '').trim().toLowerCase(), def,   // drops the bullet, a control character in their feed
    sentence: { text: lines[first].replace(/^\/+\s*/, '') },
    link: /^https:\/\/www\.merriam-webster\.com\//.test(item.link) ? item.link : '',
  };
}
async function todaysWord() {
  try { return await merriamWord(); }
  catch (e) {
    console.warn('no word from Merriam-Webster\'s feed, using the podcast feed', e);
    const w = await newestWord();
    // same word as the saved one: no need to look it up again
    return w.word === wotd?.meta.wotd.word ? wotd.meta.wotd : Object.assign(w, await lookUp(w));
  }
}

// The podcast feed holds every word since 2006 (31 MB), newest first: read the first entry, then stop the download.
async function newestWord() {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 15000);
  try {
    const r = await fetch(WOTD_FEED, { signal: stop.signal });
    if (!r.ok) throw new Error('the word of the day feed answered ' + r.status);
    const reader = r.body.getReader(), dec = new TextDecoder();
    let xml = '', end = -1;
    while (end < 0 && xml.length < 500000) {
      const { done, value } = await reader.read();
      if (done) break;
      xml += dec.decode(value, { stream: true });
      end = xml.indexOf('</item>');
    }
    const start = xml.indexOf('<item>');
    if (start < 0 || end < start) throw new Error('could not read the word of the day feed');
    // only the parts needed: the feed's namespaces are declared far above this entry
    const part = tag => xml.slice(start, end).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] || '';
    const text = h => new DOMParser().parseFromString(h, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    const word = text(part('title').replace(/<!\[CDATA\[|\]\]>/g, ''));
    const at = Date.parse(part('pubDate'));
    if (!word || !at) throw new Error('could not read the word of the day feed');
    const m = text(part('description').replace(/<!\[CDATA\[|\]\]>/g, '')).match(/(\\[^\\]+\\)\s*(noun|verb|adjective|adverb|preposition|conjunction|interjection|pronoun|phrase|idiom)?/i);
    return { word, at, say: m?.[1] || '', pos: (m?.[2] || '').toLowerCase() };
  } catch (e) {
    throw e.name === 'AbortError' ? new Error('the word of the day feed took too long') : e;
  } finally { clearTimeout(timer); stop.abort(); }
}

// Meaning and sentences from the English part of a Wiktionary page, for the right part of speech if it is there.
function readWiktionary(html, pos) {
  const doc = new DOMParser().parseFromString(html.replace(/<br\b[^>]*>/gi, ' '), 'text/html');
  const senses = [];
  let english = false, part = '';
  for (const el of doc.querySelectorAll('h2, h3, h4, h5, ol')) {
    if (el.localName === 'h2') english = el.id === 'English';
    else if (el.localName !== 'ol') part = el.textContent.trim().toLowerCase();
    else if (english && !el.closest('li')) {
      for (const li of el.children) {
        const texts = sel => [...li.querySelectorAll(sel)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
        const examples = texts('.e-example'), quotes = texts('.e-quotation');
        const old = /obsolete|archaic|dated|historical|rare/.test(li.querySelector('.usage-label-sense')?.textContent || '');
        const d = li.cloneNode(true);
        d.querySelectorAll('dl, ul, ol, style, sup.reference, .nyms, .usage-label-sense, .HQToggle, .maintenance-line').forEach(x => x.remove());
        const def = d.textContent.replace(/\s+/g, ' ').trim();
        if (def) senses.push({ part, old, def, examples, quotes });
      }
    }
  }
  const same = senses.filter(s => pos && s.part.startsWith(pos));
  return (same.length ? same : senses).sort((a, b) => a.old - b.old);
}

async function lookUp({ word, pos }) {
  const get = async url => {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(new URL(url).hostname + ' answered ' + r.status);
    return r.json();
  };
  const [wiki, tato] = await Promise.all([
    get('https://en.wiktionary.org/w/api.php?' + new URLSearchParams({ action: 'parse', page: word, prop: 'text', redirects: 1, format: 'json', formatversion: 2, origin: '*' })),
    get('https://api.tatoeba.org/unstable/sentences?' + new URLSearchParams({ lang: 'eng', q: `="${word}"`, sort: 'relevance' }))
      .catch(e => { console.warn('no sentences from Tatoeba', e); return null; }),
  ]);
  const senses = readWiktionary(wiki.parse?.text || '', pos);
  const stem = word.toLowerCase().slice(0, Math.max(4, word.length - 2));
  const len = s => s.split(' ').length;
  const full = s => /^["'“‘]?\p{Lu}.*[.!?]["'”’]?$/u.test(s) && len(s) >= 5;
  const usable = s => s.toLowerCase().includes(stem) && !/ſ|\[…\]|\[\.\.\.\]/.test(s) && len(s) <= 45;
  const from = (list, source, url) => list.filter(usable).map(text => ({ text, source, url }));
  const wikt = 'https://en.wiktionary.org/wiki/' + encodeURIComponent(word.replace(/ /g, '_'));
  const ex = from(senses.flatMap(s => s.examples), 'Wiktionary', wikt);
  const qu = from(senses.flatMap(s => s.quotes), 'Wiktionary', wikt);
  const ta = (tato?.data || []).filter(s => !s.is_unapproved)
    .flatMap(s => from([s.text], 'Tatoeba', 'https://tatoeba.org/en/sentences/show/' + +s.id));
  const isFull = x => full(x.text);
  const best = ex.find(isFull) || ta.find(isFull) || qu.find(isFull) || ta[0] || ex[0] || qu[0] || null;
  return { def: senses[0]?.def || '', sentence: best, wikt };
}

function wotdInfo(w) {
  const a = (url, t) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(t)}</a>`;
  const day = new Date(w.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
  const bits = [esc([w.say, w.pos].filter(Boolean).join(' ')), day,
    (w.mw ? 'from ' : 'word: ') + a(w.link || 'https://www.merriam-webster.com/word-of-the-day', 'Merriam-Webster')];
  if (w.mw) return bits.filter(Boolean).join(' · ');
  if (w.def) bits.push('meaning: ' + a(w.wikt, 'Wiktionary'));
  if (w.sentence) bits.push('sentence: ' + a(w.sentence.url, w.sentence.source));
  return bits.filter(Boolean).join(' · ');
}

let wotdLoading = null;   // a second click while it loads does nothing new
const openWotd = () => wotdLoading ||= loadWotd().finally(() => { wotdLoading = null; });
async function loadWotd() {
  if (!wotd?.meta.wotd.mw || Date.now() >= wotd.meta.wotd.at + DAY_MS) {
    try {
      toast('getting today\'s word…');
      const w = await todaysWord();
      const old = wotd?.meta.wotd;
      if (w.word !== old?.word || (w.mw && !old.mw)) {
        const paragraphs = [w.word], labels = [''];
        if (w.def) { paragraphs.push(w.def); labels.push('meaning'); }
        if (w.sentence) { paragraphs.push(w.sentence.text); labels.push('sentence'); }
        const wc = countWords(paragraphs);
        const stats = wotd?.meta.stats || { tests: 0, words: 0, best: 0, recent: [] };
        if (cur?.meta.wotd) closeBook();   // yesterday's page must not be saved under the new word
        localStorage.removeItem(draftsKey('wotd'));
        wotd = {
          meta: { id: 'wotd', wotd: w, title: 'word of the day', author: w.word, chapters: [{ title: w.word, wc }], total: wc, pos: { ch: 0, w: 0 }, stats },
          content: { chapters: [{ title: w.word, paragraphs, labels }] },
        };
        saveWotd();
      }
      $('#toast').hidden = true;
    } catch (e) {
      console.error(e);
      if (!wotd) { $('#toast').hidden = true; show('library'); setStatus(`couldn't get the word of the day (${navigator.onLine === false ? 'you are offline' : e.message})`, 'err'); return; }
      toast('couldn\'t get a new word, so this is the last one');
    }
  }
  saveDraft();
  if (T) clearInterval(T.timer);
  T = null;
  cur = { meta: wotd.meta, content: wotd.content, cache: {} };
  renderChapterSelect();
  show('type', true);
  loadPosition(0, wotd.meta.pos.w);
}
/* ---------------- typing test ---------------- */

const caret = document.createElement('div');
caret.id = 'caret';
const eq = (a, b) => a.length === b.length && a.every((c, k) => c === b[k]);

// Word states (T.st): TODO = not typed yet, DONE = typed, SKIPPED = jumped over (not counted in stats).
// T.wi is the word being typed (-1 while reviewing mistakes), T.ci is the caret position inside it.
const TODO = 0, DONE = 1, SKIPPED = 2;
const IDLE_MS = 5000;   // pauses longer than this don't count toward your time

/* Unfinished typing is saved word by word: cells = { word index in chapter: [state, typed text, was it correct] }.
   Nothing depends on page size or font, so it still fits after settings change. */
const draftsKey = id => 'tb.draft.' + id;
const getDrafts = id => safeJSON(localStorage.getItem(draftsKey(id)), {});
const draftId = () => cur.ch + ':' + T.page[0].i;

function snapshot() {
  const cells = {};
  T.page.forEach((x, k) => {
    if (T.st[k] !== TODO || T.typed[k].length) cells[x.i] = [T.st[k], T.typed[k].join(''), eq(T.typed[k], T.words[k])];
  });
  return { cells, wr: T.wi >= 0 ? T.page[T.wi].i : -1, ci: T.ci, ms: activeMs(), keys: { ...T.keys }, at: Date.now() };
}

// Removes the saved words lo..hi of a chapter from `all` and returns them, with their share of time and key counts.
function takeCells(all, ch, lo, hi) {
  const out = { cells: {}, wr: -1, ci: 0, ms: 0, keys: { ok: 0, bad: 0 }, at: -1 };
  for (const [key, d] of Object.entries(all)) {
    if (+key.split(':')[0] !== ch || !d.cells) continue;
    let total = 0, got = 0;
    for (const i of Object.keys(d.cells)) {
      const n = d.cells[i][0] === SKIPPED ? 0 : d.cells[i][1].length;
      total += n;
      if (+i >= lo && +i <= hi) { out.cells[i] = d.cells[i]; delete d.cells[i]; got += n; }
    }
    if (d.wr >= lo && d.wr <= hi && d.at > out.at) { out.wr = d.wr; out.ci = d.ci; out.at = d.at; }
    const part = total ? got / total : 0;
    out.ms += d.ms * part; d.ms *= 1 - part;
    for (const k of ['ok', 'bad']) { const n = Math.round(d.keys[k] * part); out.keys[k] += n; d.keys[k] -= n; }
    if (!Object.keys(d.cells).length) delete all[key];
  }
  return Object.keys(out.cells).length ? out : null;
}
const takePage = all => takeCells(all, cur.ch, T.page[0].i, T.page[T.page.length - 1].i);

let draftTimer = null;
function saveDraft() {
  clearTimeout(draftTimer); draftTimer = null;
  if (!cur || !T || T.finished || !T.dirty) return;   // unchanged: keep its time, so newer progress from another device can win
  T.dirty = false;
  const snap = snapshot();
  if (!Object.keys(snap.cells).length) return;
  const all = getDrafts(cur.meta.id);
  takePage(all);
  all[draftId()] = snap;
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 10);
  try { localStorage.setItem(draftsKey(cur.meta.id), JSON.stringify(Object.fromEntries(keep))); }
  catch (e) { console.warn('could not save unfinished page', e); }
  markPlace();
  cur.meta.updated = Date.now();
  saveLib();
}
// Remembers the exact chapter and word.
function markPlace() {
  const z = T.st.indexOf(TODO);
  const w = T.page[z >= 0 ? z : T.page.length - 1].i;
  if (cur.meta.pos.ch === cur.ch && cur.meta.pos.w === w) return;
  cur.meta.pos = { ch: cur.ch, w };
  cur.meta.updated = Date.now();
  saveLib();
  showPct();
}
const queueDraft = () => { T.dirty = true; draftTimer ||= setTimeout(saveDraft, 500); };
function dropDraft() {
  clearTimeout(draftTimer); draftTimer = null;
  const all = getDrafts(cur.meta.id);
  takePage(all);
  localStorage.setItem(draftsKey(cur.meta.id), JSON.stringify(all));
}
addEventListener('pagehide', saveDraft);

let undo = null;   // last restarted page, so ctrl+z can bring it back
function restartPage() {
  if (!T.finished && (T.typed.some(t => t.length) || T.st.some(s => s))) {
    undo = { id: cur.meta.id, ch: cur.ch, page: cur.page, draft: snapshot() };
    toast('page restarted. ctrl+z brings it back');
  }
  if (!T.finished) dropDraft();
  startTest(T.page);
}
function undoRestart() {
  if (!undo || undo.id !== cur.meta.id) return;
  const u = undo; undo = null;
  loadPage(u.ch, u.page, u.draft);
  queueDraft();
  toast('restored');
}

// from: words before this index were passed already (you resumed in the middle of a page)
function startTest(page, draft, from = 0) {
  if (T) clearInterval(T.timer);
  clearTimeout(draftTimer); draftTimer = null;
  T = {
    page, words: page.map(x => Array.from(x.w)), typed: page.map(() => []), st: page.map(() => TODO),
    wi: 0, ci: 0, started: false, finished: false, ms: 0, lastKey: 0,
    keys: { ok: 0, bad: 0 }, samples: [], secChars: 0, secErr: 0, timer: null, els: [],
  };
  if (draft) {
    page.forEach((x, k) => {
      const c = draft.cells[x.i];
      if (!c) return;
      T.st[k] = c[0];
      T.typed[k] = c[0] === SKIPPED ? [] : c[2] ? T.words[k].slice() : Array.from(c[1]);
    });
    T.keys = { ...draft.keys };
    T.ms = draft.ms;
  }
  if (page[page.length - 1].i >= from) page.forEach((x, k) => { if (x.i < from && T.st[k] === TODO) { T.st[k] = SKIPPED; T.typed[k] = []; } });
  const at = draft && draft.wr >= 0 ? page.findIndex(x => x.i === draft.wr) : -1;
  T.wi = at >= 0 && T.st[at] !== SKIPPED ? at : T.st.indexOf(TODO);
  T.ci = T.wi < 0 ? 0 : T.wi === at ? Math.min(draft.ci, T.typed[at].length) : T.typed[T.wi].length;
  $('#results').hidden = true;
  $('#test').hidden = false;
  document.body.classList.remove('typing');
  renderWords();
  updateLive();
}

function renderWords() {
  const box = $('#words');
  box.innerHTML = '';
  box.style.transform = '';
  box.classList.toggle('wotd', !!cur.meta.wotd);
  const frag = document.createDocumentFragment();
  T.els = T.words.map((w, i) => {
    const label = typeof T.page[i].p === 'string' && T.page[i].p;
    if (i > 0 && (label || (settings.showBreaks && T.page[i].p))) {
      const br = document.createElement('div');
      br.className = label ? 'part' : 'br';
      if (label) br.innerHTML = `<span>${esc(label)}</span>`;
      frag.append(br);
    }
    const d = document.createElement('div');
    d.className = 'word';
    d.dataset.i = i;
    frag.append(d);
    return d;
  });
  frag.append(caret);
  box.append(frag);
  T.words.forEach((_, i) => renderWord(i));
  layout();
}

// Works out how many lines fit, then places the caret.
function layout() {
  if (!T || T.finished || view !== 'type') return;
  T.rowH = rowHeight();
  const want = clamp(+settings.lines || 0, 0, 30);
  document.body.classList.toggle('fill', !want);
  const wrap = $('#words-wrap');
  let n = want;
  if (!want) {
    const top = wrap.getBoundingClientRect().top + scrollY;
    n = Math.max(3, Math.floor(((window.visualViewport?.height || innerHeight) - top - $('.hints').offsetHeight - $('#touch-bar').offsetHeight - 50) / T.rowH));
  }
  T.rows = n;
  wrap.style.height = T.rowH * n + 'px';
  placeCaret();
}

function rowHeight() {
  const el = T.els[0];
  if (!el) return 40;
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
}

function renderWord(i) {
  const w = T.words[i], t = T.typed[i], el = T.els[i];
  let h = '';
  for (let k = 0; k < Math.max(w.length, t.length); k++) {
    if (k < w.length) {
      const cls = k < t.length ? (settings.blind || t[k] === w[k] ? 'ok' : 'bad') : '';
      h += `<span class="${cls}">${esc(w[k])}</span>`;
    } else if (!settings.blind) h += `<span class="extra">${esc(t[k])}</span>`;
  }
  el.innerHTML = h;
  el.classList.toggle('err', !settings.blind && i !== T.wi && T.st[i] === DONE && !eq(t, w));
  el.classList.toggle('skip', T.st[i] === SKIPPED && i !== T.wi);
}

const lineOf = i => Math.round((T.els[i].offsetTop - T.els[0].offsetTop) / T.rowH);
function scrollTo(line) {
  T.scroll = clamp(line, 0, Math.max(0, lineOf(T.els.length - 1) + 1 - T.rows));
  $('#words').style.transform = `translateY(${-T.scroll * T.rowH}px)`;
}

function placeCaret() {
  if (!T || T.finished) return;
  caret.hidden = T.wi < 0;
  if (T.wi < 0) return;
  const el = T.els[T.wi];
  const spans = el.children;
  const ref = spans[Math.min(T.ci, spans.length - 1)];
  if (!ref) return;
  const x = T.ci >= spans.length ? ref.offsetLeft + ref.offsetWidth : ref.offsetLeft;
  const h = ref.offsetHeight, cw = ref.offsetWidth;
  const s = caret.style;
  if (settings.caret === 'block') { s.width = cw + 'px'; s.height = h * .8 + 'px'; s.top = ref.offsetTop + h * .1 + 'px'; }
  else if (settings.caret === 'underline') { s.width = cw + 'px'; s.height = Math.max(2, h * .07) + 'px'; s.top = ref.offsetTop + h * .88 + 'px'; }
  else { s.width = ''; s.height = h * .72 + 'px'; s.top = ref.offsetTop + h * .14 + 'px'; }
  s.left = (settings.caret === 'line' ? x - 1 : x) + 'px';
  caret.classList.toggle('idle', !T.started);
  // keep the current line near the middle
  scrollTo(lineOf(T.wi) - Math.floor((T.rows - 1) / 2));
}

/* ---- time: only active typing counts ---- */

function activeMs() {
  return T.ms + (T.lastKey ? Math.min(performance.now() - T.lastKey, IDLE_MS) : 0);
}
function stamp() {   // call on every key that changes the text
  const now = performance.now();
  if (T.lastKey) {
    const gap = now - T.lastKey;
    T.ms += gap > IDLE_MS ? 0 : gap;
  }
  T.lastKey = now;
  if (!T.started) {
    T.started = true;
    T.timer = setInterval(tick, 1000);
  }
  if (settings.focusMode) document.body.classList.add('typing');
  queueDraft();
}

function tick() {
  if (performance.now() - T.lastKey > IDLE_MS) return;
  const sec = activeMs() / 1000;
  T.samples.push({ t: sec, wpm: wpmOf(counts().correct, sec), raw: T.secChars * 12, err: T.secErr });
  T.secChars = 0; T.secErr = 0;
  updateLive();
}

// Characters that count toward wpm: correct words (+ the space after them) and the correct start of the current word.
function counts() {
  let correct = 0, all = 0;
  T.words.forEach((w, i) => {
    const t = T.typed[i];
    if (T.st[i] === SKIPPED) return;
    all += t.length;
    const sp = T.st[i] === DONE && i < T.words.length - 1 ? 1 : 0;
    all += sp;
    if (eq(t, w)) correct += w.length + sp;
    else if (T.st[i] === TODO && t.every((c, k) => c === w[k])) correct += t.length;
  });
  return { correct, all };
}
const wpmOf = (chars, sec) => sec > 0 ? (chars / 5) / (sec / 60) : 0;
const mistakes = () => T.words.reduce((n, w, i) => n + (T.st[i] === DONE && !eq(T.typed[i], w) ? 1 : 0), 0);

function updateLive() {
  const tot = T.keys.ok + T.keys.bad;
  const review = T.wi < 0;
  $('#live').style.visibility = review || (settings.liveStats && tot) ? 'visible' : 'hidden';
  $('#live-progress').textContent = `${T.st.filter(s => s !== TODO).length}/${T.words.length}`;
  const sec = activeMs() / 1000;
  $('#live-wpm').textContent = sec >= 1 ? Math.round(wpmOf(counts().correct, sec)) + ' wpm' : '';
  $('#live-acc').textContent = tot ? Math.round(100 * T.keys.ok / tot) + '%' : '';
  const m = mistakes();
  $('#live-note').textContent = review ? !m ? 'all words here are done: press enter' : `${m} wrong ${m === 1 ? 'word' : 'words'}: click to fix, enter to finish` : '';
}

function shake() {
  const w = $('#words-wrap');
  w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
}

/* ---- moving around ---- */

// The word you are up to: the first one after everything typed or skipped.
function front() {
  let f = T.st.length;
  while (f > 0 && T.st[f - 1] === TODO) f--;
  return f;
}
// Words left half-finished behind that point never hold you up: empty = skipped, otherwise = typed (wrong).
function settle() {
  const f = front();
  for (let k = 0; k < f; k++) {
    const st = T.typed[k].length ? (T.st[k] === TODO ? DONE : T.st[k]) : SKIPPED;
    if (st !== T.st[k]) { T.st[k] = st; renderWord(k); }
  }
}

function moveTo(i, ci) {
  const old = T.wi;
  if (old !== i) settle();
  T.wi = i;
  T.ci = i < 0 ? 0 : clamp(ci ?? T.typed[i].length, 0, T.typed[i].length);
  if (old >= 0) renderWord(old);
  if (i >= 0) renderWord(i);
  placeCaret();
  updateLive();
  queueDraft();
}

// Go on from the first word that hasn't been typed or skipped.
function moveOn() {
  settle();
  const n = T.st.indexOf(TODO);
  if (n >= 0) return moveTo(n);
  if (!T.st.includes(DONE)) {   // everything was skipped: no results to show
    dropDraft();
    if (nextPos()) nextPage(); else toast(lastPageMsg());
    return;
  }
  if (settings.review && !settings.blind && mistakes()) { document.body.classList.remove('typing'); return moveTo(-1); }
  finish();
}

// Enter (and the "return" button): go on, or while reviewing, finish the page. A page with nothing typed has no results.
function pressEnter() {
  if (T.wi < 0 && T.st.includes(DONE)) finish();
  else moveOn();
}

// Nearest skipped or wrong word before the caret.
function prevProblem() {
  for (let i = (T.wi < 0 ? T.words.length : T.wi) - 1; i >= 0; i--) {
    if (T.st[i] === SKIPPED || (T.st[i] === DONE && !settings.blind && !eq(T.typed[i], T.words[i]))) return moveTo(i);
  }
  toast('no skipped or wrong words before this');
}

// Skip every untyped word before index j.
function skipTo(j) {
  settle();
  let n = 0;
  const end = Math.min(j, T.words.length);
  for (let k = 0; k < end; k++) {
    if (T.st[k] !== TODO) continue;
    T.st[k] = SKIPPED; T.typed[k] = []; n++;
    renderWord(k);
  }
  T.ci = T.wi >= 0 ? Math.min(T.ci, T.typed[T.wi].length) : 0;
  if (n) toast(`skipped ${n} word${n === 1 ? '' : 's'}. click one to go back to it`);
  moveOn();
}

function skipLine() {
  const z = T.st.indexOf(TODO);
  if (z < 0) return;
  let j = z; while (j < T.els.length && lineOf(j) === lineOf(z)) j++;
  skipTo(j);
}
function skipParagraph() {
  const z = T.st.indexOf(TODO);
  if (z < 0) return;
  let j = z + 1; while (j < T.page.length && !T.page[j].p) j++;
  skipTo(j);
}

/* ---- typing ---- */

function typeChar(c) {
  if (T.wi < 0) return;
  const w = T.words[T.wi], t = T.typed[T.wi];
  if (t.length >= w.length + 20) return;
  stamp();
  const ok = c === w[T.ci];
  if (!ok && settings.stopOnError === 'letter') { T.keys.bad++; T.secErr++; shake(); updateLive(); return; }
  if (T.st[T.wi] === SKIPPED) { T.st[T.wi] = TODO; T.back = T.wi; }
  t.splice(T.ci++, 0, c);
  T.secChars++;
  if (ok) T.keys.ok++; else { T.keys.bad++; T.secErr++; }
  renderWord(T.wi);
  // the very last word finishes on its own once it's right
  if (eq(t, w) && !T.st.some((s, i) => s === TODO && i !== T.wi)) return submit(false);
  placeCaret();
  updateLive();
}

function submit(withSpace) {
  if (T.wi < 0) return;
  const t = T.typed[T.wi], w = T.words[T.wi];
  if (!t.length) { if (T.wi < front()) moveOn(); return; }
  stamp();
  const ok = eq(t, w), first = T.st[T.wi] === TODO;
  if (!ok && settings.stopOnError === 'word') { if (T.wi < front()) toast('not right yet. press enter to go back anyway'); T.keys.bad++; T.secErr++; shake(); updateLive(); return; }
  if (withSpace && first) {
    if (ok) T.keys.ok++; else { T.keys.bad++; T.secErr++; }
    T.secChars++;
  }
  T.st[T.wi] = DONE;
  // filling in a run of skipped words: carry on with the next one
  if (T.back === T.wi && T.st[T.wi + 1] === SKIPPED) return moveTo(T.wi + 1);
  moveOn();
}

function backspace(wholeWord) {
  if (T.wi < 0) return moveTo(T.words.length - 1);
  const t = T.typed[T.wi];
  if (T.ci > 0) {
    stamp();
    if (wholeWord) { t.splice(0, T.ci); T.ci = 0; }
    else t.splice(--T.ci, 1);
    renderWord(T.wi);
    placeCaret();
    updateLive();
    return;
  }
  const p = T.wi - 1;
  if (p < 0) return;
  if (T.st[p] === DONE && !settings.freeBack && eq(T.typed[p], T.words[p])) return;
  stamp();
  moveTo(p);
  if (wholeWord) { T.typed[p].length = 0; T.ci = 0; renderWord(p); placeCaret(); }
}

function arrow(dir) {
  if (T.wi < 0) return dir < 0 ? moveTo(T.words.length - 1) : undefined;
  const to = T.ci + dir;
  if (to >= 0 && to <= T.typed[T.wi].length) { T.ci = to; placeCaret(); return; }
  const n = T.wi + dir;
  if (n < 0 || n >= T.words.length) return;
  if (T.st[n] !== TODO || dir < 0) moveTo(n, dir > 0 ? 0 : undefined);
  else if (dir > 0) moveOn();
}

function finish() {
  dropDraft();
  T.ms = activeMs(); T.lastKey = 0;
  T.finished = true;
  clearInterval(T.timer);
  const sec = Math.max(0.5, T.ms / 1000);
  if (T.secChars || !T.samples.length) T.samples.push({ t: sec, wpm: 0, raw: T.secChars / Math.max(0.5, sec - Math.floor(sec)) * 12, err: T.secErr });

  // character breakdown
  let ok = 0, bad = 0, extra = 0, missed = 0;
  T.words.forEach((w, i) => {
    if (T.st[i] !== DONE) return;
    const t = T.typed[i];
    for (let k = 0; k < Math.max(w.length, t.length); k++) {
      if (k >= t.length) missed++;
      else if (k >= w.length) extra++;
      else if (t[k] === w[k]) ok++;
      else bad++;
    }
  });
  const done = T.st.filter(s => s === DONE).length, skipped = T.words.length - done;
  const c = counts();
  const wpm = wpmOf(c.correct, sec);
  const raw = wpmOf(c.all, sec);
  const tot = T.keys.ok + T.keys.bad;
  const acc = tot ? 100 * T.keys.ok / tot : 100;
  // the final sample is the true cumulative value
  T.samples[T.samples.length - 1].wpm = wpm;
  const raws = T.samples.map(s => s.raw);
  const mean = avgOf(raws);
  const sd = Math.sqrt(avgOf(raws.map(r => (r - mean) ** 2)));
  const cons = mean ? clamp(100 * (1 - sd / mean), 0, 100) : 0;

  // book stats + move the saved position to the next page
  const s = cur.meta.stats;
  s.tests++; s.words += done; s.best = Math.max(s.best, wpm);
  s.recent.push(Math.round(wpm * 10) / 10);
  if (s.recent.length > 100) s.recent.shift();
  const n = nextPos();
  if (n) cur.meta.pos = { ch: n.ch, w: pagesFor(n.ch)[n.page][0].i };
  else cur.meta.pos = { ch: cur.ch, w: cur.meta.chapters[cur.ch].wc };
  cur.meta.updated = Date.now();
  saveLib();

  document.body.classList.remove('typing');
  if (settings.autoNext && n) {
    toast(`${Math.round(wpm)} wpm · ${Math.round(acc)}% acc`);
    loadPage(n.ch, n.page);
    return;
  }

  $('#r-wpm').textContent = Math.round(wpm);
  $('#r-acc').textContent = Math.round(acc) + '%';
  $('#r-raw').textContent = Math.round(raw);
  $('#r-chars').textContent = `${ok}/${bad}/${extra}/${missed}`;
  $('#r-cons').textContent = Math.round(cons) + '%';
  $('#r-time').textContent = sec < 60 ? Math.round(sec) + 's' : `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;
  $('#r-words').textContent = skipped ? `${done} (+${skipped} skipped)` : done;
  $('#r-avg').textContent = Math.round(avgOf(s.recent)) + ' wpm';
  const m = cur.meta;
  $('#r-where').innerHTML = `${esc(m.chapters[cur.ch].title)} · page <b>${cur.page + 1}</b> of ${pagesFor(cur.ch).length} · <b>${bookPct(m).toFixed(1)}%</b> of the book done`
    + (n ? '' : ' · <b>you finished the book!</b>');
  if (m.wotd && !n) $('#r-where').innerHTML = `<b>${esc(m.wotd.word)}</b> done. a new word comes tomorrow`;
  $('#r-avg-label').textContent = m.wotd ? 'daily avg' : 'book avg';
  $('#r-next').hidden = !n;
  drawChart();
  $('#test').hidden = true;
  $('#results').hidden = false;
  showPct();
}

function drawChart() {
  const S = T.samples, W = 600, H = 160;
  const max = Math.max(10, ...S.map(s => Math.max(s.wpm, s.raw))) * 1.1;
  const tMax = Math.max(1, S[S.length - 1].t);
  const X = t => (t / tMax) * W, Y = v => H - (v / max) * H;
  const pts = key => S.map(s => `${X(s.t).toFixed(1)},${Y(s[key]).toFixed(1)}`).join(' ');
  let grid = '';
  for (let k = 1; k <= 3; k++) grid += `<line class="grid" x1="0" x2="${W}" y1="${(H * k / 4).toFixed(1)}" y2="${(H * k / 4).toFixed(1)}"/>`;
  const start = S.length ? `${X(S[0].t).toFixed(1)},${H}` : '';
  const end = S.length ? `${X(S[S.length - 1].t).toFixed(1)},${H}` : '';
  const errs = S.filter(s => s.err).map(s => `<line class="errm" x1="${X(s.t).toFixed(1)}" x2="${X(s.t).toFixed(1)}" y1="${H}" y2="${(H - Math.min(40, 8 + s.err * 6)).toFixed(1)}"/>`).join('');
  $('#r-chart').innerHTML = grid
    + (S.length > 1 ? `<polygon class="area" points="${start} ${pts('wpm')} ${end}"/>` : '')
    + `<polyline class="raw" points="${pts('raw')}"/><polyline class="wpm" points="${pts('wpm')}"/>` + errs;
}

/* ---------------- keyboard + focus ---------------- */

document.addEventListener('keydown', e => {
  if (view !== 'type' || !cur || !T) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = ctrl && e.key.length === 1 ? e.key.toLowerCase() : e.key;   // caps lock must not break shortcuts
  // these two work even when a menu or text box has focus
  if (ctrl && !e.shiftKey && !e.altKey && k === 'f') { e.preventDefault(); if (!cur.meta.wotd) toggleSearch(true); return; }
  if (ctrl && !e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); if (!cur.meta.wotd) exportEpub(cur.meta.id); return; }
  if (e.target.closest && e.target !== kb && e.target.closest('input, select, textarea')) return;
  if (e.isComposing) return;
  if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
  if (k === 'Tab') {
    e.preventDefault();
    if (T.finished) loadPage(cur.ch, cur.page);
    else if (settings.restartKey === 'single') restartPage();
    else if (settings.restartKey === 'double') {
      if (Date.now() - lastTab < 1500) { lastTab = 0; restartPage(); }
      else { lastTab = Date.now(); toast('press tab again to restart this page'); }
    }
    return;
  }
  lastTab = 0;
  if (ctrl && k === 'z') { e.preventDefault(); undoRestart(); return; }
  if (ctrl && (k === 'ArrowRight' || k === 'ArrowLeft')) {
    e.preventDefault();
    k === 'ArrowRight' ? nextPage() : prevPage();
    return;
  }
  if (T.finished) { if (k === 'Enter') { e.preventDefault(); nextPage(); } return; }
  if (ctrl && k === 'ArrowDown') { e.preventDefault(); e.shiftKey ? skipParagraph() : skipLine(); return; }
  if (ctrl && k === 'ArrowUp') { e.preventDefault(); prevProblem(); return; }
  if (k === 'Backspace') { e.preventDefault(); backspace(ctrl || e.altKey); return; }
  if (!ctrl && !e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); arrow(k === 'ArrowRight' ? 1 : -1); return; }
  if (!ctrl && k === 'Enter') { e.preventDefault(); pressEnter(); return; }
  if (!ctrl && k === 'End') { e.preventDefault(); if (T.wi >= 0) moveOn(); return; }
  const altGr = e.getModifierState && e.getModifierState('AltGraph');
  if ((ctrl || e.altKey) && !altGr) return;
  if (k === ' ') { e.preventDefault(); submit(true); return; }
  if ([...k].length === 1) { e.preventDefault(); typeChar(k); }
}, true);
let lastTab = 0;

/* ---------------- mouse ---------------- */

$('#words').addEventListener('mousedown', e => {
  const el = e.target.closest('.word');
  if (e.button || !el || !T || T.finished) return;
  const i = +el.dataset.i;
  if (T.st[i] === TODO && i !== T.wi && i !== front()) return;
  let ci;
  if (e.target !== el) {
    const r = e.target.getBoundingClientRect();
    ci = [...el.children].indexOf(e.target) + (e.clientX > r.left + r.width / 2 ? 1 : 0);
  }
  moveTo(i, ci);
});
$('#words').addEventListener('click', e => {
  const el = e.target.closest('.word');
  if (el && e.detail === 1 && T && !T.finished && T.st[+el.dataset.i] === TODO && +el.dataset.i !== T.wi) toast('double-click a word to skip to it');
});
$('#words').addEventListener('dblclick', e => {
  const el = e.target.closest('.word');
  if (!el || !T || T.finished) return;
  const i = +el.dataset.i;
  if (T.st[i] === TODO && i > front()) skipTo(i);
});
let wheelSum = 0;
$('#words-wrap').addEventListener('wheel', e => {
  if (!T || T.finished || e.ctrlKey) return;
  e.preventDefault();
  wheelSum += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  const rows = Math.trunc(wheelSum / 40);
  if (rows) { wheelSum -= rows * 40; scrollTo(T.scroll + rows); }
}, { passive: false });

/* ---------------- find in book ---------------- */

function toggleSearch(on) {
  $('#search').hidden = !on;
  if (on) { $('#search-input').focus(); $('#search-input').select(); }
  layout();
}
// Finds a phrase anywhere in the book. Returns chapter + word index, so typing can start right there.
function findInBook(query) {
  const simple = w => w.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const q = query.split(/\s+/).map(simple).filter(Boolean);
  const out = [];
  if (!q.length) return out;
  cur.content.chapters.forEach((c, ch) => {
    let base = 0;
    for (const para of c.paragraphs) {
      const raw = para.split(/\s+/).filter(Boolean);
      // skip pure punctuation when matching, but keep each word's real index
      const ws = raw.map((r, n) => [simple(r), n]).filter(x => x[0]);
      for (let n = 0; n + q.length <= ws.length && out.length < 50; n++) {
        if (q.every((x, k) => k === q.length - 1 ? ws[n + k][0].startsWith(x) : ws[n + k][0] === x)) {
          const at = ws[n][1];
          out.push({ ch, w: base + at, text: raw.slice(Math.max(0, at - 5), at + q.length + 8).join(' ') });
        }
      }
      base += raw.length;
    }
  });
  return out;
}
function goToWord(ch, w) {
  loadPosition(ch, w);
  const j = T.page.findIndex(x => x.i >= w);
  if (j >= 0) moveTo(j, T.st[j] !== TODO ? 0 : undefined);
}
$('#find-btn').addEventListener('click', () => toggleSearch($('#search').hidden));
$('#search-form').addEventListener('submit', e => {
  e.preventDefault();
  const r = findInBook($('#search-input').value);
  $('#search-results').innerHTML = r.length
    ? r.map(x => `<button data-ch="${x.ch}" data-w="${x.w}"><b>${esc(cur.meta.chapters[x.ch].title)}</b> … ${esc(x.text)} …</button>`).join('') + (r.length === 50 ? '<span class="hint">showing the first 50</span>' : '')
    : '<span class="hint">not found</span>';
  layout();
});
$('#search-results').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  $('#search-results').innerHTML = '';
  toggleSearch(false);
  goToWord(+b.dataset.ch, +b.dataset.w);
});
$('#search-input').addEventListener('keydown', e => { if (e.key === 'Escape') { toggleSearch(false); e.target.blur(); } });

/* ---------------- progress inside the epub ---------------- */

const PROGRESS_FILE = 'META-INF/typebook.json';
const isZip = buf => { const h = new Uint8Array(buf.slice(0, 2)); return h[0] === 0x50 && h[1] === 0x4b; };
const sameBook = (b, title, info) => b.chapters.length === info.length && (b.epubTitle || b.title) === title && b.chapters.every((c, i) => c.wc === info[i].wc);

// Progress read from a file can't be trusted blindly: keep only values that make sense.
function cleanProgress(p, info) {
  if (!p || p.app !== 'typebook' || !p.pos) return null;
  const num = v => Number.isFinite(+v) && +v > 0 ? +v : 0;
  const ch = clamp(Math.floor(num(p.pos.ch)), 0, info.length - 1);
  const s = p.stats || {};
  const drafts = {};
  for (const [k, d] of Object.entries(p.drafts || {}).slice(0, 10)) {
    if (!/^\d+:\d+$/.test(k) || !d?.cells || typeof d.cells !== 'object') continue;
    const cells = {};
    for (const [i, c] of Object.entries(d.cells).slice(0, 10000)) {
      if (/^\d+$/.test(i) && Array.isArray(c) && [0, 1, 2].includes(c[0]) && typeof c[1] === 'string') cells[i] = [c[0], c[1].slice(0, 200), c[2] === true];
    }
    drafts[k] = { cells, wr: Number.isInteger(d.wr) ? d.wr : -1, ci: num(d.ci), ms: num(d.ms), keys: { ok: num(d.keys?.ok), bad: num(d.keys?.bad) }, at: num(d.at) };
  }
  return {
    updated: num(p.updated), pos: { ch, w: clamp(Math.floor(num(p.pos.w)), 0, info[ch].wc) },
    stats: { tests: num(s.tests), words: num(s.words), best: num(s.best), recent: (Array.isArray(s.recent) ? s.recent : []).map(num).slice(-100) }, drafts,
  };
}
function applyProgress(meta, p) {
  meta.pos = p.pos; meta.stats = p.stats; meta.updated = p.updated;
  localStorage.setItem(draftsKey(meta.id), JSON.stringify(p.drafts));
}

async function buildEpub(id) {
  const b = metaOf(id);
  const rec = await db.get(id);
  let file = rec?.file;
  if (!file && b.source) {
    toast('getting the original file…');
    file = await fetchBytes(b.source);
    if (!isZip(file)) throw new Error('this only works with epub books');
    await db.put({ ...rec, file });
  }
  if (!file) throw new Error('open the original epub once more with "open file", then try again');
  if (!isZip(file)) throw new Error('this only works with epub books');
  const zip = await JSZip.loadAsync(file);
  zip.file(PROGRESS_FILE, JSON.stringify({ app: 'typebook', v: 1, updated: b.updated || Date.now(), pos: b.pos, stats: b.stats, drafts: getDrafts(id) }));
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });  // epub rule: stored uncompressed
  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE' });
}
async function exportEpub(id) {
  try {
    if (cur && cur.meta.id === id) saveDraft();
    const blob = await buildEpub(id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = metaOf(id).title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100) + '.epub';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('epub saved with your progress inside');
  } catch (e) { console.error(e); toast(e.message); }
}

const setBlur = on => $('#words-wrap').classList.toggle('blurred', on && settings.blurText);
addEventListener('blur', () => setBlur(true));
addEventListener('focus', () => setBlur(false));
$('#words-wrap').addEventListener('click', () => { setBlur(false); window.focus(); });
addEventListener('mousemove', () => document.body.classList.remove('typing'));
addEventListener('resize', () => { layout(); });

/* ---------------- sync between devices (a private-link gist in your own GitHub account) ---------------- */

// The token stays in this browser and is only ever sent to api.github.com.
const SYNC_FILE = 'typebook-progress.json';
let sync = safeJSON(localStorage.getItem('tb.sync'), {});       // { token, gist }
let tombs = safeJSON(localStorage.getItem('tb.tombs'), {});     // deleted books: { key: time }
let syncState = '';

function bookKey(b) {   // same book = same title and same chapter lengths
  const s = (b.epubTitle || b.title) + '|' + b.chapters.map(c => c.wc).join(',');
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36);
}

async function gh(path, opts = {}) {
  const r = await fetch('https://api.github.com' + path, {
    ...opts, cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + sync.token },
  });
  if (r.status === 401) throw new Error('GitHub did not accept the token. make a new one');
  if (r.status === 403 || r.status === 404) throw new Error('the token is not allowed to use gists, or GitHub is limiting requests');
  if (!r.ok) throw new Error('GitHub answered ' + r.status);
  return r.json();
}

async function readCloud() {
  if (!sync.gist) {
    for (let p = 1; p <= 10 && !sync.gist; p++) {
      const list = await gh(`/gists?per_page=100&page=${p}`);
      sync.gist = list.find(g => g.files[SYNC_FILE])?.id;
      if (list.length < 100) break;
    }
    if (!sync.gist) return { books: {}, tombs: {} };
  }
  const f = (await gh('/gists/' + sync.gist)).files[SYNC_FILE];
  if (!f) return { books: {}, tombs: {} };
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('the saved progress file is damaged, so nothing was changed'); }
  if (d?.app !== 'typebook') throw new Error('that file is not TypeShi progress');
  return { books: d.books || {}, tombs: d.tombs || {} };
}
async function writeCloud(data) {
  const body = JSON.stringify({
    description: 'TypeShi reading progress', files: { [SYNC_FILE]: { content: JSON.stringify({ app: 'typebook', v: 1, ...data }) } },
    ...(sync.gist ? {} : { public: false }),
  });
  if (sync.gist) await gh('/gists/' + sync.gist, { method: 'PATCH', body });
  else sync.gist = (await gh('/gists', { method: 'POST', body })).id;
  localStorage.setItem('tb.sync', JSON.stringify(sync));
}

// Keep only values that make sense from a saved book.
function cleanBook(r) {
  if (!r || typeof r.title !== 'string' || !Array.isArray(r.chapters) || !r.chapters.length || r.chapters.length > 20000) return null;
  const chapters = r.chapters.map(c => ({ title: String(c?.title ?? ''), wc: Math.max(0, Math.floor(+c?.wc) || 0) }));
  const p = cleanProgress({ app: 'typebook', ...r }, chapters);
  if (!p) return null;
  return {
    title: r.title, author: String(r.author || ''), source: /^https?:\/\//.test(r.source) ? r.source : '', chapters,
    ...(typeof r.epubTitle === 'string' ? { epubTitle: r.epubTitle } : {}), progress: p,
  };
}
const packBook = b => ({
  title: b.title, author: b.author, source: b.source, epubTitle: b.epubTitle, chapters: b.chapters,
  updated: b.updated || 0, pos: b.pos, stats: b.stats, drafts: getDrafts(b.id),
});

let syncing = null;
const syncNow = () => syncing ||= doSync().finally(() => { syncing = null; });
async function doSync() {
  if (!sync.token) return;
  clearTimeout(syncTimer); syncTimer = null;
  try {
    setSync('syncing…');
    saveDraft();
    const cloud = await readCloud();
    let reopen = null;
    for (const [k, t] of Object.entries(cloud.tombs)) tombs[k] = Math.max(tombs[k] || 0, +t || 0);
    for (const [key, raw] of Object.entries(cloud.books)) {
      const r = cleanBook(raw);
      if (!r || (tombs[key] || 0) >= Math.max(r.progress.updated, 1)) continue;
      let b = library.find(x => bookKey(x) === key);
      if (!b) {
        b = { id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), title: r.title, author: r.author, source: r.source,
          chapters: r.chapters, total: r.chapters.reduce((a, c) => a + c.wc, 0), added: Date.now() };
        if (r.epubTitle) b.epubTitle = r.epubTitle;
        applyProgress(b, r.progress);
        library.push(b);
        continue;
      }
      if (!b.source && r.source) b.source = r.source;
      if (r.progress.updated > (b.updated || 0)) {
        if (cur && cur.meta.id === b.id) {
          // don't move the page while someone is typing on it
          if (T && T.lastKey && performance.now() - T.lastKey < 60000) continue;
          reopen = b.id;
          if (T) clearInterval(T.timer);
          clearTimeout(draftTimer); draftTimer = null; T = null;
        }
        applyProgress(b, r.progress);
      }
    }
    for (const b of [...library]) {
      const t = tombs[bookKey(b)];
      if (!t) continue;
      if (t < Math.max(b.updated || 0, b.added || 0)) { delete tombs[bookKey(b)]; continue; }
      if (cur && cur.meta.id === b.id) closeBook();
      await db.del(b.id);
      localStorage.removeItem(draftsKey(b.id));
      library = library.filter(x => x !== b);
    }
    saveLib(true);
    localStorage.setItem('tb.tombs', JSON.stringify(tombs));
    const books = {};
    for (const b of library) books[bookKey(b)] = packBook(b);
    if (JSON.stringify([books, tombs]) !== JSON.stringify([cloud.books, cloud.tombs])) await writeCloud({ books, tombs });
    localStorage.setItem('tb.sync', JSON.stringify(sync));
    setSync('synced ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    if (view === 'library') renderLibrary();
    if (reopen) { if (view === 'type') await openBook(reopen); else cur = null; }
    if (view === 'type' && !cur) show('library');
  } catch (e) {
    console.warn('sync failed', e);
    setSync('not synced: ' + (navigator.onLine === false ? 'you are offline' : e.message));
  }
}
function setSync(msg) { syncState = msg; const el = $('#sync-state'); if (el) el.textContent = msg; }

let syncTimer = null;
function queueSync(ms = 20000) { if (sync.token) syncTimer ||= setTimeout(() => { syncTimer = null; syncNow(); }, ms); }
document.addEventListener('visibilitychange', () => { if (sync.token) syncNow(); });
addEventListener('online', () => { if (sync.token) syncNow(); });

function renderSync() {
  $('#sync-box').innerHTML = sync.token
    ? `<div class="s-section">sync</div><div class="s-desc">your place in every book is saved to a secret gist in your GitHub account. <span id="sync-state">${esc(syncState)}</span></div>
       <div class="row"><button class="btn" data-sync="now">sync now</button><button class="btn ghost" data-sync="off">turn off on this device</button></div>`
    : `<div class="s-section">sync</div><div class="s-desc">keep your place on every device. books are not uploaded, only your progress and the words on pages you haven't finished.<br>
       1. <a href="https://github.com/settings/tokens/new?scopes=gist&description=TypeShi" target="_blank" rel="noopener">make a GitHub token</a> with only the "gist" box ticked.
       2. paste it here. do the same on your other devices. it stays in this browser. don't do this on a shared computer.</div>
       <form id="sync-form" class="row"><input id="sync-token" type="password" autocomplete="off" aria-label="GitHub token" placeholder="GitHub token" required><button class="btn">turn on sync</button></form>`;
}
$('#sync-box').addEventListener('submit', async e => {
  e.preventDefault();
  sync = { token: $('#sync-token').value.trim() };
  await syncNow();
  if (syncState.startsWith('synced')) toast('sync is on');
  else { toast(syncState); sync = {}; localStorage.removeItem('tb.sync'); }
  renderSync();
});
$('#sync-box').addEventListener('click', e => {
  const a = e.target.closest('[data-sync]')?.dataset.sync;
  if (a === 'now') syncNow();
  if (a === 'off') { sync = {}; localStorage.removeItem('tb.sync'); renderSync(); }
});

/* ---------------- phones and tablets ---------------- */

// On-screen keyboards need a text box. Its text is compared with what was there before, since many
// phone keyboards report words instead of keys.
const kb = $('#kb');
const KB_START = '    ';   // something to delete, so backspace is noticed
let kbLast = KB_START;
function kbReset() { kb.value = kbLast = KB_START; kb.setSelectionRange(4, 4); }
kb.addEventListener('focus', kbReset);
kb.addEventListener('input', e => {
  const a = Array.from(kbLast), b = Array.from(kb.value);
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  kbLast = kb.value;
  if (view === 'type' && cur && T && !T.finished) {
    for (let i = a.length; i > n; i--) backspace(false);
    for (let c of b.slice(n)) {
      if (T.finished) break;
      if (settings.normalize) c = normWord(c) || c;
      if (c === '\n') pressEnter();
      else if (c === ' ' || c === ' ') submit(true);
      else for (const x of c) typeChar(x);
    }
  }
  if (!e.isComposing && (/\s$/.test(kb.value) || kb.value.length < 4)) kbReset();
});
kb.addEventListener('compositionend', () => setTimeout(() => { if (/\s$/.test(kb.value)) kbReset(); }));
const touch = () => matchMedia('(pointer: coarse)').matches;
$('#words-wrap').addEventListener('click', () => { if (touch() && T && !T.finished) kb.focus({ preventScroll: true }); });

let touchY = null;
$('#words-wrap').addEventListener('touchstart', e => { touchY = e.touches[0].clientY; }, { passive: true });
$('#words-wrap').addEventListener('touchmove', e => {
  if (touchY === null || !T || T.finished || !T.rowH) return;
  e.preventDefault();
  const rows = Math.trunc((touchY - e.touches[0].clientY) / T.rowH);
  if (rows) { touchY -= rows * T.rowH; scrollTo(T.scroll + rows); }
}, { passive: false });
window.visualViewport?.addEventListener('resize', () => layout());

$('#touch-bar').addEventListener('mousedown', e => e.preventDefault());   // keep the keyboard open
$('#touch-bar').addEventListener('click', e => {
  const a = e.target.closest('button')?.dataset.do;
  if (!a || !T || T.finished) return;
  if (a === 'prev') prevProblem();
  else if (a === 'return') pressEnter();
  else if (a === 'line') skipLine();
  else if (a === 'para') skipParagraph();
  else if (a === 'undo') undoRestart();
  else if (a === 'restart') restartPage();
  if (touch() && T && !T.finished) kb.focus({ preventScroll: true });
});

/* ---------------- settings view ---------------- */

let settingsDirty = { text: false, render: false };

function renderSettings() {
  $('#settings-list').innerHTML = SCHEMA.map(s => {
    if (s.section) return `<div class="s-section">${esc(s.section)}</div>`;
    const v = settings[s.key];
    let ctrl = '';
    if (s.options) {
      ctrl = s.options.map(([val, lab]) =>
        `<button class="btn" aria-pressed="${val === v}" data-key="${s.key}" data-val='${esc(JSON.stringify(val))}'>${esc(lab)}</button>`).join('');
    } else if (s.type === 'number') {
      ctrl = (s.presets || []).map(x => Array.isArray(x) ? x : [x, x]).map(([p, lab]) => `<button class="btn" aria-pressed="${p === v}" data-key="${s.key}" data-val="${p}">${lab}</button>`).join('')
        + `<input type="number" data-key="${s.key}" aria-label="${esc(s.label)}" min="${s.min}" max="${s.max}" value="${esc(v)}">`;
    } else {
      ctrl = `<input type="text" data-key="${s.key}" aria-label="${esc(s.label)}" placeholder="${esc(s.placeholder || '')}" value="${esc(v)}" spellcheck="false">`;
    }
    return `<div class="setting"><div><div class="s-label">${esc(s.label)}</div>${s.desc ? `<div class="s-desc">${esc(s.desc)}</div>` : ''}</div><div class="s-ctrl">${ctrl}</div></div>`;
  }).join('');
}

function setSetting(key, val) {
  const s = SCHEMA.find(x => x.key === key);
  if (s?.type === 'number') val = clamp(Math.round(+val || DEFAULTS[key]), s.min, s.max);
  if (settings[key] === val) return;
  settings[key] = val;
  saveSettings();
  if (TEXT_KEYS.has(key)) settingsDirty.text = true;
  if (RENDER_KEYS.has(key) || key === 'caret') settingsDirty.render = true;
  applyVisual();
  renderSettings();
}

$('#settings-list').addEventListener('click', e => {
  const b = e.target.closest('button[data-key]');
  if (b) setSetting(b.dataset.key, JSON.parse(b.dataset.val));
});
$('#settings-list').addEventListener('change', e => {
  const i = e.target.closest('input[data-key]');
  if (i) setSetting(i.dataset.key, i.type === 'number' ? i.value : i.value.trim());
});
$('#reset-settings').addEventListener('click', () => {
  if (!confirm('reset all settings to defaults?')) return;
  Object.assign(settings, DEFAULTS);
  saveSettings(); applyVisual(); renderSettings();
  settingsDirty = { text: true, render: true };
});

/* ---------------- views ---------------- */

let beforeSettings = 'library';
// Escape opens settings, and Escape again goes back.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.isComposing || e.repeat || e.defaultPrevented) return;
  if (e.target.id === 'search-input' || e.target.tagName === 'SELECT') return;   // there it closes the search or the menu
  e.preventDefault();
  if (!$('#search').hidden && view === 'type') { toggleSearch(false); return; }
  const box = document.activeElement;
  if (box?.matches('#settings-list input[data-key]')) setSetting(box.dataset.key, box.type === 'number' ? box.value : box.value.trim());
  box?.blur();
  show(view === 'settings' ? beforeSettings : 'settings');
});

function show(name, skipLoad) {
  if (view === 'type' && name !== 'type') saveDraft();
  if (name === 'settings' && view !== 'settings') beforeSettings = view;
  view = name;
  for (const v of ['library', 'type', 'settings']) $('#view-' + v).hidden = v !== name;
  document.querySelectorAll('nav button').forEach(b => {
    if (b.dataset.view === (name === 'type' && cur?.meta.wotd ? 'wotd' : name)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.body.classList.remove('typing');
  if (name === 'library') renderLibrary();
  if (name === 'settings') { renderSettings(); renderSync(); }
  if (name === 'type') {
    $('#no-book').hidden = !!cur;
    $('#type-ui').hidden = !cur;
    if (cur && !skipLoad) {
      if (settingsDirty.text) { cur.cache = {}; loadPosition(cur.meta.pos.ch, cur.meta.pos.w); }
      else if (settingsDirty.render && T && !T.finished) { saveDraft(); startTest(T.page, snapshot()); }
      else layout();
    }
    settingsDirty = { text: false, render: false };
  }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-view]');
  if (!b) return;
  b.blur();
  const v = b.dataset.view;
  if (v === 'wotd') { openWotd(); return; }
  if (v === 'type' && (!cur || cur.meta.wotd)) {   // this tab is for books, the word of the day has its own
    const last = localStorage.getItem('tb.last');
    if (last && metaOf(last)) { openBook(last); return; }
    if (cur) { saveDraft(); closeBook(); }
  }
  show(v);
});

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------------- start ---------------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline mode unavailable', e));
navigator.storage?.persist?.();

(async function init() {
  applyVisual();
  renderLibrary();
  if (sync.token) await Promise.race([syncNow(), new Promise(r => setTimeout(r, 5000))]);   // get the newest place first
  const q = new URLSearchParams(location.search);
  const link = q.get('epub') || q.get('book') || q.get('url');
  if (link) {
    history.replaceState(null, '', location.pathname);
    try { const m = await addFromUrl(link); if (m) openBook(m.id); else show('library'); return; }
    catch (e) { console.error(e); setStatus(e.message, 'err'); show('library'); return; }
  }
  const last = localStorage.getItem('tb.last');
  if (last && metaOf(last)) openBook(last);
  else show('library');
})();
