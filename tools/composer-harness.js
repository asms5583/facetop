// Comment writing is off (his 18 December decision: «شيل إضافة التعليقات خالص»). The real
// hideComposer is cut out of clean.js and run against a fake page, because the thing that must not
// happen is the article going with the composer: hiding a post to hide its comment box would be a
// far worse bug than the one being fixed.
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

// A node with the few methods hideComposer touches. `h` is its height on screen.
function node(attrs, h, parent) {
  const props = {};
  const n = {
    __props: props,
    parentElement: parent || null,
    getAttribute: (k) => (attrs && k in attrs ? attrs[k] : null),
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 360, height: h, right: 360, bottom: h }),
    style: { setProperty(k, v) { props[k] = v; } },
    querySelectorAll: () => [],
  };
  return n;
}

function run(textboxes) {
  const document = { querySelectorAll: (sel) => (/contenteditable/.test(sel) ? textboxes : []) };
  const body = 'var cHidN = 0;\n' + cut('hideComposer') + '\nreturn hideComposer;';
  const f = new Function('document', 'window', body);
  const hide = f(document, {});
  hide();
  return hide;
}

// The bar docked under the feed, as in his screenshot: "Comment as Asms Hero" in a 56 px row inside
// a 96 px fixed bar, with the post article further up.
{
  const article = node({ role: 'article' }, 900);
  const bar = node({}, 96, article);
  const row = node({}, 56, bar);
  const box = node({ 'aria-label': 'Comment as Asms Hero', contenteditable: 'true', role: 'textbox' }, 40, row);
  run([box]);
  // The last short ancestor is the bar itself, which takes the row and its icons with it.
  check('the docked comment bar is hidden', bar.__props.display === 'none',
    'bar=' + bar.__props.display + ' row=' + row.__props.display);
  check('the post is not hidden with it', article.__props.display === undefined, 'article=' + article.__props.display);
}

// The composer under a post inside the article: its own row is short, so the row goes, not the post.
{
  const article = node({ role: 'article' }, 700);
  const wrap = node({}, 120, article);
  const box = node({ 'aria-placeholder': 'اكتب تعليقًا', contenteditable: 'true', role: 'textbox' }, 44, wrap);
  run([box]);
  check('an inline comment composer is hidden', wrap.__props.display === 'none', 'wrap=' + wrap.__props.display);
  check('and the post stays', article.__props.display === undefined, 'article=' + article.__props.display);
}

// No short ancestor at all: the box's own parent is the last resort, so the text box still goes.
{
  const big = node({}, 400);
  const box = node({ 'data-placeholder': 'Write a comment...', contenteditable: 'true', role: 'textbox' }, 300, big);
  run([box]);
  check('a composer with no short ancestor still hides its own row', big.__props.display === undefined ? false : true,
    'parent display=' + big.__props.display);
}

// What must NOT be touched: search, the post composer, Messenger's message box.
{
  const search = node({ 'aria-label': 'Search Facebook', contenteditable: 'true', role: 'textbox' }, 36, node({}, 60));
  const post = node({ 'aria-label': "What's on your mind?", contenteditable: 'true', role: 'textbox' }, 40, node({}, 80));
  const msg = node({ 'aria-label': 'Message', contenteditable: 'true', role: 'textbox' }, 40, node({}, 70));
  run([search, post, msg]);
  check('the search box is left alone', search.parentElement.__props.display === undefined,
    'display=' + search.parentElement.__props.display);
  check('the post composer is left alone', post.parentElement.__props.display === undefined,
    'display=' + post.parentElement.__props.display);
  check('the message box is left alone', msg.parentElement.__props.display === undefined,
    'display=' + msg.parentElement.__props.display);
}

// A second pass over the same box must not hide anything again (the tick runs every 800 ms).
{
  const article = node({ role: 'article' }, 900);
  const row = node({}, 56, article);
  const box = node({ 'aria-label': 'Comment as Asms Hero', contenteditable: 'true', role: 'textbox' }, 40, row);
  const hide = run([box]);
  let writes = 0;
  const realSet = row.style.setProperty;
  row.style.setProperty = (k, v) => { writes++; realSet.call(row.style, k, v); };
  hide();
  check('a second pass writes nothing', writes === 0, 'writes=' + writes);
}

// Nothing on the page: no throw, no work.
{
  let threw = false;
  try { run([]); } catch (e) { threw = true; }
  check('a page with no composer is quiet', !threw);
}

const failed = results.filter(r => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
