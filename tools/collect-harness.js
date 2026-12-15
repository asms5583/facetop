// The price reader behind the comment collector. cPrices is a pure function: a list of comments in,
// prices out. It never invents a number - every entry keeps the comment it came from - so this harness
// checks the number, the unit and the region against comments written the way his feed writes them.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf('  var C_REPLY = ');
const end = src.indexOf('  function cMore()');
if (start < 0 || end < 0) throw new Error('block markers not found');
const block = src.slice(start, end);

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}
const f = new Function('document', block + '\nreturn { cPrices: cPrices, cIsReplyText: cIsReplyText, cLooksTime: cLooksTime, cNameOk: cNameOk };')({ querySelectorAll: () => [], querySelector: () => null });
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
const passed = results.filter(Boolean).length;
console.log('\n' + passed + '/' + results.length + ' passed');
process.exit(passed === results.length ? 0 : 1);
