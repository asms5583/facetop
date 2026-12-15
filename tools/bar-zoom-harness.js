// The button row on a zoomed page: 1.0 wrote a screen-pixel top straight into a style, so with the
// page zoom at 0.77 the row landed 23% too high (a report showed barTop=659 and a rect of 507).
// The real barTick and pictureRect are cut out of clean.js and run against a fake browser that models
// the rule that caused it: a style value is in page px, and getBoundingClientRect returns it after the
// zoom. So a check here fails on the old code and passes only when the division is right.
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

// The fake browser: styles are page px, rects come back multiplied by the zoom.
function makeEnv(opts) {
  const zh = opts.zh;
  function el(extra) {
    const props = {};
    const e = {
      __props: props,
      children: extra && extra.children || [],
      isConnected: true,
      style: {
        cssText: '',
        setProperty(k, v) { props[k] = v; },
        get display() { return props.display || 'flex'; },
        set display(v) { props.display = v; },
      },
      getBoundingClientRect() {
        const px = (k, d) => { const v = parseFloat(props[k]); return isNaN(v) ? d : v; };
        const left = px('left', extra && extra.left || 0), top = px('top', extra && extra.top || 0);
        const w = px('width', extra && extra.width || 0), h = px('height', extra && extra.height || 0);
        return { left: left * zh, top: top * zh, width: w * zh, height: h * zh,
                 right: (left + w) * zh, bottom: (top + h) * zh };
      },
      setAttribute() {},
      appendChild(c) { this.children.push(c); },
      addEventListener() {},
    };
    return e;
  }
  const bar = el({ children: [el({}), el({}), el({})] });
  const video = {
    videoWidth: opts.vw, videoHeight: opts.vh,
    isConnected: true,
    __rect: { left: opts.left || 0, top: opts.top, width: opts.w, height: opts.h,
              right: (opts.left || 0) + opts.w, bottom: opts.top + opts.h },
    getBoundingClientRect() { return this.__rect; },
    closest(sel) {
      const f = opts.feed || '';
      if (f === 'both') return {};
      if (f === 'feed' && /feed/.test(sel)) return {};
      if (f === 'article' && /article/.test(sel)) return {};
      return null;
    },
    parentElement: opts.fixed ? { __fixed: true, parentElement: null } : null,
  };
  const document = {
    documentElement: { style: { zoom: zh === 1 ? '' : String(zh) } },
    body: { appendChild() {} },
    fullscreenElement: null,
    createElement: () => el({}),
    querySelectorAll: (sel) => (sel === 'video' ? [video] : (opts.groups || [])),
  };
  return { zh, iw: opts.iw, ih: opts.ih, bar, document, video, el, path: opts.path || '/watch/?v=1' };
}

function run(env) {
  const body = 'var bar = null; var barV = null; var ROW_W = 66, ROW_H = 190, BTN = 56, ROW_R = 36, ROW_PAD = 5, ROW_GAP = 6;\n' + cut('pictureRect') + '\n' + cut('fbcOnScreen') + '\n' +
    cut('fbcFixedAncestor') + '\n' + cut('fbcInFeed') + '\n' + cut('fbcInArticle') + '\n' +
    cut('fbcVideoPath') + '\n' + cut('fbcHomePath') + '\n' + cut('barRoute') + '\n' + cut('barRejection') + '\n' + cut('barReport') + '\n' +
    cut('barTarget') + '\n' +
    cut('showBar') + '\n' + cut('hideBar') + '\n' + cut('barTick') +
    '\nreturn { barTick: barTick, barReport: barReport };';
  const f = new Function('document', 'innerWidth', 'innerHeight', 'getComputedStyle', 'ensureBar',
    'onReelPath', 'location', 'movedN0', body);
  const api = f(env.document, env.iw, env.ih, (el) => (el && el.__fixed ? { position: 'fixed' } : { position: 'static' }),
    () => env.bar, () => /^\/(reel|reels)(\/|$)/.test(env.path), { pathname: env.path }, 0);
  api.barTick();
  env.bar.report = api.barReport(env.video);
  return env.bar;
}

// The report that found the zoom bug: 9:16 video, box 360x639 at y=222 on a 735 screen, zoom 0.77.
// The picture runs past the screen, so the clamp puts the row at 735-76 = 659, and it must render
// there rather than at 659 x 0.77.
{
  const env = makeEnv({ zh: 0.77, iw: 360, ih: 735, top: 222, w: 360, h: 639, vw: 720, vh: 1280 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  // The picture runs past the bottom of the screen (222 + 639 = 861 on a 735 screen), so the strip
  // goes as low as it can and stops on the screen edge: 735 - 190 - 8 = 537.
  check('zoomed page: the strip sits at the bottom of the picture, on screen',
    Math.abs(rect.top - 537) <= 1, 'rect.top=' + rect.top.toFixed(1) + ' intended 537');
  check('zoomed page: the style written is the page-space value',
    Math.abs(parseFloat(bar.__props.top) - 537 / 0.77) <= 1, 'top=' + bar.__props.top);
  check('zoomed page: the whole strip stays on screen',
    rect.top >= 0 && rect.top + 190 <= env.ih + 1, 'rect.top=' + rect.top.toFixed(1));
}

// A picture that fits on the screen: the row goes INSIDE it, 10 px above its bottom edge - his
// «جوه الفيديو», the strip on the video's own bottom edge the way a player's controls sit.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 0, w: 360, h: 640, vw: 720, vh: 1280 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  check('unzoomed page: the strip sits on the picture\'s bottom edge',
    Math.abs(rect.top - 440) <= 1, 'rect.top=' + rect.top.toFixed(1) + ' intended 440');
  check('unzoomed page: style is the same number', Math.abs(parseFloat(bar.__props.top) - 440) <= 1,
    'top=' + bar.__props.top);
  check('unzoomed page: it is 10 px in from the picture\'s left edge',
    Math.abs(rect.left - 10) <= 1, 'rect.left=' + rect.left.toFixed(1));
  check('unzoomed page: the strip is marked as inside', bar.__fbcIn === 1, 'in=' + bar.__fbcIn);
  check('unzoomed page: the whole strip stays inside the picture',
    rect.top >= 0 && rect.top + 190 <= 640 + 1, 'top=' + rect.top.toFixed(1));
}

// Zoomed, picture fully on screen: inside, and still the page-space number that renders there.
{
  const env = makeEnv({ zh: 0.77, iw: 360, ih: 735, top: 100, w: 360, h: 400, vw: 720, vh: 800 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  // Picture bottom 500, strip 190 tall, 10 px in: 300.
  check('zoomed short picture: the strip sits on the picture\'s bottom edge',
    Math.abs(rect.top - 300) <= 1, 'rect.top=' + rect.top.toFixed(1) + ' intended 300');
  check('zoomed short picture: style is the page-space value',
    Math.abs(parseFloat(bar.__props.top) - 300 / 0.77) <= 1, 'top=' + bar.__props.top);
}

// A picture too short and too narrow for either shape: the strip keeps its bottom on the picture's
// bottom edge and its top goes above the picture. It must never hang below it, which is where the
// avatar, the Follow row and the caption are.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 300, w: 360, h: 100, vw: 640, vh: 360 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  // Picture: 177.8 x 100 at (91, 300), bottom 400. Too narrow for the sideways strip, so it stays
  // upright, 10 px in from the left, its bottom 10 px above the picture's bottom edge: 400-190-10.
  check('short picture: the strip sits on the picture, not under it',
    Math.abs(rect.top - 200) <= 1, 'rect.top=' + rect.top.toFixed(1) + ' intended 200');
  check('short picture: it never hangs below the picture',
    rect.top + 190 <= 400 + 1, 'bottom=' + (rect.top + 190).toFixed(1));
  check('short picture: it stays inside the picture horizontally',
    rect.left >= 91 - 1 && rect.left + 66 <= 269 + 1, 'left=' + rect.left.toFixed(1));
  check('short picture: the strip says it is outside', bar.__fbcIn === 0, 'in=' + bar.__fbcIn);
}

// A landscape player that can hold the strip only sideways: it turns, and still sits on the bottom
// edge inside the picture. This is the shape a player's controls have.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 200, w: 300, h: 120, vw: 1280, vh: 512 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  check('landscape player: the strip turns on its side', bar.__props['flex-direction'] === 'row',
    'dir=' + bar.__props['flex-direction']);
  check('landscape player: it is 190 wide and 66 tall',
    Math.abs(parseFloat(bar.__props.width) - 190) <= 1 && Math.abs(parseFloat(bar.__props.height) - 66) <= 1,
    'w=' + bar.__props.width + ' h=' + bar.__props.height);
  check('landscape player: it sits on the picture\'s bottom edge',
    Math.abs(rect.top - 244) <= 1, 'rect.top=' + rect.top.toFixed(1) + ' intended 244');
  check('landscape player: the whole strip is inside the picture',
    rect.top >= 200 - 1 && rect.top + 66 <= 320 + 1 && rect.left >= 0 && rect.left + 190 <= 300 + 1,
    'rect=' + rect.top.toFixed(1) + '/' + rect.left.toFixed(1));
  check('landscape player: it is marked as inside', bar.__fbcIn === 1, 'in=' + bar.__fbcIn);
}

// His 8 December screenshot, in numbers: a 144x144 square picture at x=72, page 360 wide, with the
// avatar, the Follow row and the caption below it. The strip used to go in the 72 px gutter beside
// the picture; «جوه الفيديو» moves it inside the picture, on its bottom edge.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 267, w: 144, h: 144, vw: 360, vh: 360, left: 72 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  check('his page: the strip is inside the picture, not in the gutter',
    rect.left >= 72 && rect.left + 66 <= 216 + 1, 'left=' + rect.left.toFixed(1) + ' right=' + (rect.left + 66).toFixed(1));
  // A 144 px picture cannot hold a 190 px strip: its bottom sits 10 px above the picture's bottom
  // edge, 411 - 190 - 10 = 211, and its top goes above the picture.
  check('his page: it stops at the picture\'s bottom edge', Math.abs(rect.top - 211) <= 1,
    'top=' + rect.top.toFixed(1) + ' intended 211');
  check('his page: it does not reach the caption row below the picture',
    rect.top + 190 <= 411 + 1, 'bottom=' + (rect.top + 190).toFixed(1));
}

// Horizontal: the row sits at the right edge of the picture, not across its middle.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 0, w: 213, h: 369, vw: 720, vh: 1246, left: 37 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  check('strip sits at the left edge of the picture', Math.abs(rect.left - (37 + 10)) <= 1,
    'rect.left=' + rect.left.toFixed(1) + ' intended ' + (37 + 10));
  check('strip stays inside the picture horizontally',
    rect.left >= 37 - 1 && rect.left + 66 <= 250 + 1, 'left=' + rect.left.toFixed(1));
  check('strip is not across the middle of the picture',
    rect.left + 66 < 37 + 213 / 2, 'strip end=' + (rect.left + 66) + ' picture middle=' + (37 + 213 / 2));
  check('no centring transform is left on the strip', (bar.__props.transform || 'none') === 'none',
    'transform=' + bar.__props.transform);
}
{
  const env = makeEnv({ zh: 0.77, iw: 360, ih: 735, top: 60, w: 200, h: 500, vw: 720, vh: 1800, left: 200 });
  const bar = run(env);
  const rect = bar.getBoundingClientRect();
  check('a picture at the right edge keeps the strip on screen',
    rect.left + 66 <= env.iw + 1, 'left=' + rect.left.toFixed(1) + ' strip end=' + (rect.left + 66));
  // Inside the picture now, 10 px in from its left edge: 210, written in page space.
  check('the left is written in page space',
    Math.abs(parseFloat(bar.__props.left) - 210 / 0.77) <= 1, 'left=' + bar.__props.left);
  check('and it is inside the picture', rect.left >= 200 - 1, 'left=' + rect.left.toFixed(1));
}

// A steady tick writes nothing: the strip is already where it belongs.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 0, w: 360, h: 640, vw: 720, vh: 1280 });
  const bar = run(env);
  const before = JSON.stringify(bar.__props);
  let writes = 0;
  const realSet = bar.style.setProperty;
  bar.style.setProperty = (k, v) => { writes++; realSet.call(bar.style, k, v); };
  run({ ...env, bar, document: { ...env.document }, video: env.video, el: env.el });
  check('a steady tick writes no position again', writes === 0, 'writes=' + writes + ' props=' + before);
}

// Facebook's own player group, moved: it must land where it was asked to, on screen.
{
  const group = { __props: {}, children: [], isConnected: true };
  const props = { left: 80, top: 300, width: 200, height: 40 };
  group.style = {};
  group.style.setProperty = (k, v) => { props[k] = v; };
  group.getBoundingClientRect = () => {
    const px = (k, d) => { const v = parseFloat(props[k]); return isNaN(v) ? d : v; };
    const left = px('left', 0), top = px('top', 0), w = px('width', 0), h = px('height', 0);
    return { left: left * 0.77, top: top * 0.77, width: w * 0.77, height: h * 0.77,
             right: (left + w) * 0.77, bottom: (top + h) * 0.77 };
  };
  const env = makeEnv({ zh: 0.77, iw: 360, ih: 735, top: 100, w: 360, h: 500, vw: 720, vh: 1000,
    groups: [group] });
  run(env);
  const r = group.getBoundingClientRect();
  check('moved player row lands where it was asked to',
    Math.abs(r.top - Math.min(612 + 16, 735 - 190)) <= 1 && Math.abs(r.width - 240) <= 1,
    'top=' + r.top.toFixed(1) + ' w=' + r.width.toFixed(1));
}

// The measured 144x80 video is only 4.35% of Ahmed's 360x735 viewport.
{
  const base = { zh: 1, iw: 360, ih: 735, left: 72, top: 271, w: 144, h: 80, vw: 640, vh: 355 };
  const hasBar = opts => run(makeEnv({ ...base, ...opts })).__props.display === 'flex';
  check('measured small video in a specific reel gets the bar', hasBar({ path: '/reel/1234/' }));
  check('same video in a feed is vetoed even on a specific reel', !hasBar({ path: '/reel/1234/', feed: 'feed' }));
  check('same video in a home carousel is not a reel', !hasBar({ path: '/' }));
  check('same video on a reels listing does not get the exception', !hasBar({ path: '/reels/' }));
  check('same video on a bare reel path does not get the exception', !hasBar({ path: '/reel/' }));
  check('off-screen reel card sliver is too small', !hasBar({ path: '/reel/1234/', left: -130 }));
}

{
  const base = { zh: 1, iw: 360, ih: 735, left: 72, top: 271, w: 144, h: 80, vw: 640, vh: 355 };
  const report = opts => run(makeEnv({ ...base, ...opts })).report;
  check('safe diagnostic classifies a specific reel and omits its ID', report({ path: '/reel/1234/' }) === ' barRoute=reel-detail barGate=eligible');
  check('diagnostic reports geometry rejection on reel listing', report({ path: '/reels/' }) === ' barRoute=reels barGate=area');
  check('diagnostic reports feed veto before short-card exception', report({ path: '/reel/1234/', feed: 'feed' }) === ' barRoute=reel-detail barGate=feed');
  check('diagnostic reports lack of opened-player evidence on home', report({ path: '/', h: 240 }) === ' barRoute=home barGate=path');
}

const bad = results.filter(r => !r).length;

// A feed post is a video inside Facebook's feed: the strip must not appear over the feed at all.
// This is the first half of his 12 December report - the buttons showed up in the main feed.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 100, w: 360, h: 500, vw: 720, vh: 1280, feed: 'feed' });
  const bar = run(env);
  check('a feed post gets no strip', (bar.__props.display || '') === 'none' || bar.__fbcT === undefined,
    'display=' + bar.__props.display + ' top=' + bar.__props.top);
}

// A video he opened that is landscape: the second half of the report - the buttons vanished inside a
// video page, because the old gate required a portrait picture.
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 120, w: 360, h: 202, vw: 1280, vh: 720 });
  const bar = run(env);
  check('a landscape video page keeps the strip', bar.__fbcT !== undefined && (bar.__props.display || '') !== 'none',
    'top=' + bar.__props.top + ' display=' + bar.__props.display);
}

// Every dimension is written in page px: 66 wide and 190 tall on screen at any zoom (LESSONS 8, 11).
{
  const env = makeEnv({ zh: 0.77, iw: 360, ih: 735, top: 100, w: 360, h: 400, vw: 720, vh: 800 });
  const bar = run(env);
  check('the strip width is divided by the zoom', Math.abs(parseFloat(bar.__props.width) - 66 / 0.77) <= 0.5,
    'width=' + bar.__props.width);
  check('the strip height is divided by the zoom', Math.abs(parseFloat(bar.__props.height) - 190 / 0.77) <= 0.5,
    'height=' + bar.__props.height);
  check('the buttons are divided by the zoom too', Math.abs(parseFloat(bar.children[0].__props.width) - 56 / 0.77) <= 0.5,
    'button=' + bar.children[0].__props.width);
}


// The four situations that decide this rule (his 12 December report: the floating buttons on the
// home screen). Two must hide the strip, two must keep it.
{
  // A feed video inside a position:fixed wrapper: the first way 1.8 leaked it onto the home screen.
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 100, w: 360, h: 500, vw: 720, vh: 1280, feed: 'feed', path: '/', fixed: true });
  const bar = run(env);
  check('feed video in a fixed wrapper gets no strip', bar.__fbcT === undefined || (bar.__props.display || '') === 'none',
    'display=' + bar.__props.display + ' top=' + bar.__props.top);
}
{
  // A home-screen carousel video: not in [role="feed"], not in an article, not fixed, path "/".
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 120, w: 360, h: 240, vw: 1280, vh: 720, path: '/' });
  const bar = run(env);
  check('a home carousel video gets no strip', bar.__fbcT === undefined || (bar.__props.display || '') === 'none',
    'display=' + bar.__props.display + ' top=' + bar.__props.top);
}
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 0, w: 360, h: 640, vw: 720, vh: 1280, path: '/reel/1234/', reel: true });
  const bar = run(env);
  check('a reel he opened keeps the strip', bar.__fbcT !== undefined && (bar.__props.display || '') !== 'none',
    'top=' + bar.__props.top);
}
{
  const env = makeEnv({ zh: 1, iw: 360, ih: 735, top: 60, w: 360, h: 400, vw: 1280, vh: 720, path: '/watch/?v=9' });
  const bar = run(env);
  check('a watch page he opened keeps the strip', bar.__fbcT !== undefined && (bar.__props.display || '') !== 'none',
    'top=' + bar.__props.top);
}

console.log('\n' + (results.length - bad) + '/' + results.length + ' passed');
process.exit(bad ? 1 : 0);
