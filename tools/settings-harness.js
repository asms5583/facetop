// Facebook's own settings, and the app's shell. His 1.2.9 report: the rows in Facebook's settings do
// not open while the shell is on.
//
// What this harness pins, in the real code:
//   1. a tap on a settings row is never prevented or stopped by the page layer - not on his page,
//      and not on a page whose container happens to hold a video as well;
//   2. a tap that really is on a video is still the video's (the feed behaviour is not lost);
//   3. the page layer adds nothing of its own to a settings page;
//   4. the shell's fit rule is not applied to Facebook's own settings pages, and still is everywhere
//      else: that rule drops Facebook's minimum width, which on a phone squeezes the settings dialog
//      until the section's pane sits over the rows - his 1.2.4 report shows the click landing on the
//      pane (a 352x618 div) instead of the row's own span;
//   5. a post's photo is measured on every report, video or no video, so the next report carries the
//      crop's numbers (nat / box / par / of / iw / cut).
const fs = require('fs');
const src = fs.readFileSync(process.env.CLEAN_JS || (__dirname + '/../app/src/main/assets/clean.js'), 'utf8');

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}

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

// ---------- a very small DOM, enough for the tap block ----------

function matches(el, sel) {
  return sel.split(',').some((one) => {
    one = one.trim();
    const attr = one.match(/^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
    if (attr) {
      const v = el.getAttribute(attr[1]);
      if (v == null) return false;
      return attr[2] == null || v === attr[2];
    }
    return el.tagName === one.toUpperCase();
  });
}

function node(tag, attrs, rect) {
  const el = {
    tagName: tag.toUpperCase(), children: [], parentElement: null,
    _attrs: attrs || {}, _rect: rect || { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 },
    _listeners: {},
    style: { setProperty() {}, },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    getBoundingClientRect() { return this._rect; },
    contains(o) { for (let p = o; p; p = p.parentElement) if (p === this) return true; return false; },
    matches(sel) { return matches(this, sel); },
    closest(sel) { for (let p = this; p; p = p.parentElement) if (matches(p, sel)) return p; return null; },
    querySelector(sel) { const all = this.querySelectorAll(sel); return all.length ? all[0] : null; },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { n.children.forEach((c) => { if (matches(c, sel)) out.push(c); walk(c); }); };
      walk(this);
      return out;
    },
  };
  return el;
}

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

// A settings page: a dialog, a nav row, a section pane that covers the rows below y=225, and (in the
// second world) a player wrapper that also holds a row.
function settingsPage(opts) {
  opts = opts || {};
  const body = node('body', {}, rect(0, 0, 360, 694));
  const dialog = node('div', { role: 'dialog' }, rect(0, 60, 360, 634));
  body.appendChild(dialog);
  const nav = node('div', {}, rect(0, 60, 360, 400));
  dialog.appendChild(nav);

  const row = node('div', {}, rect(0, 100, 360, 44));       // a row that is a plain div, like his
  const label = node('span', {}, rect(0, 106, 284, 30));    // ...with the label inside it
  row.appendChild(label);
  nav.appendChild(row);

  const pane = node('div', {}, rect(8, 225, 352, 618));     // the section pane over the rows below
  dialog.appendChild(pane);

  const opened = [];
  row.addEventListener('click', () => opened.push('media'));

  let video = null;
  if (opts.video) {
    const wrap = node('div', { role: 'presentation' }, rect(0, 600, 360, 200));
    dialog.appendChild(wrap);
    video = node('video', {}, rect(0, 600, 360, 200));
    wrap.appendChild(video);
    video.paused = true;
    video.play = () => { video.paused = false; return { catch() {} }; };
    video.pause = () => { video.paused = true; };
    if (opts.rowInWrapper) wrap.appendChild(row);   // the row lives in the same box as the video
  }

  const doc = {
    body,
    documentElement: body,
    _listeners: {},
    addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
    querySelectorAll(sel) { const out = []; if (matches(body, sel)) out.push(body); body.querySelectorAll(sel).forEach((e) => out.push(e)); return out; },
    elementFromPoint() { return null; },
    createElement(tag) { return node(tag); },
  };
  return { doc, body, row, label, pane, video, opened, nav };
}

// Fire a tap the way the page sees it: our capture listeners first, then the target's own.
function tap(world, target, x, y) {
  let prevented = false, stopped = false;
  const e = {
    target, clientX: x, clientY: y,
    preventDefault() { prevented = true; },
    stopImmediatePropagation() { stopped = true; },
    stopPropagation() { stopped = true; },
  };
  const doc = world.doc;
  ['pointerdown', 'pointerup', 'click'].forEach((type) => {
    (doc._listeners[type] || []).forEach((f) => { if (!stopped) f(e); });
    if (!stopped) {
      for (let p = target; p && !stopped; p = p.parentElement) {
        (p._listeners[type] || []).forEach((f) => { if (!stopped) f(e); });
      }
    }
  });
  return { prevented, stopped };
}

function pageLayer(opts) {
  const w = settingsPage(opts);
  const start = src.indexOf('  if (!window.__fbcVideoTap) {');
  const end = src.indexOf('  // Facebook\'s own "You are currently offline. Refresh" banner');
  if (start < 0 || end < 0 || end < start) throw new Error('video tap block markers not found');
  const block = src.slice(start, end);
  const win = { __fbcCfg: {} };
  const fn = new Function('window', 'document', 'innerWidth', 'innerHeight', block +
    '\nreturn { took: function () { return window.__fbcVT || 0; }, why: function () { return window.__fbcVX || ""; } };');
  const api = fn(win, w.doc, 360, 694);
  return Object.assign(w, { api, win });
}

// 1. His page: a settings row, no video on the page at all. The row's own click must run untouched.
{
  const w = pageLayer({ video: false });
  const before = w.body.children.length;
  const r = tap(w, w.label, 150, 120);
  check('a settings row opens with the shell on', w.opened.length === 1, 'opened=' + JSON.stringify(w.opened));
  check('and nothing of ours prevents or stops the tap', !r.prevented && !r.stopped,
    'prevented=' + r.prevented + ' stopped=' + r.stopped);
  check('the page layer adds nothing to the page', w.body.children.length === before,
    'children=' + w.body.children.length);
  check('and no tap is counted as a video tap', w.api.took() === 0, 'took=' + w.api.took());
}

// 2. The row lives in the same box as a video, and the finger is not on the video. The row still gets
//    its click: a video that merely shares a container is not the thing he touched.
{
  const w = pageLayer({ video: true, rowInWrapper: true });
  const r = tap(w, w.label, 150, 120);
  check('a row beside a video still opens', w.opened.length === 1, 'opened=' + JSON.stringify(w.opened));
  check('the video does not take that tap', w.api.took() === 0 && w.api.why() !== 'taken',
    'took=' + w.api.took() + ' why=' + w.api.why());
  check('and the tap is not prevented', !r.prevented && !r.stopped,
    'prevented=' + r.prevented + ' stopped=' + r.stopped);
  check('the video is left paused', w.video.paused === true, 'paused=' + w.video.paused);
}

// 3. A tap that really is on the picture is still the video's: the feed behaviour must not be lost.
{
  const w = pageLayer({ video: true });
  const r = tap(w, w.video, 150, 700);
  check('a tap on the video is taken by us', w.api.took() === 1, 'took=' + w.api.took());
  check('and it starts the picture', w.video.paused === false, 'paused=' + w.video.paused);
  check('which is a prevented tap, on purpose', r.prevented === true, 'prevented=' + r.prevented);
}

// 4. The shell's own rules, by route: the fit rule is for the page he reads, not for Facebook's
//    settings dialog, where it squeezes the two columns onto each other.
{
  const start = src.indexOf("  // Facebook's own settings are a two-column desktop dialog");
  const end = src.indexOf('  var shellTopLast = -1, shellBotLast = -1;');
  if (start < 0 || end < 0) throw new Error('shell css markers not found');
  const block = src.slice(start, end);
  const css = (cfg, path) => {
    const loc = { pathname: path };
    const fn = new Function('C', 'location', 'SHELL_FIT', 'SHELL_NO_COMPOSE', block +
      '\nreturn shellCss();');
    return fn(cfg, loc, 'FIT', 'COMPOSE');
  };
  check('shell off: no rule at all', css({ shell: false }, '/settings/') === '', css({ shell: false }, '/settings/'));
  check('shell on, feed: the fit rule and the compose rule', css({ shell: true }, '/') === 'FITCOMPOSE',
    css({ shell: true }, '/'));
  check('shell on, settings: the fit rule is left out', css({ shell: true }, '/settings/') === 'COMPOSE',
    css({ shell: true }, '/settings/'));
  check('shell on, a settings section: left out too', css({ shell: true }, '/settings/media') === 'COMPOSE',
    css({ shell: true }, '/settings/media'));
  check('a page that only looks like settings keeps the fit rule',
    css({ shell: true }, '/settingsomething') === 'FITCOMPOSE', css({ shell: true }, '/settingsomething'));
}

// 5. The crop's numbers are in every report, not only in the ones that happen to have a video.
{
  const photo = node('img', {}, rect(-40, 300, 440, 500));
  photo.naturalWidth = 1080; photo.naturalHeight = 1350;
  const par = node('div', {}, rect(0, 300, 360, 500));
  par.appendChild(photo);
  const doc = {
    querySelectorAll(sel) { return sel.indexOf('img') >= 0 ? [photo] : []; },
  };
  const fn = new Function('document', 'innerWidth', 'innerHeight', 'getComputedStyle', cut('imgReport') +
    '\nreturn imgReport();');
  const out = fn(doc, 360, 694, () => ({ objectFit: 'cover' }));
  check('a photo is measured with no video on the page', /^nat=1080x1350/.test(out), out);
  check('the box, its parent, the fit and the screen width are all there',
    out.indexOf('box=440x500') > 0 && out.indexOf('par=360x500') > 0 && out.indexOf('of=cover') > 0 && out.indexOf('iw=360') > 0, out);
  check('and the report says the box runs past the screen', out.indexOf('cut=1') > 0, out);
  const inside = node('img', {}, rect(0, 300, 360, 500));
  const doc2 = { querySelectorAll(sel) { return sel.indexOf('img') >= 0 ? [inside] : []; } };
  const out2 = fn(doc2, 360, 694, () => ({ objectFit: 'cover' }));
  check('a box that fits the screen is not called a cut', out2.indexOf('cut=0') > 0, out2);
}

const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exit(failed ? 1 : 0);
