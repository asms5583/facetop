// The price reader behind the comment collector. cPrices is a pure function: a list of comments in,
// prices out. It never invents a number - every entry keeps the comment it came from - so this harness
// checks the number, the unit and the region against comments written the way his feed writes them.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  function cText(el)');
const end = src.indexOf('  function cMore()');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}
function mk(arts, hasMain, path, vh) {
  const doc = {
    querySelectorAll: (sel) => (sel === '[role="article"]' ? arts : []),
    querySelector: (sel) => (sel === '[role="main"]' && hasMain ? { id: 'main' } : null),
  };
  const loc = { pathname: path, search: '' };
  return new Function('document', 'location', 'window', block +
    '\nreturn { cPrices: cPrices, cIsReplyText: cIsReplyText, cLooksTime: cLooksTime, cNameOk: cNameOk, cScope: cScope, cScopeBest: cScopeBest, cOnScreen: cOnScreen, cByText: cByText, cReplyNodes: cReplyNodes, cComments: cComments, cHasReplyWord: cHasReplyWord, cDropContained: cDropContained, cIsNestedRow: cIsNestedRow };')(doc, loc, { innerHeight: vh || 0 });
}
const f = mk([], false, '/');
const prices = (t) => f.cPrices([{ a: 'tester', t: t }]);

// A plain kilo price with a region.
{
  const p = prices('اللبن الجاموسي النهاردة 40 جنيه للكيلو في بنها');
  check('a kilo price is read', p.length === 1 && p[0].v === 40, JSON.stringify(p));
  check('the unit is the kilo', p[0].u === 'كيلو', p[0].u);
  check('the region is the town named', p[0].r === 'بنها', p[0].r);
  check('the comment is kept beside the price', p[0].src.indexOf('بنها') > 0);
}
// Litre, with a decimal comma.
{
  const p = prices('عندنا اللتر ب 22,5 جنيه في طنطا');
  check('a litre price with a comma decimal', p.length === 1 && p[0].v === 22.5, JSON.stringify(p));
  check('the unit is the litre', p[0].u === 'لتر', p[0].u);
  check('the region is the town', p[0].r === 'طنطا', p[0].r);
}
// "kilo and a half".
{
  const p = prices('كيلو ونص ب 55 جنيه في شبين القناطر');
  check('kilo-and-a-half is a unit of its own', p[0].u === 'كيلو ونص', p[0].u);
  check('and its price is read', p[0].v === 55, String(p[0].v));
}
// A number that is not a price is not a price.
{
  const p = prices('عندي 3 بقرات وبياخدوا 20 كيلو علف');
  check('numbers without a currency are not prices', p.length === 0, JSON.stringify(p));
}
// Absurd values are dropped.
{
  const p = prices('اللبن 5000 جنيه');
  check('a price far outside any real range is dropped', p.length === 0, JSON.stringify(p));
}
// Two prices in one comment.
{
  const p = prices('جاموسي 40 جنيه وبقري 28 جنيه في المحلة');
  check('two prices in one comment are both kept', p.length === 2, JSON.stringify(p.map((x) => x.v)));
  check('both carry the same region', p[0].r === 'المحلة' && p[1].r === 'المحلة', p[0].r + '/' + p[1].r);
}
// No region named: the word after "في" is used, and nothing is invented.
{
  const p = prices('السعر 35 جنيه في البلد');
  check('a region is taken from the sentence when no town is known', p[0].r.length > 0, p[0].r);
}
// Latin currency and unit.
{
  const p = prices('40 EGP per kilo in Cairo');
  check('a Latin price is read', p.length === 1 && p[0].v === 40, JSON.stringify(p));
}
// The helpers the four detection strategies lean on. They are what decides whether a block of the page
// is a comment, so they are tested on their own.
{
  check('Reply is a reply control', f.cIsReplyText('Reply') && f.cIsReplyText('رد') && f.cIsReplyText('ردّ'));
  check('Like is not', !f.cIsReplyText('Like') && !f.cIsReplyText('أعجبني'));
  check('3w is a time', f.cLooksTime('3w') && f.cLooksTime('3 أ') && f.cLooksTime('12 د'));
  check('a price is not a time', !f.cLooksTime('40 جنيه'));
  check('a person name is a name', f.cNameOk('Ramdan Mo') && f.cNameOk('Ghorab.ws - غراب'));
  check('a control label is not a name', !f.cNameOk('Reply') && !f.cNameOk('عرض المزيد') && !f.cNameOk('3w'));
}
// The scope rule: a thread only when it can be established. A feed with several posts must stop.
{
  const art = () => ({ parentElement: null, getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }) });
  const one = mk([art()], true, '/');
  const sc1 = one.cScope();
  check('one post on the page is the thread', sc1.how === 'article1' && !sc1.error, JSON.stringify(sc1.how || sc1.error));
  const many = mk([art(), art(), art()], true, '/');
  const sc2 = many.cScope();
  check('a feed with several posts refuses', sc2.error === 'multi', JSON.stringify(sc2.error));
  const single = mk([art(), art()], true, '/permalink/12345/');
  const sc3 = single.cScope();
  check('several blocks on a single-post URL use the page', sc3.how === 'page-single' && !sc3.error, JSON.stringify(sc3.how || sc3.error));
  const none = mk([], true, '/');
  const sc4 = none.cScope();
  check('no post and no post URL refuses', sc4.error === 'nopost', JSON.stringify(sc4.error));
}
// A page feed with several posts: the one on screen is the one read in place.
{
  const btn = (txt) => ({ innerText: txt, textContent: txt, getAttribute: () => '' });
  const art = (top, bottom, reply) => ({
    id: top, parentElement: null,
    getBoundingClientRect: () => ({ top: top, bottom: bottom, height: bottom - top }),
    querySelectorAll: () => (reply ? [btn('Reply')] : []),
  });
  const below = art(900, 1500, true), low = art(500, 1100, true), shown = art(-100, 500, true), noCtl = art(0, 600, false);
  const f1 = mk([below, shown], true, '/SomePage', 800);
  check('on a page feed the article on screen is picked', f1.cOnScreen() === shown, String(f1.cOnScreen() && f1.cOnScreen().id));
  const f2 = mk([noCtl, low], true, '/SomePage', 800);
  check('an article without a comment control is never picked', f2.cOnScreen() === low);
  check('an article wholly below the viewport is not on screen', mk([below], true, '/SomePage', 800).cOnScreen() === null);
  const f3 = mk([noCtl], true, '/SomePage', 800);
  check('nothing with comments on screen gives nothing', f3.cOnScreen() === null);
  check('the strict scope still refuses a page of several posts', f1.cScope().error === 'multi');
}
// What the document looks like when the run starts: empty shells behind a slow paint or a consent wall.
{
  const body = (txt) => ({ innerText: txt });
  const art = (txt) => ({ innerText: txt, parentElement: null, querySelectorAll: () => [] });
  const mkState = (arts, bodyText) => new Function('document', 'location', 'window',
    block + '\nreturn cPageState;')(
    { querySelectorAll: (sel) => (sel === '[role="article"]' ? arts : []), querySelector: () => null, body: body(bodyText || '') },
    { pathname: '/SomePage', search: '' }, { innerHeight: 800 });
  const long = 'x'.repeat(300);
  check('a painted article makes the page ready', mkState([art(long)], '')().ready === 1);
  check('empty shells are not ready', mkState([art(''), art('')], '')().ready === 0);
  check('the longest article is measured', mkState([art('x'.repeat(120)), art('x'.repeat(40))], '')().maxLen === 120);
  check('a consent wall is recognised', mkState([art('')], 'Before you continue, accept all cookies to go on')().consent === 1);
  check('an ordinary page is not a consent wall', mkState([art(long)], 'البان عمر قليوب البلد')[1] === undefined &&
    mkState([art(long)], 'البان عمر قليوب البلد')().consent === 0);
}
// 1.13.8 (Claude's patch): comments found by the word "Reply" alone - no role=button, no aria-label.
{
  function N(tag, own, kids, attrs) {
    const n = { tag: tag, tagName: tag.toUpperCase(), own: own || '', kids: kids || [], parentElement: null, attrs: attrs || {} };
    n.kids.forEach((k) => { k.parentElement = n; });
    Object.defineProperty(n, 'innerText', { get: () => n.own || n.kids.map((k) => k.innerText).join(' ') });
    Object.defineProperty(n, 'children', { get: () => n.kids });
    Object.defineProperty(n, 'firstElementChild', { get: () => n.kids[0] || null });
    n.getAttribute = (a) => (a in n.attrs ? n.attrs[a] : null);
    n.contains = (o) => { for (let x = o; x; x = x.parentElement) if (x === n) return true; return false; };
    n.all = () => { const r = []; (function w(e) { e.kids.forEach((k) => { r.push(k); w(k); }); })(n); return r; };
    n.querySelectorAll = (sel) => {
      if (sel === '[aria-label]') return n.all().filter((e) => 'aria-label' in e.attrs);
      const tags = /^[a-z, ]+$/.test(sel) ? sel.split(',').map((x) => x.trim()) : null;
      return tags ? n.all().filter((e) => tags.indexOf(e.tag) >= 0) : [];
    };
    return n;
  }
  const row = (name, text) => N('div', '', [N('span', name), N('div', text), N('span', '6w'), N('span', 'Like'), N('span', 'Reply')]);
  const c1 = row('Gehan', 'السعر النهاردة 40 جنيه'), c2 = row('Omar', 'وعندنا 38 جنيه');
  const post = N('div', '', [N('div', 'a post about milk prices today'), N('div', '', [c1, c2])]);
  const fx = mk([], true, '/SomePage', 800);
  const L = fx.cByText(post);
  check('two comments are found by the Reply word alone', L.length === 2, String(L.length));
  check('each comment keeps its own text, not its neighbour\'s', L[0].t.indexOf('40') >= 0 && L[0].t.indexOf('38') < 0, JSON.stringify(L.map((x) => x.t)));
  const R = fx.cReplyNodes(post);
  check('only the leaf carrying the word is a reply node', R.length === 2 && R[0].tag === 'span', String(R.length));
  check('a comment that merely says reply is not a control', fx.cReplyNodes(N('div', '', [N('div', 'please reply to me soon')])).length === 0);
  check('cComments falls through to the text strategy', fx.cComments(post).how === 'text', fx.cComments(post).how);
  check('cOnScreen accepts an article whose Reply has no role', fx.cHasReplyWord(post) === true);

  // The glue: textContent joins neighbours with no space ("LikeReply"), so a word-boundary test on the
  // block fails while the leaf still says "Reply".
  const glued = N('div', '', [N('span', 'Like'), N('span', 'Reply')]);
  glued.textContent = 'LikeReply';
  check('glued text does not hide the reply word', fx.cHasReplyWord(glued) === true);
  const gluedRow = N('div', '', [N('span', 'Sam'), N('div', 'سعر 41 جنيه'), glued]);
  const GL = fx.cByText(N('div', '', [gluedRow]));
  check('a comment whose block text is glued is still read', GL.length === 1 && GL[0].t.indexOf('41') >= 0, JSON.stringify(GL.map((x) => x.t)));
  // A plain div with no role and no label is a control too, as long as its own text is the word.
  const plain = N('div', '', [N('span', 'Ali'), N('div', 'سعر 39'), N('div', 'Reply')]);
  check('a plain div carrying Reply counts as a control', fx.cReplyNodes(plain).length === 1, String(fx.cReplyNodes(plain).length));
}
// A long list must keep every comment's words to itself.
{
  const fx = mk([], true, '/SomePage', 800);
  const parent = { a: 'Gehan', w: '6w', t: 'السعر النهاردة 40 جنيه وعندنا كمان 38 جنيه للكيلو' };
  const child = { a: 'Omar', w: '5w', t: 'وعندنا كمان 38 جنيه' };
  const other = { a: 'Ali', w: '4w', t: 'متاح الكمية دي بكرة الصبح' };
  const kept = fx.cDropContained([parent, child, other]);
  check('a row that swallowed another is dropped', kept.length === 2, JSON.stringify(kept.map((x) => x.t)));
  check('the swallowed row is not lost', kept.some((x) => x.t === child.t), JSON.stringify(kept.map((x) => x.t)));
  check('an unrelated row is untouched', kept.some((x) => x.t === other.t));
  const short = { a: 'A', w: '1w', t: 'سعر 40' };
  const long = { a: 'B', w: '2w', t: 'سعر 40 جنيه للكيلو النهاردة' };
  check('a short price inside a longer one is not treated as a swallow',
    fx.cDropContained([short, long]).length === 2, JSON.stringify(fx.cDropContained([short, long]).map((x) => x.t)));
}
// The strategy that found the most comments wins (11:26 AM: four comments came back as one).
{
  function N2(tag, own, kids, attrs) {
    const n = { tag: tag, tagName: tag.toUpperCase(), own: own || '', kids: kids || [], parentElement: null, attrs: attrs || {} };
    n.kids.forEach((k) => { k.parentElement = n; });
    Object.defineProperty(n, 'innerText', { get: () => n.own || n.kids.map((k) => k.innerText).join(' ') });
    Object.defineProperty(n, 'children', { get: () => n.kids });
    Object.defineProperty(n, 'firstElementChild', { get: () => n.kids[0] || null });
    n.getAttribute = (a) => (a in n.attrs ? n.attrs[a] : null);
    n.contains = (o) => { for (let x = o; x; x = x.parentElement) if (x === n) return true; return false; };
    n.all = () => { const r = []; (function w(e) { e.kids.forEach((k) => { r.push(k); w(k); }); })(n); return r; };
    n.querySelectorAll = (sel) => {
      if (sel === '[aria-label]') return n.all().filter((e) => 'aria-label' in e.attrs);
      const tags = /^[a-z, ]+$/.test(sel) ? sel.split(',').map((x) => x.trim()) : null;
      return tags ? n.all().filter((e) => tags.indexOf(e.tag) >= 0) : [];
    };
    return n;
  }
  const row2 = (name, text) => N2('div', '', [N2('span', name), N2('div', text), N2('span', '6w'), N2('span', 'Like'), N2('span', 'Reply')]);
  const labelled = N2('div', '', [N2('span', 'Gehan'), N2('div', 'تعليق واحد بس عليه label')], { 'aria-label': 'Comment by Gehan' });
  const post = N2('div', '', [labelled, row2('A', 'التعليق رقم اتنين'), row2('B', 'التعليق رقم تلاتة'), row2('C', 'التعليق رقم أربعة')]);
  const fx2 = mk([], true, '/SomePage', 800);
  const r = fx2.cComments(post);
  check('the strategy with the most comments wins', r.list.length === 3, JSON.stringify(r.counts));
  check('and it is named in the result', r.how === 'text', r.how);
  check('every strategy ran and the counts are reported', r.counts.split(',').length === 6 && /text=3/.test(r.counts), r.counts);
}
// A reply is a row inside a row: counted apart, and never swallowed by its comment.
{
  function N3(tag, own, kids) {
    const n = { tag: tag, tagName: tag.toUpperCase(), own: own || '', kids: kids || [], parentElement: null, attrs: {} };
    n.kids.forEach((k) => { k.parentElement = n; });
    Object.defineProperty(n, 'innerText', { get: () => n.own || n.kids.map((k) => k.innerText).join(' ') });
    Object.defineProperty(n, 'children', { get: () => n.kids });
    Object.defineProperty(n, 'firstElementChild', { get: () => n.kids[0] || null });
    n.getAttribute = () => null;
    n.contains = (o) => { for (let x = o; x; x = x.parentElement) if (x === n) return true; return false; };
    n.all = () => { const r = []; (function w(e) { e.kids.forEach((k) => { r.push(k); w(k); }); })(n); return r; };
    n.querySelectorAll = (sel) => {
      const tags = /^[a-z, ]+$/.test(sel) ? sel.split(',').map((x) => x.trim()) : null;
      return tags ? n.all().filter((e) => tags.indexOf(e.tag) >= 0) : [];
    };
    return n;
  }
  const replyRow = N3('div', '', [N3('span', 'Sami'), N3('div', 'الرد بتاع سامي على التعليق'), N3('span', 'Reply')]);
  const commentRow = N3('div', '', [N3('span', 'Gehan'), N3('div', 'التعليق الأصلي بتاع جيهان'), N3('span', 'Reply'), replyRow]);
  const post = N3('div', '', [commentRow]);
  const fx3 = mk([], true, '/SomePage', 800);
  const L = fx3.cByText(post);
  check('a reply inside a comment is marked as a reply', L.some((x) => x.r === 1), JSON.stringify(L.map((x) => ({ t: x.t, r: x.r }))));
  check('the comment itself is not marked', L.some((x) => !x.r), JSON.stringify(L.map((x) => ({ t: x.t, r: x.r }))));
  const kept = fx3.cDropContained([
    { a: 'G', w: '1w', t: 'التعليق الأصلي بتاع جيهان', r: 0 },
    { a: 'S', w: '1w', t: 'الرد بتاع سامي على التعليق', r: 1 }
  ]);
  check('a reply is not swallowed by its comment', kept.length === 2, JSON.stringify(kept.map((x) => x.r)));
}
// The name glued to the front of a comment (12:36 PM): the CSV said the page's name as the commenter and
// put the real name at the start of the text.
{
  function N4(tag, own, kids) {
    const n = { tag: tag, tagName: tag.toUpperCase(), own: own || '', kids: kids || [], parentElement: null, attrs: {} };
    n.kids.forEach((k) => { k.parentElement = n; });
    Object.defineProperty(n, 'innerText', { get: () => n.own || n.kids.map((k) => k.innerText).join(' ') });
    Object.defineProperty(n, 'children', { get: () => n.kids });
    Object.defineProperty(n, 'firstElementChild', { get: () => n.kids[0] || null });
    n.getAttribute = () => null;
    n.contains = (o) => { for (let x = o; x; x = x.parentElement) if (x === n) return true; return false; };
    n.all = () => { const r = []; (function w(e) { e.kids.forEach((k) => { r.push(k); w(k); }); })(n); return r; };
    n.querySelectorAll = (sel) => {
      if (sel === 'a[role="link"], a[href]') return n.all().filter((e) => e.tag === 'a');
      const tags = /^[a-z, ]+$/.test(sel) ? sel.split(',').map((x) => x.trim()) : null;
      return tags ? n.all().filter((e) => tags.indexOf(e.tag) >= 0) : [];
    };
    return n;
  }
  const page = 'البان عمر قليوب البلد';
  const header = N4('div', '', [N4('a', page)]);
  const comment = N4('div', '', [
    N4('a', page),
    N4('div', 'جيهان سويلم تقدرى تشرفينا حضرتك وتتاكدى بنفسك'),
    N4('span', 'Reply')
  ]);
  const post = N4('div', '', [header, comment]);
  const doc = {
    querySelectorAll: (sel) => {
      if (sel === '[role="article"]') return [post];
      if (/^[a-z, ]+$/.test(sel)) return post.all().filter((e) => sel.split(',').map((x) => x.trim()).indexOf(e.tag) >= 0);
      return [];
    },
    querySelector: () => null,
    body: { innerText: '' },
  };
  const fx = new Function('document', 'location', 'window', block +
    '\nreturn { cByText: cByText, cPageAuthor: cPageAuthor };')(
    doc, { pathname: '/omarzabdy/posts/pfbid', search: '' }, { innerHeight: 800 });
  const L = fx.cByText(post);
  check('the page name is not taken as the commenter', L.length === 1 && L[0].a === 'جيهان سويلم',
    JSON.stringify(L.map((x) => ({ a: x.a, t: x.t }))));
  check('and the comment text is the comment alone', L.length === 1 &&
    L[0].t === 'تقدرى تشرفينا حضرتك وتتاكدى بنفسك', L[0] && L[0].t);
}
// 1.13.16: desktop-shaped rows, with real text nodes, links, a dialog and an indented reply.
{
  function T(v) { return { nodeType: 3, nodeValue: v }; }
  function E(tag, kids, attrs, left) {
    const n = { nodeType: 1, tag: tag, tagName: tag.toUpperCase(), attrs: attrs || {}, parentElement: null };
    n.childNodes = (kids || []).map((k) => (typeof k === 'string' ? T(k) : k));
    n.children = n.childNodes.filter((k) => k.nodeType === 1);
    n.children.forEach((k) => { k.parentElement = n; });
    n.firstElementChild = n.children[0] || null;
    Object.defineProperty(n, 'textContent', { get: () => n.childNodes.map((k) => (k.nodeType === 3 ? k.nodeValue : k.textContent)).join('') });
    Object.defineProperty(n, 'innerText', { get: () => n.childNodes.map((k) => (k.nodeType === 3 ? k.nodeValue : k.innerText)).join(' ') });
    n.getAttribute = (a) => (a in n.attrs ? n.attrs[a] : null);
    n.contains = (o) => { for (let x = o; x; x = x.parentElement) if (x === n) return true; return false; };
    n.getBoundingClientRect = () => ({ left: left || 0, right: (left || 0) + 100, width: 100 });
    n.querySelectorAll = (sel) => {
      const all = []; (function w(e) { e.children.forEach((k) => { all.push(k); w(k); }); })(n);
      const tags = sel.split(',').map((x) => x.trim());
      return all.filter((e) => tags.indexOf(e.tag) >= 0);
    };
    return n;
  }
  const actions = () => E('div', [E('span', ['6 أ']), E('div', ['أعجبني']), E('div', [E('span', ['رد'])])]);
  const row = (name, words, x) => E('div', [E('a', []), E('div', [E('div', [E('a', [E('span', [name])], {}, x), E('div', words)]), actions()])]);
  const thread = (list) => E('div', [E('h2', [E('a', ['اسم الصفحة'])]), E('div', ['كلام البوست نفسه']), E('div', list)]);
  const fx = mk([], true, '/x/posts/1', 800);

  const two = fx.cByText(thread([row('جيهان سويلم', ['تقدرى تشرفينا'], 0), row('عمر', ['متابعة'], 0)]));
  check('author and words come apart', two.length === 2 && two[0].a === 'جيهان سويلم' && two[0].t === 'تقدرى تشرفينا', JSON.stringify(two));
  check('a comment that is only "متابعة" is kept', two.length === 2 && two[1].t === 'متابعة', JSON.stringify(two));
  check('sibling comments are not replies', two.every((r) => r.r === 0), JSON.stringify(two));
  check('the time is read', two[0] && two[0].w === '6 أ', two[0] && two[0].w);
  const one = fx.cByText(thread([row('Sam', ['سعر 41'], 0)]));
  check('a lone comment does not borrow the post header', one.length === 1 && one[0].a === 'Sam' && one[0].t === 'سعر 41', JSON.stringify(one));
  const re = fx.cByText(thread([row('Sam', ['كام'], 0), E('div', [row('Ali', [E('a', ['Sam']), ' 40 جنيه'], 48)])]));
  check('an indented sibling is a reply', re.length === 2 && re[0].r === 0 && re[1].r === 1, JSON.stringify(re));
  check('a mention stays in the words, not the author', re[1] && re[1].a === 'Ali' && re[1].t === 'Sam 40 جنيه', JSON.stringify(re));
  const same = fx.cByText(thread([row('Sam', ['كام'], 0), row('Sam', ['كام'], 0)]));
  check('the same words twice are two comments', same.length === 2, String(same.length));
  const many = [];
  for (let i = 0; i < 540; i++) many.push(row('Name ' + i, ['text ' + i], 0));
  check('a 540-comment thread is read whole', fx.cByText(thread(many)).length === 540);

  const dlg = thread([row('Sam', ['اول'], 0), row('Ali', ['تاني'], 0)]);
  const art = E('div', [row('Sam', ['اول'], 0)]);
  const doc = { querySelectorAll: (s) => (s === '[role="dialog"]' ? [dlg] : s === '[role="article"]' ? [art] : []), querySelector: () => null };
  const sb = new Function('document', 'location', 'window', block + '\nreturn cScopeBest;')(doc, { pathname: '/x/posts/1', search: '' }, {})();
  check('on a post URL the dialog is read, not one comment', sb.how === 'dialog' && sb.n === 2, sb.how + ' ' + sb.n);
}
// The link probe answers in numbers only.
{
  const src2 = src.slice(src.indexOf('  window.__fbcLinkProbe'), src.indexOf('  window.__fbcChallenge'));
  const el = (href, text) => ({ textContent: text, getAttribute: (n) => (n === 'href' ? href : null) });
  const links = [el('#', '3w'), el('/u?__cft__[0]=x', '2 د'), el('/a/posts/pfbid1', 'اسم شخص')];
  const win = {};
  new Function('document', 'window', 'CLINK', src2)({ querySelectorAll: (s) => (s === 'a' ? links : []) }, win, /\/posts\//);
  const o = win.__fbcLinkProbe();
  check('the probe sorts the time links by their address', o.timeA === 2 && o.timeHash === 1 && o.timeCft === 1 && o.link === 1, JSON.stringify(o));
  check('and carries no word or address', !/pfbid|اسم|__cft__\[/.test(JSON.stringify(o)));
}
// The post's own furniture glued to the front of a comment (3:33 PM, from the real CSV): the absolute
// date, the relative time, and a "· by author" badge.
{
  const src2 = src.slice(src.indexOf('  var C_LEAD = '), src.indexOf('  function cPush('));
  const f = new Function('window', src2 + '\nreturn cStripLead;')({});
  check('an absolute date is stripped from the front', f('Monday, December 14, 2026 at 4:25 PM 6d كام السعر الكيلو') === 'كام السعر الكيلو',
    f('Monday, December 14, 2026 at 4:25 PM 6d كام السعر الكيلو'));
  check('the date without a weekday goes too', f('December 14, 2026 at 4:25 PM كام') === 'كام');
  check('a relative time and a badge go', f('15h · by author اللي جاي نار') === 'اللي جاي نار');
  check('a bare relative time goes', f('6d متاح') === 'متاح');
  check('an ordinary comment is untouched', f('سعر 40 جنيه للكيلو') === 'سعر 40 جنيه للكيلو');
  check('a comment that starts with a number is kept', f('40 جنيه الكيلو') === '40 جنيه الكيلو');
}
const passed = results.filter(Boolean).length;
console.log('\n' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
