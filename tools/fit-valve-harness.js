// Valve simulation for the reel width fit: what the safety valve does with a grown player that is
// one pixel over, and with one that is really too wide. fitReels/undoFit/rightEdge are cut out of the
// real clean.js; the player is a small model that reacts to the zoom and the shift the code writes.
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

// fitReels now carries a page-level breaker (fitSeen/fitApplies/fitRefusals/fitDead) that stops the
// fit on a page that keeps refusing it, so that block is cut out with the function.
function breakerBlock() {
  const start = src.indexOf('var fitSeen = null');
  const end = src.indexOf('function fitState(');
  return src.slice(start, src.indexOf('}', end) + 1);
}
const body = breakerBlock() + '\n' + cut('undoFit') + '\n' + cut('rightEdge') + '\n' + cut('fitReels') +
  '\nreturn { fitReels: fitReels, fitState: fitState };';
// fbcHomePath is the guard that keeps the fit off the feed; these cases are reel pages, so it is false.
const make = new Function('C', 'document', 'onReelPath', 'fbcHomePath', 'innerWidth', 'innerHeight',
  'undoFit', 'rightEdge', 'location', body);
const REEL = { pathname: '/reel/1234567890', search: '' };

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// A player model: pk (the child holding the video) and the rail beside it, inside a box that starts
// at boxLeft. zoom scales pk; transform moves the box. tw = pk width + rail width.
function player(opts) {
  // PZ models the PAGE zoom (documentElement.style.zoom): every rect is measured after it, exactly as
  // getBoundingClientRect does on a zoomed page.
  const PZ = opts.pz || 1;
  const p = { zoom: 1, dx: 0, boxLeft: opts.boxLeft, pkW: opts.pkW, railW: opts.railW, writes: [], undo: 0, pz: PZ };
  const style = (owner) => ({
    set zoom(v) { owner.zoom = v === '' ? 1 : parseFloat(v); p.writes.push('zoom=' + (v === '' ? '""' : v)); },
    get zoom() { return owner.zoom === 1 ? '' : String(owner.zoom); },
    set transform(v) {
      const m = /translateX\((-?\d+)px\)/.exec(v || '');
      p.dx = m ? parseInt(m[1], 10) : 0;
      p.writes.push('transform=' + (v || '""'));
    },
    get transform() { return p.dx ? 'translateX(' + p.dx + 'px)' : ''; },
    set flexShrink(v) {},
    set width(v) {},
    setProperty(k, v) { p.writes.push(k + '=' + v); },
  });
  const pk = { style: style(p) };
  const rail = {
    contains: () => false,
    getBoundingClientRect: () => {
      const left = (pkLeft() + p.pkW * p.zoom) * PZ;
      return { left, width: p.railW * PZ, right: left + p.railW * PZ };
    },
  };
  function pkLeft() { return p.boxLeft + p.dx; }
  pk.getBoundingClientRect = () => {
    const left = pkLeft() * PZ, w = p.pkW * p.zoom * PZ;
    return { left, width: w, right: left + w, height: 256 * p.zoom * PZ };
  };
  const box = { children: [pk, rail], style: style(p) };
  box.getBoundingClientRect = () => {
    const left = pkLeft() * PZ, w = (p.pkW * p.zoom + p.railW) * PZ;
    return { left, width: w, right: left + w, height: 256 * p.zoom * PZ, top: 0, bottom: 256 * p.zoom * PZ };
  };
  p.pk = pk; p.box = box; p.rail = rail;
  return p;
}

function world(p, opts) {
  const fresh = !!(opts && opts.fresh);
  const v = {
    __fbcFit: fresh ? null : { pk: p.pk, box: p.box, fs: '', ups: [], tf: '', shifted: false, k: 1.93, tries: 0 },
    __fbcWhy: '',
    // A fresh player: the fit finds its box by walking up from the video, and the box holds the video.
    parentElement: fresh ? p.box : null,
    getBoundingClientRect: () => ({ width: 144 * p.pz, height: 256 * p.pz, left: 72 * p.pz, top: 0,
      right: 216 * p.pz, bottom: 256 * p.pz }),
  };
  p.pk.contains = () => true;
  const doc = {
    querySelectorAll: (sel) => (sel === 'video' ? [v] : []),
    // The page zoom as clean.js reads it. '' means 100%.
    documentElement: { style: { zoom: p.pz === 1 ? '' : String(p.pz) } },
  };
  // The cut undoFit is used by the code under test; an undo shows up as __fbcFit going null.
  const fns = make({ fit: true }, doc, () => true, () => false, 360, 735, () => {}, (box) => {
    let m = 0;
    for (let i = 0; i < box.children.length; i++) m = Math.max(m, box.children[i].getBoundingClientRect().right);
    return m;
  }, REEL);
  p.undone = () => v.__fbcFit === null;
  return { v: v, fns: fns };
}

// 1. His 5.26 numbers: a grown player 357 wide on a 360 screen, sitting off centre.
{
  const p = player({ boxLeft: 72, pkW: 144, railW: 79 });   // 144*1.93 = 278, + 79 = 357
  p.zoom = 1.93;
  const w = world(p);
  const tw = Math.round(p.pk.getBoundingClientRect().right + p.railW - p.pk.getBoundingClientRect().left);
  w.fns.fitReels();
  check('the grown player is 357 wide', tw === 357, String(tw));
  check('one pixel over is not called overflow', !p.undone(), 'undone=' + p.undone());
  check('it is centred instead of undone', w.v.__fbcFit !== null && p.dx < 0, 'dx=' + p.dx + ' why=' + w.v.__fbcWhy);
  const left = p.pk.getBoundingClientRect().left;
  const right = p.pk.getBoundingClientRect().right + p.railW;
  check('after centring it sits inside the screen', left >= 0 && right <= 360,
    'left=' + Math.round(left) + ' right=' + Math.round(right));
}

// 1b. The same player on a page that is zoomed to 75% (his setting). The picture must still reach the
// width of the screen: the fit works in screen px, so it needs a third more child zoom than at 100%,
// and the old flat 2.6 cap refused it.
{
  const p = player({ boxLeft: 72, pkW: 144, railW: 79, pz: 0.75 });
  const w = world(p, { fresh: true });
  // The first pass grows the player; the next ones let the valve centre it, as the real page does.
  for (let t = 0; t < 4; t++) w.fns.fitReels();
  const box = p.box.getBoundingClientRect();
  check('at page zoom 75% the fit still fills the screen', box.width >= 345 && box.width <= 360,
    'box width=' + Math.round(box.width) + ' k=' + p.zoom + ' why=' + w.v.__fbcWhy);
  check('and it is not undone', !p.undone(), 'undone=' + p.undone());
  const right = box.right;
  check('the player stays inside the screen', box.left >= 0 && right <= 360,
    'left=' + Math.round(box.left) + ' right=' + Math.round(right));
}

// 2. Stability: many ticks later nothing more happens - no further valve, no undo.
{
  const p = player({ boxLeft: 72, pkW: 144, railW: 79 });
  p.zoom = 1.93;
  const w = world(p);
  w.fns.fitReels();
  const writesAfterFirst = p.writes.length;
  for (let t = 0; t < 20; t++) w.fns.fitReels();
  check('the centred player is stable over 20 ticks', p.writes.length === writesAfterFirst && !p.undone(),
    writesAfterFirst + ' -> ' + p.writes.length + ' undone=' + p.undone());
  check('the fit is still applied', w.v.__fbcFit !== null);
}

// 3. A player that really is too wide still goes through refit-then-undo.
{
  const p = player({ boxLeft: 72, pkW: 300, railW: 70 });   // 300*1.93 = 579, + 70 = 649
  p.zoom = 1.93;
  const w = world(p);
  w.fns.fitReels();
  check('a player too wide to refit is undone', p.undone(), 'undone=' + p.undone() + ' why=' + w.v.__fbcWhy);
  check('and it is recorded', w.v.__fbcBad === 1 && p.zoom === 1, 'why=' + w.v.__fbcWhy);
}

// 4. A player that fits and is already centred is left completely alone.
{
  const p = player({ boxLeft: 1.5, pkW: 144, railW: 79 });
  p.zoom = 1.93;
  const w = world(p);
  for (let t = 0; t < 10; t++) w.fns.fitReels();
  check('an already centred player gets no writes at all', p.writes.length === 0, p.writes.join(' | '));
  check('and keeps its fit', w.v.__fbcFit !== null && !p.undone());
}

// 5. His reel page: the fit was applied with the rail measured as 0, so the player grew to 420 on a
// 360 screen. With the sibling width known, the valve must refit at once instead of undoing the fit
// and poisoning the video for the rest of the page.
{
  const p = player({ boxLeft: 72, pkW: 144, railW: 72 });
  p.zoom = 2.42;
  const w = world(p);
  w.v.__fbcFit.k = 2.42;
  w.v.__fbcFit.sibW = 72;
  w.v.__fbcFit.at = Date.now();
  w.fns.fitReels();
  check('an overflowing player is refitted, not undone', !p.undone() && w.v.__fbcFit !== null,
    'undone=' + p.undone() + ' why=' + w.v.__fbcWhy);
  check('and the refit fits the screen', p.pkW * p.zoom + p.railW <= 360,
    'width=' + Math.round(p.pkW * p.zoom + p.railW) + ' k=' + p.zoom);
  check('the refit is not marked as a refusal', w.v.__fbcBad !== 1, 'bad=' + w.v.__fbcBad);
}

const bad = results.filter((r) => !r).length;
console.log('\n' + (results.length - bad) + '/' + results.length + ' passed');
process.exit(bad ? 1 : 0);
