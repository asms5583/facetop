// The like/comment/share row. His posts carry a blue «إرسال رسالة» pill on the right of that row, and
// «لا خليهم بنفس القرب» rules out spreading the three buttons. This harness runs the real actBtn() and
// centerOne() out of clean.js against a fake row and checks what they write: an automatic margin on each
// end of the group and nothing on the three cells themselves, so no button changes width and no gap
// changes. It also covers the two reasons the 1.8.8 report read row[f=0 s=0 w=missing] on his feed: a
// row drawn from text with no aria-label, and a post whose photo carousel fills the first 80 candidates.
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

function el(label, kids) {
  const props = {};
  const e = {
    __props: props,
    __label: label,
    __text: '',
    children: kids || [],
    style: { setProperty(k, v) { props[k] = v; }, cssText: '' },
    getAttribute(n) { return n === 'aria-label' ? label : null; },
    querySelectorAll() { return []; },
    contains(o) {
      if (o === e) return true;
      return e.children.some((c) => c.contains(o));
    },
    get parentElement() { return e.__parent || null; },
    get textContent() { return e.__text; },
    querySelector(sel) { return e.__icon && sel === 'svg,img,[role="img"]' ? {} : null; },
    getBoundingClientRect() { return e.__rect || { top: 100, left: 0, width: 60, height: 40 }; },
  };
  for (const c of e.children) c.__parent = e;
  return e;
}

// A fake post: article > row > [like, comment, share, (pill)], with optional decoys in front of the row.
function build(opts) {
  const o = opts || {};
  if (o.shape) {
    // His 1.8.8 row: an icon and a count, no label anywhere, with the reaction chips trailing.
    const mk = (count) => {
      const e = el(null);
      e.__icon = true;
      e.__text = count;
      return e;
    };
    const like = mk(o.counts ? o.counts[0] : '1.4K');
    const cmt = mk(o.counts ? o.counts[1] : '1K');
    const shr = mk(o.counts ? o.counts[2] : '178');
    const vv = !!o.vertical;
    like.__rect = { top: 100, left: 10, width: 60, height: 40 };
    cmt.__rect = { top: vv ? 160 : 100, left: vv ? 10 : 100, width: 60, height: 40 };
    shr.__rect = { top: vv ? 220 : 100, left: vv ? 10 : 200, width: 60, height: 40 };
    const chips = el(null);
    chips.__icon = true;
    chips.__text = '';
    const row = el('row', [like, cmt, shr, chips]);
    const article = el('article', [row]);
    const flat = [like, cmt, shr, chips];
    article.querySelectorAll = (sel) => (sel === '[role="button"],[aria-label]' ? [] : flat);
    return { article, row, like, cmt, shr, pill: chips };
  }
  const mk = (label) => {
    const e = el(o.textOnly ? null : label);
    if (o.textOnly) e.__text = label;
    return e;
  };
  const like = mk(o.likeLabel || 'Like');
  const cmt = mk(o.cmtLabel || 'Comment');
  const shr = o.noShare ? null : mk(o.shrLabel || 'Share');
  // One line by default, like his row: same top, lefts increasing. o.vertical stacks them, which is
  // the reel rail and must not be centred.
  const v = !!o.vertical;
  like.__rect = { top: 100, left: 10, width: 60, height: 40 };
  cmt.__rect = { top: v ? 160 : 100, left: v ? 10 : 100, width: 60, height: 40 };
  if (shr) shr.__rect = { top: v ? 220 : 100, left: v ? 10 : 200, width: 60, height: 40 };
  const kids = [like, cmt];
  if (shr) kids.push(shr);
  if (o.pill) kids.push(el(o.pillLabel || 'Send message'));
  const row = el('row', kids);
  const decoys = [];
  for (let i = 0; i < (o.decoys || 0); i++) {
    // A photo in a carousel: an aria-label long enough that the row matcher must skip it.
    decoys.push(el('May be an image of ' + i + ' people and text'));
  }
  const article = el('article', [row]);
  const flat = decoys.concat([like, cmt].concat(shr ? [shr] : []));
  article.querySelectorAll = (sel) => (sel === '[role="button"],[aria-label]' ? flat : []);
  return { article, row, like, cmt, shr, pill: kids[kids.length - 1] };
}

function run(w, display) {
  const countRe = src.slice(src.indexOf('var COUNT_RE = '), src.indexOf('\n', src.indexOf('var COUNT_RE = '))).trim();
  const body = 'var rowFound = 0, rowSet = 0, rowWhy = "-", rowExtra = 0, rowSeen = "", rowRule = "-", rowCounts = "-";\n' +
    'var reCache = {};\n' + countRe + '\n' +
    'var ROW_LIKE = ["Like", "Unlike", "Remove Like", "أعجبني", "إعجاب", "إلغاء الإعجاب"];\n' +
    'var ROW_CMT = ["Comment", "تعليق"];\n' +
    'var ROW_SHR = ["Share", "مشاركة", "شارك"];\n' +
    cut('wordRe') + '\n' + cut('actBtn') + '\n' + cut('isCountCell') + '\n' + cut('shapeRow') + '\n' +
    cut('cellText') + '\n' + cut('centerOne') +
    '\nreturn { centerOne: centerOne, get: function () { return { found: rowFound, set: rowSet, why: rowWhy, extra: rowExtra, seen: rowSeen, rule: rowRule, counts: rowCounts }; } };';
  const api = new Function('document', 'getComputedStyle', body)({}, () => ({ display: display || 'flex' }));
  api.centerOne(w.article);
  return api.get();
}

// A row with the pill: the three cells keep their own width, the group gets one auto margin on each
// end, and the pill is pinned to its own width so nothing stretches it.
{
  const w = build({ pill: true });
  const r = run(w);
  check('the row is recognised', r.found === 1 && r.set === 1, JSON.stringify(r));
  check('one extra cell is counted', r.extra === 1, 'extra=' + r.extra);
  check('the first button gets the left auto margin', w.like.__props['margin-left'] === 'auto',
    'margin-left=' + w.like.__props['margin-left']);
  check('the last button gets the right auto margin', w.shr.__props['margin-right'] === 'auto',
    'margin-right=' + w.shr.__props['margin-right']);
  check('the middle button gets no auto margin',
    !w.cmt.__props['margin-left'] && !w.cmt.__props['margin-right'],
    JSON.stringify(w.cmt.__props));
  check('no button is given a flex size', !w.like.__props.flex && !w.cmt.__props.flex && !w.shr.__props.flex,
    'like=' + w.like.__props.flex + ' cmt=' + w.cmt.__props.flex + ' shr=' + w.shr.__props.flex);
  check('the pill keeps its own width', w.pill.__props.flex === '0 0 auto', 'pill flex=' + w.pill.__props.flex);
  check('the pill is not pulled into the group',
    !w.pill.__props['margin-left'] && !w.pill.__props['margin-right'], JSON.stringify(w.pill.__props));
  check('the report says the row carried an extra cell', r.why === 'ok+1', 'why=' + r.why);
}

// No pill in the row: the group is still centred as a unit, and nothing is spread.
{
  const w = build({ pill: false });
  const r = run(w);
  check('a three-cell row is centred the same way', r.why === 'ok' && r.extra === 0, JSON.stringify(r));
  check('first cell auto left', w.like.__props['margin-left'] === 'auto');
  check('last cell auto right', w.shr.__props['margin-right'] === 'auto');
  check('and still nothing is stretched', !w.like.__props.flex && !w.cmt.__props.flex && !w.shr.__props.flex);
}

// The Arabic row, named the way Facebook names it in Arabic.
{
  const w = build({ likeLabel: 'أعجبني', cmtLabel: 'تعليق', shrLabel: 'مشاركة' });
  const r = run(w);
  check('the Arabic row is recognised', r.why === 'ok', JSON.stringify(r));
  check('and it is centred the same way', w.like.__props['margin-left'] === 'auto' && w.shr.__props['margin-right'] === 'auto');
}

// A row drawn from text only, with no aria-label: what the 1.8.8 matcher could not see at all.
{
  const w = build({ textOnly: true });
  const r = run(w);
  check('a row with no aria-label, only text, is found', r.why === 'ok', JSON.stringify(r));
  check('and centred', w.like.__props['margin-left'] === 'auto');
}

// His feed: a post with a photo carousel, so more than 80 aria-labelled elements come before the row.
// The old matcher stopped at 80 and reported missing; the row is 120 elements deep here.
{
  const w = build({ decoys: 120, pill: true });
  const r = run(w);
  check('a row past 80 labelled images is still found', r.why === 'ok+1', JSON.stringify(r));
  check('and centred', w.like.__props['margin-left'] === 'auto' && w.shr.__props['margin-right'] === 'auto');
}

// A reaction he has already given: the button is no longer called "Like".
{
  const w = build({ likeLabel: 'Remove Like' });
  const r = run(w);
  check('an already-liked post is recognised', r.why === 'ok', JSON.stringify(r));
}

// A post whose row really is missing one button: the report must say which one.
{
  const w = build({ noShare: true });
  const r = run(w);
  check('the missing button is named', r.why === 'missing:shr', 'why=' + r.why);
  check('and the labels seen are kept for the report', r.seen.length > 0, 'seen=' + r.seen);
}

// His actual row: no words anywhere, three cells that each hold an icon and a count.
{
  const w = build({ shape: true });
  const r = run(w);
  check('a row of icon + count is found by its shape', r.why === 'ok+1', JSON.stringify(r));
  check('and the report names the rule that matched', r.rule === 'shape', 'rule=' + r.rule);
  check('and the three counts it read', r.counts === '1.4K/1K/178', 'counts=' + r.counts);
  check('the group is centred, the chips left where they are',
    w.like.__props['margin-left'] === 'auto' && w.shr.__props['margin-right'] === 'auto' &&
    !w.pill.__props['margin-left'] && w.pill.__props.flex === '0 0 auto',
    JSON.stringify([w.like.__props, w.shr.__props, w.pill.__props]));
  check('and no button is resized', !w.like.__props.flex && !w.cmt.__props.flex && !w.shr.__props.flex);
}
// A row with only two count cells is not a row: nothing is touched.
{
  const w = build({ shape: true, counts: ['12', '3'] });
  const r = run(w);
  check('two count cells are not mistaken for the row', r.why.indexOf('missing') === 0, JSON.stringify(r));
  check('and nothing was written', !w.like.__props['margin-left']);
}
// A vertical stack - the reel rail - is not the row, however the counts look.
{
  const w = build({ shape: true, vertical: true });
  const r = run(w);
  check('a vertical stack is refused', r.why === 'notoneline', JSON.stringify(r));
  check('and nothing is written on it', !w.like.__props['margin-left'] && !w.shr.__props['margin-right']);
}
// A row that is not a flex container is left alone, and says so.
{
  const w = build({ pill: true });
  const r = run(w, 'block');
  check('a non-flex row is refused', r.why === 'notflex:block' && r.set === 0, JSON.stringify(r));
  check('and nothing was written on it', !w.like.__props['margin-left'] && !w.pill.__props.flex);
}

const passed = results.filter(Boolean).length;
console.log('\n' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
