// The page scale is a viewport meta, and only the FIRST viewport meta in the document is read.
// 1.3.0 created its meta at document start (where there is no head, so it hung off <html> and was
// not read) and moved it into the head behind Facebook's own, so the page's `width=device-width`
// was the one the browser used and the levels still did nothing. This build takes the page's meta
// over, and lays the page out at the width it actually needs so nothing runs off the screen.
//
// The block is cut out of the real file and run against a fake document, the way the other harnesses
// here work: no device, no Facebook.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  var pzBase = 0, pzMeta = null');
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
    tagName: tag.toUpperCase(), children: [], parentElement: null, isConnected: true, firstChild: null,
    _attrs: {}, _onContent: null,
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; },
    setAttribute(k, v) {
      this._attrs[k] = String(v);
      if (k === 'content' && this._onContent) this._onContent(String(v));
    },
    appendChild(c) {
      if (c.parentElement) c.parentElement.removeChild(c);
      c.parentElement = this; this.children.push(c); this.firstChild = this.children[0]; return c;
    },
    insertBefore(c, ref) {
      if (c.parentElement) c.parentElement.removeChild(c);
      const i = this.children.indexOf(ref);
      if (i < 0) { this.children.push(c); } else { this.children.splice(i, 0, c); }
      c.parentElement = this; this.firstChild = this.children[0]; return c;
    },
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
      c.parentElement = null; this.firstChild = this.children[0] || null; return c;
    },
    querySelectorAll(sel) {
      if (sel !== 'meta[name="viewport"]') return [];
      return this.children.filter((c) => c.getAttribute && c.getAttribute('name') === 'viewport');
    },
  };
}

// A document whose head already holds Facebook's own viewport meta, and whose layout follows the
// meta: setting width=N is what makes innerWidth N, the way Chromium re-lays the page out.
function world(cfg, opts) {
  opts = opts || {};
  const docEl = makeNode('html');
  docEl.style = { zoom: '', setProperty() {} };
  docEl.scrollWidth = opts.need == null ? 360 : opts.need;
  const head = opts.noHead ? null : makeNode('head');
  const doc = {
    documentElement: docEl,
    head,
    body: { scrollWidth: opts.need == null ? 360 : opts.need },
    _listeners: {},
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    createElement(tag) { const n = makeNode(tag); n._onContent = onContent; return n; },
    querySelectorAll(sel) {
      if (sel === 'meta[name="viewport"]') {
        return (doc.head ? doc.head.children : []).filter((c) => c.getAttribute && c.getAttribute('name') === 'viewport');
      }
      // The bounded element scan: blocks laid out wider than the document reports, the way a column
      // inside an overflow:hidden wrapper is.
      if (sel.indexOf('div,article') === 0 || sel.indexOf('div,section') === 0) {
        return (opts.blocks || []).map((b) => ({
          scrollWidth: b.w,
          __fixed: !!b.fixed,
          getBoundingClientRect() {
            const left = b.left == null ? Math.round((state.innerWidth - b.w) / 2) : b.left;
            return { width: b.w, height: b.h, left: left, right: left + b.w };
          },
        }));
      }
      return [];
    },
    querySelector(sel) {
      // The feed: its own column is what the fit must use (2026-12-26), so the fake page carries one
      // when the case says so.
      if (sel === '[role="feed"]') {
        if (opts.feed == null) return null;
        return {
          scrollWidth: opts.feed,
          getBoundingClientRect() { return { width: opts.feed, height: 900, left: 0, right: opts.feed }; },
          querySelectorAll(q) {
            if (q !== '[role="article"]') return [];
            return (opts.articles || []).map((aw) => ({
              getBoundingClientRect() { return { width: aw, height: 400, left: 0, right: aw }; },
            }));
          },
        };
      }
      const l = this.querySelectorAll(sel);
      return l.length ? l[0] : null;
    },
  };
  const state = { innerWidth: opts.innerWidth == null ? 360 : opts.innerWidth, writes: 0 };
  // Setting width=N re-lays the page out at N, exactly as the browser would.
  function onContent(v) {
    state.writes++;
    const m = /(?:^|,)\s*width=(\d+)/.exec(v);
    if (m) state.innerWidth = parseInt(m[1], 10);
    else if (/width=device-width/.test(v)) state.innerWidth = opts.device || 360;
    if (opts.needAfter != null) { docEl.scrollWidth = opts.needAfter; doc.body.scrollWidth = opts.needAfter; }
  }
  if (head && opts.facebookMeta !== false) {
    const fb = makeNode('meta');
    fb._attrs.name = 'viewport';
    fb._attrs.content = 'width=device-width, initial-scale=1';
    head.appendChild(fb);
  }
  const win = { visualViewport: { scale: opts.scale == null ? 1 : opts.scale }, screen: { width: opts.screenWidth == null ? 1080 : opts.screenWidth } };
  const loc = { pathname: opts.path || '/' };
  const body = 'var innerWidth = __iw();\n' +
    'function shellPad() { __pad(); }\n' +
    'function getComputedStyle(el) { return { position: (el && el.__fixed) ? "fixed" : "static" }; }\n' +
    'var __reel = false; function onReelPath() { return __reel; } function onVideoPage() { return false; }\n' +
    block + '\nreturn { zoom: function () { innerWidth = __iw(); pageZoom(); }, meta: function () { return pzMeta; }, base: function () { return pzBase; },' +
    ' w: function () { return pzW; }, nat: function () { return pzNat; }, set: function () { return pzSet; },' +
    ' reel: function (on) { __reel = !!on; } };';
  const fn = new Function('window', 'document', 'C', '__iw', '__pad', 'devicePixelRatio', 'location', body);
  const api = fn(win, doc, cfg, () => state.innerWidth, () => {}, 3, loc);
  return { api, doc, docEl, state, head, loc, opts };
}

// 1. Document start: no head yet. Nothing must throw, and nothing may be left where the browser
//    cannot read it once the head exists.
{
  const w = world({ pz: 100 }, { noHead: true, need: 500 });
  w.api.zoom();
  check('at document start with no head, the pass is harmless', w.api.set() === 0, 'set=' + w.api.set());
  w.doc.head = makeNode('head');
  const fb = makeNode('meta');
  fb._attrs.name = 'viewport';
  fb._attrs.content = 'width=device-width, initial-scale=1';
  w.doc.head.appendChild(fb);
  w.api.zoom();
  const m = w.api.meta();
  check('once the head exists our meta is the first child of the head',
    !!m && w.doc.head.children[0] === m, m ? String(w.doc.head.children.indexOf(m)) : 'no meta');
  check('and the page\'s own meta is gone, so ours is the only one read',
    w.doc.head.querySelectorAll('meta[name="viewport"]').length === 1,
    'metas=' + w.doc.head.querySelectorAll('meta[name="viewport"]').length);
}

// 2. A page that already fits: the change is inert. Same meta content Facebook wrote.
{
  const w = world({ pz: 100 }, { need: 360 });
  w.api.zoom();
  const m = w.api.meta();
  check('a page that fits is laid out at the device width', m && m.getAttribute('content') === 'width=device-width, initial-scale=1',
    m && m.getAttribute('content'));
}

// 3. The crop: the page needs 500 and the screen is 360. The layout is widened to 500 so the
//    browser fits it, which is what stops everything past the screen edge from being cut.
{
  const w = world({ pz: 100 }, { need: 500 });
  w.api.zoom();
  const m = w.api.meta();
  check('a page wider than the screen is laid out at the width it needs',
    m && m.getAttribute('content') === 'width=500, initial-scale=0.72', m && m.getAttribute('content'));
  const before = w.state.writes;
  w.api.zoom();
  w.api.zoom();
  check('and it is written once, not on every pass', w.state.writes === before, 'writes=' + w.state.writes);
}

// 4. The level still works when the content is narrower than it asks for: pz 90 lays the page out
//    at 400 so it is drawn at 90%.
{
  const w = world({ pz: 90 }, { need: 360 });
  w.api.zoom();
  const m = w.api.meta();
  check('pz=90 on a fitting page asks for a wider layout', m && m.getAttribute('content') === 'width=400, initial-scale=0.9',
    m && m.getAttribute('content'));
}

// 5. Never narrower than the device, and never wider than the cap.
{
  const w = world({ pz: 100 }, { need: 300 });
  w.api.zoom();
  check('the layout is never narrower than the screen', w.api.w() === 360, 'w=' + w.api.w());
  const w2 = world({ pz: 100 }, { need: 2000 });
  w2.api.zoom();
  check('one stray wide element cannot shrink the page to nothing',
    w2.api.w() === Math.round(360 / 0.65), 'w=' + w2.api.w());
}

// 6. No oscillation: once the page is widened, later passes keep the same width and write nothing.
//    (The layout is now 500, so innerWidth is 500 and the widest block is 500 - the number cannot
//    fall back on its own, which is exactly what stops the scale from flickering.)
{
  const w = world({ pz: 100 }, { need: 500 });
  w.api.zoom();
  const first = w.api.w();
  const writes = w.state.writes;
  w.api.zoom(); w.api.zoom(); w.api.zoom();
  check('the widened width is stable across passes', w.api.w() === first && first === 500, 'w=' + w.api.w());
  check('and the meta is not rewritten once it is right', w.state.writes === writes, 'writes=' + w.state.writes);
}

// 7. The 1.3.1 bug, exactly: a desktop column wider than the phone, clipped by an overflow:hidden
//    wrapper, so scrollWidth reports the phone's width. The widest laid-out block has to be measured
//    or nothing changes.
{
  const w = world({ pz: 100 }, { need: 360, blocks: [{ w: 500, h: 430 }] });
  w.api.zoom();
  const m = w.api.meta();
  check('a column hidden behind an overflow:hidden wrapper still widens the page',
    m && m.getAttribute('content') === 'width=500, initial-scale=0.72', m && m.getAttribute('content'));
}

// 8. A wide hairline is not a reason to shrink the page.
{
  const w = world({ pz: 100 }, { need: 360, blocks: [{ w: 700, h: 1 }] });
  w.api.zoom();
  check('a wide divider does not shrink the page', w.api.w() === 360, 'w=' + w.api.w());
}

// 9. The scan is bounded: a page that keeps asking for more does not scan on every pass.
{
  const w = world({ pz: 100 }, { need: 360, blocks: [{ w: 500, h: 430 }] });
  w.api.zoom();
  const first = w.api.w();
  check('the scan finds the column on the first pass', first === 500, 'w=' + first);
}

// 10. His 1.3.1 report, exactly: pzw=980 with inner=360. At document start a WebView reports no
//     screen width and Chromium's 980 px wide-viewport default, and 1.3.1 took that 980 as the phone.
//     Nothing may be written from a base it cannot trust.
{
  const w = world({ pz: 100 }, { innerWidth: 980, screenWidth: 0, need: 980, blocks: [] });
  w.api.zoom();
  check('the 980 px default is not taken as the phone', w.api.base() === 0, 'base=' + w.api.base());
  check('and nothing is written from it', w.api.set() === 0 && w.api.meta() === null, 'set=' + w.api.set());
  // The page lays out at the phone's width on the next pass: now the base is real.
  w.state.innerWidth = 360;
  w.docEl.scrollWidth = 360; w.doc.body.scrollWidth = 360;
  w.api.zoom();
  check('once the layout is the phone\'s own, the base is that width', w.api.base() === 360, 'base=' + w.api.base());
}

// 11. The feed's own numbers: a 500 px column clipped inside a 360 px document (cut=1 in his report).
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 500, h: 500 }] });
  w.api.zoom();
  check('the feed column widens the page to 500', w.api.w() === 500, 'w=' + w.api.w());
}

// 12. A block parked off to the side is not an overflow.
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 700, h: 500, left: 5000 }] });
  w.api.zoom();
  check('an off-screen block does not widen the page', w.api.w() === 360, 'w=' + w.api.w());
}

// 13. The scale is written out: an Android WebView does not fit a wide layout by itself, so a width
//     with no initial-scale is a page drawn at 100% - bigger and more cut, his 1.3.3 report.
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 500, h: 500 }] });
  w.api.zoom();
  const c = w.api.meta().getAttribute('content');
  check('the meta carries the scale, not only the width', /initial-scale=0\.72/.test(c), c);
}

// 14. Writes are damped: at most three per document, and none for a change under 24 px.
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 500, h: 500 }] });
  w.api.zoom();
  check('the first write happens', w.state.writes === 1, 'writes=' + w.state.writes);
  // A block 8 px wider than what was written: under the threshold, nothing is written.
  w.docEl.scrollWidth = 508; w.doc.body.scrollWidth = 508;
  w.state.innerWidth = 500;
  w.api.zoom();
  check('a change under 24 px is not written', w.state.writes === 1, 'writes=' + w.state.writes);
}

// 15. A reel or a video page is one full-screen player: the page keeps the phone's width there.
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 700, h: 900 }] });
  w.api.reel(true);
  w.api.zoom();
  check('a reel page is not widened', w.api.w() === 360, 'w=' + w.api.w());
}

// 16. The floor: no page is ever drawn below 65% of the screen.
{
  const w = world({ pz: 100 }, { innerWidth: 360, need: 360, blocks: [{ w: 700, h: 900 }] });
  w.api.zoom();
  check('a very wide page stops at the 65% floor', w.api.w() === Math.round(360 / 0.65), 'w=' + w.api.w());
}

// 20. The feed is fitted to its own column, not to the widest block anywhere on the page. His
//     2026-12-26 report: the fit was taking 760 on a 360 screen, so the posts were tiny and the
//     column was still cut.
{
  const w = world({ pz: 100 }, { need: 360, feed: 500, articles: [500], blocks: [{ w: 760, h: 600 }] });
  w.api.zoom();
  const m = w.api.meta();
  check('the feed is laid out at its own column, not at the widest block on the page',
    m && m.getAttribute('content') === 'width=500, initial-scale=0.72', m && m.getAttribute('content'));
}

// 21. A fixed panel wider than the 65% floor is fitted on its own width. His screenshot: the floor
//     fitted the page to 554 while the panel is laid out for 760, its rows re-wrapped, and the last
//     ones were cut with no way to scroll to them.
{
  const w = world({ pz: 100 }, { need: 360, blocks: [{ w: 760, h: 1200, fixed: true }] });
  w.api.zoom();
  const m = w.api.meta();
  const want = 'width=760, initial-scale=' + Math.round((360 / 760) * 1000) / 1000;
  check('a fixed panel is fitted to its own width, floor or not',
    m && m.getAttribute('content') === want, m && m.getAttribute('content'));
}

// 22. The write budget is per ROUTE, not per document. Facebook navigates inside one document, so a
//     budget spent on the feed used to freeze the fit for every route after it - his 2026-12-26
//     report: «لما بدخل المحفوظ وارجع» the posts are cut again.
{
  const o = { need: 360, feed: 400, articles: [400], blocks: [], path: '/' };
  const w = world({ pz: 100 }, o);
  w.api.zoom();
  // Spend the document's whole write budget the way a real session does - three routes, each a
  // little wider - so the next route has no write left unless the budget is per route.
  o.feed = 450; o.articles = [450]; w.api.zoom();
  o.feed = 500; o.articles = [500]; w.api.zoom();
  check('the budget is spent on the routes before it', w.api.set() === 3, 'set=' + w.api.set() + ' w=' + w.api.w());
  // The same document, a new address: no feed, and a wide block where the feed used to be.
  w.loc.pathname = '/saved';
  o.feed = null; o.articles = []; o.blocks.push({ w: 760, h: 900 });
  w.api.zoom(); w.api.zoom();
  check('a new route is measured again instead of keeping the old width',
    w.api.w() === Math.round(360 / 0.65), 'w=' + w.api.w());
}

const pass = results.filter(Boolean).length;
console.log('\n' + pass + '/' + results.length + ' checks');
process.exit(pass === results.length ? 0 : 1);
