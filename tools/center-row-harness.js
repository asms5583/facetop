// The like/comment/share row. His posts carry a blue «إرسال رسالة» pill on the right of that row, and
// «لا خليهم بنفس القرب» rules out spreading the three buttons. This harness runs the real centerOne()
// out of clean.js against a fake row and checks what it writes: an automatic margin on each end of the
// group and nothing on the three cells themselves, so no button changes width and no gap changes.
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
    children: kids || [],
    style: { setProperty(k, v) { props[k] = v; }, cssText: '' },
    getAttribute(n) { return n === 'aria-label' ? label : null; },
    querySelectorAll() { return []; },
    contains(o) {
      if (o === e) return true;
      return e.children.some((c) => c.contains(o));
    },
    get parentElement() { return e.__parent || null; },
  };
  for (const c of e.children) c.__parent = e;
  return e;
}

function build(opts) {
  // article > row > [like, comment, share, (pill)]
  const like = el('Like'), cmt = el('تعليق'), shr = el('مشاركة');
  const kids = [like, cmt, shr];
  if (opts.pill) kids.push(el(opts.pillLabel || 'إرسال رسالة'));
  const row = el('row', kids);
  const article = el('article', [row]);
  article.querySelectorAll = (sel) => (sel === '[role="button"],[aria-label]' ? [like, cmt, shr] : []);
  return { article, row, like, cmt, shr, pill: kids[3] };
}

function run(w, display) {
  const body = 'var rowFound = 0, rowSet = 0, rowWhy = "-", rowExtra = 0;\n' +
    'var ROW_LIKE = ["Like", "أعجبني", "إعجاب"];\n' +
    'var ROW_CMT = ["Comment", "تعليق"];\n' +
    'var ROW_SHR = ["Share", "مشاركة"];\n' +
    cut('actBtn') + '\n' + cut('centerOne') +
    '\nreturn { centerOne: centerOne, get: function () { return { found: rowFound, set: rowSet, why: rowWhy, extra: rowExtra }; } };';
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
