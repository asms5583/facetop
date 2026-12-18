// clean.js is installed as a document-start script from 1.10.1: it now runs before the page has a
// head or a body, and on an older WebView before the document element exists at all. That is the
// riskiest change in the build, so it is run here against a fake document that has none of those,
// and the pass has to either boot cleanly or wait - never throw, because a throw at document start
// leaves the page with no rules at all.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

function fakeEl(tag) {
  const props = {};
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    __props: props,
    children: [],
    parentElement: null,
    isConnected: true,
    style: {
      cssText: '', zoom: '',
      setProperty(k, v) { props[k] = v; },
      getPropertyValue(k) { return props[k] || ''; },
      removeProperty(k) { delete props[k]; },
    },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
    removeChild(c) { return c; },
    setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null, querySelectorAll: () => [],
    closest: () => null, contains: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }),
    getClientRects: () => [],
    focus() {}, blur() {}, click() {},
  };
  return el;
}

function makeEnv(opts) {
  const created = [];
  const listeners = {};
  const timers = [];
  const doc = {
    readyState: 'loading',
    documentElement: opts.documentElement === false ? null : fakeEl('html'),
    head: opts.head ? fakeEl('head') : null,
    body: opts.body ? fakeEl('body') : null,
    createElement: (t) => { const e = fakeEl(t); created.push(e); return e; },
    createTextNode: () => fakeEl('text'),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    elementFromPoint: () => null,
    addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
    removeEventListener: () => {},
    fullscreenElement: null,
    visibilityState: 'visible',
    hidden: false,
    cookie: '',
    documentElementStyle: null,
  };
  const win = {
    __fbcCfg: { ads: true, sugg: true, reels: true, stranger: true, stories: true, bold: true, fit: true, pz: 75 },
    addEventListener: () => {}, removeEventListener: () => {},
    performance: { now: () => 0 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: () => ({ position: 'static', objectFit: 'contain' }),
    requestAnimationFrame: (f) => 0,
    scrollTo() {}, scrollBy() {},
  };
  win.self = win; win.top = opts.iframe ? { __other: true } : win;
  return { doc, win, created, listeners, timers };
}

function run(env) {
  const MO = function (cb) { this.observe = () => {}; this.disconnect = () => {}; this.takeRecords = () => []; };
  const IO = function (cb) { this.observe = () => {}; this.unobserve = () => {}; this.disconnect = () => {}; };
  const f = new Function('window', 'document', 'MutationObserver', 'IntersectionObserver',
    'getComputedStyle', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval',
    'location', 'innerWidth', 'innerHeight', 'navigator', 'screen', 'performance', 'NodeFilter', 'fetch',
    src);
  f(env.win, env.doc, MO, IO, () => ({ position: 'static', objectFit: 'contain' }),
    (fn) => 0, (fn) => 0, () => {}, () => {},
    { pathname: '/', href: 'https://www.facebook.com/', search: '', host: 'www.facebook.com' },
    360, 735, { userAgent: 'x', language: 'ar' }, { width: 360, height: 735 }, { now: () => 0 },
    { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }, () => Promise.resolve({}));
}

// 1. The real document-start moment: documentElement exists, no head, no body.
{
  const env = makeEnv({ head: false, body: false });
  let threw = null;
  try { run(env); } catch (e) { threw = e; }
  check('document start with no head and no body does not throw', !threw, threw ? threw.message : '');
  check('and it boots (the once-only flag is set)', env.win.__fbc5 === true, '__fbc5=' + env.win.__fbc5);
  const style = env.created.filter((e) => e.tagName === 'STYLE')[0];
  check('the stylesheet is created and attached to the document element', !!style && style.parentElement === env.doc.documentElement,
    style ? 'parent=' + (style.parentElement && style.parentElement.tagName) : 'no style');
  check('the stylesheet carries the touch-action and text-size rules',
    !!style && /touch-action:manipulation/.test(style.textContent || '') && /text-size-adjust:none/.test(style.textContent || ''),
    style ? (style.textContent || '').slice(0, 60) : '');
}

// 2. An older WebView: no document element yet. It must wait, then boot when one appears.
{
  const env = makeEnv({ documentElement: false, head: false, body: false });
  let threw = null;
  try { run(env); } catch (e) { threw = e; }
  check('no document element yet does not throw', !threw, threw ? threw.message : '');
  check('and it does not boot on nothing', env.win.__fbc5 !== true, '__fbc5=' + env.win.__fbc5);
  const handlers = env.listeners['readystatechange'] || [];
  check('it asked to be woken when the document exists', handlers.length === 1, 'handlers=' + handlers.length);
  env.doc.documentElement = fakeEl('html');
  let threw2 = null;
  try { handlers.forEach((h) => h()); } catch (e) { threw2 = e; }
  check('the wake-up boots it', env.win.__fbc5 === true, threw2 ? threw2.message : '__fbc5=' + env.win.__fbc5);
}

// 3. An iframe on the same origin: installed there too, and it must do nothing at all.
{
  const env = makeEnv({ head: true, body: true, iframe: true });
  let threw = null;
  try { run(env); } catch (e) { threw = e; }
  check('an iframe does not throw', !threw, threw ? threw.message : '');
  check('an iframe runs no pass', env.win.__fbc5 !== true, '__fbc5=' + env.win.__fbc5);
  check('an iframe gets no stylesheet', env.created.filter((e) => e.tagName === 'STYLE').length === 0,
    'styles=' + env.created.filter((e) => e.tagName === 'STYLE').length);
}

// 4. Installed twice (a settings change re-registers, then the page loads): one pass, one stylesheet.
{
  const env = makeEnv({ head: true, body: true });
  run(env);
  const first = env.created.filter((e) => e.tagName === 'STYLE').length;
  let threw = null;
  try { run(env); } catch (e) { threw = e; }
  const second = env.created.filter((e) => e.tagName === 'STYLE').length;
  check('a second install is a no-op', !threw && first === 1 && second === 1, 'styles=' + first + '->' + second);
}

// 5. No config at all (a registration that somehow lost its prefix): every rule is off, but the pass
// still runs and still cannot throw - the zoom and text-size rules are unconditional.
{
  const env = makeEnv({ head: false, body: false });
  delete env.win.__fbcCfg;
  let threw = null;
  try { run(env); } catch (e) { threw = e; }
  const style = env.created.filter((e) => e.tagName === 'STYLE')[0];
  check('no config does not throw', !threw, threw ? threw.message : '');
  check('no config still installs the unconditional stylesheet',
    !!style && /touch-action:manipulation/.test(style.textContent || ''), style ? 'yes' : 'no style');
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
