// Auto refresh (18 December): the feed updates itself without losing a post. The whole promise rests
// on it being a click on Facebook's own "new posts" control and nothing else, so the checks here are
// about when it refuses: deep in the feed, off the feed, with no control on the page, and twice in
// five minutes.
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

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// The parts of the page softRefresh touches: a feed, a first article, and the pill itself.
function makeEnv(opts) {
  const timers = [];
  const clicked = { n: 0 };
  const pill = opts.pill === undefined ? { text: 'New posts' } : opts.pill;
  const pillEl = pill && {
    innerText: pill.text, textContent: pill.text,
    getBoundingClientRect: () => ({ width: 160, height: 36, top: 8, left: 100, right: 260, bottom: 44 }),
    click() { clicked.n++; },
  };
  const feed = {
    querySelectorAll: (sel) => (/article/.test(sel) ? [] : (pillEl ? [pillEl] : [])),
    querySelector: () => null,
  };
  const article = { textContent: opts.first || 'post one' };
  const document = {
    documentElement: { scrollTop: opts.scroll || 0 },
    body: {},
    querySelector: (sel) => {
      if (/\[role="feed"\] \[role="article"\]/.test(sel)) return article;
      if (/\[role="feed"\]/.test(sel)) return feed;
      return null;
    },
  };
  return { document, pillEl, clicked, article, timers, scroll: opts.scroll || 0, path: opts.path || '/' };
}

function run(env, opts) {
  const window = { scrollY: env.scroll };
  const body = 'var autoAt = 0, autoLast = "none", autoTries = 0;\n' +
    cut('atFeedTop') + '\n' + 'var PILL = /^(new posts|see new posts|show new posts|منشورات جديدة|منشورات جديده|عرض المنشورات الجديدة|مشاهدة المنشورات الجديدة)$/i;\n' +
    cut('findPill') + '\n' + cut('firstArticleKey') + '\n' + cut('softRefresh') +
    '\nreturn { softRefresh: softRefresh, state: function () { return autoLast; } };';
  const f = new Function('document', 'window', 'fbcHomePath', 'setTimeout', 'Date', body);
  const api = f(env.document, window, () => /^\/(home\.php)?\/?$/.test(env.path), (fn) => { env.timers.push(fn); return 0; }, Date);
  const r = api.softRefresh();
  return { r, api, env };
}

// 1. On the feed, at the top, with the control on the page: it clicks it, once.
{
  const env = makeEnv({});
  const { r, api } = run(env);
  check('the control is clicked on the feed at the top', r === 'clicked' && env.clicked.n === 1,
    'r=' + r + ' clicks=' + env.clicked.n);
  check('and the state says so', api.state() === 'clicked', api.state());
}

// 2. The click is checked: if the first post changed, the refresh worked.
{
  const env = makeEnv({});
  const { api } = run(env);
  env.article.textContent = 'a brand new post';
  env.timers.forEach((t) => t());
  check('a click that changed the top post reports ok', api.state() === 'ok', api.state());
}
{
  const env = makeEnv({});
  const { api } = run(env);
  env.timers.forEach((t) => t());
  check('a click that changed nothing reports no-move', api.state() === 'no-move', api.state());
}

// 3. Deep in the feed: the one case that would move him. Nothing happens.
{
  const env = makeEnv({ scroll: 2400 });
  const { r, api } = run(env);
  check('deep in the feed nothing is clicked', r === 'not-top' && env.clicked.n === 0,
    'r=' + r + ' clicks=' + env.clicked.n);
  check('and the state says not-top', api.state() === 'not-top', api.state());
}

// 4. Anywhere but the feed.
{
  const env = makeEnv({ path: '/some.profile' });
  const { r } = run(env);
  check('off the feed nothing is clicked', r === 'not-feed' && env.clicked.n === 0, 'r=' + r);
}

// 5. Nothing new to show: no control on the page, no click, no error.
{
  const env = makeEnv({ pill: null });
  const { r, api } = run(env);
  check('with no control on the page nothing is clicked', r === 'no-pill' && env.clicked.n === 0, 'r=' + r);
  check('and the state says no-pill', api.state() === 'no-pill', api.state());
}

// 6. A post that talks about new posts is not the control: the label has to be the whole text.
{
  const env = makeEnv({ pill: { text: 'New posts from your friends are here to read' } });
  const { r } = run(env);
  check('a long label is not the control', r === 'no-pill', 'r=' + r);
}
{
  const env = makeEnv({ pill: { text: 'منشورات جديدة' } });
  const { r } = run(env);
  check('the Arabic label is the control', r === 'clicked', 'r=' + r);
}

// 7. Twice in five minutes: the second one is refused.
{
  const env = makeEnv({});
  const window = { scrollY: 0 };
  const body = 'var autoAt = 0, autoLast = "none", autoTries = 0;\n' +
    cut('atFeedTop') + '\n' + 'var PILL = /^(new posts|see new posts|show new posts|منشورات جديدة|منشورات جديده|عرض المنشورات الجديدة|مشاهدة المنشورات الجديدة)$/i;\n' +
    cut('findPill') + '\n' + cut('firstArticleKey') + '\n' + cut('softRefresh') +
    '\nreturn { softRefresh: softRefresh, state: function () { return autoLast; } };';
  const f = new Function('document', 'window', 'fbcHomePath', 'setTimeout', 'Date', body);
  const api = f(env.document, window, () => true, () => 0, Date);
  api.softRefresh();
  const second = api.softRefresh();
  check('a second refresh inside five minutes is refused', second === 'throttled' && env.clicked.n === 1,
    'r=' + second + ' clicks=' + env.clicked.n);
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
