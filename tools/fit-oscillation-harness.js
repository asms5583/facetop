// The profile-video page: a /reel/ path whose player is NOT the reels player. Facebook rebuilds its
// player after every write, so the per-element flags never survive and the width fit re-applies on
// every tick - the picture zoomed in and out over and over, which is what he filmed on 8 December.
// This harness models that page and checks the page-level breaker: it must stop the writes and let a
// real navigation re-arm it.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');

function cut(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error('unbalanced ' + name);
}
function block(from, toFn) {
  const start = src.indexOf(from);
  if (start < 0) throw new Error('missing block ' + from);
  const end = src.indexOf('function ' + toFn + '(');
  const close = src.indexOf('}', end);
  return src.slice(start, close + 1);
}

const breaker = block('var fitSeen = null', 'fitState');
const body = breaker + '\n' + cut('undoFit') + '\n' + cut('rightEdge') + '\n' + cut('fitReels') +
  '\nreturn { fitReels: fitReels, fitState: fitState };';
const make = new Function('C', 'document', 'onReelPath', 'fbcHomePath', 'innerWidth', 'innerHeight', 'location', body);

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// One player: pk (the child holding the video) and the rail beside it, inside a box. A write to pk's
// zoom or the box's transform is recorded; "rebuild" throws the element away and Facebook hands back
// a fresh one at Facebook's own size, which is what the phone does on this page.
function player(opts) {
  // PZ is the PAGE zoom: boxLeft/pkW/railW are given in screen px, and a transform written by the code
  // is a page-space value, so it lands on screen multiplied by PZ - exactly like the real page.
  const PZ = opts.pz || 1;
  const p = { zoom: 1, dx: 0, boxLeft: opts.boxLeft, pkW: opts.pkW, railW: opts.railW, writes: [], pz: PZ };
  const style = {
    set zoom(v) { p.zoom = v === '' ? 1 : parseFloat(v); p.writes.push('zoom=' + (v === '' ? '""' : v)); },
    get zoom() { return p.zoom === 1 ? '' : String(p.zoom); },
    set transform(v) { const m = /translateX\((-?\d+)px\)/.exec(v || ''); p.dx = m ? parseInt(m[1], 10) : 0; p.writes.push('transform'); },
    get transform() { return p.dx ? 'translateX(' + p.dx + 'px)' : ''; },
    set flexShrink(v) {},
    set width(v) { p.writes.push('width=' + v); },
    setProperty(k, v) { p.writes.push(k + '=' + v); },
  };
  function build() {
    const pk = { style: style };
    const rail = { contains: () => false, getBoundingClientRect: () => {
      const left = p.boxLeft + p.dx * PZ + p.pkW * p.zoom;
      return { left, width: p.railW, right: left + p.railW };
    } };
    pk.getBoundingClientRect = () => {
      const left = p.boxLeft + p.dx * PZ, w = p.pkW * p.zoom;
      return { left, width: w, right: left + w, height: 256 * p.zoom * PZ };
    };
    const box = { children: [pk, rail], style: style };
    box.getBoundingClientRect = () => {
      const left = p.boxLeft + p.dx * PZ, w = p.pkW * p.zoom + p.railW;
      return { left, width: w, right: left + w, height: 400 };
    };
    const v = { __fbcWhy: '', getBoundingClientRect: () => ({ width: opts.elW || 144, height: opts.elH || 256 }),
      videoWidth: opts.vw || 0, videoHeight: opts.vh || 0 };
    v.parentElement = box;
    pk.contains = (el) => el === v;
    p.v = v; p.pk = pk; p.box = box;
  }
  build();
  // A fresh element and Facebook's own size again: our write is gone with the old element.
  p.rebuild = () => { p.zoom = 1; p.dx = 0; build(); };
  return p;
}

function world(p, loc) {
  const doc = {
    querySelectorAll: (sel) => (sel === 'video' ? [p.v] : []),
    documentElement: { style: { zoom: p.pz === 1 ? '' : String(p.pz) } },
  };
  const fns = make({ fit: true }, doc, () => true, () => false, 360, 735, loc, () => {}, (box) => {
    let m = 0;
    for (let i = 0; i < box.children.length; i++) m = Math.max(m, box.children[i].getBoundingClientRect().right);
    return m;
  });
  return fns;
}

// A. The reported page: rebuilt after every write, so the fit applies again and again.
{
  const loc = { pathname: '/reel/1234567890', search: '' };
  const p = player({ boxLeft: 0, pkW: 200, railW: 100 });
  const fns = world(p, loc);
  fns.fitReels();
  check('the first tick fits the player', p.writes.length > 0, p.writes.join(' | '));
  p.rebuild(); fns.fitReels();
  check('a rebuilt player is fitted again (this is the oscillation)', p.writes.length > 1, 'writes=' + p.writes.length);
  p.rebuild(); fns.fitReels();
  const atTrip = p.writes.length;
  p.rebuild();
  for (let t = 0; t < 12; t++) { fns.fitReels(); p.rebuild(); }
  check('after three applies on one path it stops writing', p.writes.length === atTrip,
    atTrip + ' -> ' + p.writes.length + ' ' + fns.fitState());
  check('and the report line says so', /d=1/.test(fns.fitState()), fns.fitState());
  // A new reel is a new path: the fit must come back.
  loc.pathname = '/reel/9999999999';
  fns.fitReels();
  check('a real navigation re-arms the fit', p.writes.length > atTrip, 'writes=' + p.writes.length + ' ' + fns.fitState());
  check('and the counters start again', /a=1 /.test(fns.fitState()), fns.fitState());
}

// B. A healthy reel: fitted once, then left alone for twenty ticks. The breaker must never trip here.
{
  const loc = { pathname: '/reel/1111111111', search: '' };
  const p = player({ boxLeft: 0, pkW: 200, railW: 100 });
  const fns = world(p, loc);
  fns.fitReels();
  const after = p.writes.length;
  for (let t = 0; t < 20; t++) fns.fitReels();
  check('a healthy reel is fitted once and stays', p.writes.length === after && after > 0,
    after + ' -> ' + p.writes.length);
  check('it is zoomed exactly once', p.writes.filter((w) => /^zoom=/.test(w)).length === 1, p.writes.join(' | '));
  check('the breaker stays off on a healthy reel', /d=0/.test(fns.fitState()), fns.fitState());
}

// C. A page where the fit can never find a box: no applies, no refusals, and the breaker is not tripped.
{
  const loc = { pathname: '/someuser/videos/42', search: '' };
  const p = player({ boxLeft: 0, pkW: 60, railW: 10 });   // box far wider than 2.2x the video
  const fns = world(p, loc);
  for (let t = 0; t < 5; t++) { fns.fitReels(); p.rebuild(); }
  check('a page with no box gets no writes', p.writes.length === 0, p.writes.join(' | '));
  check('and it is not marked dead', /d=0/.test(fns.fitState()), fns.fitState());
  check('no applies were counted', /a=0 /.test(fns.fitState()), fns.fitState());
}

// C2. Landscape, from his 14 December report: vg=1280x720, picture 144x81 on a 360 screen. It spans
// nothing, so the width fit is what it needs - but only once: Facebook rebuilding the player must not
// zoom it a second time (that was the 8 December loop on a profile video).
{
  const loc = { pathname: '/reel/3333333333', search: '' };
  const p = player({ boxLeft: 0, pkW: 144, railW: 100, vw: 1280, vh: 720 });
  const fns = world(p, loc);
  fns.fitReels();
  check('a landscape video that spans nothing is fitted', p.writes.some((w) => /^zoom=/.test(w)), p.writes.join(' | '));
  check('and the reason says landscape', /landscape/.test(p.v.__fbcWhy), p.v.__fbcWhy);
  const after = p.writes.length;
  for (let t = 0; t < 5; t++) { p.rebuild(); fns.fitReels(); }
  check('a rebuilt landscape player is not fitted again', p.writes.length === after, p.writes.join(' | '));
  check('and the fresh element says why', /landscape-once/.test(p.v.__fbcWhy), p.v.__fbcWhy);
}

// C3. Landscape that already fills the width: the profile video of 8 December. Never fitted.
{
  const loc = { pathname: '/reel/4444444444', search: '' };
  const p = player({ boxLeft: 0, pkW: 340, railW: 20, vw: 641, vh: 360, elW: 340 });
  const fns = world(p, loc);
  fns.fitReels();
  check('a landscape video that fills the width is never zoomed', p.writes.length === 0, p.writes.join(' | '));
  check('and it is refused for that reason', /landscape-wide/.test(p.v.__fbcWhy), p.v.__fbcWhy);
}

// D. The report line keeps the shape his reports depend on.
{
  const loc = { pathname: '/reel/2222222222', search: '' };
  const p = player({ boxLeft: 0, pkW: 200, railW: 100 });
  const fns = world(p, loc);
  fns.fitReels();
  check('the state reads fit[a= r= d=]', /^fit\[a=\d+ r=\d+ d=[01]\]$/.test(fns.fitState()), fns.fitState());
}

// On a page zoomed to 75% (his setting) the fit must still reach the width of the screen, and must
// still settle: no zoom in, zoom out, zoom in again.
{
  // The same player as case 1, measured on a page at 75%: 144 px wide at 100% is 108 on screen.
  const p = player({ boxLeft: 54, pkW: 108, railW: 59.25, elW: 108, elH: 192, pz: 0.75 });
  const w = world(p, { pathname: '/reel/1234567890', search: '' });
  for (let t = 0; t < 6; t++) w.fitReels();
  const box = p.box.getBoundingClientRect();
  check('at page zoom 75% the fit reaches the screen width', box.width >= 345 && box.width <= 360,
    'box=' + Math.round(box.width) + ' k=' + p.zoom);
  const before = p.writes.length;
  for (let t = 0; t < 10; t++) w.fitReels();
  check('and then it stops writing', p.writes.length === before, before + ' -> ' + p.writes.length);
  check('and it stays inside the screen', box.left >= 0 && box.right <= 361,
    'left=' + Math.round(box.left) + ' right=' + Math.round(box.right));
}

const bad = results.filter((r) => !r).length;
console.log(bad === 0 ? 'ALL PASSED (' + results.length + ')' : bad + ' FAILED of ' + results.length);
process.exit(bad === 0 ? 0 : 1);
