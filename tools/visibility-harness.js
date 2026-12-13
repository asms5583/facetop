// Harness for the "coming back must not refresh the feed" block of clean.js: a fake DOM with a
// real capture phase, and a stand-in for the page's own visibilitychange handler.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  // ---------- the app coming back must not refresh the feed');
const end = src.indexOf('  // Tap probe (passive)');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);

// A document whose hidden/visibilityState live on the prototype, the way a browser's do.
function makeDocument() {
  class Doc {
    constructor() { this._hidden = false; }
    get hidden() { return this._hidden; }
    get visibilityState() { return this._hidden ? 'hidden' : 'visible'; }
  }
  return { doc: new Doc(), Doc };
}

function makeWorld(cfg) {
  const { doc, Doc } = makeDocument();
  const cap = {};      // our capture listeners on window
  const page = {};     // the page's own listeners (document/target phase)
  const win = {
    addEventListener(n, f, isCap) {
      if (!isCap) throw new Error('clean.js must listen in the capture phase: ' + n);
      (cap[n] = cap[n] || []).push(f);
    },
  };
  const world = { doc, win, cap, page, cfg };
  world.on = function (name, fn) { (page[name] = page[name] || []).push(fn); };
  // One event, propagation order: window capture first, then the page's own handlers.
  world.fire = function (name, hidden) {
    doc._hidden = hidden;
    const ev = { type: name, stopped: false, stopImmediatePropagation() { this.stopped = true; } };
    (cap[name] || []).forEach((f) => { if (!ev.stopped) f(ev); });
    if (ev.stopped) return ev;
    (page[name] || []).forEach((f) => f(ev));
    return ev;
  };
  const fn = new Function('window', 'document', 'C', 'Document', block + '\n;return window;');
  world.api = fn(win, doc, cfg, Doc);
  return world;
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// 1. Default (no setting saved) keeps the page from learning it was hidden.
{
  const w = makeWorld({});
  let seen = 0;
  w.on('visibilitychange', () => seen++);
  w.fire('visibilitychange', true);
  check('the page never sees the app go away', seen === 0, 'page handlers=' + seen);
  check('our own code still knows the page is hidden', w.api.__fbcVis().hidden === true,
    JSON.stringify(w.api.__fbcVis()));
  check('the page is told it is visible', w.doc.hidden === false && w.doc.visibilityState === 'visible',
    w.doc.hidden + '/' + w.doc.visibilityState);
  check('the block counts what it stopped', w.api.__fbcVis().blocked === 1);
  w.fire('visibilitychange', false);
  check('coming back is not announced either', seen === 0);
  check('and the real state is visible again', w.api.__fbcVis().hidden === false);
}

// 2. freeze/resume are stopped too, and each one is counted.
{
  const w = makeWorld({});
  let seen = 0;
  w.on('freeze', () => seen++);
  w.on('resume', () => seen++);
  w.fire('freeze', true);
  w.fire('resume', false);
  check('freeze and resume are stopped as well', seen === 0, 'page handlers=' + seen);
  check('both were counted', w.api.__fbcVis().blocked === 2);
}

// 3. Turning the setting off gives the page its events back.
{
  const w = makeWorld({ noreload: false });
  let seen = 0;
  w.on('visibilitychange', () => seen++);
  w.fire('visibilitychange', true);
  check('setting off: the page sees it', seen === 1);
  check('setting off: nothing is stopped', w.api.__fbcVis().blocked === 0);
  check('setting off: the page reads hidden', w.doc.hidden === true);
}

// 4. The tick still pauses in the background: it must read the real state, not the page's view.
{
  check('the tick consults the real visibility',
    /setInterval\(function \(\) \{\s*if \(pageHidden\(\)\) return;/.test(src));
  check('no tick reads the page-visible flag any more',
    !/setInterval\(function \(\) \{\s*if \(document\.hidden\) return;/.test(src));
}

// 5. The report line carries the switch and the count.
{
  check('the measure line reports noreload/vis',
    src.indexOf("' noreload=' + (C.noreload !== false ? 1 : 0) + '/vis=' + visBlocked") > 0);
}

const bad = results.filter((r) => !r.ok).length;
console.log('\n' + (results.length - bad) + '/' + results.length + ' passed');
process.exit(bad ? 1 : 0);
