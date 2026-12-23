// Harness for the app's own shell in clean.js: the room the two bars take in the page, and the rule
// that removes Facebook's own top banner so there are not two of them. No device and no Facebook:
// the block is sliced out of the real file and run against a fake document, the way the other
// harnesses here work.
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');
const start = src.indexOf("  // ---------- the app's own shell: the room its two bars take");
const end = src.indexOf('  // His zoom complaint, in his words');
if (start < 0 || end < 0 || end < start) throw new Error('shell block markers not found');
const block = src.slice(start, end);

function world(cfg) {
  const style = {
    _p: {}, writes: 0, _z: '',
    setProperty(k, v) { this._p[k] = v; this.writes++; },
    get zoom() { return this._z; },
    set zoom(v) { this._z = v; },
  };
  const document = { documentElement: { style } };
  const fn = new Function('window', 'document', 'C', block +
    '\n;return {shellCss: shellCss, shellPad: shellPad, hide: SHELL_HIDE_BANNER};');
  return { api: fn({}, document, cfg), style };
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

// 1. Shell off: the page is exactly as it was - no banner rule, no padding written.
{
  const w = world({ shell: false });
  check('shell off: no banner rule', w.api.shellCss() === '', JSON.stringify(w.api.shellCss()));
  w.api.shellPad();
  check('shell off: nothing written', w.style.writes === 0, 'writes=' + w.style.writes);
}

// 2. Shell on: the page's own top banner goes, and only that rule is added.
{
  const w = world({ shell: true });
  const css = w.api.shellCss();
  check('shell on: the banner rule is added', css.indexOf('div[role="banner"]') === 0, css);
  check('shell on: the banner is hidden, not moved', css.indexOf('display:none') > 0, css);
  // 1.14.1: the page is also told to fit the screen width - Facebook's desktop layout is wider than
  // the phone, and its text came out cut on both sides. Two rules in all, and nothing else.
  check('shell on: the page is asked to fit the width', css.indexOf('min-width:0') > w.api.hide.length, css);
  check('shell on: nothing else is added', css.indexOf(w.api.hide) === 0 && css.split('}').length === 4, css);
}

// 3. The default heights, at the page's own zoom.
{
  const w = world({ shell: true });
  w.api.shellPad();
  check('56 dp of top bar in page px', w.style._p['padding-top'] === '56px', String(w.style._p['padding-top']));
  check('64 dp of tabs in page px', w.style._p['padding-bottom'] === '64px', String(w.style._p['padding-bottom']));
}

// 4. The same room at a zoomed page: a style value is page px, the bar is a screen size.
{
  const w = world({ shell: true });
  w.style.zoom = '0.75';
  w.api.shellPad();
  check('top bar grows by the zoom', w.style._p['padding-top'] === '75px', String(w.style._p['padding-top']));
  check('tabs grow by the zoom', w.style._p['padding-bottom'] === '85px', String(w.style._p['padding-bottom']));
}

// 5. A second call with nothing changed writes nothing: this runs on every tick.
{
  const w = world({ shell: true });
  w.api.shellPad();
  const first = w.style.writes;
  w.api.shellPad();
  w.api.shellPad();
  check('no rewrite when nothing changed', w.style.writes === first, 'writes=' + w.style.writes);
  w.style.zoom = '0.9';
  w.api.shellPad();
  check('a zoom change is followed', w.style._p['padding-top'] === '62px', String(w.style._p['padding-top']));
}

// 6. Heights come from the app, not from a number written here twice.
{
  const w = world({ shell: true, shellTop: 72, shellBottom: 80 });
  w.api.shellPad();
  check('custom top height', w.style._p['padding-top'] === '72px', String(w.style._p['padding-top']));
  check('custom bottom height', w.style._p['padding-bottom'] === '80px', String(w.style._p['padding-bottom']));
}

// 7. The shell is on but the app sent no heights: the two bars still get their room.
{
  const w = world({ shell: true });
  w.api.shellPad();
  check('no heights in the config: the bars still get their room',
    w.style._p['padding-top'] === '56px' && w.style._p['padding-bottom'] === '64px',
    w.style._p['padding-top'] + '/' + w.style._p['padding-bottom']);
}

const failed = results.filter((r) => !r.ok).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
