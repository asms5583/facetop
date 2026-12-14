// A rule from the 1.8.8 review, run against the real clean.js (functions are cut out of it).
//  1. fbcVideoPath() must END at the word. 1.8.8 made it decide the page zoom and the width fit through
//     onVideoPage(), so /videogames, /watchdogs.eg or /reelstudio (profiles, not videos) were treated as
//     video pages.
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

const ok = results.filter(Boolean).length;
console.log('\n' + ok + '/' + results.length + ' passed');
process.exit(ok === results.length ? 0 : 1);
