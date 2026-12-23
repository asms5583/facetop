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

function world(cfg, path) {
  const style = {
    _p: {}, writes: 0, _z: '',
    setProperty(k, v) { this._p[k] = v; this.writes++; },
    get zoom() { return this._z; },
    set zoom(v) { this._z = v; },
  };
  const document = { documentElement: { style } };
  const location = { pathname: path == null ? '/' : path };
  const fn = new Function('window', 'document', 'C', 'location', block +
    '\n;return {shellCss: shellCss, shellPad: shellPad, hide: SHELL_HIDE_BANNER, settings: settingsRoute};');
  return { api: fn({}, document, cfg, location), style };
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

// 2. Shell on: two rules and nothing else. Facebook's own banner is deliberately left alone since
// 1.2.4: hiding it shifted the page and a tap landed on the row below.
{
  const w = world({ shell: true });
  const css = w.api.shellCss();
  check('shell on: the banner is left alone', w.api.hide === '' && css.indexOf('role="banner"') < 0, css);
  check('shell on: the page is asked to fit the width', css.indexOf('body{min-width:0!important}') === 0, css);
  check('shell on: the compose button is hidden by its name', css.indexOf('aria-label*="New message" i]') > 0 && css.indexOf('display:none') > 0, css);
  check('shell on: nothing else is added', css.split('}').length === 3, css);
}

// 2b. Facebook's own settings page: the fit rule is left out there, and the compose rule stays.
// The fit rule drops Facebook's minimum width; on a phone that squeezes the settings dialog's two
// columns onto each other, and the section's pane ends up over the rows - his 1.2.4 report shows the
// click landing on the pane (a 352x618 div) instead of the row's span, and the row never opened.
{
  const w = world({ shell: true }, '/settings/');
  const css = w.api.shellCss();
  check('settings route: the page keeps the width Facebook gives it', css.indexOf('min-width') < 0, css);
  check('settings route: the compose button is still hidden', css.indexOf('aria-label*="New message" i]') > 0, css);
  check('settings route: nothing else is added', css.split('}').length === 2, css);
  const sec = world({ shell: true }, '/settings/media');
  check('a settings section is the same page', sec.api.shellCss().indexOf('min-width') < 0, sec.api.shellCss());
  const off = world({ shell: true }, '/');
  check('every other page still gets the fit rule',
    off.api.shellCss().indexOf('body{min-width:0!important}') === 0, off.api.shellCss());
  const near = world({ shell: true }, '/settingsomething');
  check('a page that only starts with the word is not a settings page', near.api.settings() === false,
    String(near.api.settings()));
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
