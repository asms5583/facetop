// The slow scroll behind the batch collector (20 December). It must move the page in steps, stop on
// its own when nothing new arrives, stop the moment a verification appears, never run on the feed, and
// never click anything.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');

function cut(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  return src.slice(start, end);
}
const chalSrc = src.slice(src.indexOf('var CHAL = '), src.indexOf('\n', src.indexOf('var CHAL = ')));

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

function make(opts) {
  const o = opts || {};
  const said = [];
  const win = { FBC: { scroll: (s, n, w) => said.push(s + ':' + n + ':' + w) }, scrollY: 0 };
  const timers = [];
  // The page: a window that may or may not scroll, and a container that may or may not.
  const container = {
    scrollTop: 0, scrollHeight: o.containerH || 0, clientHeight: 600, parentElement: null,
    dispatchEvent: () => {},
  };
  const deep = { scrollTop: 0, scrollHeight: 0, clientHeight: 600, parentElement: container, dispatchEvent: () => {} };
  const doc = {
    documentElement: { scrollHeight: o.docH === undefined ? 5000 : o.docH, scrollTop: 0 },
    body: { scrollHeight: o.docH === undefined ? 5000 : o.docH, innerText: o.text || '', dispatchEvent: () => {} },
    querySelector: (sel) => {
      if (/captcha/.test(sel)) return o.captcha ? { id: 'captcha' } : null;
      if (/input\[name="email"\]/.test(sel)) return o.loginForm ? { name: 'email' } : null;
      if (/role="main"/.test(sel)) return { innerText: o.text || '' };
      return null;
    },
    querySelectorAll: (sel) => {
      if (/article/.test(sel)) {
        return [{ getBoundingClientRect: () => ({ top: 200, bottom: 500 }), scrollIntoView: () => { if (o.intoWorks) win.scrollY += 400; } }];
      }
      return [];
    },
    elementFromPoint: () => (o.scrollable ? deep : null),
  };
  win.scrollBy = (x, y) => { if (o.windowWorks !== false) win.scrollY += y; };
  let comments = o.comments === undefined ? 3 : o.comments;
  const body = chalSrc + '\nvar FBC = window.FBC;\nvar AS = { on: 0, steps: 0, max: 0, last: -1, stall: 0, timer: 0, why: "", how: "", dead: 0, h0: 0 };\n' +
    cut('asChallenge') + '\n' + cut('asLogin') + '\n' + cut('asSay') + '\n' + cut('asCount') + '\n' + cut('asPos') + '\n' +
    cut('asH') + '\n' + cut('asScrollables') + '\n' + cut('asTry') + '\n' + cut('asScrollOnce') + '\n' +
    cut('asStop') + '\n' + cut('asStep') + '\n' + cut('fbcAutoScroll') +
    '\nreturn { scroll: fbcAutoScroll, state: function () { return AS; } };';
  const f = new Function('window', 'document', 'cScope', 'cComments', 'fbcHomePath', 'innerWidth', 'innerHeight',
    'setTimeout', 'clearTimeout', 'WheelEvent', 'location', body);
  const api = f(win, doc, () => (o.nopost ? { error: 'nopost' } : { el: {}, how: 'article1' }),
    () => ({ list: new Array(comments).fill({}) }), () => !!o.feed, 360, 735,
    (fn) => { timers.push(fn); return timers.length; }, () => {},
    function (type, init) { this.type = type; this.deltaY = init.deltaY; },
    { pathname: o.path || '/someone/posts/1', href: 'https://www.facebook.com/x' });
  return { api, said, timers, win, doc, container, setLogin: (v) => { o.loginForm = v; },
    addComments: (n) => { comments += n; },
    step: () => { const t = timers.pop(); if (t) t(); } };
}

// 1. It runs on a post: scrolls a step, waits, and says so.
{
  const m = make({ comments: 2 });
  const r = m.api.scroll(10);
  check('the scroll starts on a post page', r === 'go', 'r=' + r);
  check('it moves the page less than a screen', m.win.scrollY > 0 && m.win.scrollY <= 735 * 0.6,
    'scrollY=' + m.win.scrollY);
  check('it reports start and step', m.said[0].indexOf('start:') === 0 && m.said[1].indexOf('step:') === 0,
    JSON.stringify(m.said));
}

// 2. It refuses the feed, and a page with no post.
{
  const feed = make({ feed: true });
  check('the feed is refused', feed.api.scroll(10) === 'feed' && feed.win.scrollY === 0);
  const none = make({ nopost: true });
  check('a page with no post is refused', none.api.scroll(10) === 'nopost' && none.win.scrollY === 0);
}

// 3. Nothing new for four steps and it stops by itself.
{
  const m = make({ comments: 5 });
  m.api.scroll(50);
  for (let i = 0; i < 6; i++) m.step();
  const last = m.said[m.said.length - 1];
  check('it stops when the comments stop growing', last.indexOf('done:') === 0 && last.indexOf('nomore') > 0,
    last);
}

// 4. Growing comments keep it going until the cap, then it says max.
{
  const m = make({ comments: 1 });
  m.api.scroll(3);
  for (let i = 0; i < 8; i++) { m.addComments(1); m.step(); }
  const last = m.said[m.said.length - 1];
  check('the cap ends the run and says max', last.indexOf('done:') === 0 && last.indexOf('max') > 0, last);
}

// 5. A verification stops it at once, before another scroll, and it never retries.
{
  const m = make({ comments: 3, text: 'من أجل حماية حسابك، تحقق من هويتك' });
  m.api.scroll(50);
  const said = m.said[m.said.length - 1];
  check('a verification stops the run', said.indexOf('challenge:') === 0, said);
  check('and nothing was scrolled after it', m.win.scrollY === 0, 'scrollY=' + m.win.scrollY);
  check('and no timer is left running', m.timers.length === 0, 'timers=' + m.timers.length);
}
{
  const m = make({ comments: 3, captcha: true });
  m.api.scroll(50);
  const lastCap = m.said[m.said.length - 1];
  check('a captcha frame stops the run too', lastCap.indexOf('challenge:') === 0 && lastCap.indexOf('captcha') > 0,
    lastCap);
}

// 6. A clean page with the word "verify" nowhere is not a challenge.
{
  const m = make({ comments: 3, text: 'سعر 120 جنيه في المنصورة' });
  m.api.scroll(5);
  check('an ordinary post is not a challenge', m.said[0].indexOf('start:') === 0, m.said[0]);
}

// 7. The post links the run opens: only posts, deduped, absolute, capped.
{
  const link = (href) => ({ getAttribute: () => href });
  const art = (hrefs, nested) => ({
    parentElement: nested ? { closest: () => ({}) } : null,
    querySelectorAll: (sel) => (sel === 'a[href]' ? hrefs.map(link) : []),
  });
  const doc = {
    querySelectorAll: (sel) => (/feed/.test(sel) ? [
      art(['/someone/posts/111', '/someone/photos/1']),
      art(['/permalink.php?story_fbid=222&id=9']),
      art(['/someone/posts/111']),                       // a duplicate of the first
      art(['/groups/5/posts/333/']),
      art(['/someone/posts/444']),
      art(['/someone/posts/555'], true),                 // a comment: not a post
    ] : []),
    href: 'https://www.facebook.com/',
  };
  const body = cut('fbcPostLinks') + '\nreturn fbcPostLinks;';
  const factory = new Function('document', 'location', 'URL', body);
  const f = factory(doc, { href: 'https://www.facebook.com/' }, URL);
  const links = f(4);
  check('only posts are taken, comments are not', links.length === 4, JSON.stringify(links));
  check('the links are absolute', links.every((u) => u.indexOf('https://www.facebook.com/') === 0),
    JSON.stringify(links[0]));
  check('a duplicate post appears once', links.filter((u) => u.indexOf('posts/111') > 0).length === 1,
    JSON.stringify(links));
  check('the cap is respected', f(2).length === 2, JSON.stringify(f(2)));
}

// 8. The ladder: window first, then the page's own scroller, then scrollIntoView, then a wheel -
// and if none of them moves anything, it says so instead of sitting there silent.
{
  const m = make({ comments: 5, windowWorks: true });
  m.api.scroll(20);
  check('the window is the first rung', m.api.state().how === 'window', 'how=' + m.api.state().how);
}
{
  const m = make({ comments: 5, windowWorks: false, scrollable: true, containerH: 9000 });
  m.api.scroll(20);
  check('when the window will not scroll, the page scroller does',
    m.api.state().how === 'container' && m.container.scrollTop > 0,
    'how=' + m.api.state().how + ' top=' + m.container.scrollTop);
}
{
  const m = make({ comments: 5, windowWorks: false, intoWorks: true });
  m.api.scroll(20);
  check('when neither scrolls, scrollIntoView moves it', m.api.state().how === 'into',
    'how=' + m.api.state().how + ' y=' + m.win.scrollY);
}
{
  const m = make({ comments: 5, windowWorks: false, scrollable: true, containerH: 600 });
  m.api.scroll(20);
  for (let i = 0; i < 4; i++) m.step();
  const last = m.said[m.said.length - 1];
  check('nothing moves: it stops with noscroll', last.indexOf('noscroll:') === 0, last);
  check('and it names everything it tried', last.indexOf('window,container,into,wheel') > 0, last);
}
{
  const m = make({ comments: 5, windowWorks: true });
  m.api.scroll(20);
  m.step();
  const stepSay = m.said.filter((x) => x.indexOf('step:') === 0).pop();
  check('a step reports the rung, the growth and the step count', /^step:\d+:window\+ h\+\d+ s\d+$/.test(stepSay),
    stepSay);
}

// 9. A logged-out page is not a page to scroll: it says so and stops.
{
  const m = make({ comments: 3, loginForm: true, path: '/login/' });
  const r = m.api.scroll(20);
  check('a login page is refused at the door', r === 'login', 'r=' + r);
}
{
  const m = make({ comments: 3 });
  m.api.scroll(20);
  m.setLogin(true);
  m.step();
  check('a login form in the middle of a run stops it', m.said[m.said.length - 1].indexOf('login:') === 0,
    m.said[m.said.length - 1]);
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
