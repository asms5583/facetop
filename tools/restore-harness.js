// Harness for the position-memory block of clean.js: a virtual clock, a fake DOM.
// The waits add up to about 105 s of page time; on real timers any shorter gate killed the run.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  // ---------- which post is on screen');
const end = src.lastIndexOf('})();');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);
const SEL = '[role="article"]';

function makeWorld() {
  // The block runs as a plain function, so the viewport and computed style come from the real global
  // scope, the way the WebView provides them. 360x800 is the phone these reports come from.
  globalThis.innerWidth = 360;
  globalThis.innerHeight = 800;
  if (!globalThis.getComputedStyle) globalThis.getComputedStyle = () => ({ position: 'static' });
  const world = { scrollY: 0, scrollCalls: [], toCalls: [], status: null, pushed: [], lists: [], listeners: {} };
  world.articles = [];
  world.document = {
    querySelectorAll(sel) { return sel === SEL ? world.articles : []; },
  };
  world.window = {
    innerHeight: 800,
    addEventListener(n, f) { (world.listeners[n] = world.listeners[n] || []).push(f); },
    removeEventListener(n, f) {
      const l = world.listeners[n] || [];
      const i = l.indexOf(f);
      if (i >= 0) l.splice(i, 1);
    },
    scrollBy(x, y) { world.scrollCalls.push(y); world.scrollY += y; },
    scrollTo(x, y) { world.toCalls.push(y); world.scrollY = y; },
  };
  world.FBC = {
    anchors(j) { const l = JSON.parse(j); world.lists.push(l); world.pushed.push([l[0].k, l[0].off]); },
    restored(s) { world.status = s; },
  };
  world.window.FBC = world.FBC;
  world.addArticle = function (href, docTop, height, text) {
    const a = {
      docTop,
      textContent: text || '',
      height: height || 600,
      querySelectorAll(sel) {
        if (sel !== 'a[href]') return [];
        return [{ getAttribute: (n) => (n === 'href' ? href : null) }];
      },
      getBoundingClientRect() {
        const top = this.docTop - world.scrollY;
        return { top, bottom: top + this.height, height: this.height, width: 360, left: 0, right: 360 };
      },
      scrollIntoView() { world.scrollY = this.docTop; },
    };
    world.articles.push(a);
    return a;
  };
  const fn = new Function('window', 'document', 'SEL', 'FBC', block + '\n;return window;');
  world.win = fn(world.window, world.document, SEL, world.FBC);
  return world;
}

// Virtual clock: the block's timers and Date.now() run on it, and wait() advances it.
let now = 1000000, seq = 0;
const timers = new Map();
function addTimer(f, ms, every, args) { timers.set(++seq, { f, at: now + Math.max(1, ms || 0), every, args }); return seq; }
globalThis.setTimeout = (f, ms, ...a) => addTimer(f, ms, 0, a);
globalThis.setInterval = (f, ms, ...a) => addTimer(f, ms, Math.max(1, ms || 0), a);
globalThis.clearTimeout = globalThis.clearInterval = (id) => { timers.delete(id); };
Date.now = () => now;
async function wait(ms) {
  const end = now + ms;
  for (;;) {
    let id = 0, t = null;
    for (const [k, v] of timers) if (v.at <= end && (!t || v.at < t.at)) { id = k; t = v; }
    if (!t) break;
    now = t.at;
    if (t.every) t.at += t.every; else timers.delete(id);
    t.f(...t.args);
    await null;
  }
  now = end;
}
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

(async () => {
  // 1. Post keys come from the permalink, whatever the post kind.
  {
    const w = makeWorld();
    const a1 = w.addArticle('/ahmed/posts/1234567890/', 100);
    const a2 = w.addArticle('/reel/9876543210/?mibextid=x', 900);
    const a3 = w.addArticle('/watch/?v=1122334455', 1700);
    const keys = w.articles.map((a) => {
      // postKey lives inside the block scope; reach it through the scroll push instead.
      return null;
    });
    // push on scroll: topmost visible article is the one pushed
    w.window.dispatch = null;
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    check('scroll pushes the topmost post', w.pushed.length === 1 && w.pushed[0][0] === '/posts/1234567890',
      JSON.stringify(w.pushed));
    w.scrollY = 1000;
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    check('reel permalink is the key when scrolled to a reel', w.pushed.length === 2 && w.pushed[1][0] === '/reel/9876543210',
      JSON.stringify(w.pushed));
    w.scrollY = 1800;
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    check('?v= links are keyed as v=<id>', w.pushed.length === 3 && w.pushed[2][0] === 'v=1122334455',
      JSON.stringify(w.pushed));
  }

  // 2. Restore lands on the post and re-asserts, then reports ok.
  {
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.addArticle('/posts/2222222222', 1400);
    w.scrollY = 0;
    const t0 = Date.now();
    w.win.__fbcRestore('/posts/2222222222', -35);
    await wait(400);
    const early = w.status;
    await wait(3600);
    check('restore finds the post and reports ok', w.status === 'ok', 'status=' + w.status + ' early=' + early);
    check('restore scrolled to the post', w.scrollY > 1000, 'scrollY=' + w.scrollY);
    check('restore finished in about 3.5 s', Date.now() - t0 < 5000, (Date.now() - t0) + 'ms');
    check('restore removed its touch listeners', (w.listeners['touchstart'] || []).length === 0);
  }

  // 3. Missing post: go to the top, say miss, do not keep fighting the page.
  {
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.scrollY = 500;
    w.win.__fbcRestore('/posts/9999999999', 0);
    await wait(15600);
    check('missing post reports miss', w.status === 'miss', 'status=' + w.status);
    check('missing post falls back to the top', w.toCalls.length === 1 && w.toCalls[0] === 0, JSON.stringify(w.toCalls));
  }

  // 4. A touch stops the re-asserting.
  {
    const w = makeWorld();
    w.addArticle('/posts/3333333333', 2000);
    w.win.__fbcRestore('/posts/3333333333', 0);
    await wait(600);
    const before = w.scrollCalls.length;
    (w.listeners['touchstart'] || []).slice().forEach((f) => f());
    const statusAfterTouch = w.status;
    await wait(3200);
    check('touch stops re-asserting', w.scrollCalls.length === before, before + ' -> ' + w.scrollCalls.length);
    check('touch reports a status', statusAfterTouch === 'ok' || statusAfterTouch === 'moved', String(statusAfterTouch));
  }

  // 5. 1.4: posts with no /posts/ path are still named, and a post with no name is passed over.
  {
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.addArticle('/photo/?fbid=5550001112&set=a.1', 700);
    w.addArticle('/story.php?story_fbid=7770001113&id=9', 1400);
    w.addArticle('/groups/12/permalink/8880001114/', 2100);
    w.addArticle('/share/p/AbCdEf12/', 2800);
    const keys = [];
    for (const y of [700, 1400, 2100, 2800]) {
      w.scrollY = y;
      (w.listeners['scroll'] || []).forEach((f) => f());
      await wait(260);
      keys.push((w.pushed[w.pushed.length - 1] || [])[0]);
    }
    check('photo, story, group permalink and share links are keyed',
      JSON.stringify(keys) === JSON.stringify(['fbid=5550001112', 'story_fbid=7770001113', '/permalink/8880001114', '/share/p/AbCdEf12']),
      JSON.stringify(keys));
  }
  {
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.addArticle('', 700);              // a post with no recognisable link
    w.addArticle('/posts/3333333333', 1400);
    w.scrollY = 0;
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    w.scrollY = 700;                    // keyless post at the top, keyed post just below it
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    const last = w.pushed[w.pushed.length - 1];
    check('a keyless top post falls to the next keyed post, with that post offset',
      last && last[0] === "/posts/3333333333" && last[1] === 700, JSON.stringify(w.pushed));
  }

  // 6. 1.5: the saved place carries a text fingerprint and the posts just below.
  const T1 = 'Maged Ali shared a memory from three years ago about the old house 5h 3K reactions 12 comments';
  const T2 = 'Sara Hassan posted new photos from the Alexandria trip with friends 2h 98 reactions';
  const T3 = 'Omar Nabil wrote a long update about the football match last night 1d 40 reactions';
  let saved;
  {
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0, 240, T1);
    w.addArticle('', 250, 240, T2);
    w.addArticle('/posts/3333333333', 500, 240, T3);
    (w.listeners['scroll'] || []).forEach((f) => f());
    await wait(260);
    saved = w.lists[w.lists.length - 1];
    check('saved place holds the post, its fingerprint and two neighbours', saved.length === 3 && saved[0].k === '/posts/1111111111' && saved[0].f.length >= 24, JSON.stringify(saved));
    check('fingerprint has no digits (times and counts change)', saved.every((e) => !/\d/.test(e.f)), JSON.stringify(saved.map((e) => e.f)));
    check('a post without a link is still saved, by its text', saved[1].k === '' && saved[1].f.startsWith('Sara Hassan'), JSON.stringify(saved[1]));
  }
  {
    // The link changed (different tracking path) but the post is the same: found by its text.
    const w = makeWorld();
    w.addArticle('/posts/9999999999', 0, 600, 'Someone Else wrote something entirely different here for sure');
    w.addArticle('/other/link', 1400, 600, T1 + ' 7h');
    w.win.__fbcRestore(saved);
    await wait(4200);
    check('restore finds the post by its text when the link is gone', w.status === 'ok/fp', 'status=' + w.status);
    check('and scrolls to it', w.scrollY > 1000, 'scrollY=' + w.scrollY);
  }
  {
    // Only the neighbour is in the new feed: it is used, but not before the post itself had a chance.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0, 600, 'Unrelated Page announcement about something not in the list at all');
    w.addArticle('/posts/3333333333', 1400, 600, T3);
    w.win.__fbcRestore(saved);
    await wait(1500);
    check('a neighbour is not taken in the first seconds', w.status === null && w.scrollY === 0, 'status=' + w.status + ' y=' + w.scrollY);
    await wait(7000);
    check('later the neighbour is used and the status says so', /^(ok|moved)\/nb2$/.test(w.status || ''), 'status=' + w.status);
  }
  {
    // Look-alike text from a different author is not a match.
    const w = makeWorld();
    w.addArticle('/x/1', 0, 600, 'Maged Hassan shared a memory from three years ago about the old house');
    w.win.__fbcRestore([saved[0]]);
    await wait(500);
    check('a different author with similar words is not matched', w.status === null && w.scrollY === 0, 'status=' + w.status);
  }

  // ---- resume restore: one shot after coming back from another app ----
  {
    // The feed refreshed while he was away but still serves his post: back on it, tagged resume.
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.addArticle('/posts/2222222222', 1400);
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 0, 0);
    await wait(600);
    check('resume restore lands on the post', w.scrollY > 1000, 'scrollY=' + w.scrollY);
    await wait(2200);
    check('resume restore reports resume/ok', /^resume\/ok/.test(w.status || ''), 'status=' + w.status);
  }
  {
    // A video playing in the feed is not a reason to skip: the feed scrolls under it, and putting him
    // back on his post does not change which video plays. Skipping for any visible video is what made
    // this restore almost never run on the feed (his reports read resume/skipped).
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.document.querySelectorAll = (sel) => (sel === 'video' ? [{ getBoundingClientRect: () => ({ top: 100, bottom: 400, width: 360, height: 300 }), parentElement: null }] : []);
    w.win.__fbcRestoreResume([{ k: '/posts/1111111111', f: '', off: 0 }], 0, 0);
    await wait(600);
    check('a feed video does not stop the restore', w.status !== 'resume/skipped', 'status=' + w.status);
  }
  {
    // A video he opened, in a fixed layer over the screen: scrolling there would change the video, so
    // the restore stays away.
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    const v = { getBoundingClientRect: () => ({ top: 0, bottom: 800, width: 360, height: 800 }) };
    v.parentElement = { parentElement: null, getBoundingClientRect: () => ({ width: 360, height: 800 }) };
    w.document.querySelectorAll = (sel) => (sel === 'video' ? [v] : []);
    const saved = globalThis.getComputedStyle;
    globalThis.getComputedStyle = () => ({ position: 'fixed' });
    w.win.__fbcRestoreResume([{ k: '/posts/1111111111', f: '', off: 0 }], 0, 0);
    globalThis.getComputedStyle = saved;
    check('the restore is skipped for a video opened in a fixed layer', w.status === 'resume/skipped', 'status=' + w.status);
    check('and it does not scroll', w.toCalls.length === 0 && w.scrollCalls.length === 0, JSON.stringify(w.toCalls));
  }
  {
    // Same feed height, post gone: land on the saved pixel.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0);
    w.document.documentElement = { scrollHeight: 6000 };
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 2400, 6000);
    await wait(15600);
    check('missing post on a same-height feed reports resume/fallback', w.status === 'resume/fallback', 'status=' + w.status);
    check('and lands on the saved pixel', w.toCalls[w.toCalls.length - 1] === 2400, JSON.stringify(w.toCalls));
  }
  {
    // The feed is much longer now: keep the fraction, not the raw pixel.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0);
    w.document.documentElement = { scrollHeight: 18000 };
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 2400, 6000);
    await wait(15600);
    check('a longer feed scales the fallback', w.toCalls[w.toCalls.length - 1] === 7200, JSON.stringify(w.toCalls) + ' status=' + w.status);
  }
  {
    // A document that does not scroll (a single post, a photo viewer): there is no place to put him,
    // and scrolling it walks the page off its own content - the empty dark screen he reported.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0);
    w.document.documentElement = { scrollHeight: 800 };
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 2400, 6000);
    await wait(15600);
    check('a document that does not scroll is left alone', w.toCalls.filter((y) => y !== 0).length === 0,
      JSON.stringify(w.toCalls) + ' status=' + w.status);
  }
  {
    // The feed is shorter than the saved pixel but still scrolls: land at its end, not past it.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0);
    w.document.documentElement = { scrollHeight: 1600 };
    // 5000 of a 6000-tall list, in a list that is now 1600 tall: the fraction alone would put him at
    // 1333, which is past the end (1600 - 800).
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 5000, 6000);
    await wait(15600);
    check('the fallback never goes past the end of the page', w.toCalls[w.toCalls.length - 1] === 800,
      JSON.stringify(w.toCalls) + ' status=' + w.status);
  }
  {
    // He touched the page before the poll gave up: no jump under his finger.
    const w = makeWorld();
    w.addArticle('/posts/7777777777', 0);
    w.document.documentElement = { scrollHeight: 6000 };
    w.win.__fbcRestoreResume([{ k: '/posts/2222222222', f: '', off: 0 }], 2400, 6000);
    await wait(300);
    (w.listeners['touchstart'] || []).forEach((f) => f());
    await wait(200);
    check('a touch after the return ends it as resume/miss', w.status === 'resume/miss', 'status=' + w.status);
    check('and nothing moves after the touch', w.toCalls.filter((y) => y !== 0).length === 0, JSON.stringify(w.toCalls));
  }
  {
    // No saved place at all: say so instead of guessing.
    const w = makeWorld();
    w.addArticle('/posts/1111111111', 0);
    w.win.__fbcRestoreResume([], 0, 0);
    check('an empty saved list is skipped', w.status === 'resume/skipped', 'status=' + w.status);
  }

  const bad = results.filter((r) => !r.ok);
  console.log('\n' + (results.length - bad.length) + '/' + results.length + ' passed');
  process.exit(bad.length ? 1 : 0);
})();
