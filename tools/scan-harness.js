// Harness for the ad / suggestion scan of clean.js: a fake feed, a fake clock, the real functions.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf("  var ADS = ");
const end = src.indexOf('  var timer = 0;');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);

function makeWorld(cfg, withIO) {
  const w = { now: 1000000, articles: [], reads: 0, observed: new Set(), kicks: 0 };
  w.Date = { now: () => w.now };
  w.document = {
    querySelectorAll(sel) { return sel === '[role="article"]' ? w.articles : []; },
    body: {}, documentElement: {},
  };
  w.add = function (text) {
    const a = {
      _text: text, styles: {}, __fbc: 0,
      get textContent() { w.reads++; return this._text; },
      style: { setProperty(k, v) { a.styles[k] = v; } },
      matches() { return false; },
      // The feed rules apply inside a feed; a search result page has no feed, and w.inFeed says so.
      closest(sel) { return sel === '[role="feed"]' && w.inFeed !== false ? { role: 'feed' } : null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
    };
    w.articles.push(a);
    return a;
  };
  w.window = {};
  w.inFeed = true;
  if (withIO) {
    w.window.IntersectionObserver = function (cb) {
      w.ioCb = cb;
      this.observe = (el) => w.observed.add(el);
      this.unobserve = (el) => w.observed.delete(el);
    };
  }
  w.report = (el, vis) => w.ioCb([{ target: el, isIntersecting: vis }]);
  const fn = new Function('document', 'C', 'Date', 'window', block + '\n;return {scan:scan, hidden:function(){return hiddenN;}};');
  w.api = fn(w.document, cfg, w.Date, w.window);
  return w;
}
let fails = 0;
function check(name, ok, detail) {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}
const cfg = { ads: true, sugg: true, stranger: true, reels: true, stories: false, words: [] };
const body = 'Some Name  posted something that is long enough to count as rendered text';

// 1. The label arrives after the first look: it must be caught on a later scan.
{
  const w = makeWorld(cfg);
  const a = w.add(body);
  w.api.scan();
  check('first look: plain post stays', !a.styles.display);
  a._text = body + ' Sponsored';
  w.api.scan();
  check('a scan right away (under 1.5 s) does not re-read', !a.styles.display);
  w.now += 1600;
  w.api.scan();
  check('label that rendered late is caught on the next scan', a.styles.display === 'none', JSON.stringify(a.styles));
  const reads = w.reads;
  w.now += 5000; w.api.scan(); w.api.scan();
  check('a hidden post is never read again', w.reads === reads, reads + ' -> ' + w.reads);
}

// 2. A clean post is looked at four times in total, then left alone.
{
  const w = makeWorld(cfg);
  const a = w.add(body);
  for (let i = 0; i < 12; i++) { w.api.scan(); w.now += 1600; }
  check('a clean post is read exactly 4 times', w.reads === 4, 'reads=' + w.reads);
  a._text = body + ' Sponsored';
  w.now += 9000; w.api.scan();
  check('after the 4th look it is left alone (bounded cost)', !a.styles.display);
}

// 3. Text not rendered yet does not use up a look.
{
  const w = makeWorld(cfg);
  const a = w.add('...');
  for (let i = 0; i < 6; i++) { w.api.scan(); w.now += 1600; }
  check('unrendered post keeps all its looks', !a.__fbc, 'looks=' + a.__fbc);
  a._text = body + ' Suggested for you';
  w.api.scan();
  check('suggestion hidden once rendered', a.styles.display === 'none');
}

// 4. Sponsored on first look still works exactly as before.
{
  const w = makeWorld(cfg);
  const a = w.add('Sponsored ' + body);
  w.api.scan();
  check('sponsored at first render is hidden at once', a.styles.display === 'none');
  check('hidden count is 1', w.api.hidden() === 1, String(w.api.hidden()));
}
// 5. 1.5: a post that scrolled far away is not read again, and is picked up when it comes back.
{
  const w = makeWorld(cfg, true);
  const a = w.add(body);
  w.api.scan();
  check('a new post is observed', w.observed.has(a));
  w.report(a, false);
  a._text = body + ' Sponsored';
  w.now += 1600; w.api.scan(); w.now += 1600; w.api.scan();
  check('off-screen post is not re-read', w.reads === 1 && !a.styles.display, 'reads=' + w.reads);
  w.report(a, true);
  w.now += 1600; w.api.scan();
  check('back in range: it is looked at and the late label is caught', a.styles.display === 'none');
  check('a hidden post stops being observed', !w.observed.has(a));
}
{
  const w = makeWorld(cfg, true);
  const a = w.add(body);
  for (let i = 0; i < 6; i++) { w.api.scan(); w.now += 1600; }
  check('a post that used its 4 looks is no longer observed', !w.observed.has(a) && w.reads === 4, 'reads=' + w.reads);
}
{
  const w = makeWorld(cfg, false);
  const a = w.add(body);
  for (let i = 0; i < 6; i++) { w.api.scan(); w.now += 1600; }
  check('without IntersectionObserver the behaviour is the 1.4 one', w.reads === 4, 'reads=' + w.reads);
}
// The Arabic sponsored label, written every way Arabic writes it. «مُموَّل» carries a damma and a
// shadda, «مموّل» the shadda alone, «ممول» neither - a plain match on one form misses the others,
// because the shadda sits between the two letters the plain form has adjacent. His feed is Arabic.
{
  const forms = ['\u0645\u064f\u0645\u0648\u0651\u064e\u0644', '\u0645\u0645\u0648\u0651\u0644', '\u0645\u0645\u0648\u0644'];
  for (const f of forms) {
    const w = makeWorld(cfg);
    const a = w.add(body + ' ' + f);
    w.api.scan();
    check('the Arabic sponsored label is caught: ' + f, a.styles.display === 'none', JSON.stringify(a.styles));
  }
  const w = makeWorld(cfg);
  const a = w.add(body + ' \u0625\u0639\u0644\u0627\u0646 \u0645\u0645\u0648\u0644');
  w.api.scan();
  check('«إعلان ممول» is caught', a.styles.display === 'none');
}
// A word that merely contains those letters is not an ad: the match is a whole word.
{
  const w = makeWorld(cfg);
  const a = w.add(body + ' \u0627\u0644\u062a\u0645\u0648\u064a\u0644 \u0648\u0627\u0644\u0627\u0633\u062a\u062b\u0645\u0627\u0631');
  w.api.scan();
  check('«التمويل» is not read as sponsored', !a.styles.display, JSON.stringify(a.styles));
}
// Outside the feed the stranger rule must not fire: on a search results page every page and person
// carries a Follow button, and hiding those hid the results themselves.
{
  const w = makeWorld(cfg);
  w.inFeed = false;
  const a = w.add(body + ' Follow');
  a.querySelectorAll = () => [{ textContent: 'متابعة', getAttribute: () => 'متابعة' }];
  w.api.scan();
  check('a search result with a Follow button is not hidden', !a.styles.display, JSON.stringify(a.styles));
}
{
  const w = makeWorld(cfg);
  const a = w.add(body + ' Follow');
  a.querySelectorAll = () => [{ textContent: 'متابعة', getAttribute: () => 'متابعة' }];
  w.api.scan();
  check('the same post inside the feed is still hidden', a.styles.display === 'none', JSON.stringify(a.styles));
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASSED');
process.exit(fails ? 1 : 0);
