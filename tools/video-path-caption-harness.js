// Two rules from the 1.8.8 review, run against the real clean.js (functions are cut out of it).
//  1. fbcVideoPath() must END at the word. 1.8.8 made it decide the page zoom and the width fit through
//     onVideoPage(), so /videogames, /watchdogs.eg or /reelstudio (profiles, not videos) were treated as
//     video pages.
//  2. capLift() is written as a style, so it is divided by the page zoom (LESSONS.md 8): a rect is screen
//     px, a style value is page px. The overlay video on the feed keeps his page zoom (pz 77).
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

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// ---- 1. the video path ----
const mkPath = new Function('location', cut('fbcVideoPath') + '\nreturn fbcVideoPath;');
function isVideoPath(p) { return mkPath({ pathname: p })(); }
const oldRe = /^\/(reel|reels|watch|videos?|video\.php)/;

['/watch', '/watch/', '/videos/123456', '/video', '/video.php', '/reel/123', '/reels', '/reels/'].forEach((p) =>
  check('video path: ' + p, isVideoPath(p) === true));
['/', '/home.php', '/someone', '/videogames', '/watchdogs.eg', '/reelstudio.page', '/videographer', '/watchlist'].forEach((p) =>
  check('not a video path: ' + p, isVideoPath(p) === false, 'old rule said ' + oldRe.test(p)));

// ---- 2. the caption lift ----
const capLift = new Function(cut('capLift') + '\nreturn capLift;')();
// What a browser renders: a written style px is multiplied by the page zoom.
function rendered(writtenPx, zh) { return writtenPx * zh; }
const IH = 735;
[1, 0.9, 0.77].forEach((zh) => {
  const vh = 640, top = 300;
  const wantScreen = Math.min(Math.round(vh + 80), Math.max(0, IH - 150 - top));      // 285
  const w = capLift(vh, top, IH, zh);
  check('lift lands where the clamp says at zoom ' + zh, Math.abs(rendered(w, zh) - wantScreen) <= 1,
    'written=' + w + ' rendered=' + rendered(w, zh).toFixed(1) + ' want=' + wantScreen);
});
check('at zoom 1 the value is the old one', capLift(640, 300, IH, 1) === 285);
check('a caption with no room does not move', capLift(640, 700, IH, 0.77) === 0);
check('a short video lifts by its height + 80', capLift(200, 100, IH, 1) === 280);
check('a missing zoom is read as 1', capLift(200, 100, IH, 0) === 280 && capLift(200, 100, IH, undefined) === 280);
const oldWritten = 285;   // 1.8.8 wrote the screen value as a style
check('the old value rendered short at zoom 0.77', Math.abs(rendered(oldWritten, 0.77) - 285) > 50,
  'rendered=' + rendered(oldWritten, 0.77).toFixed(1) + ' of 285');

const ok = results.filter(Boolean).length;
console.log('\n' + ok + '/' + results.length + ' passed');
process.exit(ok === results.length ? 0 : 1);
