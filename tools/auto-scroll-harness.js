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
// The tab and closed-group patterns live beside the group functions; take them verbatim so the
// harness tests the same expressions the app ships.
function varLine(name) {
  const at = src.indexOf('var ' + name + ' = ');
  if (at < 0) throw new Error('missing ' + name);
  return src.slice(at, src.indexOf('\n', at));
}
const groupSrc = varLine('GTAB') + '\n' + varLine('GPRIV');
const postSrc = varLine('CPOSTPATH') + '\n' + varLine('CMORE') + '\n' + varLine('CLINK') +
  '\n' + varLine('C_REPLY') + '\n' + cut('cIsReplyText') + '\n' + cut('cText') + '\n' + cut('cReplyNodes');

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
  // The page's main column: present on every page, and it must not look like a scroller (a browser
  // clamps scrollTop on an element that cannot scroll, so the harness does too).
  const main = { scrollHeight: 0, clientHeight: 600, parentElement: null, innerText: o.text || '', dispatchEvent: () => {} };
  Object.defineProperty(main, 'scrollTop', { get: () => 0, set: () => {} });
  const arts = o.articles === undefined ? 1 : o.articles;
  const articles = [];
  for (let i = 0; i < arts; i++) {
    articles.push({ getBoundingClientRect: () => ({ top: 200 + i * 40, bottom: 500 + i * 40 }),
      scrollIntoView: () => { if (o.intoWorks) win.scrollY += 400; } });
  }
  const doc = {
    documentElement: { scrollHeight: o.docH === undefined ? 5000 : o.docH, scrollTop: 0 },
    body: { scrollHeight: o.docH === undefined ? 5000 : o.docH, innerText: o.text || '', dispatchEvent: () => {} },
    scrollingElement: Object.defineProperty({ scrollHeight: 0, clientHeight: 600 }, 'scrollTop',
      { get: () => win.scrollY, set: (v) => { win.scrollY = v; } }),
    querySelector: (sel) => {
      if (/captcha/.test(sel)) return o.captcha ? { id: 'captcha' } : null;
      if (/input\[name="email"\]/.test(sel)) return o.loginForm ? { name: 'email' } : null;
      if (/role="main"\] \[role="article"/.test(sel)) return o.groupFeed ? articles[0] : null;
      if (/^\[role="article"\]$/.test(sel)) return articles[0] || null;
      if (/^\[role="feed"\]$/.test(sel)) return o.groupFeed ? { id: 'feed' } : null;
      if (/role="main"/.test(sel)) return main;
      if (/^h1$/.test(sel)) return o.groupName ? { innerText: o.groupName } : null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (/role="article"/.test(sel)) return articles;
      if (/role="tab"|role="link"|role="button"/.test(sel)) return o.tabs || o.buttons || [];
      return [];
    },
    elementFromPoint: () => (o.scrollable ? deep : null),
  };
  win.scrollBy = (x, y) => { if (o.windowWorks !== false) win.scrollY += y; };
  let comments = o.comments === undefined ? 3 : o.comments;
  const body = chalSrc + '\n' + groupSrc + '\n' + postSrc + '\nvar FBC = window.FBC;\nvar AS = { on: 0, steps: 0, max: 0, last: -1, stall: 0, timer: 0, why: "", how: "", dead: 0, h0: 0, mode: "post" };\n' +
    cut('fbcPostView') + '\n' + cut('fbcKind') + '\n' + cut('asPrivate') + '\n' + cut('asChallenge') + '\n' + cut('asLogin') + '\n' +
    cut('asSay') + '\n' + cut('asCount') + '\n' + cut('asPos') + '\n' +
    cut('asH') + '\n' + cut('asName') + '\n' + cut('asMore') + '\n' + cut('asScrollables') + '\n' + cut('asTry') + '\n' + cut('asScrollOnce') + '\n' +
    cut('asStop') + '\n' + cut('asStep') + '\n' + cut('fbcAutoScroll') +
    '\nreturn { scroll: fbcAutoScroll, state: function () { return AS; }, kind: fbcKind };';
  const f = new Function('window', 'document', 'cScope', 'cComments', 'fbcHomePath', 'innerWidth', 'innerHeight',
    'setTimeout', 'clearTimeout', 'WheelEvent', 'location', 'getComputedStyle', 'cScopeBest', 'cPostTotal', body);
  const api = f(win, doc, () => (o.nopost ? { error: 'nopost' }
    : o.multi ? { error: 'multi', n: o.multi } : { el: { id: 'scope' }, how: 'article1' }),
    () => ({ list: new Array(comments).fill({}) }), () => !!o.feed, 360, 735,
    (fn) => { timers.push(fn); return timers.length; }, () => {},
    function (type, init) { this.type = type; this.deltaY = init.deltaY; },
    { pathname: o.path || '/someone/posts/1', href: 'https://www.facebook.com/x' },
    () => ({ overflowY: '' }),
    () => (o.nopost ? { error: 'nopost' } : { el: { id: 'scope' }, how: 'article1' }),
    () => (o.total || 0));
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
  const none = make({ nopost: true, articles: 0 });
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
  const body = postSrc + '\n' + cut('cPostUrl') + '\n' + cut('fbcPostLinks') + '\nreturn fbcPostLinks;';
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
    String(m.api.state().how).indexOf('container') === 0 && m.container.scrollTop > 0,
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
  check('a step reports the rung, the growth, the step count and the clicks', /^step:\d+:window\+ h\+\d+ s\d+ k\d+( t\d+)?$/.test(stepSay),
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


// ---- a group is not a post (20 December: «ملقتش بوستات» on a group page) ----
{
  const m = make({ path: '/groups/123', groupName: 'CopyLine', articles: 3 });
  const r = m.api.scroll(20);
  check('a group page starts a scroll instead of refusing', r === 'go', 'r=' + r);
  check('the group is named in the report', m.said[0] === 'start:3:group', m.said[0]);
  check('a group counts posts, not comments', String(m.said[1]).indexOf('step:3:') === 0, m.said[1]);
  check('the rung is named', /(window|container:[\w\[\]=-]+|into|wheel)/.test(m.said[1]), m.said[1]);
}
{
  const m = make({ path: '/groups/123', articles: 2, comments: 40 });
  m.api.scroll(20);
  check('comments on a group listing do not count as growth', m.said[0] === 'start:2:group', m.said[0]);
}
{
  const m = make({ path: '/groups/9', text: 'مجموعة خاصة · 9.8K عضو · Join group', articles: 0 });
  check('a closed group says so', m.api.scroll(20) === 'private');
}
{
  const m = make({ path: '/groups/9', articles: 0 });
  check('a group with nothing in it says no posts', m.api.scroll(20) === 'nopost');
}
{
  // A group's posts are read from the main column, and the Featured / Pending blocks above them are not
  // posts: they are skipped by their heading.
  const link = (href) => ({ getAttribute: () => href });
  const art = (href, heading) => ({
    parentElement: { querySelector: () => (heading ? { innerText: heading } : null), parentElement: null },
    querySelectorAll: () => [link(href)],
  });
  const groupArts = [
    art('/groups/77/posts/901', 'Featured'),
    art('/groups/77/posts/902', 'Pending posts'),
    art('/groups/77/posts/903', ''),
  ];
  const doc = {
    querySelectorAll: (sel) => {
      if (/\[role="feed"\] \[role="article"\]/.test(sel)) return [];
      if (/\[role="main"\] \[role="article"\]/.test(sel)) return groupArts;
      if (/^\[role="article"\]$/.test(sel)) return groupArts;
      return [];
    },
    querySelector: () => null,
    href: 'https://www.facebook.com/groups/77',
  };
  const body = postSrc + '\n' + cut('cPostUrl') + '\n' + cut('fbcPostLinks') + '\nreturn fbcPostLinks;';
  const f = new Function('document', 'location', 'URL', body)(doc, { href: 'https://www.facebook.com/groups/77' }, URL);
  const got = f(5);
  check('a group falls back to its main column for posts', got.length >= 1, JSON.stringify(got));
  check('the Featured block is not a post', got.every((u) => u.indexOf('901') < 0), JSON.stringify(got));
  check('the Pending block is not a post', got.every((u) => u.indexOf('902') < 0), JSON.stringify(got));
  check('the real post is kept', got.some((u) => u.indexOf('903') > 0), JSON.stringify(got));
}
{
  // An open post is read where it stands (7:35 AM: «مفيش تعليقات — ملقتش بوستات» over a thread full of
  // comments). Its permalink, or the comment controls under it, make it a post before anything else.
  const permalink = make({ path: '/permalink.php', articles: 4, comments: 6 });
  check('a post permalink is a post, not a listing', permalink.api.kind().kind === 'post',
    JSON.stringify(permalink.api.kind()));
  check('and it scrolls comments there', permalink.api.scroll(20) === 'go' &&
    permalink.said[0] === 'start:6:article1', permalink.said[0]);
  const story = make({ path: '/photo.php', articles: 3, comments: 2 });
  check('a photo permalink is a post too', story.api.kind().kind === 'post');
  // The regression he hit: a page listing carries the same "view more comments" and "write a comment"
  // words a post does. They must never be what turns a page into a post.
  const uiOnly = make({ path: '/pages/something', articles: 3, nopost: true,
    text: 'View more comments · اكتب تعليقاً' });
  check('comment words alone do not make a page a post', uiOnly.api.kind().kind !== 'post',
    JSON.stringify(uiOnly.api.kind()));
  const eight = make({ path: '/pages/alban', multi: 8, articles: 8, text: 'Posts · View more comments' });
  check('his page of eight posts stays a listing', eight.api.kind().kind === 'listing',
    JSON.stringify(eight.api.kind()));
  check('and it says why in the diagnosis', eight.api.kind().why === 'listing:multi 8', eight.api.kind().why);
  check('and it scrolls its eight posts', eight.api.scroll(20) === 'go' && eight.said[0] === 'start:8:listing',
    eight.said[0]);
  const plainPage = make({ path: '/pages/something', articles: 5, nopost: true, text: 'البان عمر قليوب البلد · Posts' });
  check('an ordinary page stays a listing', plainPage.api.kind().kind !== 'post', JSON.stringify(plainPage.api.kind()));
}
{
  // «عرض المزيد من التعليقات» is clicked inside a post, one per step, and never on a listing.
  const more = { innerText: 'View more comments', clicks: 0, click() { this.clicks++; } };
  const m = make({ path: '/permalink.php', articles: 2, comments: 3, buttons: [more] });
  m.api.scroll(20);
  m.step();
  check('the more-comments control is clicked inside a post', more.clicks >= 1, 'clicks=' + more.clicks);
  const listBtn = { innerText: 'View more comments', clicks: 0, click() { this.clicks++; } };
  const list = make({ path: '/groups/5', articles: 3, buttons: [listBtn] });
  list.api.scroll(20);
  list.step();
  check('a listing never clicks it', listBtn.clicks === 0, 'clicks=' + listBtn.clicks);
}
{
  // A post of hundreds of comments (7:53 AM): one click per step, a budget that follows the count, a
  // clock that ends the run, and a stop line that carries the post's own counter.
  const btn = () => ({ innerText: 'View more comments', clicks: 0, click() { this.clicks++; } });
  const b1 = btn();
  const big = make({ path: '/permalink.php', articles: 2, comments: 500, total: 537, buttons: [b1] });
  big.api.scroll(900, 'post', 600000);
  for (let i = 0; i < 5; i++) { big.addComments(10); big.step(); }
  // scroll() already runs the first step, so five more steps is six clicks - one each, never a burst.
  check('a big post clicks once per step, never in a burst', b1.clicks === 6, 'clicks=' + b1.clicks);
  check('the step line carries the clicks', / k6 t537$/.test(big.said.filter((x) => x.indexOf('step:') === 0).pop()),
    big.said.filter((x) => x.indexOf('step:') === 0).pop());
  check('and the post counter travels with it', / t537$/.test(big.said.filter((x) => x.indexOf('step:') === 0).pop()),
    big.said.filter((x) => x.indexOf('step:') === 0).pop());

  const b2 = btn();
  const clock = make({ path: '/permalink.php', articles: 2, comments: 500, total: 537, buttons: [b2] });
  clock.api.scroll(900, 'post', 1);
  const t0 = Date.now();
  while (Date.now() - t0 < 5) { /* let the clock pass the one-millisecond cap */ }
  clock.step();
  const capLine = clock.said[clock.said.length - 1];
  check('the clock ends the run', capLine.indexOf('time:') === 0, capLine);
  check('and the counter is in the closing line', / t537 p\d+$/.test(capLine), capLine);

  const b3 = btn();
  const stall = make({ path: '/permalink.php', articles: 2, comments: 7, buttons: [b3] });
  stall.api.scroll(900, 'post', 600000);
  for (let i = 0; i < 5; i++) stall.step();  // the count never moves: three still steps and it stops
  const stallLine = stall.said[stall.said.length - 1];
  check('a post stops after three still steps', stallLine.indexOf('done:') === 0 && stallLine.indexOf('nomore') > 0,
    stallLine);
}
{
  // A page of video posts (2:09 PM: the run found no posts at all on a page of videos). /reel/ and
  // /watch were not in the pattern, and a timestamp link is href="#" until it is hovered.
  const vlink = (h) => ({ getAttribute: () => h });
  const vart = (hrefs) => ({ parentElement: null, querySelectorAll: (sel) => (sel === 'a[href]' ? hrefs.map(vlink) : []) });
  const vdoc = (arts) => ({
    querySelectorAll: (sel) => (/\[role="feed"\]/.test(sel) ? arts : []),
    querySelector: () => null,
    href: 'https://www.facebook.com/pages/alban',
  });
  const mkLinks = (arts) => new Function('document', 'location', 'URL',
    postSrc + '\n' + cut('cPostUrl') + '\n' + cut('fbcPostLinks') + '\nreturn fbcPostLinks;')(
    vdoc(arts), { href: 'https://www.facebook.com/pages/alban', pathname: '/pages/alban', search: '' }, URL)(4);
  const reels = mkLinks([vart(['/reel/111222']), vart(['/watch/?v=333444'])]);
  check('a reel is a post', reels.some((u) => u.indexOf('/reel/111222') > 0), JSON.stringify(reels));
  check('a watch link is a post', reels.some((u) => u.indexOf('v=333444') > 0), JSON.stringify(reels));

  // The timestamp anchor is href="#" and carries data-ft instead: the permalink is built from it.
  const dash = {
    parentElement: null,
    querySelectorAll: (sel) => (sel === 'a[href]'
      ? [{ getAttribute: () => '#' }]
      : [{ getAttribute: (a) => (a === 'data-ft' ? '{"top_level_post_id":"555","content_owner_id_new":"777"}' : null) }]),
  };
  const built = mkLinks([dash]);
  check('a href="#" post is not dropped', built.length === 1, JSON.stringify(built));
  check('its permalink is built from data-ft', built[0] === 'https://www.facebook.com/777/posts/555', built[0]);
  const bare = { parentElement: null, querySelectorAll: (sel) => (sel === 'a[href]'
    ? [{ getAttribute: () => '#' }] : [{ getAttribute: () => '{"top_level_post_id":"999"}' }]) };
  const built2 = mkLinks([bare]);
  check('with no owner it becomes a permalink.php', built2[0] === 'https://www.facebook.com/permalink.php?story_fbid=999', built2[0]);
  const none = mkLinks([{ parentElement: null, querySelectorAll: () => [] }]);
  check('a post with no link at all is skipped', none.length === 0, JSON.stringify(none));
}
{
  // The comments arrive after the post is drawn (5:39 PM: one comment read on a post that shows more).
  // A post whose own counter is ahead of the screen is still loading, so a quiet step is a wait.
  const b = () => ({ innerText: 'View more comments', clicks: 0, click() { this.clicks++; } });
  const slow = make({ path: '/permalink.php', articles: 2, comments: 1, total: 537, buttons: [b()] });
  slow.api.scroll(900, 'post', 600000);
  for (let i = 0; i < 8; i++) slow.step();
  const lastSlow = slow.said[slow.said.length - 1];
  check('a post whose counter is ahead is not abandoned', lastSlow.indexOf('step:') === 0, lastSlow);
  check('and the wait is counted in the line', / p\d+$/.test(lastSlow) && Number(lastSlow.split(' p')[1]) > 0, lastSlow);

  const quiet = make({ path: '/permalink.php', articles: 2, comments: 1, total: 0, buttons: [b()] });
  quiet.api.scroll(900, 'post', 600000);
  for (let i = 0; i < 8; i++) quiet.step();
  const lastQuiet = quiet.said[quiet.said.length - 1];
  check('with no counter it still stops on silence', lastQuiet.indexOf('done:') === 0 && lastQuiet.indexOf('nomore') > 0, lastQuiet);

  const grace = make({ path: '/permalink.php', articles: 2, comments: 0, total: 0, buttons: [b()] });
  grace.api.scroll(900, 'post', 600000);
  grace.step();
  grace.step();
  check('the first steps are a grace period, not a stall', grace.said[grace.said.length - 1].indexOf('step:') === 0,
    grace.said[grace.said.length - 1]);
}
{
  // A profile keeps its posts outside both [role="feed"] and [role="main"] (12:21 PM: zero links on
  // /omarzabdy while cScope counted four articles). Every top-level article counts now.
  const link = (href) => ({ getAttribute: () => href });
  const art = (href) => ({ parentElement: null, querySelectorAll: (sel) => (sel === 'a[href]' ? [link(href)] : []) });
  const doc = {
    querySelectorAll: (sel) => {
      if (/\[role="feed"\] \[role="article"\]/.test(sel)) return [];
      if (/\[role="main"\] \[role="article"\]/.test(sel)) return [];
      if (/^\[role="article"\]$/.test(sel)) return [art('/omarzabdy/posts/777'), art('/omarzabdy/posts/888')];
      return [];
    },
    querySelector: () => null,
    href: 'https://www.facebook.com/omarzabdy',
  };
  const f = new Function('document', 'location', 'URL',
    postSrc + '\n' + cut('cPostUrl') + '\n' + cut('fbcPostLinks') + '\nreturn fbcPostLinks;')(
    doc, { href: 'https://www.facebook.com/omarzabdy', pathname: '/omarzabdy', search: '' }, URL)(4);
  check('a profile outside both containers still yields its posts', f.length === 2, JSON.stringify(f));
}
{
  // The shape the phone's probe reported (3:10 PM): 13 articles, only 3 inside the feed, none of those
  // three carrying a permalink, and 8 valid time links among the other ten. The feed being non-empty
  // used to stop the scan there, so the run found nothing while the links were on the page.
  const link = (href) => ({ getAttribute: () => href });
  const art = (hrefs) => ({ parentElement: null, querySelectorAll: (sel) => (sel === 'a[href]' ? hrefs.map(link) : []) });
  const feedArts = [art(['/someone/photos/1']), art([]), art(['/someone/about'])];
  const others = [];
  for (let i = 0; i < 8; i++) others.push(art(['/albansaqr/posts/pfbid' + i]));
  others.push(art(['/someone/photos/2']));
  others.push(art([]));
  const doc = {
    querySelectorAll: (sel) => {
      if (/\[role="feed"\] \[role="article"\]/.test(sel)) return feedArts;
      if (/^\[role="article"\]$/.test(sel)) return feedArts.concat(others);
      return [];
    },
    querySelector: () => null,
    href: 'https://www.facebook.com/omarzabdy',
  };
  const got = new Function('document', 'location', 'URL',
    postSrc + '\n' + cut('cPostUrl') + '\n' + cut('fbcPostLinks') + '\nreturn fbcPostLinks;')(
    doc, { href: 'https://www.facebook.com/omarzabdy', pathname: '/omarzabdy', search: '' }, URL)(8);
  check('the posts outside the feed are scanned too', got.length === 8, JSON.stringify(got));
  check('and the eight time links come back', got.filter((u) => u.indexOf('/posts/pfbid') > 0).length === 8,
    JSON.stringify(got));
}
{
  // The Discussion tab: navigation inside the group, never an action on a post.
  function tabMake(tabs) {
    const body = groupSrc + '\n' + cut('fbcGroupTab');
    const f = new Function('document', 'location', body + '\nreturn fbcGroupTab();');
    return f({
      querySelectorAll: () => tabs,
    }, { pathname: '/groups/123' });
  }
  const mk = (t, sel) => ({ innerText: t, getAttribute: (a) => (a === 'aria-selected' ? sel : null), click() { this.clicked = true; } });
  const off = mk('Discussion', 'false');
  check('the Discussion tab is selected when it is not the open one', tabMake([off]) === 'clicked' && off.clicked === true);
  check('an already open Discussion tab is left alone', tabMake([mk('Discussion', 'true')]) === 'already');
  check('a page with no Discussion tab is not touched', tabMake([mk('About', 'false')]) === 'none');
  const ar = mk('النقاش', 'false');
  check('the Arabic tab label works too', tabMake([ar]) === 'clicked' && ar.clicked === true);
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
