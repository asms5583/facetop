// Tick simulation for the height rule: what happens when the 800 ms tick runs again and again.
// The functions are cut out of the real clean.js and run against a fake player that reacts to the
// height we write (rect height = written layout px * page zoom), the way a browser would.
// 5.25 failed this harness: apply, restore, apply, restore on every tick.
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

// The block under test: undoHeight, reelHeight, plus the module-level heightOwner they share.
const undo = cut('undoHeight');
const reel = cut('reelHeight');
const body = 'var heightOwner = null;\n' + undo + '\n' + reel + '\nreturn { reelHeight: reelHeight };';
const make = new Function('mainVideo', 'isReel', 'onReelPath', 'fbcHomePath', 'document', 'innerWidth', 'innerHeight', 'reelTargetH', body);

function player(zh) {
  const p = { boxH: 385, fbH: 385, writes: [], tries: 0 };
  const style = {
    setProperty: (k, v) => { if (k === 'height') { p.writes.push('set ' + v); p.boxH = parseFloat(v) * zh; } },
  };
  Object.defineProperty(style, 'height', {
    get: () => '',
    set: (v) => { p.writes.push('restore ' + (v || '""')); p.boxH = p.fbH; },
  });
  p.style = style;
  p.videoWidth = 360;
  p.videoHeight = 640;
  p.parentElement = null;
  p.getBoundingClientRect = () => ({ height: p.boxH, width: 360, top: 287, bottom: 287 + p.boxH });
  p.fbReset = () => { p.boxH = p.fbH; };   // Facebook re-renders and puts its own height back
  return p;
}

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

function world(p, opts) {
  const o = opts || {};
  const doc = { documentElement: { style: { zoom: String(o.zh || 0.77) } }, body: {}, fullscreenElement: null };
  return make(() => p, () => o.reel !== false, () => !!o.reelPath, () => !!o.home, doc, 360, 735,
    (iw, ih, vw, vh) => Math.min(iw * vh / vw, ih - 96),
    (v) => {
      const f = v.__fbcH;
      if (f) f.el.style.height = f.h;
      v.__fbcH = null;
    });
}

// 1. The regression: applying once must be enough. Ticks 2..8 write nothing.
{
  const p = player(0.77);
  const f = world(p);
  for (let t = 0; t < 8; t++) f.reelHeight();
  check('height is written once', p.writes.length === 1, p.writes.join(' | '));
  check('the box stays at the target', Math.round(p.boxH) === 639, String(Math.round(p.boxH)));
  check('no restore while the height is ours', p.writes.filter((w) => w.startsWith('restore')).length === 0);
}

// 2. Facebook puts its own height back: one retry, then the rule gives up for good.
{
  const p = player(0.77);
  const f = world(p);
  f.reelHeight();
  p.fbReset();
  f.reelHeight();
  const afterRetry = p.writes.slice();
  p.fbReset();
  for (let t = 0; t < 4; t++) f.reelHeight();
  check('one retry after Facebook resets the height', afterRetry.length === 2, afterRetry.join(' | '));
  check('then it gives up instead of looping', p.writes.length === 3 && p.writes[2].startsWith('restore'),
    p.writes.join(' | '));
  check('the give-up leaves 5.24 geometry', Math.round(p.boxH) === 385, String(Math.round(p.boxH)));
  check('the give-up is recorded for the report', p.__fbcNoH === 1, String(p.__fbcNoH));
}

// 3. Never writes on a wrapper: the video's parent records any height write.
{
  const p = player(0.77);
  const parentWrites = [];
  const parent = {
    getBoundingClientRect: () => ({ height: 385, width: 360 }),
    style: { setProperty: (k, v) => parentWrites.push(k + '=' + v) },
    parentElement: null,
  };
  Object.defineProperty(parent.style, 'height', { get: () => '', set: (v) => parentWrites.push('height=' + v) });
  p.parentElement = parent;
  const f = world(p);
  for (let t = 0; t < 5; t++) f.reelHeight();
  check('no write on the video wrapper', parentWrites.length === 0, parentWrites.join(' | '));
}

// 4. Leaving the player undoes the height once, and only then.
{
  const p = player(0.77);
  let on = true;
  const doc = { documentElement: { style: { zoom: '0.77' } }, body: {}, fullscreenElement: null };
  const f = make(() => p, () => on, () => false, () => false, doc, 360, 735,
    (iw, ih, vw, vh) => Math.min(iw * vh / vw, ih - 96),
    (v) => { const g = v.__fbcH; if (g) g.el.style.height = g.h; v.__fbcH = null; });
  f.reelHeight();
  const before = p.writes.length;
  on = false;
  for (let t = 0; t < 4; t++) f.reelHeight();
  check('leaving restores once', p.writes.length === before + 1 && p.writes[before].startsWith('restore'),
    p.writes.join(' | '));
  check('after leaving the box is Facebook\'s again', Math.round(p.boxH) === 385, String(Math.round(p.boxH)));
}

// 5. A video that is already tall enough is never touched.
{
  const p = player(0.77);
  p.boxH = 700;
  const f = world(p);
  for (let t = 0; t < 4; t++) f.reelHeight();
  check('a tall player is left alone', p.writes.length === 0, p.writes.join(' | '));
}

// 6. Another video becoming the main one moves the height, it does not stack.
{
  const a = player(0.77), b = player(0.77);
  b.boxH = 385;
  let main = a;
  const doc = { documentElement: { style: { zoom: '0.77' } }, body: {}, fullscreenElement: null };
  const f = make(() => main, () => true, () => false, () => false, doc, 360, 735,
    (iw, ih, vw, vh) => Math.min(iw * vh / vw, ih - 96),
    (v) => { const g = v.__fbcH; if (g) g.el.style.height = g.h; v.__fbcH = null; });
  f.reelHeight();
  main = b;
  f.reelHeight();
  check('the old player is restored when another becomes main',
    a.writes.filter((w) => w.startsWith('restore')).length === 1 && Math.round(a.boxH) === 385, a.writes.join(' | '));
  check('the new player gets the height once', b.writes.length === 1, b.writes.join(' | '));
}

// 7. His 5.25 reel page: a 144-wide square video must not be written to at all.
{
  const p = player(1);
  p.videoWidth = 360;
  p.videoHeight = 360;
  p.boxH = 144;
  p.fbH = 144;
  p.getBoundingClientRect = () => ({ height: p.boxH, width: 144, top: 267, bottom: 267 + p.boxH });
  const f = world(p, { zh: 1 });
  for (let t = 0; t < 8; t++) f.reelHeight();
  check('a 144-wide square video is never written to', p.writes.length === 0, p.writes.join(' | '));
  check('it stays at Facebook\'s 144', Math.round(p.boxH) === 144, String(Math.round(p.boxH)));
}

// 8. A real reel page is left to the width fit: no height writes there, even on a full-width portrait box.
{
  const p = player(0.77);
  const f = world(p, { reelPath: true });
  for (let t = 0; t < 6; t++) f.reelHeight();
  check('a reel page gets no height write', p.writes.length === 0, p.writes.join(' | '));
  check('the reel page keeps Facebook\'s box', Math.round(p.boxH) === 385, String(Math.round(p.boxH)));
}

const bad = results.filter((r) => !r).length;
{
  const p = { style: { setProperty() { p.writes = (p.writes || 0) + 1; } }, videoWidth: 360, videoHeight: 640,
    getBoundingClientRect: () => ({ width: 360, height: 300 }) };
  const f = make(() => p, () => true, () => false, () => true, {}, 360, 735, () => 639);
  f.reelHeight();
  check('a feed video is never resized by the height rule', !p.writes, 'writes=' + p.writes);
}
console.log('\n' + (results.length - bad) + '/' + results.length + ' passed');
process.exit(bad ? 1 : 0);
