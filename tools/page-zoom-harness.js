// The page scale is a viewport meta, and a viewport meta counts only inside <head>. clean.js runs at
// document start, before there is a head, so until 1.2.9 the meta was written onto <html> and stayed
// there: the three levels did nothing at all. His 1.2.6 report on the feed is the proof - pz=95 and
// inner=360, where a 379 px layout would have reported 379.
//
// The block is cut out of the real file and run against a fake document, the way the other harnesses
// here work: no device, no Facebook.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  var pzBase = 0, pzMeta = null;');
const end = src.indexOf('  // ---- like, comment, share: centred');
if (start < 0 || end < 0 || end < start) throw new Error('page-zoom block markers not found');
const block = src.slice(start, end);

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

function makeNode(tag) {
  return {
    tagName: tag.toUpperCase(), children: [], parentElement: null, isConnected: true,
    _attrs: {},
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    appendChild(c) {
      if (c.parentElement) {
        const i = c.parentElement.children.indexOf(c);
        if (i >= 0) c.parentElement.children.splice(i, 1);
      }
      c.parentElement = this; this.children.push(c); return c;
    },
  };
}

// A document that starts with no head (document start) and gets one later, like the real parser.
function world(cfg, opts) {
  opts = opts || {};
  const docEl = makeNode('html');
  docEl.style = { zoom: '', setProperty() {} };
  const head = opts.noHead ? null : makeNode('head');
  const doc = {
    documentElement: docEl,
    head,
    _listeners: {},
    _metas: [],
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    createElement(tag) { const n = makeNode(tag); if (tag === 'meta') this._metas.push(n); return n; },
    querySelector(sel) {
      if (sel !== 'meta[name="viewport"]') return null;
      return this._metas.find((m) => m.isConnected && m.getAttribute('name') === 'viewport') || null;
    },
  };
  const win = { visualViewport: { scale: opts.scale == null ? 1 : opts.scale }, screen: { width: 1080 } };
  const state = { innerWidth: opts.innerWidth == null ? 360 : opts.innerWidth, pads: 0 };
  const body = 'var innerWidth = __iw();\n' +
    'function shellPad() { __pad(); }\n' +
    block + '\nreturn { zoom: pageZoom, meta: function () { return pzMeta; }, base: function () { return pzBase; } };';
  const fn = new Function('window', 'document', 'C', '__iw', '__pad', 'devicePixelRatio', body);
  const api = fn(win, doc, cfg, () => state.innerWidth, () => { state.pads++; }, 3);
  return { api, doc, docEl, state };
}

// 1. Document start: no head yet. The meta must not be left outside the head for the page's life.
{
  const w = world({ pz: 90 }, { noHead: true, innerWidth: 360 });
  w.api.zoom();
  const first = w.api.meta();
  check('at document start the meta is created', !!first, String(first && first.tagName));
  check('and it asks for the wider layout', first && first.getAttribute('content') === 'width=400',
    first && first.getAttribute('content'));
  // The parser now makes the head, and the next pass must put it there - that is where the browser
  // reads it.
  w.doc.head = makeNode('head');
  w.api.zoom();
  check('once the head exists the meta is moved into it', w.api.meta().parentElement === w.doc.head,
    String(w.api.meta().parentElement && w.api.meta().parentElement.tagName));
  check('and the head holds it, not the document element',
    w.docEl.children.indexOf(w.api.meta()) < 0 && w.doc.head.children.indexOf(w.api.meta()) === 0,
    'html=' + w.docEl.children.length + ' head=' + w.doc.head.children.length);
  check('one meta, not a second one', w.doc._metas.length === 1, 'metas=' + w.doc._metas.length);
}

// 2. A page whose head is already there: the meta goes straight in, and a second pass writes nothing.
{
  const w = world({ pz: 90 }, { innerWidth: 360 });
  w.api.zoom();
  const m = w.api.meta();
  check('with a head the meta lands in it', m.parentElement === w.doc.head,
    String(m.parentElement && m.parentElement.tagName));
  const content = m.getAttribute('content');
  let writes = 0;
  const set = m.setAttribute.bind(m);
  m.setAttribute = (k, v) => { if (k === 'content') writes++; set(k, v); };
  w.api.zoom(); w.api.zoom();
  check('a steady pass rewrites nothing', writes === 0, 'writes=' + writes);
  check('and the value is unchanged', m.getAttribute('content') === content, m.getAttribute('content'));
}

// 3. The levels: 100 is the device's own width, below it the layout gets wider than the screen.
{
  const a = world({ pz: 100 }, { innerWidth: 360 });
  a.api.zoom();
  check('100% asks for the device width', a.api.meta().getAttribute('content') === 'width=device-width, initial-scale=1',
    a.api.meta().getAttribute('content'));
  const b = world({ pz: 95 }, { innerWidth: 360 });
  b.api.zoom();
  check('95% asks for a 379 px layout, and lets Chromium fit it', b.api.meta().getAttribute('content') === 'width=379',
    b.api.meta().getAttribute('content'));
}

// 4. The base width is the screen's own, read once. A document that is already scaled (the second
//    pass, after the browser has fitted 400 px into 360) must not read the scaled width back and
//    walk the layout wider on every pass.
{
  const w = world({ pz: 90 }, { innerWidth: 360 });
  w.api.zoom();
  check('the base is the screen width', w.api.base() === 360, 'base=' + w.api.base());
  w.state.innerWidth = 400;               // what innerWidth reports once the page scale is on
  w.api.zoom();
  check('a scaled document does not move the base', w.api.base() === 360, 'base=' + w.api.base());
  check('and the viewport is not widened again', w.api.meta().getAttribute('content') === 'width=400',
    w.api.meta().getAttribute('content'));
}

// 4b. A document that is already scaled when the pass runs: innerWidth is the layout width, so the
//     screen itself gives the base. Without this the levels would quietly do nothing on a page that
//     carries a viewport of its own.
{
  const w = world({ pz: 90 }, { innerWidth: 400, scale: 0.9 });
  w.api.zoom();
  check('a scaled document takes the base from the screen', w.api.base() === 360, 'base=' + w.api.base());
  check('and the viewport it asks for is the screen width, not the scaled layout',
    w.api.meta().getAttribute('content') === 'width=400', w.api.meta().getAttribute('content'));
}

// 4c. A WebView that lays the page out at its own 980 px default: that is not the screen, and taking
//     it as the base would ask for a 1089 px layout - a page at a third of its size.
{
  const w = world({ pz: 90 }, { innerWidth: 980 });
  w.api.zoom();
  check('a 980 px default layout is not taken for the screen', w.api.base() === 360, 'base=' + w.api.base());
  check('so the layout asked for is the screen scaled', w.api.meta().getAttribute('content') === 'width=400',
    w.api.meta().getAttribute('content'));
}

// 5. A document that still carries the old CSS zoom from an earlier build: it is cleared, so the two
//    scalings can never be on at once.
{
  const w = world({ pz: 90 }, { innerWidth: 360 });
  w.docEl.style.zoom = '0.93';
  w.api.zoom();
  check('the old style zoom is cleared', w.docEl.style.zoom === '', JSON.stringify(w.docEl.style.zoom));
}

// 6. The pass that puts the meta in the head runs on its own: the app cannot be relied on to call
//    again at the right moment.
{
  const w = world({ pz: 90 }, { noHead: true, innerWidth: 360 });
  w.api.zoom();
  const fns = w.doc._listeners['readystatechange'] || [];
  check('a readystatechange pass is installed', fns.length > 0, 'listeners=' + fns.length);
  w.doc.head = makeNode('head');
  fns.forEach((f) => f());
  check('and it is what moves the meta into the head', w.api.meta().parentElement === w.doc.head,
    String(w.api.meta().parentElement && w.api.meta().parentElement.tagName));
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
