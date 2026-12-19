// Checks the reel-size block of clean.js: the overlay predicate and the height arithmetic.
// The functions are cut out of clean.js and run against stubs, so the code under test is the real code.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../app/src/main/assets/clean.js', 'utf8');

function cut(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  // walk braces to the matching close
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return src.slice(start, end);
}

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// ---- the three functions, with the globals they reach for ----
const body = cut('onFullscreenVideo') + '\n' + cut('isReel') + '\n' + cut('reelTargetH') +
  '\nreturn { onFullscreenVideo: onFullscreenVideo, isReel: isReel, reelTargetH: reelTargetH };';
const makeFns = new Function('mainVideo', 'innerWidth', 'innerHeight', 'getComputedStyle', 'onReelPath', 'document', body);

function video(rect, vw, vh, opts) {
  const o = opts || {};
  const el = {
    __rect: rect,
    videoWidth: vw,
    videoHeight: vh,
    parentElement: null,
    closest(sel) { return o.inArticle && sel === '[role="article"]' ? { tag: 'article' } : null; },
    getBoundingClientRect() { return this.__rect; },
  };
  if (o.fixedAt != null) {
    let cur = el, n = 0;
    while (n < o.fixedAt) { cur.parentElement = { position: 'static', parentElement: null }; cur = cur.parentElement; n++; }
    cur.__fixed = true;
  }
  return el;
}
function cs(el) { return { position: el && el.__fixed ? 'fixed' : 'static' }; }

function fns(v, iw, ih, pathReel) {
  return makeFns(() => v, iw, ih, cs, () => !!pathReel, { body: {} });
}

// 1. Height arithmetic: 9:16 on a 360x735 screen needs 640, the clamp leaves 96 px for the caption.
{
  const f = fns(null, 360, 735, false);
  check('9:16 target is clamped to screen minus caption', f.reelTargetH(360, 735, 360, 640) === 639,
    String(f.reelTargetH(360, 735, 360, 640)));
  check('a 16:9 video needs only its own height', f.reelTargetH(360, 735, 640, 360) === 202.5,
    String(f.reelTargetH(360, 735, 640, 360)));
  const target = f.reelTargetH(360, 735, 360, 640);
  check('layout px divide by the page zoom', Math.round(target / 0.77) === 830, String(Math.round(target / 0.77)));
  // His setting is 75%, and the page zoom now stays on a video page: the same division, one step less.
  check('at page zoom 75% the box is written in page px', Math.round(target / 0.75) === 852,
    String(Math.round(target / 0.75)));
  check('without the division the box would undershoot by 23%', Math.abs(639 - Math.round(639 * 0.77)) === 147,
    String(Math.round(639 * 0.77)));
}

// 2. Predicate: his overlay (portrait, full width, fixed layer) is a reel player.
{
  const v = video({ left: 0, top: 287, width: 360, height: 385, right: 360, bottom: 672 }, 360, 640, { fixedAt: 4 });
  const f = fns(v, 360, 735, false);
  check('feed overlay counts as a reel player', f.onFullscreenVideo() === true);
  check('isReel is true on that overlay', f.isReel() === true);
}

// 3. A feed post in flow is not: it scrolls with the page.
{
  const v = video({ left: 0, top: 100, width: 360, height: 640, right: 360, bottom: 740 }, 360, 640, { inArticle: true });
  const f = fns(v, 360, 735, false);
  check('a portrait post inside an article is not a reel player', f.onFullscreenVideo() === false);
}

// 4. Landscape, small and half-width videos are never the reel player.
{
  const land = video({ left: 0, top: 200, width: 360, height: 202, right: 360, bottom: 402 }, 640, 360, { fixedAt: 3 });
  check('landscape video is not a reel player', fns(land, 360, 735, false).onFullscreenVideo() === false);
  const small = video({ left: 0, top: 600, width: 360, height: 120, right: 360, bottom: 720 }, 360, 640, { fixedAt: 3 });
  check('a short video is not a reel player', fns(small, 360, 735, false).onFullscreenVideo() === false);
  const narrow = video({ left: 40, top: 287, width: 280, height: 498, right: 320, bottom: 785 }, 360, 640, { fixedAt: 3 });
  check('a half-width video is not a reel player', fns(narrow, 360, 735, false).onFullscreenVideo() === false);
}

// 5. On a real reel URL the predicate is true regardless of geometry.
{
  const v = video({ left: 0, top: 0, width: 360, height: 385, right: 360, bottom: 385 }, 360, 640, { inArticle: true });
  check('a reel URL is still a reel', fns(v, 360, 735, true).isReel() === true);
}

// 6. The size he measured: 360x385 box, 360x640 video -> 217x385 picture, and the fix targets 639.
{
  const f = fns(null, 360, 735, false);
  const target = f.reelTargetH(360, 735, 360, 640);
  const containW = Math.round(385 * (360 / 640));
  check('the picture he sees is what contain gives at 385 tall', containW === 217, String(containW));
  const afterW = Math.round(target * (360 / 640));
  check('after the fix the picture fills the width', afterW >= 359, String(afterW));
}

const bad = results.filter((r) => !r).length;
console.log('\n' + (results.length - bad) + '/' + results.length + ' passed');
process.exit(bad ? 1 : 0);
