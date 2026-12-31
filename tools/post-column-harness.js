// Harness for the feed column of clean.js when the page carries no [role="feed"].
//
// His 2026-12-31 report on 1.3.8 is `feed[none rt=home]`: Facebook's home served the posts without
// the marker. feedColumn() used to return 0 in that state, so the fit fell back to the widest block
// on the page - the wrapper, 760 wide - and that is the width that cut the posts. These cases pin the
// rule: the posts are the column, their wrapper is not.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  function feedColumn()');
const end = src.indexOf('  function pzScanNow()');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);

const PZ_MAX = 760;

function box(w) {
  return { getBoundingClientRect: () => ({ width: w }), scrollWidth: w };
}

function world(cfg) {
  const posts = (cfg.postWidths || []).map(box);
  const units = (cfg.unitWidths || []).map(box);
  const feed = cfg.feedWidth ? box(cfg.feedWidth) : null;
  if (feed) feed.querySelectorAll = () => posts;
  return {
    document: {
      querySelector(sel) { return sel === '[role="feed"]' ? feed : null; },
      querySelectorAll(sel) {
        if (sel === '[role="article"]') return posts;
        if (sel === '[data-pagelet^="FeedUnit"]') return units;
        return [];
      },
    },
  };
}

function column(cfg) {
  const w = world(cfg);
  const fn = new Function('document', 'PZ_MAX', block + '\n;return feedColumn;');
  return fn(w.document, PZ_MAX)();
}

let n = 0;
let bad = 0;
function check(name, got, want) {
  n++;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: got ${got}, want ${want}`);
}

// The page he actually reported: no feed marker, posts 500 wide inside a 760 wrapper.
check('no feed marker, two posts 500 wide', column({ postWidths: [500, 500] }), 500);
check('no feed marker, one post', column({ postWidths: [480] }), 480);
check('no feed marker, FeedUnit pagelets only', column({ unitWidths: [520, 520] }), 520);
check('no feed marker and no posts', column({}), 0);
check('no feed marker, posts wider than the ceiling', column({ postWidths: [900] }), 0);
check('feed marker still decides', column({ feedWidth: 512, postWidths: [500] }), 512);
check('feed marker with wider posts inside', column({ feedWidth: 500, postWidths: [560] }), 560);

console.log(bad ? `\n${bad}/${n} FAILED` : `\n${n}/${n} passed`);
process.exit(bad ? 1 : 0);
