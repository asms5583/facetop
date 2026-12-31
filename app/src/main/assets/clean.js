(function boot() {
  // Installed as a document-start script since 1.10.1: this runs before the page has a head or a
  // body, and on an older WebView it can run before the document element exists at all. Everything
  // below needs documentElement, so the pass waits for it instead of half-running - a throw here
  // would leave the page with no rules at all, which is the one outcome worse than running late.
  if (!document.documentElement) {
    if (boot.__waiting) return;
    boot.__waiting = 1;
    try { document.addEventListener('readystatechange', function () { if (document.documentElement) boot(); }); } catch (x) {}
    try { setTimeout(function () { if (document.documentElement) boot(); }, 0); } catch (x) {}
    return;
  }
  // One page, one pass. A document-start script is installed in every frame on the origin, and these
  // rules are written for the page Facebook renders, not for a plugin iframe inside it - in an iframe
  // they would be a second scan, a second tick and a second strip on someone else's document.
  try { if (window.top !== window.self) return; } catch (x) { return; }
  if (window.__fbc5) return;
  window.__fbc5 = true;
  var C = window.__fbcCfg || {};

  // ---------- the app's own shell: the room its two bars take (2026-12-22) ----------
  // The app draws a top bar and a tab bar of its own over the page (ShellView.kt), so the page has to
  // leave those two strips empty. Two things are needed, and nothing else: the page's own top banner
  // goes (the app's bar is in its place, and two top bars is exactly the look he did not ask for),
  // and the document is padded by the height of both bars so the first post is not under the top bar
  // and the last one is not under the tabs.
  // A style value is a page px and the height is a screen value, so it is divided by the page zoom,
  // like every other size in this file (LESSONS §8). Nothing here runs unless the shell is on: the
  // setting turns it off and the page is exactly as it was before 1.14.0.
  // Facebook's own banner is NOT hidden any more. The app has no top bar since 1.2.0, so there is
  // nothing to replace it with - and hiding it with display:none took its height out of the page
  // after Facebook had already laid the page out, which shifted everything up by the banner's height
  // and made a tap land on the row BELOW the one he touched (his 1.2.4 report: he tapped a row and
  // the Dashboard opened). The page now keeps the geometry Facebook gave it.
  var SHELL_HIDE_BANNER = '';
  // Facebook's desktop page carries a minimum width, so on a phone it comes out wider than the
  // screen and the text is cut on both sides. Only that minimum is dropped - nothing is said about
  // overflow or height, because html/body overflow turns the document itself into the scroller and
  // Facebook's own feed then never asks for the next page (1.0 loaded one post and stopped).
  var SHELL_FIT = 'body{min-width:0!important}';
  // div[role="main"] was clamped here too, and that is what moved Facebook's own video player:
  // his two reports differ only in the player's box (video at x=-70, 350x300, children zero-height)
  // while the element itself reports paused=0. A player container is not ours to resize.
  // Facebook's own floating compose button (the round pencil that opens "New message") sits
  // over the page in the bottom corner. It is the site's, not the app's, and he does not want it.
  // Matched by its own accessible name only, so the comment box and every other button stay.
  var SHELL_NO_COMPOSE = '[role="button"][aria-label*="New message" i],[role="button"][aria-label*="رسالة جديدة" i]{display:none!important}';
  // Facebook's own settings are a two-column desktop dialog: a column of rows on the left and the
  // section beside it. The fit rule drops Facebook's own minimum width, and on a phone that squeezes
  // both columns into the screen width until the section's pane sits over the rows - the row under
  // his finger is then behind the pane, and the click lands on the pane instead of the row (his
  // 1.2.4 report, /settings/: pointerup on the row's span at y=241, click on a 352x618 div at y=225,
  // and the row never opened). The feed wants the fit; a settings dialog does not, so there the page
  // keeps the geometry Facebook gave it - the same geometry it has with the shell off.
  function settingsRoute() {
    try { return /^\/settings(\/|$)/.test(location.pathname); } catch (x) { return false; }
  }
  function shellCss() {
    if (!C.shell) return '';
    return (settingsRoute() ? '' : SHELL_FIT) + SHELL_NO_COMPOSE;
  }
  var shellTopLast = -1, shellBotLast = -1;
  function shellPad() {
    try {
      if (!C.shell) return;
      var de = document.documentElement;
      var zh = parseFloat(de.style.zoom) || 1;
      var top = Math.round((C.shellTop == null ? 56 : C.shellTop) / zh), bot = Math.round((C.shellBottom == null ? 64 : C.shellBottom) / zh);
      if (top === shellTopLast && bot === shellBotLast) return;
      shellTopLast = top; shellBotLast = bot;
      de.style.setProperty('padding-top', top + 'px', 'important');
      de.style.setProperty('padding-bottom', bot + 'px', 'important');
    } catch (x) {}
  }
  shellPad();

  // His zoom complaint, in his words: «لما ادوس على المنشور او الصورة» - a tap (or a slow double tap) on
  // a post or a photo zoomed the page in. That is Chromium's double-tap zoom, not our page zoom:
  // touch-action:manipulation tells the browser to allow panning and pinching and nothing else, so a
  // double tap stays a double tap on the post. It is written on html and body, which covers the page
  // without touching any of Facebook's own touch handling.
  // text-size-adjust:none stops Chrome's font autosizing, which re-inflates text on wide blocks and is
  // the other half of "it zooms by itself".
  // His 2026-12-26 report, verbatim: `img[nat=1585x2048 box=426x550 par=426x550 of=cover iw=418 cut=1]`.
  // A post's photo is drawn `cover` in a box that is itself 8 px wider than the page, so the photo is
  // cut at the screen edge and a box whose shape does not match the photo's is cropped inside it. His
  // instruction is that the whole picture is visible: the box never runs past the page, and the image
  // keeps its own shape inside whatever box Facebook gives it. Images only - a video on the feed is
  // the app's own fit engine's business and nothing here may touch it (LESSONS).
  // His 2026-12-31 report on 1.3.8 is `feed[none rt=home]`: Facebook's home does not always carry
  // [role="feed"], and every rule that hung off that marker was off with it - this one included, so the
  // posts' photos were cropped again. The post is the article, wherever it sits, so the rule names the
  // post and not the feed. It stays on the post's images: the page's avatars and icons are outside an
  // article and are not touched.
  var FEED_MEDIA = '[role="article"],[data-pagelet^="FeedUnit"]{max-width:100%!important}' +
    '[role="article"] img,[data-pagelet^="FeedUnit"] img{max-width:100%!important;height:auto!important;object-fit:contain!important}';
  var css = 'html,body{touch-action:manipulation!important;-webkit-text-size-adjust:none!important;text-size-adjust:none!important}' + FEED_MEDIA;
  if (C.bold) css += 'html:not(.fbc-reel) body *{font-weight:700!important}';
  if (C.dark) css += 'html{filter:invert(1) hue-rotate(180deg)}img,video,picture,canvas{filter:invert(1) hue-rotate(180deg)}';
  if (C.shell) css += shellCss();
  {
    var st = document.createElement('style');
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
    // At document start there is no head yet, so the style hangs off the document element - it still
    // applies, but it belongs in the head. One move, on the first readyState change, and never again.
    if (!document.head) {
      try {
        document.addEventListener('readystatechange', function () {
          try { if (document.head && st.parentElement !== document.head) document.head.appendChild(st); } catch (x) {}
        });
      } catch (x) {}
    }
  }

  // "Sponsored" only as a whole word: a real post that merely says "sponsored by ..." in its body is
  // not an ad unit, and hiding it costs him a post he wanted to read.
  var ADS = /(^|[^\p{L}])(Sponsored|إعلان ممول|ممول|ممولة)($|[^\p{L}])/u;
  // Arabic writes the same word several ways: «مُموَّل» with a damma and a shadda, «مموّل» with the
  // shadda alone, «ممول» with neither. A plain match on one of them misses the others, and the shadda
  // sits between the two و-bearing letters, so no substring of the plain form matches the marked one.
  // Every Arabic label is therefore also tested with its marks removed, and «ممول» matched against
  // that. Latin text is unaffected.
  function deMark(t) {
    return t.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  }
  function isAd(t) {
    if (ADS.test(t)) return true;
    // The marked spellings («مُموَّل», «مموّل») are tested with their marks removed, so one pattern
    // covers all three ways Arabic writes it - and still only as a whole word.
    return ADS.test(deMark(t));
  }
  var SUGG = /(Suggested for you|Pages you may like|You might like|Groups you may like|Suggested for You|Because you follow|People you may know|Suggested groups|Suggested pages|Suggested reels|مقترح لك|مقترحات لك|أشخاص قد تعرفهم|مجموعات مقترحة|صفحات مقترحة)/;
  var STR = /^\s*(Follow|Join|Join group|Add friend|Add Friend|متابعة|انضمام|الانضمام إلى المجموعة|إضافة صديق|إضافة كصديق)\s*$/;
  function hasStranger(el) {
    var bs = el.querySelectorAll('[role="button"],[aria-label],a');
    for (var i = 0; i < bs.length && i < 60; i++) {
      var b = bs[i], t = (b.textContent || '').trim();
      if (t.length < 20 && STR.test(t)) return true;
      var l = b.getAttribute && b.getAttribute('aria-label');
      if (l && l.length < 20 && STR.test(l)) return true;
    }
    return false;
  }
  var REELS = /^\s*(Reels|ريلز|مقاطع ريلز|Reels and short videos)/;
  var words = (C.words || []).map(function (w) { return String(w).toLowerCase(); });
  var SEL = '[role="article"]';

  // Safety: never hide something that holds the feed, several posts, or the page itself.
  function safe(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.matches('[role="main"],[role="feed"]')) return false;
    if (el.querySelector('[role="feed"],[role="main"]')) return false;
    if (el.querySelectorAll(SEL).length > 1) return false;
    return true;
  }
  var hiddenN = 0, adHideN = 0, scanN = 0;
  function hide(el, ad) {
    if (safe(el)) {
      el.style.setProperty('display', 'none', 'important');
      hiddenN++; if (ad) adHideN++;
      el.__fbc = 99;
    }
  }

  // Facebook labels an ad in the feed with the word "Ad" now (his 2026-12-26 screenshot: ALMASRIA
  // STEEL, `ads[m=0]` - it was never recognised). The label is its own small element in the post's
  // header, so it is matched as the WHOLE text of a short element, not as a word inside the post:
  // a post that merely says «اعلان» in its body is not an ad, and his rule of 2026-12-22 stands -
  // never hide a post that only looks like one.
  var AD_LABEL = /^(Ad|Sponsored|إعلان|إعلان ممول|ممول|ممولة)$/;
  function adLabel(el) {
    try {
      var ns = el.querySelectorAll('a,span,[role="link"],[role="button"]');
      for (var i = 0; i < ns.length && i < 40; i++) {
        var t = (ns[i].textContent || '').trim().replace(/\s+/g, ' ');
        if (t.length > 0 && t.length <= 14 && AD_LABEL.test(t)) return true;
      }
    } catch (x) {}
    return false;
  }
  function shouldHide(el, t) {
    // A sponsored label is a sponsored label wherever it appears, so that rule stays page-wide.
    // The rendered ad role is exact and decides on its own. The label is the fallback, and it is only
    // looked for in the post's header (the author line and the timestamp), never in the body: that is
    // where Facebook prints it, and reading the whole post is what hid real posts that mentioned the
    // word (his rule, 2026-12-22: never hide a post that only looks like an ad).
    if (C.ads && (el.querySelector('[data-ad-rendering-role],[data-ad-preview]') || isAd(t.slice(0, 200)) || adLabel(el))) return true;
    // The other three are feed concepts - a suggested post, a stranger's post, a reel in the feed - and
    // applied outside the feed they eat the page they are meant to clean up. The clearest case is search:
    // every page and person in the results carries a Follow/Join button, so "hide strangers" hid the
    // results themselves, which is what «البحث مش شغال» looks like from his side.
    var inFeed = false;
    try { inFeed = !!el.closest('[role="feed"]'); } catch (x) {}
    if (!inFeed) return false;
    if (C.stranger && hasStranger(el)) return true;
    if (C.sugg && SUGG.test(t.slice(0, 600))) return true;
    if (C.reels && (REELS.test(t.slice(0, 80)) || el.querySelector('a[href*="/reel/"]'))) return true;
    if (words.length) {
      var low = t.toLowerCase();
      for (var i = 0; i < words.length; i++) if (low.indexOf(words[i]) >= 0) return true;
    }
    return false;
  }

  // Posts that have scrolled far out of view are not read again: re-checks (see scan) only run for
  // a post near the screen. The observer reports visibility without forcing any layout; a post that
  // was never reported keeps the old behaviour (checked), and without the API nothing changes.
  var io = null;
  try {
    if (typeof window !== 'undefined' && window.IntersectionObserver) {
      io = new window.IntersectionObserver(function (es) {
        var back = false;
        for (var q = 0; q < es.length; q++) {
          es[q].target.__fbcVis = es[q].isIntersecting;
          if (es[q].isIntersecting && (es[q].target.__fbc || 0) < 4) back = true;
        }
        if (back && typeof scanSoon === 'function') scanSoon();
      }, { rootMargin: '400px 0px' });
    }
  } catch (x) { io = null; }
  var scanReads = 0, scanMs = 0;
  function scan() {
    scanN++;
    var t0 = (window.performance && performance.now) ? performance.now() : 0;
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      // Reading textContent of a whole post is the expensive part of this pass: it walks the entire
      // subtree. A post the observer has already reported off screen is not read at all - it will be
      // looked at the moment it scrolls in, because the observer asks for a scan when it does.
      if (el.__fbcVis === false) continue;
      // A comment is an article inside an article. It is not a post: judging it hid comments whose text
      // happened to match a rule, and reading every comment on an expanded post was a real cost the
      // moment he opened a thread.
      try { if (el.parentElement && el.parentElement.closest('[role="article"]')) continue; } catch (x) {}
      // A post is judged once its text has rendered, and judged again up to three more times, at
      // least 1.5 s apart: Facebook draws the "Sponsored" label (and the follow button of a suggested
      // post) a moment after the body, so a single look at first render let those through for good.
      // Four looks per post keep the cost bounded; a hidden post is never looked at again.
      var seen = el.__fbc || 0;
      if (seen >= 4) continue;
      var nowMs = Date.now();
      if (seen && nowMs - el.__fbcAt < 1500) continue;
      if (seen && el.__fbcVis === false) continue; // far off screen: look again when it comes back
      if (!seen && io) { try { io.observe(el); } catch (x) {} }
      var t = el.textContent || '';
      scanReads++;
      if (t.length < 20) continue; // not rendered yet, check again later
      el.__fbc = seen + 1;
      el.__fbcAt = nowMs;
      if (shouldHide(el, t)) hide(el, C.ads && (el.querySelector('[data-ad-rendering-role],[data-ad-preview]') || isAd(t.slice(0, 600))));
      if (io && (el.__fbc >= 4)) { try { io.unobserve(el); } catch (x) {} }
    }
    // hideComposer() is no longer called: he wants to comment on a video without leaving the feed
    // (2026-12-22), and hiding Facebook's own composer was what made that impossible. The function
    // stays below, unused, because the December decision it came from (hiding it made the app
    // lighter) may come back as a setting.
  // ---------- comment writing is off (kept for reference, not called) ----------
  // «إضافة التعليقات غير فعالة» و«بتاخد وقت رهيب»، ثم القرار: «شيل إضافة التعليقات خالص من النسخة
  // الجاية ونطورها بعدين» (2026-12-18). The only place a comment can be typed in this app is
  // Facebook's own composer, so the composer is hidden wherever it appears: the bar docked under the
  // feed, and the one under a post or a comment thread. The thread itself stays readable, no rule of
  // ours hides a comment, and the collector still reads what is on screen.
  //
  // It is found by what it is, not by where it is: a contenteditable textbox whose own label or whose
  // two parents' labels say "comment" / «تعليق». The search box and the post composer say something
  // else and are left alone. What gets hidden is the nearest short ancestor of that box (140 px or
  // less, stopping at the article so a post is never hidden with it) - the row itself, not the page.
  var cHidN = 0;
  function hideComposer() {
    var ts;
    try { ts = document.querySelectorAll('[contenteditable="true"][role="textbox"]'); } catch (x) { return; }
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (t.__fbcCx) continue;
      var lab = '';
      try {
        lab = [t.getAttribute('aria-label'), t.getAttribute('aria-placeholder'),
          t.getAttribute('data-placeholder'), t.getAttribute('placeholder')].join(' ');
        var up = t.parentElement;
        for (var k = 0; k < 2 && up; k++) { lab += ' ' + (up.getAttribute('aria-label') || ''); up = up.parentElement; }
      } catch (x) {}
      if (!/comment|تعليق/i.test(lab)) continue;
      var box = t.parentElement, target = t.parentElement, n = 0;
      while (box && n < 6) {
        var isArt = false;
        try { isArt = box.getAttribute && box.getAttribute('role') === 'article'; } catch (x) {}
        if (isArt) break;
        var r = null;
        try { r = box.getBoundingClientRect(); } catch (x) {}
        if (r && r.height > 0 && r.height <= 140) target = box;
        box = box.parentElement; n++;
      }
      try { target.style.setProperty('display', 'none', 'important'); } catch (x) {}
      t.__fbcCx = 1; cHidN++;
    }
  }
  window.__fbcComposerN = function () { return cHidN; };

    if (C.stories) {
      var ss = document.querySelectorAll('[aria-label="Stories"],[data-pagelet*="Stories"],[aria-label="القصص"]');
      for (var j = 0; j < ss.length; j++) hide(ss[j]);
    }
    if (t0) scanMs = Math.round(((performance.now ? performance.now() : 0) - t0) * 10) / 10;
  }

  var timer = 0;
  function scanSoon() {
    if (timer) return;
    timer = setTimeout(function () { timer = 0; scan(); }, 500);
  }
  var mo = new MutationObserver(scanSoon);
  mo.observe(document.documentElement, { childList: true, subtree: true });
  scan();

  // Fit the Reels player. The box that holds the video and its side buttons is the first ancestor
  // 1.3x to 2.2x wider than the video. Only the child holding the video is zoomed; the side
  // buttons keep their size, so the player can use the width the buttons do not need.
  function onReelPath() { return /^\/(reel|reels)(\/|$)/.test(location.pathname); }

  // A reel player is not always on a reel URL: opening a video from the feed plays it in an overlay
  // on the same page. Recognise that player by what is on the screen - the main visible video is
  // portrait and its box spans the full width - so the reel controls and the caption lift work there
  // too. A feed post is excluded unless the player sits in a fixed layer, so scrolling the feed is
  // not treated as a reel.
  function onFullscreenVideo() {
    var v = mainVideo();
    if (!v) return false;
    var r = v.getBoundingClientRect();
    if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.3) return false;
    var vw = v.videoWidth || 0, vh = v.videoHeight || 0;
    if (!vw || !vh || vh <= vw) return false;
    var el = v, n = 0;
    while (el && el !== document.body && n < 10) {
      try { if (getComputedStyle(el).position === 'fixed') return true; } catch (x) {}
      el = el.parentElement; n++;
    }
    try { return !v.closest('[role="article"]'); } catch (x) { return false; }
  }
  function isReel() { return onReelPath() || onFullscreenVideo(); }

  // The height the player box needs for the picture to fill the width, in screen px. A 9:16 video on
  // a 360 px wide screen needs 640; the clamp keeps room for the caption and the button row.
  function reelTargetH(iw, ih, vw, vh) { return Math.min(iw * vh / vw, ih - 96); }
  function undoFit(v) {
    var f = v.__fbcFit;
    if (f) {
      f.pk.style.zoom = ''; f.pk.style.flexShrink = f.fs; f.box.style.transform = f.tf;
      for (var q = 0; q < f.ups.length; q++) f.ups[q].el.style.width = f.ups[q].w;
    }
    v.__fbcFit = null;
  }
  function rightEdge(box) {
    var m = 0;
    for (var i = 0; i < box.children.length; i++) m = Math.max(m, box.children[i].getBoundingClientRect().right);
    return m;
  }
  // A page that keeps refusing the fit is not a reels player, whatever its URL says. A profile video
  // opens on a /reel/ path, so the width fit ran there, zoomed the player, Facebook rebuilt its
  // player, the fit ran again on the fresh element, and so on: he filmed the picture zooming in and
  // out over and over. The per-element flags cannot stop that, because Facebook hands us a new
  // element each time. So the page itself is counted: three applies or two refusals on one path and
  // this page is left to Facebook until the path changes.
  var fitSeen = null, fitApplies = 0, fitRefusals = 0, fitDead = null;
  // The one landscape fit a page is allowed. Facebook rebuilds its player on this page, and a second
  // landscape fit on the fresh element is exactly the zoom-in-zoom-out loop he filmed on 8 December.
  var landscapeDone = null;
  function fitHere() { return location.pathname + location.search; }
  function fitRefused() {
    fitRefusals++;
    if (fitRefusals >= 2) fitDead = fitHere();
  }
  function fitApplied() {
    fitApplies++;
    if (fitApplies >= 3) fitDead = fitHere();
  }
  function fitState() { return 'fit[a=' + fitApplies + ' r=' + fitRefusals + ' d=' + (fitDead === fitHere() ? 1 : 0) + ']'; }

  function fitReels() {
    if (!C.fit) return;

    // No sizing of any kind on a feed video, overlay player included.
    if (fbcHomePath()) {
      var hv = mainVideo();
      if (hv && hv.__fbcFit) { undoFit(hv); hv.__fbcBad = 1; hv.__fbcWhy = 'left-reel'; }
      return;
    }
    var here = fitHere();
    if (here !== fitSeen) { fitSeen = here; fitApplies = 0; fitRefusals = 0; fitDead = null; landscapeDone = null; }
    if (fitDead === here) return;
    var vs = document.querySelectorAll('video');
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], r = v.getBoundingClientRect();
      var f = v.__fbcFit;
      if (f) { // safety valve: undo if anything leaves the screen or we left the reel
        var lb = f.pk.getBoundingClientRect(), re = rightEdge(f.box);
        if (!onReelPath() && !onVideoPage()) { undoFit(v); v.__fbcBad = 1; v.__fbcWhy = 'left-reel'; }
        // Tolerances, not real overflow: a player that ends up within a pixel or two of the screen
        // edge is fine and must not be thrown away. His 5.26 report measured tw=357 of a 360 screen
        // and the old innerWidth-4 gate (356) discarded a fit that had already widened 144 to 278.
        else if (re > innerWidth || lb.left < 0) {
          var tw = re - lb.left;
          if (!f.shifted && tw <= innerWidth - 2) {
            // Facebook did not re-centre the grown box: slide it so the player and buttons are centred.
            var dx = (innerWidth - tw) / 2 - lb.left;
            f.shifted = true;
            // A transform is a page-space value: on a page zoomed to 75% a screen-space shift lands a
            // quarter short, and the player stays off centre until the valve gives up on it. The zoom
            // stays on video pages now, so this has to divide like every other write.
            var zhs = 1;
            try { zhs = parseFloat(document.documentElement.style.zoom) || 1; } catch (x) {}
            f.box.style.transform = 'translateX(' + Math.round(dx / zhs) + 'px)';
            v.__fbcWhy = 'shifted dx=' + Math.round(dx) + ' tw=' + Math.round(tw);
          } else {
            // The grown player overflows the screen. The width that does not scale (the side buttons)
            // plus the scaled player is linear in the zoom, so solve for the zoom that just fits
            // instead of giving up and leaving the reel at Facebook's tiny default width.
            // The width that does not scale is what the siblings actually measure, not a subtraction
            // from the box edge: with the box's own width set to max-content that subtraction reads
            // 0 and the refit can never converge.
            var fixedW = f.sibW || 0;
            if (!fixedW) fixedW = Math.max(0, re - lb.right);
            var pw0 = lb.width / (f.k || 1);
            var k2 = Math.round((innerWidth - 6 - fixedW) / Math.max(pw0, 1) * 100) / 100;
            // One refit per element, and only after the last apply has had two ticks to settle:
            // three applies in a row changed the picture three times, and the strip and the caption
            // followed each one, so the layout converged in visible steps instead of landing once.
            // The first refit is allowed at once. The 1.6 s wait was there to stop the layout stepping
            // in front of him, and its cost was that a box which overflowed was undone before it could
            // be corrected - the picture went back to 144x81 and stayed there.
            if ((f.tries || 0) < 2 && k2 >= 1.15 && k2 < (f.k || 9) - 0.02) {
              f.tries = (f.tries || 0) + 1; f.k = k2; f.shifted = false; f.at = Date.now(); f.sibW = fixedW;
              f.pk.style.zoom = String(k2);
              f.box.style.transform = f.tf;
              v.__fbcWhy = 'refit k=' + k2 + ' tw=' + Math.round(tw);
            } else {
              undoFit(v); v.__fbcBad = 1; fitRefused();
              // An undone landscape fit must not keep the one-shot lock, or the page can never try again.
              if (landscape) landscapeDone = null;
              v.__fbcWhy = (f.shifted ? 'still-outside re=' + Math.round(re) : 'too-wide tw=' + Math.round(tw)) +
                ' k=' + (f.k || '-') + ' sib=' + Math.round(fixedW);
            }
          }
        }
        continue;
      }
      if (v.__fbcBad || (!onReelPath() && !onVideoPage())) continue;
      if (r.width < 60 || r.bottom < 0 || r.top > innerHeight) continue;
      // His report line on a profile video: vg=641x360 (landscape), k=1.55, tw=420 on a 360 screen,
      // fitwhy=refit, picture left at 223x125. That landscape picture already spanned the width, so
      // the zoom only grew the box past the screen edge, the refit could not converge because the
      // rail does not scale, and the next tick did it all again. Landscape was refused outright
      // because of it - which also refused the opposite case, a landscape reel left at 144x81 on a
      // 360 screen (his 1:43 report: vg=1280x720, pic=72,260,144x81, fitwhy=landscape). A picture
      // that spans nothing is exactly what the width fit is for, so the refusal now applies only to
      // a landscape picture that already fills the width.
      var vw0 = v.videoWidth || 0, vh0 = v.videoHeight || 0;
      var landscape = !!(vw0 && vh0 && vh0 <= vw0);
      if (landscape) {
        if (r.width >= innerWidth * 0.9) {
          v.__fbcBad = 1; v.__fbcWhy = 'landscape-wide vg=' + vw0 + 'x' + vh0;
          continue;
        }
        // One landscape fit per page, so a player Facebook rebuilds cannot zoom twice.
        if (landscapeDone === here) {
          v.__fbcBad = 1; v.__fbcWhy = 'landscape-once vg=' + vw0 + 'x' + vh0;
          continue;
        }
      }
      var el = v.parentElement, n = 0, box = null, b = null;
      while (el && el !== document.body && n < 14) {
        b = el.getBoundingClientRect();
        if (b.width >= r.width * 1.3 && b.width <= r.width * 2.2 && b.height >= r.height) { box = el; break; }
        el = el.parentElement; n++;
      }
      if (!box) { v.__fbcBad = 1; v.__fbcWhy = 'nobox'; continue; }
      if (box.children.length < 2) { v.__fbcBad = 1; v.__fbcWhy = 'nokids'; continue; }
      var pk = null, others = 0;
      for (var j = 0; j < box.children.length; j++) {
        var c = box.children[j];
        if (c.contains(v)) pk = c; else others += c.getBoundingClientRect().width;
      }
      if (!pk) { v.__fbcBad = 1; v.__fbcWhy = 'nopk'; continue; }
      var pr = pk.getBoundingClientRect(), pw = pr.width;
      // A sibling that has not been laid out yet measures 0, and the zoom is then computed as if the
      // rail were not there. That is exactly his reel page: k came out 2.42 instead of 1.93, the
      // player grew to 421 px on a 360 px screen, the valve could not converge and the fit was thrown
      // away - the picture stayed at 144x81. A zero total with two or more children is a measurement
      // that is not ready, so wait for the next tick. After twenty tries it really is zero.
      if (box.children.length >= 2 && others <= 0) {
        v.__fbcSib0 = (v.__fbcSib0 || 0) + 1;
        if (v.__fbcSib0 < 20) { v.__fbcWhy = 'sib0'; continue; }
      }
      // The cap is on how much the picture grows ON SCREEN, not on the style number. Until 1.12.2 the
      // page zoom was cleared on a reel page, so a flat 2.6 was the same thing as a screen cap; now
      // that the zoom stays, a picture at 75% needs a third more child zoom to reach the same width
      // and a flat 2.6 would refuse it. 2.6 at 100% stays 2.6; at 75% it becomes 3.47, the same size.
      var zh = 1;
      try { zh = parseFloat(document.documentElement.style.zoom) || 1; } catch (x) {}
      var k = Math.min((innerWidth * 0.97 - others) / pw, (innerHeight * 0.9) / Math.max(pr.height, 1), 2.6 / zh);
      if (k < 1.15) { v.__fbcBad = 1; v.__fbcWhy = 'smallk'; continue; }
      // The box and the ancestors that are about as wide as the box (fixed-width wrappers) must be
      // allowed to grow, otherwise the zoomed player overflows to the right.
      var ups = [{ el: box, w: box.style.width }];
      var up = box.parentElement, bw0 = b.width, guard = 0;
      while (up && up !== document.body && guard < 4) {
        var ub = up.getBoundingClientRect();
        if (ub.width > bw0 * 1.3) break;
        ups.push({ el: up, w: up.style.width });
        up = up.parentElement; guard++;
      }
      v.__fbcFit = { pk: pk, box: box, fs: pk.style.flexShrink, ups: ups, tf: box.style.transform, shifted: false, k: Math.round(k * 100) / 100, tries: 0, at: Date.now(), sibW: others };
      pk.style.zoom = String(Math.round(k * 100) / 100);
      pk.style.flexShrink = '0';
      for (var u = 0; u < ups.length; u++) ups[u].el.style.setProperty('width', 'max-content');
      v.__fbcWhy = 'applied' + (landscape ? ' landscape' : '') + ' k=' + Math.round(k * 100) / 100 + ' sib=' + Math.round(others);
      v.__fbcWrap = box;
      if (landscape) landscapeDone = here;
      fitApplied();
    }
  }
  var lastReel = null;
  function reelState() {
    // Text size follows the real reel path only: the overlay keeps his normal text size, as in 5.24.
    var on = onReelPath();
    if (on !== lastReel) {
      lastReel = on;
      document.documentElement.classList.toggle('fbc-reel', on);
      try { FBC.reel(on); } catch (e) {}
    }
  }
  reelState();
  window.__fbcFit = fitReels;

  // His page zoom shrinks Facebook's player box, so a 9:16 reel is fitted by height and the picture
  // comes out narrow with black bands at the sides (360x385 box, 217x385 picture at pz=77). When the
  // box is clearly letterboxed, give the video element the height it needs to fill the width;
  // object-fit stays contain so nothing is cropped. Heights are written in layout px, so they are
  // divided by the page zoom - otherwise the box comes out 23% short.
  //
  // 5.25 grew the player on one tick and undid it on the next, because the "already tall enough"
  // test could not tell our own height from Facebook's: every 800 ms the player jumped to the target
  // and back, which flickered and cut the audio. Now the height is written once and left alone: it is
  // only undone when the player is left, when another video becomes the main one, or when Facebook
  // resets it twice - and then the video is marked so the rule never touches it again, which leaves
  // exactly the geometry 5.24 had. Only the video element is written; its wrappers are Facebook's
  // flex layout and forcing their height made Facebook switch to its small-player variant.
  function undoHeight(v) {
    var f = v.__fbcH;
    if (f) f.el.style.height = f.h;
    v.__fbcH = null;
  }
  var heightOwner = null;
  function reelHeight() {
    var v = mainVideo();
    // «صلح» - nothing of ours touches a video on the feed, the overlay player included. Facebook's
    // player sizes itself from that element, and our height write on it (fitwhy=height-fill, h=1 in
    // his report) is a change to the box it draws into. The rule stays on the reel path and the video
    // page, which have their own URLs. Anything already written on the home path is restored here.
    if (fbcHomePath()) {
      if (heightOwner) { undoHeight(heightOwner); heightOwner = null; }
      return;
    }
    if (heightOwner && (heightOwner !== v || !v || !isReel() || document.fullscreenElement)) {
      undoHeight(heightOwner);
      heightOwner = null;
    }
    if (!v || !isReel() || document.fullscreenElement) return;
    // On a real reel page the width fit owns the player. Only the overlay needs this rule, and running
    // it there made the video taller than its wrappers, which made the width fit fail with 'nobox' and
    // switched it off - the player then stayed at Facebook's small size.
    if (onReelPath()) { if (v.__fbcH) { undoHeight(v); heightOwner = null; } return; }
    if (v.__fbcFit) { if (v.__fbcH) { undoHeight(v); heightOwner = null; } return; }
    if (v.__fbcNoH) return;
    var vw = v.videoWidth || 0, vh = v.videoHeight || 0;
    if (!vw || !vh) return;
    var target = reelTargetH(innerWidth, innerHeight, vw, vh);
    var r = v.getBoundingClientRect();
    // Height can only widen a picture that already spans the screen: on a narrow player (144 px of a
    // 360 px screen, Facebook's compact layout) a taller box just letterboxes the same narrow picture.
    // Those pages are left to Facebook and to the width fit.
    if (r.width < innerWidth * 0.85 || vh <= vw) return;
    // Only a clear letterbox is worth touching: 20% of the target, so noise cannot flip the decision.
    if (r.height >= target * 0.8) return;
    var f = v.__fbcH;
    if (f) {
      // Ours, but Facebook put it back. One retry, then this video is left alone for good.
      if (f.tries >= 1) {
        v.__fbcNoH = 1;
        undoHeight(v);
        heightOwner = null;
        v.__fbcWhy = 'height-giveup';
        return;
      }
      f.tries++;
    }
    var zh = parseFloat(document.documentElement.style.zoom) || 1;
    var hpx = Math.round(target / zh);
    if (!f) {
      v.__fbcH = { el: v, h: v.style.height, tries: 0 };
      heightOwner = v;
    }
    v.__fbcH.el.style.setProperty('height', hpx + 'px', 'important');
    v.__fbcWhy = 'height-fill ' + Math.round(target) + 'px zh=' + zh;
  }
  window.__fbcHeight = reelHeight;


  // Own control bar on reels: FB's tiny player controls overlap the logo/caption at this width.
  var bar = null;
  // The strip's own geometry, in screen px: three 56 px buttons, a 6 px gap, a 5 px padding, so
  // 66 wide and 190 tall (3*56 + 2*6 + 2*5). Every one of these is divided by the page zoom when it
  // is written (LESSONS.md 8 and 11).
  var ROW_W = 66, ROW_H = 190, BTN = 56, ROW_R = 36, ROW_PAD = 5, ROW_GAP = 6;
  // The largest video on screen. Measuring every video forces a layout, and three callers ask the
  // same question inside one tick (reelHeight, isReel through onFullscreenVideo, and capTick), so the
  // answer is kept for a few hundred ms: one pass per tick instead of two or three. Nothing depends
  // on it being fresher than that - every caller runs within the same tick.
  var mvAt = 0, mvEl = null;
  function mainVideo() {
    var now = Date.now();
    if (mvEl && mvEl.isConnected !== false && (now - mvAt) < 400) return mvEl;
    mvAt = now;
    var vs = document.querySelectorAll('video'), best = null, area = 0;
    for (var i = 0; i < vs.length; i++) {
      var r = vs[i].getBoundingClientRect();
      var vw = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      var vh = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (vw * vh > area) { area = vw * vh; best = vs[i]; }
    }
    mvEl = best;
    return best;
  }
  function fbBtn(labels) {
    var bs = document.querySelectorAll('[role="button"][aria-label],button[aria-label]');
    for (var i = 0; i < bs.length; i++) {
      var l = bs[i].getAttribute('aria-label');
      for (var j = 0; j < labels.length; j++) if (l === labels[j]) return bs[i];
    }
    return null;
  }
  // The icons are drawn, not typed. His screenshot showed one coloured emoji next to two thin text
  // glyphs at three different weights, which is most of what he called ugly: an emoji cannot be
  // made to match a glyph. These are plain white shapes at one weight and one size.
  // Google's Material Design icon paths (Apache-2.0), the same shapes Facebook's own player uses,
  // so the three buttons read as one set at one weight. Hand-drawn strokes (a rect speaker, four
  // bracket lines, a filled triangle) were three different weights in one row.
  var SVG = {
    sound: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71z" fill="#fff"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" fill="#fff"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5v14l11-7z" fill="#fff"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="#fff"/></svg>',
    fs: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" fill="#fff"/></svg>'
  };
  function mkBtn(txt, fn) {
    var b = document.createElement('div');
    b.innerHTML = SVG[txt] || '';
    // 56 px with a 30 px glyph. His screenshot of 1.7 showed 44 px buttons in a tall capsule: too
    // small to hit and too small to read. Facebook's stylesheet reaches into plain divs on a reel
    // page, so every one of these is pinned with !important.
    b.style.cssText = 'width:56px;height:56px;border-radius:28px;background:transparent;color:#fff;font:30px/56px sans-serif;text-align:center;margin:0;box-sizing:border-box;user-select:none';
    b.style.setProperty('width', '56px', 'important');
    b.style.setProperty('min-width', '56px', 'important');
    b.style.setProperty('max-width', '56px', 'important');
    b.style.setProperty('height', '56px', 'important');
    b.style.setProperty('min-height', '56px', 'important');
    b.style.setProperty('flex', '0 0 56px', 'important');
    b.style.setProperty('margin', '0', 'important');
    b.style.setProperty('border-radius', '28px', 'important');
    b.style.setProperty('box-sizing', 'border-box', 'important');
    b.style.setProperty('display', 'flex', 'important');
    b.style.setProperty('justify-content', 'center', 'important');
    b.style.setProperty('align-items', 'center', 'important');
    // A press has to show at once. Without this the button looked dead until the video answered,
    // which is what he called hanging.
    var lit = function () { b.style.setProperty('background', 'rgba(255,255,255,.24)', 'important'); };
    var dim = function () { b.style.setProperty('background', 'transparent', 'important'); };
    b.addEventListener('pointerdown', lit, true);
    b.addEventListener('pointerup', dim, true);
    b.addEventListener('pointercancel', dim, true);
    b.addEventListener('pointerleave', dim, true);
    var go = function (e) { e.preventDefault(); e.stopPropagation(); try { fn(b); } catch (x) {} dim(); };
    b.addEventListener('click', go, true);
    return b;
  }
  function ensureBar() {
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'fbc-bar';
    // One capsule, not three loose circles: it is the app's own control strip and it has to look
    // like nothing Facebook draws. Solid dark with a soft shadow, because the thin white outline he
    // saw in 1.7 read as a wireframe drawn over the page.
    bar.style.cssText = 'position:fixed;right:auto;bottom:auto;display:none;flex-direction:column;justify-content:center;align-items:center;z-index:2147483647;background:rgba(0,0,0,.74);border-radius:33px;padding:4px;box-shadow:0 2px 12px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.14)';
    bar.style.setProperty('flex-direction', 'column', 'important');
    bar.style.setProperty('justify-content', 'center', 'important');
    bar.style.setProperty('align-items', 'center', 'important');
    bar.style.setProperty('gap', '2px', 'important');
    bar.style.setProperty('border-radius', '33px', 'important');
    bar.style.setProperty('padding', '4px', 'important');
    bar.style.setProperty('background', 'rgba(0,0,0,.74)', 'important');
    bar.style.setProperty('border', '1px solid rgba(255,255,255,.14)', 'important');
    bar.style.setProperty('box-shadow', '0 2px 12px rgba(0,0,0,.45)', 'important');
    bar.style.setProperty('transform', 'none', 'important');
    bar.style.setProperty('width', '66px', 'important');
    bar.style.setProperty('height', '182px', 'important');
    bar.style.setProperty('box-sizing', 'border-box', 'important');
    bar.style.setProperty('white-space', 'nowrap', 'important');
    // Taps in the capsule's own padding must not fall through to the avatar and the caption under
    // it: that is how a press on the strip opened the profile instead of doing what it said.
    bar.style.pointerEvents = 'auto';
    var m = mkBtn('sound', function (b) {
      var v = mainVideo(); if (!v) return;
      v.muted = !v.muted;
      b.innerHTML = v.muted ? SVG.mute : SVG.sound;
    });
    var pp = mkBtn('pause', function (b) {
      var v = mainVideo(); if (!v) return;
      if (v.paused) {
        b.innerHTML = SVG.pause;
        var p = v.play();
        if (p && p.catch) p.catch(function () { b.innerHTML = SVG.play; });
      } else { v.pause(); b.innerHTML = SVG.play; }
    });
    var fs = mkBtn('fs', function () {
      var f = fbBtn(['Enter fullscreen', 'Fullscreen', 'ملء الشاشة', 'الدخول إلى وضع ملء الشاشة']);
      if (f) f.click();
      else { var v = mainVideo(); if (v && v.requestFullscreen) { try { v.requestFullscreen(); } catch (x) {} } }
    });
    // The shell build keeps one control and only one: an X that closes the video he opened. Nothing
    // of ours over the picture beyond that (his decision, 2026-12-22).
    // The strip itself is the three buttons he knows from the last build (sound, pause, fullscreen).
    // The close control is a separate small X in the picture's corner, drawn only in the feed overlay
    // and never on the reels routes, where Facebook has its own.
    [m, pp, fs].forEach(function (b) { b.style.pointerEvents = 'auto'; bar.appendChild(b); });

    (document.body || document.documentElement).appendChild(bar);
    return bar;
  }
  // The visible picture inside a <video>. A reel's video element is often much taller than the frame
  // it shows (black bands above and below), so the element's bottom edge is not where the video ends.
  // Anything placed from the element box lands at the bottom of the screen instead of under the video.
  function pictureRect(v) {
    var r = v.getBoundingClientRect();
    var vw = v.videoWidth || 0, vh = v.videoHeight || 0, of = '';
    try { of = getComputedStyle(v).objectFit || ''; } catch (x) {}
    if (!vw || !vh || r.width <= 0 || r.height <= 0 || of === 'cover' || of === 'fill') return r;
    var s = Math.min(r.width / vw, r.height / vh);
    var w = vw * s, h = vh * s;
    var left = r.left + (r.width - w) / 2, top = r.top + (r.height - h) / 2;
    return { left: left, top: top, width: w, height: h, right: left + w, bottom: top + h };
  }
  var movedN = 0;
  // ---- which video the strip belongs to (LESSONS.md 11) ----
  // A feed post is a video inside Facebook's feed (or, when there is no feed element, inside an
  // article) that is not in a fixed overlay. A video he opened - the reel player, the overlay from
  // the feed, the watch page - is none of those. That fact, read from the video itself, is what
  // decides where the strip belongs. The old test asked the URL and the aspect ratio, which said
  // yes to a portrait post in the feed and no to a landscape video on a video page: one rule, both
  // errors.
  var barV = null;
  function fbcOnScreen(r) {
    var w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    var h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return w * h;
  }
  function fbcFixedAncestor(v) {
    var el = v, n = 0;
    while (el && el !== document.body && n < 8) {
      try { if (getComputedStyle(el).position === 'fixed') return true; } catch (x) {}
      el = el.parentElement; n++;
    }
    return false;
  }
  function fbcInFeed(v) {
    try { if (v.closest('[role="feed"]')) return true; } catch (x) {}
    return false;
  }
  function fbcInArticle(v) {
    try { return !!v.closest('[role="article"]'); } catch (x) { return false; }
  }
  // The path must END at the word: a page or profile named /videogames, /watchdogs.eg or /reelstudio is
  // not a video. Until 1.8.8 only the bar asked this question; onVideoPage() made it also switch off the
  // page zoom and start the width fit, so such a page lost both.
  function fbcVideoPath() {
    try { return /^\/(reel|reels|watch|videos?)(\/|$)|^\/video\.php/.test(location.pathname); } catch (x) { return false; }
  }
  // A video he opened that is not the reels player: the permalink page (/videos/…, /watch/…,
  // /video.php). It has the reels player's two problems - Facebook's box is narrower than the screen
  // and its caption sits over the picture - and, until 1.8.8, none of the rules that fix them ran
  // there: the fit and the caption lift were both gated on the reels path.
  function onVideoPage() { return fbcVideoPath() && !onReelPath(); }
  // A page that IS one video, not a list of them. `/watch` and `/videos` without an id are the browse
  // lists: a big video on one of those is a card in a list, not a player he opened, and the strip has
  // no business on it. Only an id in the URL says "he opened this one".
  function fbcSingleVideo() {
    try {
      var p = location.pathname, q = location.search || '';
      if (/^\/videos?\/[0-9]+/.test(p)) return true;
      if (/^\/video\.php$/.test(p)) return /[?&]v=[0-9]+/.test(q);
      if (/^\/watch\/?$/.test(p)) return /[?&]v=[0-9]+/.test(q);
      return false;
    } catch (x) { return false; }
  }
  function fbcHomePath() {
    try { return /^\/(home\.php)?\/?$/.test(location.pathname); } catch (x) { return false; }
  }
  // Positive evidence that this is a video he opened, never something the feed is showing.
  // 1.8 asked the negative question ("is this a feed post?") and two things slipped through on the
  // home screen: a feed video inside a position:fixed wrapper, and a video in a home carousel that
  // is inside neither [role="feed"] nor [role="article"]. Both were read as "opened".
  // The feed veto is absolute - nothing inside [role="feed"] gets the strip, fixed wrapper or not.
  function barRoute() {
    if (/^\/reel\/[0-9]+\/?$/.test(location.pathname)) return 'reel-detail';
    if (onReelPath()) return 'reels';
    if (fbcVideoPath()) return 'video';
    if (fbcHomePath()) return 'home';
    return 'other';
  }
  function barRejection(v, r, route) {
    if (fbcInFeed(v)) return 'feed';
    var w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    var h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    // A specific opened reel can contain a small landscape player. Keep a visible-size
    // floor so thumbnails and off-screen slivers still cannot place the strip.
    if (route === 'reel-detail') return w >= 64 && h >= 48 ? '' : 'area';
    if (w * h < innerWidth * innerHeight * 0.05) return 'area';
    // The reels browse page plays one reel at a time, full screen: the strip belongs to that player,
    // not to a card in the list. And /watch or /videos without an id is a list, so a big video on it
    // is a card: no strip. (Claude's note on the /watch list, 19 December - the same reasoning as his
    // own screenshot of the strip sitting over a still post.)
    if (route === 'reels') return (w >= innerWidth * 0.8 && h >= innerHeight * 0.45) ? '' : 'list';
    if (route === 'video') return fbcSingleVideo() ? '' : 'list';
    // Every other page - the feed, a post, a photo, a profile, a group, search - is not a player, so
    // the only video the strip may belong to there is one he opened over it: a fixed layer that takes
    // most of the screen, which is what the overlay player is. A feed card is full width but short, so
    // the height test is the one that separates them.
    // «مفيش أي شريط تحكم عايم» (2026-12-18): until 1.9.9 this branch accepted any video at least 60%
    // wide and 25% tall wherever it sat on the page, so a background video, a preloaded one or a
    // video in a suggested post could put the strip over a photo post - his screenshot: the strip
    // floating on a still image with a pause button on it. The gate is now the page, not the size:
    // on a page that is not a player, nothing but the overlay player qualifies.
    if (fbcFixedAncestor(v)) return (w >= innerWidth * 0.8 && h >= innerHeight * 0.45) ? '' : 'overlay';
    return 'page';
  }
  // Keep the target while it still qualifies so a preloading video cannot steal the strip.
  function barTarget() {
    var route = barRoute();
    if (barV && barV.isConnected !== false && !barRejection(barV, barV.getBoundingClientRect(), route)) return barV;
    barV = null;
    var vs = document.querySelectorAll('video'), best = null, area = 0;
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], r = v.getBoundingClientRect();
      if (barRejection(v, r, route)) continue;
      var a = fbcOnScreen(r);
      if (a > area) { area = a; best = v; }
    }
    barV = best;
    return best;
  }
  // Diagnose the largest visible video in the report, not by adding work to the shared tick.
  function barReport(best) {
    var route = barRoute();
    var reason = best ? barRejection(best, best.getBoundingClientRect(), route) || 'eligible' : 'no-video';
    return ' barRoute=' + route + ' barGate=' + reason;
  }
  // Show and hide with a short fade, written only when the state changes: a steady tick must touch
  // nothing at all (LESSONS.md 11).
  function showBar(b) {
    if (b.__fbcOn) return;
    b.__fbcOn = 1;
    b.__fbcHid = 0;
    b.style.setProperty('transition', 'opacity 180ms ease', 'important');
    b.style.setProperty('display', 'flex', 'important');
    b.style.setProperty('opacity', '1', 'important');
  }
  function hideBar(b) {
    if (!b) return;
    // Even a strip that was never shown must be told to stay hidden: a picture too small to hold it
    // is a decision, not the absence of one.
    if (!b.__fbcOn && b.__fbcHid) return;
    b.__fbcHid = 1;
    b.__fbcOn = 0;
    b.style.setProperty('transition', 'opacity 180ms ease', 'important');
    b.style.setProperty('opacity', '0', 'important');
    b.style.setProperty('display', 'none', 'important');
  }

  // Tells the app whether a video he opened is on screen, so its corner button exists only then.
  // Written to the bridge only when the answer changes, and only after the answer has held for two
  // ticks: «بسحب من الجنب بيظهر» - a strip that turns on for a moment while the page is moving (a side
  // swipe, a route change mid-gesture) was enough to leave the app's button behind on a page that has
  // no player at all. One tick is 800 ms, so a real player still shows it within 1.6 s, and a flash
  // never does. Hiding is immediate.
  var playerOn = 0, playerWant = -1, playerHeld = 0;
  function playerWhy() {
    try { return barRoute() + '/' + (bar ? barState : '-'); } catch (x) { return '?'; }
  }
  function playerSay(on) {
    playerOn = on ? 1 : 0;
    try { if (window.FBC && FBC.player) FBC.player(!!on, playerWhy()); } catch (x) {}
  }
  function playerSet(on) {
    var want = on ? 1 : 0;
    if (want !== playerWant) {
      playerWant = want; playerHeld = 0;
      if (want === 0 && playerOn === 1) playerSay(false);
      return;
    }
    if (want === 1) {
      if (playerOn === 1) return;
      if (playerHeld < 1) { playerHeld++; return; }
      playerSay(true);
      return;
    }
    if (playerOn === 0) return;
    playerSay(false);
  }
  window.__fbcPlayer = function () { return playerOn; };
  var barState = '-';

  function barTick() {
    try {
      // On the feed the strip cannot belong to a post - the only video it could belong to is one he
      // opened in the overlay player, and that player brings its own controls. Walking every video on
      // the page every tick to establish that was the most expensive thing the tick did there: 12
      // videos, 12 forced layout reads, eight times a second, for a strip that stays hidden.
      if (fbcHomePath()) { hideBar(bar); barState = 'feed-skip'; return; }
      // The reels page already carries Facebook's own close button in its header. Ours would be the
      // second X on the same screen (his screenshot, 2026-12-22), so on the reels routes ours is not
      // drawn at all: one X, and it is the site's own.
      var route0 = barRoute();
      if (C.shell && (route0 === 'reels' || route0 === 'reel-detail')) { hideBar(bar); barState = 'shell-reels'; return; }
      // In true fullscreen only the fullscreen element's subtree is rendered, so the row has to live
      // inside it. 1.0-1.2 skipped fullscreen entirely; 1.3 shows the row there, above the seek bar.
      var fsEl = document.fullscreenElement;
      var v = barTarget();
      if (!v) { hideBar(bar); barState = 'hidden-none'; return; }
      var b = ensureBar();
      // Facebook replaces page subtrees on a route change; put our row back if it was taken out.
      var host = fsEl || document.body || document.documentElement;
      if (!b.isConnected || b.parentElement !== host) host.appendChild(b);
      var vr = v.getBoundingClientRect(), pr = pictureRect(v);
      if (pr.height <= 0 || pr.bottom < 0 || pr.top > innerHeight) { hideBar(b); return; }
      // Everything above is in screen px (getBoundingClientRect and innerHeight both report after the
      // page zoom), but a style value is written before it: with documentElement zoom 0.77 a top of
      // 659 lands at 507 on screen. 1.0 wrote the screen value straight through, so on any zoomed
      // page the row sat 23% too high. Divide at the moment of writing, like the height rule does.
      var zh = parseFloat(document.documentElement.style.zoom) || 1;
      // Facebook's own player row is left where Facebook put it. Until 1.11 it was rewritten to a
      // fixed position on top of the video, and a fixed element stays fixed: after the video scrolled
      // away or the page changed, that row was still pinned over whatever was underneath - one of the
      // "floating buttons in the wrong place" he kept seeing («الازار الغبية العايمة»). It also cost
      // up to ten forced layouts a tick. Our own strip is the only control of ours on a player now.
      movedN = 0;
      // Our own row sits just under the visible video, never on the video itself: over the video the
      // taps compete with Facebook's own player handlers and the app stutters. Facebook's own player
      // row is moved out of the caption, but it is usually invisible afterwards, so our row is always
      // shown: hiding it in that row's favour is what made the buttons vanish as soon as the caption
      // and the channel row rendered.
      // The row sits inside the picture, just above its bottom edge: the buttons belong on the video
      // he has opened, not under it. A picture too short to hold the row keeps the old placement
      // below it, so the row never covers the whole video.
      // A vertical strip down the left edge of the picture, centred on it. He asked for the three
      // buttons to be moved, and the reason is that the app must not look like the official one:
      // Facebook's own player controls are a centred row along the bottom, and its reels put the
      // caption bottom-left and the like/comment/share rail bottom-right. The left edge at mid height
      // is the one place Facebook leaves empty, so the strip reads as ours at a glance, and it stays
      // clear of the caption, the rail and the back arrow.
      // Where the strip goes. He answered the pill question with «جوه الفيديو»: the strip stays, but
      // only inside a video he has opened, sitting on that video's own bottom edge the way a player's
      // controls do - never in the feed, never over a post's text or the comment row under the picture.
      // The old rules put it in the black gutter beside the picture, or under it; that is what he was
      // looking at when he said it was not inside the video.
      var INSET = 10;
      // A short landscape player cannot hold the tall strip. It gets the same strip turned on its side
      // - the shape a player's controls have anyway - which fits a picture as short as 86 px.
      // The popup player is left exactly as the last release had it (his decision, 2026-12-22: he
      // does not want to be taken inside the player). The horizontal row that was planned under the
      // timeline is not built - the strip keeps the shape and place it already had.
      var horiz = pr.width >= ROW_H + INSET * 2 && pr.height >= ROW_W + INSET * 2 &&
        (pr.height < ROW_H + INSET * 2 || pr.width < ROW_W + INSET * 2);
      var BW = horiz ? ROW_H : ROW_W, BH = horiz ? ROW_W : ROW_H;
      // Bottom edge, left side, inside the picture.
      // Only inside a picture that can hold it. A picture too small for either shape gets no strip at
      // all: floating it over black space above the video (his 1.8.8 screenshot, barTop=141 on a
      // picture at 260) looks broken, and shrinking the buttons would make them unusable. His rule was
      // «جوه الفيديو» - inside the video - so where there is no room inside, there is no strip.
      if (pr.height < BH + INSET * 2 || pr.width < BW + INSET * 2) { hideBar(b); barState = 'hidden-small'; return; }
      var inside = true, cx = Math.round(pr.left + INSET), bt = Math.round(pr.bottom - BH - INSET);
      if (bt > innerHeight - BH - 8) bt = innerHeight - BH - 8;
      if (bt < 8) bt = 8;
      if (cx > innerWidth - BW - 4) cx = innerWidth - BW - 4;
      if (cx < 4) cx = 4;
      // Write only when the numbers change. The tick runs every 800 ms and the strip is usually in
      // the same place; writing the same left/top again is a layout the page does not need, and
      // LESSONS.md §5 is exactly this: a steady tick must not touch the page.
      // Every dimension is decided in screen px, so every one is divided by the page zoom at the
      // moment it is written. Before 1.8 only top and left were: below 100% zoom the strip shrank
      // while the placement maths kept aiming at a size it no longer had, and crossing between the
      // feed and a player changed the zoom under it - the buttons grew and shrank before settling.
      var shape = (horiz ? 'h' : 'v') + zh;
      if (b.__fbcZh !== shape) {
        b.__fbcZh = shape;
        b.style.setProperty('flex-direction', horiz ? 'row' : 'column', 'important');
        b.style.setProperty('width', (BW / zh) + 'px', 'important');
        b.style.setProperty('height', (BH / zh) + 'px', 'important');
        b.style.setProperty('border-radius', ((horiz ? ROW_W / 2 : ROW_R) / zh) + 'px', 'important');
        b.style.setProperty('padding', (ROW_PAD / zh) + 'px', 'important');
        b.style.setProperty('gap', (ROW_GAP / zh) + 'px', 'important');
        for (var ci = 0; ci < b.children.length; ci++) {
          var cb = b.children[ci];
          cb.style.setProperty('width', (BTN / zh) + 'px', 'important');
          cb.style.setProperty('min-width', (BTN / zh) + 'px', 'important');
          cb.style.setProperty('max-width', (BTN / zh) + 'px', 'important');
          cb.style.setProperty('height', (BTN / zh) + 'px', 'important');
          cb.style.setProperty('min-height', (BTN / zh) + 'px', 'important');
          cb.style.setProperty('flex', '0 0 ' + (BTN / zh) + 'px', 'important');
          cb.style.setProperty('border-radius', (BTN / 2 / zh) + 'px', 'important');
        }
      }
      if (b.__fbcT !== bt || b.__fbcL !== cx || !b.__fbcPlaced) {
        b.__fbcT = bt; b.__fbcL = cx; b.__fbcPlaced = 1;
        b.style.setProperty('transform', 'none', 'important');
        b.style.setProperty('top', (bt / zh) + 'px', 'important');
        b.style.setProperty('left', (cx / zh) + 'px', 'important');
      }
      if (!b.__fbcShown) { b.__fbcShown = 1; b.style.setProperty('bottom', 'auto', 'important'); }
      showBar(b);
      b.__fbcTop = bt;
      b.__fbcIn = inside ? 1 : 0;
      b.__fbcFs = fsEl ? 1 : 0;
      barState = 'inside';
    } catch (x) {}
  }

  // Caption: lift the text layers that sit on the video and show them under the button row.
  var capN = 0;
  // The lift is written once per caption, but a player can grow afterwards - the width fit applies on
  // a later tick, the overflow valve refits, Facebook swaps in a rendition. A caption written for the
  // old height then sits back on part of the picture. So the height it was written for is remembered,
  // and the caption is re-lifted only when the video's height has moved by more than 8 px: one
  // rewrite per real change, and a steady tick still writes nothing (LESSONS.md 5).
  function capGrown(el, h) {
    return !el.__fbcCapH || Math.abs(h - el.__fbcCapH) > 8;
  }
  // How far the caption moves down, in the px a style takes. The video's height and the caption's top
  // are rects (screen px); the overlay video on the feed keeps his page zoom (pageZoom() clears it only on
  // reel and video paths), so the number is divided by the zoom at the moment of writing, the same rule
  // as barTick and reelHeight (LESSONS.md 8). At zoom 1 this is exactly the old value.
  function capLift(vh, top, ih, zh) {
    var lift = Math.round(vh + 80), room = Math.max(0, ih - 150 - Math.round(top));
    if (lift > room) lift = room;
    return Math.round(lift / (zh || 1));
  }
  function capTick() {
    try {
      // A video page is not a reel, but its caption sits over the picture exactly the same way, so it
      // gets the same lift. On a page whose caption is already below the player the walker finds no
      // overlapping text and nothing moves.
      // A video page and a reel, never the feed: on the feed the caption lift rewrote styles over
      // Facebook's own overlay player while it was running.
      if (!(onReelPath() || onVideoPage()) || document.fullscreenElement) return;
      var v = mainVideo(); if (!v) return;
      var vr = v.getBoundingClientRect();
      var box = v; for (var k = 0; k < 8 && box.parentElement; k++) { box = box.parentElement; var br = box.getBoundingClientRect(); if (br.width >= vr.width + 60) break; }
      var tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), n, seen = [];
      while ((n = tw.nextNode())) {
        if (!n.nodeValue || n.nodeValue.trim().length < 2) continue;
        var el = n.parentElement;
        if (!el || (el.__fbcCapDone && !capGrown(el, vr.height))) continue;
        var r = el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < vr.top || r.top > vr.bottom || r.right < vr.left || r.left > vr.right) continue;
        var top = el;
        while (top.parentElement && top.parentElement !== box) {
          var p = top.parentElement;
          if (p.contains(v) || p.querySelector('[role="group"][aria-label="Video player"],[aria-label="Like"],[aria-label="Comment"],[aria-label="Share"]')) break;
          top = p;
        }
        if (top.contains(v) || (top.__fbcCap && !capGrown(top, vr.height))) continue;
        if (seen.indexOf(top) < 0) seen.push(top);
      }
      var zhc = parseFloat(document.documentElement.style.zoom) || 1;
      for (var i = 0; i < seen.length; i++) {
        var t = seen[i];
        // A taller player pushes the lifted caption down: keep it on screen above the button row.
        var lift = capLift(vr.height, t.getBoundingClientRect().top, innerHeight, zhc);
        t.__fbcCap = 1; t.__fbcCapH = Math.round(vr.height);
        t.style.setProperty('transform', 'translateY(' + lift + 'px)', 'important');
        t.style.setProperty('position', 'relative', 'important');
        t.style.setProperty('z-index', '5', 'important');
        t.style.setProperty('color', '#fff', 'important');
        t.style.setProperty('background', 'rgba(0,0,0,.65)', 'important'); capN++;
      }
      for (var j = 0; j < seen.length; j++) seen[j].__fbcCapDone = 1;
    } catch (x) {}
  }
  window.__fbcCapN = function () { return capN; };

  // ---- playing a video ourselves (2026-12-22) ----
  // The largest video on screen, which is the one a tap was aimed at.
  function pickVisibleVideo() {
    var vs = document.querySelectorAll('video'), best = null, ba = 0;
    for (var i = 0; i < vs.length; i++) {
      var r = vs[i].getBoundingClientRect();
      var a = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) *
        Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      if (a > ba) { ba = a; best = vs[i]; }
    }
    return best;
  }
  // A direct play() starts the element, but Facebook's own player does not know it did: it pauses the
  // video again and shows "Resume reel" (his recording, 2026-12-22). So after playing, watch for that
  // and play again - at most three times, and only while the picture is still on screen, so it can
  // never become a loop.
  window.__fbcPlayKeep = function () {
    try {
      var v = pickVisibleVideo();
      if (!v) return;
      // He paused it himself: playing it again would be us overruling him.
      window.__fbcUserPaused = 0;
      var tries = 0;
      try { v.muted = false; } catch (x) {}
      try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (x) {}
      var onPause = function () {
        // A pause we caused ourselves (his tap) is not Facebook interrupting playback.
        if (window.__fbcSelfPauseAt && Date.now() - window.__fbcSelfPauseAt < 600) return;
        if (window.__fbcUserPaused) { v.removeEventListener('pause', onPause); return; }
        if (tries >= 3) { v.removeEventListener('pause', onPause); return; }
        tries++;
        setTimeout(function () {
          try {
            var r = v.getBoundingClientRect();
            var visible = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
            if (visible && v.paused && !window.__fbcUserPaused) {
              var q = v.play();
              if (q && q.catch) q.catch(function () {});
            }
          } catch (x) {}
        }, 250);
      };
      v.addEventListener('pause', onPause);
      setTimeout(function () { v.removeEventListener('pause', onPause); }, 8000);
    } catch (x) {}
  };

  // A tap on a feed video belongs to the video: it plays it, and a later tap pauses it. The tap
  // never reaches Facebook's own handler, which is what opened the side page with the post inside it
  // (his instruction, 2026-12-22: everything in the feed, no leaving it).
  //
  // 1.1.6 missed every tap: the rule skipped anything inside button/[role=button]/a, and Facebook
  // wraps the whole player in exactly that, so the guard stepped aside and Facebook took the tap.
  // Now only the player's own controls (sound, volume, fullscreen) are left to Facebook; everything
  // else on the picture is ours. The tap is taken on pointerup as well as click, because Facebook
  // acts on the pointer event first - by the time a click arrives the viewer is already opening.
  if (!window.__fbcVideoTap) {
    window.__fbcVideoTap = 1;
    window.__fbcVC = 0;      // taps left to Facebook: its own player controls
    window.__fbcVT = 0;      // taps taken from Facebook
    window.__fbcVP = 0;      // ... that started playback
    window.__fbcVS = 0;      // ... that paused it
    window.__fbcVX = '';     // why the last tap was left alone
    var lastOwnTap = 0, downAt = 0, downX = 0, downY = 0, lastPointerTapAt = 0;
    // Facebook's own controls must keep working (his 1.1.7 report: «الازرار لا تعمل»). They are
    // matched by structure, not by an English label: a button, a slider, a progress bar or a menu
    // item inside the player belongs to Facebook. The one button that is not theirs is the big
    // play overlay, and the one that is not a control at all is the wrapper that CONTAINS the
    // picture - that wrapper is the picture's surface, and a tap on it is ours.
    var isControl = function (el, v) {
      for (var e = el; e && e !== document.body; e = e.parentElement) {
        var tag = e.tagName;
        var role = (e.getAttribute && e.getAttribute('role')) || '';
        var ctl = tag === 'BUTTON' || tag === 'INPUT' || tag === 'A' ||
          role === 'button' || role === 'slider' || role === 'menuitem' ||
          role === 'progressbar' || role === 'link';
        if (!ctl) continue;
        if (v && e.contains(v)) continue;
        var a = ((e.getAttribute && e.getAttribute('aria-label')) || '').trim();
        if (/^(play video|resume|تشغيل الفيديو|استئناف)/i.test(a)) return false;
        return true;
      }
      return false;
    };
    // Facebook does not wrap every control in a button: the CC and settings controls are often a
    // plain div with a label. A small labelled thing sitting on the picture is a control; the
    // picture itself, and the caption over it, are large.
    var smallLabeled = function (el, v) {
      for (var e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) {
        if (v && e.contains(v)) return false;
        var a = (e.getAttribute && e.getAttribute('aria-label')) || '';
        if (!a.trim()) continue;
        var r = e.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.width <= 96 && r.height <= 96) return true;
      }
      return false;
    };
    var videoOf = function (el) {
      if (!el || !el.closest) return null;
      if (el.tagName === 'VIDEO') return el;
      var v = el.closest('video');
      if (v) return v;
      var p = el.closest('[role=presentation]');
      if (p) { var q = p.querySelector('video'); if (q) return q; }
      return null;
    };
    var videoAtPoint = function (x, y) {
      var vs = document.querySelectorAll('video');
      for (var i = 0; i < vs.length; i++) {
        var r = vs[i].getBoundingClientRect();
        if (r.width < 40 || r.height < 40) continue;
        if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return vs[i];
      }
      return null;
    };
    // Facebook's poster button sits on top of the picture; once we are playing it is in the way.
    var hidePoster = function (v) {
      try {
        var box = v.closest('[role=presentation]') || v.parentElement;
        if (!box) return;
        var bs = box.querySelectorAll('[role=button],button');
        for (var i = 0; i < bs.length; i++) {
          var a = (bs[i].getAttribute('aria-label') || '').trim();
          if (/^(play video|تشغيل الفيديو)/i.test(a)) {
            bs[i].style.opacity = '0';
            bs[i].style.pointerEvents = 'none';
          }
        }
      } catch (x) {}
    };
    // Is the finger inside the player itself? The picture's own box, or the small wrapper Facebook
    // puts around it (the letterbox area he can tap as well). A page container that merely holds a
    // video is not the player: Facebook's own settings rows sit in containers that hold one too, and
    // there a tap on a row was taken, prevented and spent on that video - the row never opened.
    var inPlayer = function (v, x, y) {
      if (!v) return false;
      try {
        var b = v.getBoundingClientRect();
        if (!b.width || !b.height) return false;
        if (x >= b.left - 8 && x <= b.right + 8 && y >= b.top - 8 && y <= b.bottom + 8) return true;
        var pr = null;
        try { pr = v.closest('[role=presentation]'); } catch (x2) { pr = null; }
        if (!pr) return false;
        var a = pr.getBoundingClientRect();
        if (!a.width || !a.height) return false;
        // A player's wrapper is about the size of the picture. Anything much bigger is a page box.
        if (a.width > b.width * 1.35 || a.height > b.height * 1.35) return false;
        return x >= a.left - 8 && x <= a.right + 8 && y >= a.top - 8 && y <= a.bottom + 8;
      } catch (x3) { return false; }
    };
    var take = function (e, kind) {
      var t = e.target;
      if (!t || !t.closest) return;
      // The finger's own position decides. A video that is somewhere in the same wrapper is not the
      // thing he touched, so the structural answer is only a fallback for a tap that lands inside the
      // player's own box.
      var at = videoAtPoint(e.clientX || 0, e.clientY || 0);
      var v = at || videoOf(t);
      if (!v) { window.__fbcVX = 'novid'; return; }
      if (!at && !inPlayer(v, e.clientX || 0, e.clientY || 0)) { window.__fbcVX = 'off-video'; return; }
      if (isControl(t, v) || smallLabeled(t, v)) { window.__fbcVC = (window.__fbcVC || 0) + 1; window.__fbcVX = 'control'; return; }
      try {
        var rl = (t.getAttribute && t.getAttribute('role')) || '';
        var lb = '';
        for (var q = t, k = 0; q && q !== document.body && k < 4; q = q.parentElement, k++) {
          var la = (q.getAttribute && q.getAttribute('aria-label')) || '';
          if (la.trim()) { lb = la.trim().slice(0, 20); break; }
        }
        window.__fbcVLast = t.tagName.toLowerCase() + ':' + rl + ':' + lb;
      } catch (x) {}
      if (kind === 'pointerup') {
        // A drag or a long press is not a tap on the picture.
        if (Date.now() - downAt > 600) return;
        if (Math.abs((e.clientX || 0) - downX) > 12 || Math.abs((e.clientY || 0) - downY) > 12) return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      window.__fbcVT++;
      var now = Date.now();
      // One finger is one tap. Android's WebView delivers the click up to ~300 ms after the
      // pointerup, and handling both turned every single tap into a play immediately followed by
      // a pause - his 1.1.7 report showed play=16 pause=16 with the video left paused.
      if (kind === 'click' && lastPointerTapAt && now - lastPointerTapAt < 1000) return;
      if (now - lastOwnTap < 250) return;
      lastOwnTap = now;
      if (kind === 'pointerup') lastPointerTapAt = now;
      try {
        // Absolute, not a toggle of our own: the element's own state decides. Facebook pauses it
        // behind our back, so what we did last time says nothing about what it is doing now.
        if (v.paused) {
          window.__fbcUserPaused = 0;
          window.__fbcSelfPauseAt = 0;
          window.__fbcVP++;
          window.__fbcTapPlayAt = Date.now();
          try { v.__fbcOurs = 1; } catch (x) {}
          hidePoster(v);
          if (window.__fbcPlayKeep) window.__fbcPlayKeep();
          else { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        } else {
          window.__fbcVS++;
          window.__fbcUserPaused = 1;
          window.__fbcSelfPauseAt = Date.now();
          v.pause();
        }
      } catch (x) {}
    };
    document.addEventListener('pointerdown', function (e) {
      downAt = Date.now(); downX = e.clientX || 0; downY = e.clientY || 0;
    }, true);
    document.addEventListener('pointerup', function (e) { take(e, 'pointerup'); }, true);
    document.addEventListener('click', function (e) { take(e, 'click'); }, true);
  }

  // Facebook's own "You are currently offline. Refresh" banner, after the app comes back from the
  // background: the page is never paused by us (see MainActivity.onPause), so what dropped is the
  // socket the OS took away while he was in another app, and Facebook's monitor shows its banner
  // even though the phone is online.
  //
  // Until 1.3.0 this hid that banner. He asked for the marker to go and for a real answer instead
  // (2026-12-24: «علامة قطع وإعادة الاتصال تتشال من التطبيق، وبدلها حل حقيقي»), so nothing is hidden
  // here any more: the page is told the network is back, and Facebook's own monitor decides what to
  // show. The keep-alive that stops the socket from being taken away in the first place lives on the
  // app side, where the OS can be asked to keep the process.
  window.__fbcOnline = function () {
    try { window.dispatchEvent(new Event('online')); } catch (x) {}
    try { document.dispatchEvent(new Event('online')); } catch (x) {}
  };

  // No autoplay in the feed (his instruction, 2026-12-22): a video stays still until he taps it.
  // Only the feed - a reel and a video page are meant to play. Nothing else about the player is
  // touched: the download, the strip and the quality buttons are exactly as they were.
  function stopAutoplay() {
    try {
      if (C.noauto === false) return;
      if (!(location.pathname === '/' || location.pathname === '')) return;
      // A video we started with his own tap is his to keep.
      if (window.__fbcTapPlayAt && Date.now() - window.__fbcTapPlayAt < 8000) return;
      var vs = document.querySelectorAll('video');
      for (var i = 0; i < vs.length; i++) {
        var v = vs[i];
        if (v.__fbcOurs) continue;
        // preload was set to none here in 1.2.6 and that is what took the player's own tools away:
        // without metadata Facebook draws no time bar, no gear and no fullscreen button until the
        // video is played (his report, 2026-12-22). The data is saved by not playing, not by
        // refusing the first frame.
        if (v.paused) continue;
        try { v.pause(); window.__fbcAutoStop = (window.__fbcAutoStop || 0) + 1; } catch (x) {}
      }
    } catch (x) {}
  }

  // Page scale, done WITHOUT CSS zoom on <html>.
  //
  // Until 1.2.3 the scale was written as `document.documentElement.style.zoom`, and on his phone that
  // made Facebook's own taps land on the wrong thing: the touch arrived (his report showed pointerup
  // and click on the row) and Facebook did nothing, because a zoomed root makes the drawn position and
  // the hit-test position disagree (Chromium issue 41461010). The page is scaled the way every mobile
  // page is scaled instead: a wider layout viewport that Chromium itself fits to the screen. The touch
  // point and the drawing then share one coordinate system, because the scaling is Chromium's own page
  // scale, not a style we wrote.
  //
  // WHY IT STILL DID NOTHING IN 1.3.0, and what this does instead. A viewport meta counts only inside
  // <head>, and only the FIRST one in the document is read: the one appended after Facebook's own is
  // ignored. 1.3.0 created its meta at document start (no head yet, so it hung off <html>, where it is
  // not read) and moved it into the head afterwards, behind Facebook's. So the page's own
  // `width=device-width, initial-scale=1` was the one the browser used, and the levels still did
  // nothing. This takes the page's meta OVER: Facebook's is removed and ours is put first in the head,
  // so the only meta in the document is ours.
  //
  // And the width is no longer a fixed level. This app shows Facebook's DESKTOP page (the user agent
  // is a desktop one on purpose), and that page has a column wider than a phone: laid out at the
  // phone's width, everything past it - a post's photo, its text, Facebook's own two-column settings
  // dialog - is simply cut off on both sides, which is what he kept seeing. So the width is the width
  // the page actually needs, measured from the page itself, and the browser fits that to the screen.
  // Nothing is cut because nothing runs past the layout. On a page that already fits, the measurement
  // is the device width and this writes exactly what Facebook wrote: the change is inert there.
  var pzBase = 0, pzMeta = null, pzW = 0, pzNat = 0, pzLow = 0, pzSet = 0, pzWant = '';
  // The address the numbers above belong to, and the widest fixed panel measured on it (his
  // 2026-12-26 screenshot: the panel's own rows were cut and could not be scrolled to).
  var pzPath = '', pzPan = 0;
  // A page wider than this is not a phone layout any more: capping keeps one stray wide element from
  // shrinking the whole page to nothing.
  var PZ_MAX = 760;
  function pzInstall(want) {
    try {
      var head = document.head;
      if (!head) return false;
      var old = head.querySelectorAll ? head.querySelectorAll('meta[name="viewport"]') : [];
      for (var i = 0; i < old.length; i++) {
        var m = old[i];
        if (m === pzMeta) continue;
        try { if (m.parentElement) m.parentElement.removeChild(m); } catch (x) {}
      }
      if (!pzMeta) {
        pzMeta = document.createElement('meta');
        pzMeta.setAttribute('name', 'viewport');
      }
      if (pzMeta.getAttribute('content') !== want) pzMeta.setAttribute('content', want);
      if (head.firstChild !== pzMeta) {
        try { head.insertBefore(pzMeta, head.firstChild); } catch (x) { try { head.appendChild(pzMeta); } catch (y) {} }
      }
      return true;
    } catch (x) { return false; }
  }
  // The width the page needs. Two sources, because one of them is blind here.
  //
  // `scrollWidth` covers everything in the document's own flow. It cannot see a column that an
  // ancestor clips with `overflow:hidden` - and that is exactly Facebook's feed: the desktop column
  // is wider than the phone and its wrapper hides the overflow, so the document reports the phone's
  // width while the column runs off both sides of it. That is why 1.3.1 measured 360 on his phone and
  // changed nothing: the number it trusted was the clipped one. So the widest laid-out block is
  // measured too, on a bounded scan (900 elements, and only a handful of times per route), and the
  // wider of the two wins. A position:fixed dialog - Facebook's settings is one - is outside both, so
  // on those routes the widest fixed box is measured as well: that dialog is the page whose rows he
  // cannot reach, and it has to fit on screen for its own columns to sit where they belong.
  var pzScanPath = '', pzScanN = 0, pzScanAt = 0;
  // The widest fixed box on the page. Facebook's dialogs and panels are position:fixed and sit
  // outside the document's own flow, so neither scrollWidth nor a block scan sees them - and on the
  // page he photographed (its Menu) the panel IS the page. Measured on the same bounded schedule as
  // the block scan, never on every pass: a getComputedStyle over 600 elements per tick is exactly
  // the kind of work that makes the feed feel slow.
  function fixedPanelWidth() {
    var w = 0;
    try {
      var fx = document.querySelectorAll('div,section,aside');
      for (var j = 0; j < fx.length && j < 600; j++) {
        var f = fx[j], cs = null;
        try { cs = getComputedStyle(f); } catch (x) { continue; }
        if (!cs || cs.position !== 'fixed') continue;
        var fw = Math.max(f.scrollWidth || 0, Math.round(f.getBoundingClientRect().width));
        if (fw > w && fw <= PZ_MAX) w = fw;
      }
    } catch (x) {}
    return w;
  }
  // The width the FEED's own column needs, which is not the widest block on the page.
  //
  // His 2026-12-26 instruction: «ركز على تظبيط المنشورات - مش أكبر من الشاشة ولا مقصوص، والصور تبان
  // كاملة». Until now the fit took the widest block anywhere on the page and that came back 760 on a
  // 360 screen, so the whole page was drawn at 47% (1.3.3/1.3.4) or clipped at the 65% floor
  // (1.3.5) - the posts were small either way and the column was still cut. Facebook's own column is
  // about 500 px: fit THAT and the scale is 360/500 = 0.72, the posts arrive whole and the text is
  // the size he reads.
  function feedColumn() {
    var w = 0;
    try {
      var f = document.querySelector('[role="feed"]');
      if (f) {
        w = Math.max(w, Math.round(f.getBoundingClientRect().width), f.scrollWidth || 0);
        var arts = f.querySelectorAll('[role="article"]');
        for (var i = 0; i < arts.length && i < 8; i++) {
          var r = arts[i].getBoundingClientRect();
          if (r.width > w && r.width <= PZ_MAX) w = Math.round(r.width);
        }
        return (w > 200 && w <= PZ_MAX) ? w : 0;
      }
      // No marker on the page (`feed[none rt=home]`, his 2026-12-31 report): this used to return 0, and
      // the fit then took the widest block on the page - the wrapper that is as wide as the page, which
      // is the width that cut the posts. The posts themselves are the column; their wrapper is not.
      var posts = document.querySelectorAll('[role="article"]');
      if (!posts.length) posts = document.querySelectorAll('[data-pagelet^="FeedUnit"]');
      for (var j = 0; j < posts.length && j < 8; j++) {
        var pr = posts[j].getBoundingClientRect();
        if (pr.width > w && pr.width <= PZ_MAX) w = Math.round(pr.width);
      }
    } catch (x) { return 0; }
    return (w > 200 && w <= PZ_MAX) ? w : 0;
  }
  function pzScanNow() {
    var p = '';
    try { p = location.pathname || ''; } catch (x) {}
    if (p !== pzScanPath) return true;
    return pzScanN < 4 && Date.now() - pzScanAt > 1200;
  }
  function pzNeed() {
    // On the feed the column decides, and nothing else on the page gets a vote.
    var fc = feedColumn();
    if (fc) return fc;
    var n = 0;
    try {
      var de = document.documentElement, b = document.body;
      n = Math.max(de.scrollWidth || 0, (b && b.scrollWidth) || 0, Math.round(innerWidth));
    } catch (x) {}
    try {
      if (pzScanNow()) {
        pzScanAt = Date.now();
        pzScanN++;
        var els = document.querySelectorAll('div,article,section,main,header,img,video,table');
        var lim = Math.min(els.length, 900);
        for (var i = 0; i < lim; i++) {
          var e = els[i], r = null;
          try { r = e.getBoundingClientRect(); } catch (x) { continue; }
          // A block, not a hairline: a wide divider is not a reason to shrink the page.
          if (!r || r.height < 40 || r.width <= n || r.width > PZ_MAX) continue;
          // Only a block that runs past the screen counts. One parked off to the side (a hidden
          // drawer at left: -9999) is not a reason to shrink the page.
          if (r.right <= 0 || r.left >= innerWidth) continue;
          n = Math.ceil(r.width);
        }
        pzPan = fixedPanelWidth();
        if (pzPan > n) n = pzPan;
        pzScanPath = (function () { try { return location.pathname || ''; } catch (x) { return ''; } })();
      }
    } catch (x) {}
    return n;
  }
  function pageZoom() {
    try {
      var k = (C.pz || 100) / 100, de = document.documentElement;
      // A new address is a new page: a width measured on the last one must not carry over. Without
      // this, one wide page visited once leaves the feed fitted to a stranger's width for the rest
      // of the session - the same shape of bug as the 760 on a 360 screen.
      var pp = '';
      try { pp = location.pathname || ''; } catch (x) {}
      // The write budget is per ROUTE, not per document: Facebook navigates inside one document, and
      // three writes spent on the feed left the next route - or the feed he came back to - frozen at
      // the previous route's width. His 2026-12-26 report: «لما بدخل المحفوظ وارجع» the posts are cut
      // again. A new address starts with a fresh measurement and a fresh budget.
      if (pp !== pzPath) { pzPath = pp; pzNat = 0; pzLow = 0; pzPan = 0; pzSet = 0; }
      // A document that still carries the old value from an earlier build must not keep it.
      if (de.style.zoom) de.style.zoom = '';
      // The unscaled width of the screen in CSS px, read once, before our own viewport is applied.
      // Only a document that is not scaled yet can tell us the screen's own width.
      if (!pzBase && innerWidth > 200) {
        var sc = 1;
        try { sc = (window.visualViewport && window.visualViewport.scale) || 1; } catch (x) {}
        // The screen itself, in CSS px. The only other source, and the one that cannot be talked
        // into a layout width by a page or a default.
        var dw = 0;
        try { dw = Math.round((window.screen && window.screen.width ? window.screen.width : 0) / (devicePixelRatio || 1)); } catch (x) { dw = 0; }
        var iw = Math.round(innerWidth);
        // HIS 1.3.1 REPORT: pzw=980 with inner=360. `screen.width` is not readable at document start in
        // a WebView, so dw came back 0 and the last branch below took innerWidth as the base - and at
        // document start with useWideViewPort that is Chromium's 980 px default, not the phone. Every
        // later pass then saw a base of 980, asked for "width=device-width" because the page fit 980,
        // and wrote the meta Facebook had already written. The measurement was never the problem.
        // So a base is only taken when it can be trusted: a real screen width, or a layout width that
        // is not the 980 default. Until then nothing is written and the next pass tries again.
        if (Math.abs(sc - 1) > 0.02) { if (dw > 200) pzBase = dw; }        // already scaled: this is the layout
        else if (dw > 200) pzBase = (iw > dw * 1.5) ? dw : iw;             // a 980 px default is not the screen
        else if (iw > 200 && iw < 800) pzBase = iw;                        // no screen width: only a plausible layout
      }
      if (pzBase) {
        var need = pzNeed();
        // Grow at once, shrink only after three quiet passes: a route that opens one wide panel and
        // closes it again must not leave the whole page small, and a page that keeps changing its
        // width must not make the scale flicker.
        if (need > pzNat) { pzNat = need; pzLow = 0; }
        else if (need < pzNat) { pzLow++; if (pzLow >= 3) { pzNat = need; pzLow = 0; } }
        var want = Math.round(Math.max(pzNat, pzBase / k));
        if (want > PZ_MAX) want = PZ_MAX;
        if (want < pzBase) want = pzBase;
        // A reel or a video page is ONE full-screen player, not a desktop column: there the page keeps
        // the phone's own width and the app's own fit sizes the player, exactly as it did before this
        // work. His 1.3.3 reel report measured a 760 px page on a 360 px screen - the widest a reel
        // page ever needs is the screen.
        try { if (typeof onReelPath === 'function' && (onReelPath() || onVideoPage())) want = pzBase; } catch (x) {}
        // And never smaller than 65%: a page that would need more than that is left at the floor
        // rather than shrunk to where nothing on it can be read. A fixed PANEL is the exception. His
        // 2026-12-26 screenshot is Facebook's Menu: the floor fitted the page to 554 px while the
        // panel is laid out for 760, so its rows re-wrapped, grew taller than the screen, and the
        // last ones were cut with no way to scroll to them. The panel is fitted on its own width
        // instead - its rows then keep the shape Facebook gave them and every one of them is
        // reachable.
        if (pzPan > pzBase && want < pzPan) want = pzPan;
        if (pzPan > pzBase) { if (want > PZ_MAX) want = PZ_MAX; }
        else {
          var floor = Math.round(pzBase / 0.65);
          if (want > floor) want = floor;
        }
        // HIS 2026-12-25 REPORT, on 1.3.3: `inner=500` with no scale - the page was laid out wider and
        // drawn at 100%, so every post was BIGGER and more cut, not smaller. A width alone is not a
        // scale in an Android WebView: `loadWithOverviewMode` is off by default there, so the layout is
        // not fitted to the screen. The scale is therefore written out: initial-scale = the phone's own
        // width over the width the page needs (360/500 = 0.72). The WebView side turns overview mode on
        // as well, so either mechanism alone is enough.
        var scale = want > pzBase ? Math.round((pzBase / want) * 1000) / 1000 : 1;
        var content = (want <= pzBase)
          ? 'width=device-width, initial-scale=1'
          : 'width=' + want + ', initial-scale=' + scale;
        // Written only when it changes, and only when it matters: at least 24 px of difference, at most
        // three writes per document. His 1.3.3 settings report carried writes=9 - nine full re-layouts
        // of Facebook's settings page, which is a page that flashes when it is laid out again.
        if (content !== pzWant && (pzSet === 0 || (Math.abs(want - pzW) >= 24 && pzSet < 3))) {
          if (pzInstall(content)) { pzWant = content; pzW = want; pzSet++; }
        }
        else if (!pzMeta || !pzMeta.isConnected) { if (pzInstall(content)) { pzWant = content; pzW = want; pzSet++; } }
      }
      // The shell's room is a screen size written in page px. The page scale is Chromium's own and
      // moves no rect, so a style value and a rect are the same number here; the app sends 0 for
      // both bars anyway - the room they take is the app's own layout (applyShellRoom).
      shellPad();
    } catch (x) {}
  }
  pageZoom();
  // The head is parsed after this script has run, and the browser reads the viewport there: one more
  // pass when the document moves on. It writes only when the value it wants has changed.
  try {
    document.addEventListener('readystatechange', function () { try { pageZoom(); } catch (x) {} });
  } catch (x) {}

  // ---- like, comment, share: centred, in the order they already have (2026-12-14) ----
  // He asked for the three to sit centred under a post, without reordering them. Only the row's own
  // layout is written: the buttons are never moved in the page, so their order and their handlers
  // cannot change. Facebook lays the row out as a flex line across the post, so centring means its
  // three cells share the line evenly instead of hugging its ends. A row that is not already a flex
  // line is left alone - forcing one would rebuild Facebook's own layout to no purpose.
  var ROW_LIKE = ['Like', 'Unlike', 'Remove Like', 'أعجبني', 'إعجاب', 'إلغاء الإعجاب'];
  var ROW_CMT = ['Comment', 'تعليق'];
  var ROW_SHR = ['Share', 'مشاركة', 'شارك'];
  var rowFound = 0, rowSet = 0, rowWhy = '-', rowExtra = 0, rowSeen = '', rowRule = '-', rowCounts = '-';
  // Which element is the row's like / comment / share button? Facebook names it by language, by
  // reaction state and by how the row is drawn: "Like", "Unlike", "Remove Like", «أعجبني», "Comment",
  // «تعليق», "Share", «مشاركة» - and with the text zoom at 188 the row can be drawn with the label as
  // the button's own text and no aria-label at all, so the text is read too.
  // Two limits in the old version are why his 1.8.8 report reads row[f=0 s=0 w=missing]: it looked at
  // the first 80 candidates in the post and then gave up, and a post with a photo carousel carries
  // that many aria-labelled images before the action row is reached; and it accepted only an exact
  // aria-label, so a row drawn from text was invisible to it. Now: up to 600 candidates, and a label
  // matched as a whole word in the aria-label or in the button's own text.
  var reCache = {};
  function wordRe(lb) {
    if (reCache[lb]) return reCache[lb];
    var esc = lb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var re = new RegExp('(^|[^\\p{L}])' + esc + '($|[^\\p{L}])', 'u');
    reCache[lb] = re;
    return re;
  }
  function actBtn(root, labels) {
    var bs = root.querySelectorAll('[role="button"],[aria-label]'), tried = 0;
    for (var i = 0; i < bs.length && tried < 600; i++) {
      var b = bs[i], l = '';
      try { l = b.getAttribute('aria-label') || ''; } catch (x) {}
      if (!l) { try { l = (b.textContent || '').trim(); } catch (x) {} }
      var hay = l.toLowerCase();
      if (!hay || hay.length > 40) continue;
      tried++;
      if (rowSeen.length < 58) rowSeen += hay.slice(0, 13) + ',';
      for (var j = 0; j < labels.length; j++) {
        try { if (wordRe(labels[j].toLowerCase()).test(hay)) return b; } catch (x) {}
      }
    }
    return null;
  }
  // His 1.8.8 screenshots: the row has no words. Each of the three is an outline icon followed by a
  // count - a thumbs-up and «1.4K», a speech bubble and «1K», a share arrow and «178» - with the
  // reaction chips at the far right. A matcher that needs the words «أعجبني» or "Like" can never find
  // that row, which is why his report read w=missing.
  // So when the labels are not there, the row is found by its shape: three consecutive siblings, each
  // holding an icon and nothing but a count, in the order Facebook lays them out (like, comment, share).
  // The count is the anchor: a cell whose whole text is a number is a very specific thing to match,
  // and it is what separates these three from every other icon on the post. The reaction chips carry
  // no count, so they cannot be taken for one of the three.
  var COUNT_RE = /^[\d\u0660-\u0669\u06F0-\u06F9]{1,4}([.,][\d\u0660-\u0669\u06F0-\u06F9]+)?\s*[KkMm]?$/;
  function isCountCell(el) {
    if (!el) return false;
    var icon = false;
    try { icon = !!el.querySelector('svg,img,[role="img"]'); } catch (x) {}
    if (!icon) return false;
    var t = '';
    try { t = (el.textContent || '').trim(); } catch (x) {}
    return COUNT_RE.test(t);
  }
  function shapeRow(article) {
    var cells = null;
    try { cells = article.querySelectorAll('div,span,a'); } catch (x) { return null; }
    for (var i = 0; i < cells.length && i < 400; i++) {
      var p = cells[i].parentElement;
      if (!p) continue;
      var kids = p.children;
      if (!kids || kids.length < 3) continue;
      for (var k = 0; k + 2 < kids.length; k++) {
        if (isCountCell(kids[k]) && isCountCell(kids[k + 1]) && isCountCell(kids[k + 2])) {
          return { like: kids[k], cmt: kids[k + 1], shr: kids[k + 2] };
        }
      }
    }
    return null;
  }
  function cellText(el) {
    var t = '';
    try { t = (el.textContent || '').trim(); } catch (x) {}
    return t.length > 6 ? t.slice(0, 6) : t;
  }
  function centerOne(article) {
    if (!article || article.__fbcRow) return;
    rowSeen = '';
    var rule = 'label';
    var like = actBtn(article, ROW_LIKE), cmt = actBtn(article, ROW_CMT), shr = actBtn(article, ROW_SHR);
    if (!like || !cmt || !shr) {
      var sh = null;
      try { sh = shapeRow(article); } catch (x) {}
      if (sh) { like = sh.like; cmt = sh.cmt; shr = sh.shr; rule = 'shape'; }
    }
    if (!like || !cmt || !shr) {
      // Say which one is missing, not just that one is: "missing" alone cost a round trip.
      rowWhy = 'missing' + (like ? '' : ':like') + (cmt ? '' : ':cmt') + (shr ? '' : ':shr');
      return;
    }
    // The three must be one row: on one line, in a consistent left-to-right order. A vertical stack
    // (the reel rail) or a half-matched pair from a comment row fails this, and a wrong centring is
    // worse than none.
    try {
      var lr = like.getBoundingClientRect(), cr = cmt.getBoundingClientRect(), sr = shr.getBoundingClientRect();
      var hi = Math.max(lr.top, cr.top, sr.top), lo = Math.min(lr.top, cr.top, sr.top);
      var ordered = (lr.left < cr.left && cr.left < sr.left) || (lr.left > cr.left && cr.left > sr.left);
      if (hi - lo > 8 || !ordered) { rowWhy = 'notoneline'; return; }
    } catch (x) {}
    rowRule = rule;
    rowCounts = cellText(like) + '/' + cellText(cmt) + '/' + cellText(shr);
    // The row is the smallest ancestor of the three that holds all of them and is not the post.
    var row = like, n = 0;
    while (row && row !== article && n < 8 && !(row.contains(cmt) && row.contains(shr))) { row = row.parentElement; n++; }
    if (!row || row === article || !row.contains(cmt) || !row.contains(shr)) { rowWhy = 'norow'; return; }
    var disp = '';
    try { disp = getComputedStyle(row).display || ''; } catch (x) {}
    article.__fbcRow = 1;
    if (disp.indexOf('flex') < 0) { rowWhy = 'notflex:' + disp; return; }
    rowFound++;
    // «لا خليهم بنفس القرب» - do not spread them. The three cells keep their own width and their own
    // gaps; the group is moved to the middle as a unit by an automatic margin on each end. An auto
    // margin absorbs the free space, and with one at each end of the group the space is split equally
    // on both sides, so the group is centred without anything stretching. The cell that holds the blue
    // «إرسال رسالة» pill, if the row has one, keeps its own width and is left at the right edge: the
    // right auto margin sits at the end of the group, before the pill, so the free space on that side
    // is still spent on the pill's left, not on the pill itself.
    // Nothing here writes flex on the three cells. 1.8.8's first attempt set flex:1 1 0 on all four,
    // which spread the buttons across the whole width and pulled the pill in with them.
    var cells = row.children, extra = 0, first = null, last = null;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var mine = false;
      try { mine = c.contains(like) || c.contains(cmt) || c.contains(shr); } catch (x) {}
      if (mine) { if (!first) first = c; last = c; }
      else {
        extra++;
        // Its width is Facebook's business; only make sure nothing stretches or shrinks it.
        c.style.setProperty('flex', '0 0 auto', 'important');
      }
    }
    if (first) first.style.setProperty('margin-left', 'auto', 'important');
    if (last) last.style.setProperty('margin-right', 'auto', 'important');
    rowExtra = extra;
    rowSet++;
    rowWhy = extra ? 'ok+' + extra : 'ok';
  }
  // Only the posts near the screen, and at most eight of them per pass: this runs on the same tick
  // as everything else and must not become the reason the feed stutters.
  var rowArts = null, rowArtsAt = 0;
  function centerRows() {
    // The three under a post exist on the feed. A reel page has a vertical rail instead, and centring
    // anything there would move the page's own layout for no reason he asked for.
    if (!fbcHomePath()) { try { if (!document.querySelector('[role="feed"]')) return; } catch (x) { return; } }
    // One query for the whole feed, refreshed every twelve seconds: asking the document for every
    // article on every pass was the pass's largest cost, and a feed that changes within twelve seconds
    // is caught by the next refresh anyway.
    var nowMs = Date.now();
    if (!rowArts || nowMs - rowArtsAt > 12000) { rowArts = document.querySelectorAll(SEL); rowArtsAt = nowMs; }
    var arts = rowArts, n = 0;
    for (var i = 0; i < arts.length && n < 8; i++) {
      var a = arts[i];
      // A comment is an article inside an article: it has no like/comment/share row of its own, and on
      // a post with its comments expanded this pass was walking every one of them.
      try { if (a.parentElement && a.parentElement.closest('[role="article"]')) continue; } catch (x) {}
      // A post already centred needs no measurement at all, and one the observer has reported as off
      // screen needs none either. That is what keeps a steady tick at zero layouts: before this, the
      // pass measured up to eight posts every 3.2 s just to find they were all done.
      if (a.__fbcRow || a.__fbcVis === false) continue;
      var r;
      try { r = a.getBoundingClientRect(); } catch (x) { continue; }
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      n++;
      try { centerOne(a); } catch (x) {}
    }
  }

  // What is actually docked at the bottom of the screen, so the app's menu button can sit above it
  // instead of at a fixed height. On the feed that is Facebook's comment composer; on a reel or a
  // video page there is nothing, and a fixed 120 dp left the button floating in empty black space.
  var chromeLast = -1;
  function chromeTick() {
    var h = 0;
    try {
      var el = document.elementFromPoint(Math.round(innerWidth / 2), innerHeight - 2), n = 0;
      while (el && el !== document.body && n < 6) {
        var r = el.getBoundingClientRect();
        if (r.height > 20 && r.height < 220 && r.bottom >= innerHeight - 6) {
          if (el.querySelector('input,textarea,[contenteditable="true"],[role="textbox"]')) { h = Math.round(r.height); break; }
        }
        el = el.parentElement; n++;
      }
    } catch (x) {}
    if (h !== chromeLast) {
      chromeLast = h;
      try { if (window.FBC && FBC.chrome) FBC.chrome(h); } catch (x) {}
    }
  }

  // One shared 800 ms tick for reels/bar/caption/page-zoom instead of four separate timers,
  // so the page has less main-thread work while the feed scrolls.
  var tickN = 0, tickMs = 0;
  setInterval(function () {
    if (pageHidden()) return;
    var t0 = (window.performance && performance.now) ? performance.now() : 0;
    tickN++;
    try { reelState(); pageZoom(); barTick(); playerSet(!!(bar && bar.__fbcOn)); } catch (x) {}
    try { stopAutoplay(); } catch (x) {}
    try { reelHeight(); } catch (x) {}
    if ((onReelPath() || onVideoPage()) && (tickN % 2) === 0) { try { fitReels(); } catch (x) {} }
    if (C.fit) { try { capTick(); } catch (x) {} }
    if ((tickN % 4) === 0) { try { centerRows(); } catch (x) {} }
    // What is docked at the bottom changes when a thread opens, not every six seconds: every 24 ticks
    // (19 s) is enough, and elementFromPoint forces a layout each time it runs.
    if ((tickN % 24) === 0) { try { chromeTick(); } catch (x) {} }
    if (t0) tickMs = Math.round(((performance.now ? performance.now() : 0) - t0) * 10) / 10;
  }, 800);

  // ---------- comment collector (runs only when he taps the menu entry) ----------
  // Reads what is already on screen on the post he has open. It never signs in, never writes to
  // Facebook, and never navigates: the only thing it clicks is Facebook's own «عرض المزيد من
  // التعليقات» control, a bounded number of times, on his tap.
  // 1.9.5 assumed comments carry aria-label="Comment by ...". On his build they do not - his page shows
  // Ramdan Mo · 3w with Reply underneath and nothing matching that label - so it reported zero. Four
  // strategies now run in order, each counted, and the one that matched is named in the result.
  var CCLICK = 0, CDONE = 0, CLAST = '';
  function cText(el) {
    var t = '';
    try { t = (el.innerText || el.textContent || '').trim(); } catch (x) {}
    return t.replace(/\s+/g, ' ');
  }
  var C_REPLY = /^(reply|رد|ردّ|الرد|إرد)$/i;
  function cIsReplyText(t) { return C_REPLY.test((t || '').trim()); }
  var C_TIME = /^(\d+)\s*(ث|ثانية|د|دقيقة|س|ساعة|ي|يوم|أ|أسبوع|ش|شهر|w|m|h|d|y|min|hr|s|hrs|mins)$/i;
  function cLooksTime(t) { return C_TIME.test((t || '').trim()); }
  var C_BAD = /^(reply|like|share|see more|عرض المزيد|رد|أعجبني|مشاركة|تعليق|comment|follow|متابعة|author|مؤلف|·|-)$/i;
  function cNameOk(t) {
    t = (t || '').trim();
    return t.length >= 2 && t.length <= 40 && !C_BAD.test(t) && !cLooksTime(t) && /[\u0600-\u06FFa-zA-Z]/.test(t);
  }
  // The thread he is on, and nothing else. On a feed or a page with several posts there is no single
  // thread, and sweeping every comment on the screen would mix prices from unrelated posts into one
  // CSV without saying so - worse than returning nothing. So: one post article, or a single-post URL;
  // anything else stops here.
  var C_POSTPATH = /\/(posts|permalink|photo|videos|reel|watch|story\.php|photo\.php|video\.php)/i;
  function cScope() {
    var arts = document.querySelectorAll('[role="article"]'), tops = [];
    for (var i = 0; i < arts.length; i++) {
      var a = arts[i];
      try { if (a.parentElement && a.parentElement.closest('[role="article"]')) continue; } catch (x) {}
      tops.push(a);
    }
    if (tops.length === 1) return { el: tops[0], how: 'article1' };
    // Several posts on screen. Only a single-post URL makes the page itself the thread.
    var single = false;
    try { single = C_POSTPATH.test(location.pathname) || /[?&]story_fbid=/.test(location.search); } catch (x) {}
    if (tops.length > 1 && !single) return { error: 'multi', n: tops.length };
    var main = null;
    try { main = document.querySelector('[role="main"]'); } catch (x) {}
    if (!main) return { error: 'nopost' };
    if (tops.length === 0 && !single) return { error: 'nopost' };
    return { el: main, how: 'page-single' };
  }
  function cExtract(el) {
    var author = '', time = '', body = '';
    try {
      var as = el.querySelectorAll('a[role="link"], a[href]');
      for (var i = 0; i < as.length && i < 12; i++) {
        var t = cText(as[i]);
        if (!author && cNameOk(t)) { author = t; continue; }
        if (!time && cLooksTime(t)) time = t;
      }
    } catch (x) {}
    if (!author) {
      try {
        var st = el.querySelectorAll('strong, h3, h4');
        for (var j = 0; j < st.length; j++) { var t2 = cText(st[j]); if (cNameOk(t2)) { author = t2; break; } }
      } catch (x) {}
    }
    if (!time) {
      try {
        var all = el.querySelectorAll('span, div');
        for (var q = 0; q < all.length && q < 40; q++) { var tq = cText(all[q]); if (tq.length <= 8 && cLooksTime(tq)) { time = tq; break; } }
      } catch (x) {}
    }
    try {
      var ps = el.querySelectorAll('div[dir="auto"], span[dir="auto"]');
      for (var k = 0; k < ps.length; k++) {
        var t3 = cText(ps[k]);
        if (t3.length > body.length && !cIsReplyText(t3) && !cLooksTime(t3) && t3 !== author) body = t3;
      }
    } catch (x) {}
    if (!body) body = '';
    return { a: author.slice(0, 60), t: body.slice(0, 600), w: time };
  }
  function cHasReply(el) {
    var bs = el.querySelectorAll('[role="button"], [aria-label]');
    for (var i = 0; i < bs.length && i < 40; i++) {
      if (cIsReplyText(cText(bs[i]))) return true;
      // An icon-only control has no text at all: its label is the only word there is.
      try {
        var l = bs[i].getAttribute('aria-label') || '';
        if (l && cIsReplyText(l)) return true;
      } catch (x) {}
    }
    return false;
  }
  // A comment's text arrives with the post's own furniture glued to its front: the absolute date
  // ("Monday, December 14, 2026 at 4:25 PM"), the relative time ("6d", "15h"), a badge ("· by author").
  // The date already has its own column, and the badge is not something a person wrote.
  var C_LEAD = [
    /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?/i,
    /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+\d{4}(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?/i,
    /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}(?:\s+at\s+\d{1,2}:\d{2}\s*(?:am|pm)?)?/i,
    /^\d{1,2}:\d{2}\s*(?:am|pm)?/i,
    /^(?:الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد)?\s*\d{1,2}\s+(?:يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)\s+\d{4}/,
    /^(?:منذ\s*)?[\d٠-٩]+\s*(?:s|m|h|d|w|y|min|mins|hr|hrs|ث|ثانية|دقيقة|دقائق|ساعة|ساعات|يوم|أيام|أسبوع|أسابيع|شهر|أشهر|سنة|سنوات)(?![\u0600-\u06FFa-zA-Z])/i,
    /^(?:·|•|-)\s*/,
    /^by\s+author\b/i,
    /^author\b/i
  ];
  function cStripLead(t) {
    var v = (t || '').replace(/\s+/g, ' ').trim(), n = 0;
    for (; n < 6; n++) {
      var before = v;
      for (var i = 0; i < C_LEAD.length; i++) {
        v = v.replace(C_LEAD[i], '').replace(/^[\s·•-]+/, '').trim();
      }
      if (v === before) break;
    }
    return v;
  }
  window.__fbcStripLead = cStripLead;

  function cPush(list, seen, it) {
    if (!it.t || it.t.length < 2) return;
    it.t = cStripLead(it.t);
    var key = it.a + '|' + it.t.slice(0, 60);
    if (seen[key]) return;
    seen[key] = 1;
    list.push(it);
  }
  // 1. aria-label="Comment by ..." - what most builds use, and what his does not.
  function cByAria(scope) {
    var out = [], seen = {};
    var cs = scope.querySelectorAll('[aria-label]');
    for (var i = 0; i < cs.length && out.length < 3000; i++) {
      var label = '';
      try { label = cs[i].getAttribute('aria-label') || ''; } catch (x) {}
      if (!/^comment by|^تعليق من|^تعليق بواسطة/i.test(label)) continue;
      var it = cExtract(cs[i]);
      if (!it.a) it.a = label.replace(/^(comment by|تعليق من|تعليق بواسطة)\s*/i, '').trim().slice(0, 60);
      cPush(out, seen, it);
    }
    return out;
  }
  // 2. Blocks Facebook marks as articles that carry a Reply control: his comments are exactly that.
  function cByArticle(scope) {
    var out = [], seen = {};
    var cs = scope.querySelectorAll('[role="article"]');
    for (var i = 0; i < cs.length && out.length < 3000; i++) {
      if (!cHasReply(cs[i])) continue;
      cPush(out, seen, cExtract(cs[i]));
    }
    return out;
  }
  // 3. Facebook's own comment markers, whatever the build calls them.
  function cByData(scope) {
    var out = [], seen = {};
    var sel = '[data-commentid],[data-comment-id],[data-testid*="comment"],[data-ft*="comment"]';
    var cs = [];
    try { cs = scope.querySelectorAll(sel); } catch (x) {}
    for (var i = 0; i < cs.length && out.length < 3000; i++) {
      cPush(out, seen, cExtract(cs[i]));
    }
    return out;
  }
  // 4. Nothing above matched: a block that has a name, a time, some text and a Reply control under it
  //    is a comment. The smallest such blocks are taken, so a container of ten comments does not
  //    become one comment.
  function cByShape(scope) {
    var out = [], seen = {}, cands = [];
    var ds = scope.querySelectorAll('div');
    for (var i = 0; i < ds.length && i < 600; i++) {
      var d = ds[i];
      var t = '';
      try { t = d.textContent || ''; } catch (x) {}
      if (t.length < 12 || t.length > 2000) continue;
      if (!cHasReply(d)) continue;
      cands.push(d);
    }
    // deepest first: a comment's own block sits inside any wrapper that also holds it
    cands.sort(function (x, y) { return (x.textContent || '').length - (y.textContent || '').length; });
    for (var k = 0; k < cands.length && out.length < 3000; k++) {
      var it = cExtract(cands[k]);
      if (!it.a) continue;
      cPush(out, seen, it);
    }
    return out;
  }
  // For a report that cannot find anything: what the likely containers actually are, never their text.
  function cDiag(scope) {
    var out = [], ds = scope.querySelectorAll('div');
    for (var i = 0; i < ds.length && out.length < 6; i++) {
      var d = ds[i], txt = '';
      try { txt = d.textContent || ''; } catch (x) {}
      if (txt.length < 20 || txt.length > 2000) continue;
      if (!cHasReply(d)) continue;
      var tag = (d.tagName || 'div').toLowerCase(), attrs = [];
      try {
        var at = d.attributes || [];
        for (var j = 0; j < at.length && j < 6; j++) {
          var n = at[j].name;
          if (n === 'class' || n === 'style') continue;
          var v = String(at[j].value || '').slice(0, 24);
          attrs.push(n + '=' + v);
        }
      } catch (x) {}
      out.push(tag + '[' + attrs.join(' ') + '] kids=' + (d.children ? d.children.length : 0));
    }
    return out;
  }
  // A big photo post is one enormous article with the comments in their own container, and none of the
  // four strategies found a "Reply" it recognised there. This one looks for any block that carries a
  // reply word - in its text or in a label - and takes the deepest blocks first.
  function cByLoose(scope) {
    var out = [], seen = {}, cands = [];
    var ds = scope.querySelectorAll('div');
    for (var i = 0; i < ds.length && i < 1200; i++) {
      var d = ds[i], t = '';
      try { t = d.textContent || ''; } catch (x) {}
      if (t.length < 10 || t.length > 2000) continue;
      var ok = false;
      try { ok = /(^|\s)(reply|رد|ردّ)(\s|$)/i.test(t); } catch (x) {}
      if (!ok && !cHasReply(d)) continue;
      cands.push(d);
    }
    cands.sort(function (x, y) { return (x.textContent || '').length - (y.textContent || '').length; });
    for (var k = 0; k < cands.length && out.length < 3000; k++) {
      var it = cExtract(cands[k]);
      if (!it.a) continue;
      cPush(out, seen, it);
    }
    return out;
  }

  // ---- a comment found by the WORD "Reply", whatever tag or role carries it (1.13.8) ----
  // Every other strategy needs Facebook to mark the Reply control as role=button or to label a block
  // "Comment by ...". textContent joins neighbouring elements with no space ("LikeReply"), so the
  // word-boundary tests above cannot see it either. This one reads the rendered text of leaf elements
  // and nothing else: an element whose whole text is a reply word, the deepest one carrying it.
  function cReplyNodes(scope) {
    var out = [], els = [];
    try { els = scope.querySelectorAll('span, div, a, button, li'); } catch (x) {}
    for (var i = 0; i < els.length && i < 200000; i++) {
      var e = els[i], t = '';
      // textContent needs no layout: long elements are dropped before innerText is ever asked for.
      try { var raw = e.textContent; if (raw && raw.length > 40) continue; t = cText(e); } catch (x) {}
      if (!t || t.length > 6 || !cIsReplyText(t)) continue;
      var k = null;
      try { k = e.firstElementChild; } catch (x) {}
      if (k && cText(k) === t) continue;
      out.push(e);
    }
    return out;
  }
  // A comment's row often begins with the commenter's own name glued to the text, and the name we picked
  // was the post's author - so the CSV said the page's name as the commenter and put the real name at the
  // front of the comment. When the author we have is the page's own, the leading name is split off.
  var CNAME_STOP = /^(سعر|السعر|كيلو|الكيلو|جنيه|متاح|عندنا|النهاردة|لتر|علبة|كرتونة|شيكارة|طن|كجم|موجود|متوفر|كام|بكام)$/i;
  function cPageAuthor() {
    try {
      var arts = document.querySelectorAll('[role="article"]');
      for (var i = 0; i < arts.length && i < 6; i++) {
        try { if (arts[i].parentElement && arts[i].parentElement.closest('[role="article"]')) continue; } catch (x) {}
        var s = arts[i].querySelectorAll('strong, h3, h4, a[role="link"]');
        for (var j = 0; j < s.length && j < 8; j++) { var t = cText(s[j]); if (cNameOk(t)) return t; }
      }
    } catch (x) {}
    return '';
  }
  function cUnstickName(it, pageName) {
    try {
      var t = (it.t || '').trim();
      if (!t || t.length < 12) return it;
      if (it.a && pageName && it.a !== pageName) return it;   // a name of its own: leave it alone
      // The post's own author can also be glued to the front of the comment.
      if (pageName && t.indexOf(pageName) === 0) t = t.slice(pageName.length).replace(/^\s+/, '');
      // Two words at the front, then the comment: a name, not a price line.
      var words = t.split(/\s+/);
      if (words.length < 4) return it;
      var head = words[0] + ' ' + words[1];
      var rest = words.slice(2).join(' ');
      if (head.length < 4 || head.length > 40 || rest.length < 8) return it;
      if (CNAME_STOP.test(words[0]) || /\d/.test(head)) return it;
      if (!/^[\u0600-\u06FFa-zA-Z][\u0600-\u06FFa-zA-Z\s.'-]*$/.test(head)) return it;
      it.a = head;
      it.t = rest.slice(0, 600);
    } catch (x) {}
    return it;
  }

  var C_ACT = /^(like|reply|share|see translation|edited|see more|أعجبني|إعجاب|رد|ردّ|مشاركة|عرض الترجمة|تم التعديل|عرض المزيد|·)$/i;
  var C_BADGE = /^(author|top fan|top contributor|follow|مؤلف|المؤلف|معجب أساسي|من أبرز المعجبين|متابعة|·)$/i;
  var C_AGO = /^(منذ\s+)?[\d٠-٩]*\s*(ث|ثانية|د|دقيقة|دقائق|دقيقتين|س|ساعة|ساعات|ساعتين|ي|يوم|أيام|يومين|أ|أسبوع|أسابيع|أسبوعين|ش|شهر|أشهر|شهرين|سنة|سنين|سنوات|سنتين|عام|أعوام|عامين|w|m|h|d|y|min|mins|hr|hrs|s)$|^(just now|الآن|أمس)$/i;
  function cIsAgo(t) { return cLooksTime(t) || C_AGO.test(t); }
  // The text pieces under an element, in document order. [skip] leaves whole subtrees out.
  function cPieces(el, skip, out) {
    if (skip && skip(el)) return out;
    var kids = el.childNodes || el.children || [];
    if (!kids.length) { var t = cText(el); if (t) out.push(t); return out; }
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k.nodeType === 3) { var v = String(k.nodeValue || '').replace(/\s+/g, ' ').trim(); if (v) out.push(v); }
      else if (k.nodeType === undefined || k.nodeType === 1) cPieces(k, skip, out);
    }
    return out;
  }
  // The smallest block around one "Reply" that holds a name and some words. A subtree that carries
  // another "Reply" is another row and is never read as part of this one.
  function cRow(node, nodes, scope) {
    function others(el) {
      for (var j = 0; j < nodes.length; j++) if (nodes[j] !== node && el.contains(nodes[j])) return true;
      return false;
    }
    function onlyControls(el) {
      var ps = cPieces(el, null, []);
      for (var j = 0; j < ps.length; j++) if (!C_ACT.test(ps[j]) && !cIsAgo(ps[j]) && !/^[\d٠-٩.,KkMm]+$/.test(ps[j])) return false;
      return true;
    }
    var row = node;
    while (row.parentElement && row.parentElement !== scope && !others(row.parentElement) && onlyControls(row.parentElement)) row = row.parentElement;
    var p = row.parentElement, guard = 0, named = false, spare = null;
    while (p && p !== scope && guard++ < 8) {
      var multi = others(p);
      // A row already named and still wordless (a sticker) must not borrow its neighbours' words.
      if (named && (multi || p.querySelectorAll('h2, h3, h4').length)) break;
      var cands = p.querySelectorAll('a, strong'), who = null, name = '';
      if (!cands.length) cands = p.querySelectorAll('h3, h4');
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i], t = cText(c);
        if (row.contains(c) || !cNameOk(t) || cIsAgo(t) || C_BADGE.test(t)) continue;
        if (multi && others(c)) continue;
        who = c; name = t; break;
      }
      var body = cPieces(p, function (el) {
        if (el === row || el === who || (el !== p && others(el))) return true;
        var l = el.getAttribute ? (el.getAttribute('aria-label') || '') : '';
        return /reaction|تفاعل/i.test(l);
      }, []);
      while (body.length > 1 && (C_BADGE.test(body[0]) || cIsAgo(body[0]))) body.shift();
      while (body.length && (C_ACT.test(body[body.length - 1]) || cIsAgo(body[body.length - 1]))) body.pop();
      var text = body.join(' ').replace(/\s+/g, ' ').trim();
      if (who && text.length >= 1) return { el: p, who: who, a: name.slice(0, 60), t: text.slice(0, 600), w: cTimeOf(p, others) };
      if (who) named = true;
      // No name element at all: the first piece is the name only if words follow it.
      else if (!named && body.length >= 2 && cNameOk(body[0]) && !cands.length) {
        return { el: p, who: p, a: body[0].slice(0, 60), t: body.slice(1).join(' ').slice(0, 600), w: cTimeOf(p, others) };
      }
      // Words with no usable name are kept with the author left empty, never guessed.
      else if (!named && !spare && !multi && text) spare = { el: p, who: p, a: '', t: text.slice(0, 600), w: cTimeOf(p, others) };
      p = p.parentElement;
    }
    return named ? null : spare;
  }
  function cTimeOf(el, others) {
    var ps = cPieces(el, function (e) { return e !== el && others(e); }, []);
    for (var i = ps.length - 1; i >= 0; i--) if (cIsAgo(ps[i])) return ps[i];
    return '';
  }
  // Facebook draws a reply indented, not necessarily inside its comment in the DOM. So the start edge
  // of each name is measured; where there is no layout, DOM containment is all there is.
  function cMarkReplies(rows) {
    var rtl = false, i, j, edges = [], min = Infinity;
    try { rtl = (document.documentElement.getAttribute('dir') || '') === 'rtl'; } catch (x) {}
    for (i = 0; i < rows.length; i++) {
      var e = null;
      try { var r = rows[i].who.getBoundingClientRect(); if (r.width > 0) e = rtl ? -r.right : r.left; } catch (x) {}
      edges.push(e);
      if (e !== null && e < min) min = e;
    }
    for (i = 0; i < rows.length; i++) {
      var rep = edges[i] !== null && edges[i] - min >= 20 ? 1 : 0;
      for (j = 0; !rep && j < rows.length; j++) if (j !== i && rows[j].el !== rows[i].el && rows[j].el.contains(rows[i].el)) rep = 1;
      rows[i].r = rep;
    }
  }
  function cByText(scope) {
    var all = cReplyNodes(scope), nodes = [], rows = [], i, j;
    // A wrapper and its child can both read "Reply": only the deepest one is the anchor.
    for (i = 0; i < all.length; i++) {
      var wraps = false;
      for (j = i + 1; j < all.length && j < i + 6; j++) if (all[i].contains(all[j])) { wraps = true; break; }
      if (!wraps) nodes.push(all[i]);
    }
    var pageName = cPageAuthor();
    for (i = 0; i < nodes.length && rows.length < 3000; i++) {
      var row = null;
      try { row = cRow(nodes[i], nodes, scope); } catch (x) {}
      if (row) rows.push(row);
    }
    cMarkReplies(rows);
    var out = [];
    for (i = 0; i < rows.length; i++) {
      var it = { a: rows[i].a, t: rows[i].t, w: rows[i].w, r: rows[i].r };
      // Unstick a glued name only when the author taken is the post's own: it also stands outside the row.
      var header = !!pageName && it.a === pageName;
      if (!pageName && it.a) {
        var links = scope.querySelectorAll('a');
        for (j = 0; j < links.length && j < 12 && !header; j++) header = !rows[i].el.contains(links[j]) && cText(links[j]) === it.a;
      }
      if (header) cUnstickName(it, pageName);
      out.push(it);
    }
    return out;
  }
  function cHasReplyWord(el) {
    try { return cReplyNodes(el).length > 0; } catch (x) { return false; }
  }

  // The post he is looking at on a page of several: the top-level article that covers the most of the
  // viewport, and only one that carries a reply control or a comment box. Size of text is not used - a
  // long post below the fold must not beat the short one on screen. Never throws, never clicks.
  function cOnScreen() {
    var arts = [], best = null, bv = 0, i;
    try { arts = document.querySelectorAll('[role="article"]'); } catch (x) {}
    var vh = 0;
    try { vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0; } catch (x) {}
    for (i = 0; i < arts.length; i++) {
      var a = arts[i];
      try { if (a.parentElement && a.parentElement.closest('[role="article"]')) continue; } catch (x) {}
      var v = 1;
      try {
        var r = a.getBoundingClientRect();
        v = vh ? Math.min(r.bottom, vh) - Math.max(r.top, 0) : (r.bottom - r.top);
      } catch (x) {}
      if (v <= bv) continue;
      var ok = false;
      try { ok = cHasReply(a) || cHasReplyWord(a); } catch (x) {}
      if (!ok) continue;
      bv = v; best = a;
    }
    return best;
  }
  window.__fbcOnScreen = cOnScreen;

  // Every scope worth trying, the first that yields comments wins: the post's own article, the biggest
  // article on the page, then the whole main column. "First one with more than zero" is the rule he
  // asked for, and the one that won is named in the result.
  function cScopeBest() {
    var cands = [], i;
    var single = false;
    try { single = C_POSTPATH.test(location.pathname) || /[?&]story_fbid=/.test(location.search); } catch (x) {}
    if (single) {
      var box = null, most = 0;
      try {
        var ds = document.querySelectorAll('[role="dialog"]');
        for (i = 0; i < ds.length; i++) { var k = cReplyNodes(ds[i]).length; if (k > most) { most = k; box = ds[i]; } }
        var how = box ? 'dialog' : 'main';
        if (!box) box = document.querySelector('[role="main"]');
        if (box) { var rb = cComments(box); if (rb.list.length) return { el: box, how: how, n: rb.list.length, counts: rb.counts }; }
      } catch (x) {}
    }
    var sc = cScope();
    if (sc.el) cands.push([sc.el, sc.how]);
    else {
      // No single scope, but a page of several posts: the one on screen is the one to read.
      var os = cOnScreen();
      if (os) cands.push([os, 'on-screen']);
    }
    try {
      var arts = document.querySelectorAll('[role="article"]'), big = null, bl = 0;
      for (i = 0; i < arts.length; i++) {
        var l = (arts[i].innerText || '').length;
        if (l > bl) { bl = l; big = arts[i]; }
      }
      if (big && big !== sc.el && !(cands[0] && cands[0][0] === big)) cands.push([big, 'biggest-article']);
    } catch (x) {}
    try {
      var m = document.querySelector('[role="main"]');
      if (m && m !== sc.el) cands.push([m, 'main']);
    } catch (x) {}
    var best = null;
    for (i = 0; i < cands.length; i++) {
      var r = cComments(cands[i][0]);
      if (r.list.length > 0) return { el: cands[i][0], how: cands[i][1], n: r.list.length, counts: r.counts };
      if (!best) best = { el: cands[i][0], how: cands[i][1], n: 0, counts: r.counts };
    }
    return best || { error: sc.error || 'nopost' };
  }
  window.__fbcScopeBest = cScopeBest;

  // On a long list a row that swallowed its neighbour is possible: the climb in cByText is bounded,
  // but a page that renders a comment and its reply in one block can still hand back the pair as one
  // text. An entry whose text fully contains a much shorter entry is that parent, and it is dropped so
  // no comment's words are ever attributed to another.
  function cDropContained(list) {
    if (!list || list.length < 2) return list;
    var out = [], i, j;
    for (i = 0; i < list.length; i++) {
      var t = list[i].t || '', swallowed = false;
      for (j = 0; j < list.length; j++) {
        if (i === j) continue;
        // Only rows of the same level: a comment holds its replies, and that is not a swallow.
        if (!!list[i].r !== !!list[j].r) continue;
        var o = list[j].t || '';
        if (o.length >= 8 && t.length >= o.length * 2 && t.indexOf(o) >= 0) { swallowed = true; break; }
      }
      if (!swallowed) out.push(list[i]);
    }
    return out.length ? out : list;
  }

  // A row that sits inside another row is a reply, not a comment. Counting them together is what makes
  // "15 comments" and "4 comments" come out wrong.
  function cIsNestedRow(blk, scope) {
    var p = blk && blk.parentElement, guard = 0;
    while (p && p !== scope && guard < 8) {
      var rn = [];
      try { rn = cReplyNodes(p); } catch (x) {}
      for (var i = 0; i < rn.length; i++) {
        var inside = false;
        try { inside = blk.contains(rn[i]); } catch (x) {}
        if (!inside) return 1;
      }
      p = p.parentElement; guard++;
    }
    return 0;
  }

  function cComments(scope) {
    var tries = [
      ['aria', cByAria], ['article', cByArticle], ['loose', cByLoose], ['data', cByData], ['shape', cByShape], ['text', cByText]
    ];
    // Every strategy runs and the one that found the MOST comments wins. Stopping at the first that
    // found anything is what turned four comments into one: cByAria saw a single labelled comment and
    // answered, while the text strategy would have found all four.
    var counts = [], best = null, bestN = 0, bestHow = 'none';
    for (var i = 0; i < tries.length; i++) {
      var list = [];
      try { list = tries[i][1](scope) || []; } catch (x) { list = []; }
      counts.push(tries[i][0] + '=' + list.length);
      if (list.length > bestN) { bestN = list.length; best = list; bestHow = tries[i][0]; }
    }
    if (!best || !best.length) return { list: [], how: 'none', counts: counts.join(',') };
    // "Most rows" rewards a strategy that counts wrappers. A row anchored on a label or on its own
    // Reply is trusted first; the guessing strategies are used only when both of those found nothing.
    var aria = [], text = [];
    try { aria = cByAria(scope); } catch (x) {}
    try { text = cByText(scope); } catch (x) {}
    if (text.length && text.length >= aria.length) return { list: text, how: 'text', counts: counts.join(',') };
    if (aria.length) return { list: aria, how: 'aria', counts: counts.join(',') };
    return { list: cDropContained(best), how: bestHow, counts: counts.join(',') };
  }
  var GOV = ['القاهرة','الجيزة','القليوبية','الشرقية','المنوفية','الدقهلية','الغربية','البحيرة','الإسكندرية','اسكندرية','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح','بنها','شبرا','طنطا','الزقازيق','المنصورة','دمنهور','شبين','قويسنا','أشمون','الباجور','منوف','السادات','الخانكة','قليوب','طوخ','كفر شكر','بلبيس','أبو حماد','ميت غمر','دكرنس','طلخا','المحلة','كفر الزيات','بسيون','سمنود','إيتاي البارود','كفر الدوار','أبو المطامير','الرحمانية','المراغة','طهطا','جرجا','البلينا','أخميم','دشنا','فرشوط','أبنود','قفط','إسنا','أرمنت','إدفو','كوم أمبو','نصر النوبة','دراو','الشيخ زايد','6 أكتوبر','مدينة نصر','المعادي','حلوان','شبرا الخيمة','عين شمس','المرج','الزمالك','المهندسين','الدقي','الهرم','فيصل','إمبابة','بولاق','السيدة زينب','مصر القديمة','حدائق القبة','العباسية','التحرير','وسط البلد'];
  function cPrices(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i].t;
      var re = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:جنيه|ج\.م|ج|EGP|pound|Pound)/g, m;
      while ((m = re.exec(t)) !== null && out.length < 3000) {
        var num = parseFloat(String(m[1]).replace(',', '.'));
        if (!(num >= 3 && num <= 2000)) continue;
        var unit = '';
        if (/كيلو\s*و\s*نص|كيلو ونص|نص كيلو/.test(t)) unit = 'كيلو ونص';
        else if (/كيلو|كجم|kg/i.test(t)) unit = 'كيلو';
        else if (/لتر|لترا|liter|litre/i.test(t)) unit = 'لتر';
        var region = '';
        for (var g = 0; g < GOV.length; g++) if (t.indexOf(GOV[g]) >= 0) { region = GOV[g]; break; }
        if (!region) {
          var rm = /(?:في|من|بـ|ب)\s+([\u0600-\u06FF]{3,15})/.exec(t);
          if (rm) region = rm[1];
        }
        out.push({ v: num, u: unit, r: region, a: list[i].a, src: t.slice(0, 200) });
      }
    }
    return out;
  }
  // The numbers that say whether the scope was wrong: articles, nested articles, reply blocks, and the
  // first three short texts found - text only, never an author.
  // What the document looks like right now: how much text its articles actually hold, whether any of
  // them has a reply control, and whether a consent wall is in front of them. A WebView can hand over a
  // document whose articles are still empty shells, and every strategy then finds nothing - correctly.
  function cPageState() {
    var st = { articles: 0, maxLen: 0, reply: 0, bodyLen: 0, consent: 0, ready: 0 };
    try {
      var arts = document.querySelectorAll('[role="article"]');
      st.articles = arts.length;
      for (var i = 0; i < arts.length; i++) {
        var t = '';
        try { t = arts[i].innerText || ''; } catch (x) {}
        if (t.length > st.maxLen) st.maxLen = t.length;
        var r = false;
        try { r = cHasReply(arts[i]); } catch (x) {}
        if (r) st.reply++;
      }
    } catch (x) {}
    try { st.bodyLen = (document.body && document.body.innerText || '').length; } catch (x) {}
    try {
      var ct = ((document.body && document.body.innerText) || '').slice(0, 4000);
      if (/(accept all|allow all cookies|accept cookies|قبول الكل|السماح بكل|قبول الكوكيز|قبول ملفات تعريف)/i.test(ct)) st.consent = 1;
      if (document.querySelector('[data-testid="cookie-policy-manage-dialog"]')) st.consent = 1;
    } catch (x) {}
    st.ready = (st.maxLen >= 200 || st.reply > 0) ? 1 : 0;
    return st;
  }
  window.__fbcReady = cPageState;

  // The numbers that say whether the scope was wrong, and nothing a person wrote: article counts, how
  // deep the blocks nest, whether a block carries a label, whether it holds digits or a phone-shaped
  // run, and the longest text length. No comment text and no name ever leaves the page this way.
  function cProbe(scope) {
    var out = { articles: 0, nested: 0, blocks: 0, total: 0, depth: 0, labels: 0, digits: 0, phone: 0, len: 0, artLen: 0, roles: '',
                scopeTag: '', scopeLen: 0, replyWords: 0, replyTags: '', artLens: '' };
    var roles = [];
    try {
      var arts = document.querySelectorAll('[role="article"]');
      out.articles = arts.length;
      for (var i = 0; i < arts.length; i++) {
        try { if (arts[i].parentElement && arts[i].parentElement.closest('[role="article"]')) out.nested++; } catch (x) {}
      }
    } catch (x) {}
    try {
      // The article text itself, so "zero characters" can never again mean "no candidate blocks".
      var all = document.querySelectorAll('[role="article"]');
      for (var q = 0; q < all.length; q++) {
        var at = '';
        try { at = all[q].innerText || ''; } catch (x) {}
        if (at.length > out.artLen) out.artLen = at.length;
      }
    } catch (x) {}
    // What the read scope really is, and whether the articles on the page hold any rendered text at all:
    // lengths only, never a word.
    try {
      out.scopeTag = (scope.tagName || '?').toLowerCase() + (scope.getAttribute && scope.getAttribute('role') ? '[' + scope.getAttribute('role') + ']' : '');
      out.scopeLen = cText(scope).length;
      var rn = cReplyNodes(scope), rt = [];
      out.replyWords = rn.length;
      for (var q = 0; q < rn.length && rt.length < 3; q++) {
        var rg = '';
        try { rg = rn[q].getAttribute('role') || ''; } catch (x) {}
        var pg = '';
        try { pg = rn[q].parentElement ? (rn[q].parentElement.tagName || '').toLowerCase() : ''; } catch (x) {}
        rt.push((rn[q].tagName || '?').toLowerCase() + (rg ? '[' + rg + ']' : '') + '<' + pg);
      }
      out.replyTags = rt.join(',');
      var al = [], top = document.querySelectorAll('[role="article"]');
      for (var w = 0; w < top.length && al.length < 8; w++) {
        try { if (top[w].parentElement && top[w].parentElement.closest('[role="article"]')) continue; } catch (x) {}
        al.push(cText(top[w]).length);
      }
      out.artLens = al.join(',');
    } catch (x) {}
    try {
      try { out.total = cTotalOf(scope); } catch (x) { out.total = 0; }
      var ds = scope.querySelectorAll('div');
      for (var j = 0; j < ds.length && j < 800; j++) {
        var d = ds[j], t = '';
        try { t = d.textContent || ''; } catch (x) {}
        if (t.length < 10 || t.length > 2000) continue;
        var labelled = false;
        try { labelled = d.hasAttribute('aria-label'); } catch (x) {}
        if (!cHasReply(d) && !labelled && !/(^|\s)(reply|رد|ردّ)(\s|$)/i.test(t)) continue;
        out.blocks++;
        if (t.length > out.len) out.len = t.length;   // longest candidate block
        if (labelled) out.labels++;
        if (/\d/.test(t)) out.digits++;
        if (/\d[\d\s\-]{6,}\d/.test(t)) out.phone++;
        var dep = 0, par = d.parentElement;
        while (par && dep < 8) { dep++; par = par.parentElement; }
        if (dep > out.depth) out.depth = dep;
        if (roles.length < 3) {
          var tg = (d.tagName || 'div').toLowerCase();
          var rl = '';
          try { rl = d.getAttribute('role') || ''; } catch (x) {}
          roles.push(tg + (rl ? '[' + rl + ']' : ''));
        }
      }
      out.roles = roles.join(',');
    } catch (x) {}
    return out;
  }

  function cMore() {
    var bs = document.querySelectorAll('[role="button"], div[role="button"], span[role="button"]');
    for (var i = 0; i < bs.length; i++) {
      var t = cText(bs[i]);
      if (t.length > 40) continue;
      if (/عرض المزيد من التعليقات|المزيد من التعليقات|view more comments|see more comments|عرض التعليقات السابقة|view previous comments|عرض المزيد من الردود|view more replies/i.test(t)) {
        try { bs[i].click(); return t.slice(0, 30); } catch (x) {}
      }
    }
    return '';
  }
  function cReport(obj) {
    CCLICK = obj.n || 0;
    try { if (window.FBC && FBC.collect) FBC.collect(JSON.stringify(obj)); } catch (x) {}
  }
  window.__fbcCollect = function (maxClicks) {
    if (CDONE) return 'busy';
    CDONE = 1;
    var clicks = Math.max(0, Math.min(8, +maxClicks || 0));
    var sc = cScopeBest();
    if (sc.error) { CDONE = 0; cReport({ error: sc.error, tops: sc.n || 0 }); return sc.error; }
    var scope = sc.el;
    if (!scope) { CDONE = 0; cReport({ error: 'nopost' }); return 'nopost'; }
    var n = 0, last = -1, how = '', counts = '';
    function step() {
      var r = cComments(scope);
      var now = r.list.length;
      how = r.how; counts = r.counts;
      if (n >= clicks || now === last) { finish(); return; }
      last = now;
      var what = cMore();
      n++;
      if (!what) { finish(); return; }
      setTimeout(step, 1200);
    }
    function finish() {
      var r = cComments(scope);
      var list = r.list;
      var post = '';
      try {
        var ps = scope.querySelectorAll('div[dir="auto"]');
        for (var i = 0; i < ps.length && i < 12; i++) {
          var t = cText(ps[i]);
          if (t.length > post.length && t.length > 20) post = t;
        }
      } catch (x) {}
      var pr = cPrices(list);
      var diag = list.length ? [] : cDiag(scope);
      // When a post with hundreds of comments reads as zero, the reason has to travel with the result:
      // how many articles there were, how many reply blocks, and what the blocks actually said.
      var probe = list.length ? null : cProbe(scope);
      CLAST = r.how + ' ' + r.counts;
      CDONE = 0;
      cReport({ post: post.slice(0, 300), n: list.length, clicks: n, how: r.how, counts: r.counts,
                scope: sc.how, comments: list, prices: pr, diag: diag, probe: probe });
    }
    step();
    return 'go';
  };

  // ---------- slow scroll for the collector (20 December) ----------
  // «لو متاح اعمل اسكرول»: the collector can only read what the page has loaded, and loading a long
  // thread by hand is tiring. This scrolls the page itself - slowly, with a stop between steps - and
  // ends on its own when nothing new arrives. It never clicks, never types, never touches a video, and
  // it refuses to run on the feed.
  //
  // And the moment the page looks like a verification or a warning, it stops and says so: no retry,
  // no second attempt. That is the one rule that matters more than finishing the list.
  var AS = { on: 0, steps: 0, max: 0, last: -1, stall: 0, timer: 0, why: '', how: '', dead: 0, h0: 0, mode: 'post', more: 0, t0: 0, tmax: 0, stallMax: 4, scope: null, patient: 0 };
  var CHAL = /(تحقق من هويتك|تأكيد هويتك|تأكد من هويتك|التحقق من هويتك|نشاط غير معتاد|نشاط مريب|حسابك محظور|تم تقييد حسابك|تم إيقاف حسابك|أدخل الرمز|رمز التحقق|confirm your identity|verify your identity|security check|suspicious activity|unusual activity|temporarily blocked|we suspended|account restricted|enter the code|two-factor)/i;
  function asChallenge() {
    try {
      var bad = document.querySelector('iframe[src*="captcha"], [id*="captcha"], [class*="captcha"], [name*="captcha"]');
      if (bad) return 'captcha';
    } catch (x) {}
    try {
      var host = document.querySelector('[role="main"]') || document.body;
      if (!host) return '';
      var t = (host.innerText || '').slice(0, 4000);
      if (CHAL.test(t)) return 'text';
    } catch (x) {}
    return '';
  }
  // ---- what kind of page this is (20 December: «ده جروب») ----
  // A group is not a post and not the feed: its posts live under its Discussion tab, its own Featured
  // block sits above them, and a closed one says so instead of showing posts.
  var GTAB = /^(discussion|النقاش|المناقشة|نقاش)$/i;
  var GPRIV = /(private group|closed group|مجموعة خاصة|مجموعه خاصه|مجموعة مغلقة|مجموعه مغلقه)/i;
  // An open post is not a page listing: its permalink, or the comment controls under it, say so before
  // any scope is computed. «مفيش تعليقات — ملقتش بوستات» came from treating this page as a listing.
  // `/photo` only when it is a photo permalink, so a page's photos tab stays a listing.
  // An open post is not a page listing, and the URL is what says so: its permalink. A page listing
  // carries the same comment boxes and "view more comments" labels a post does, so those words are
  // never the reason to call a page a post - they turned a page of eight posts into "no posts".
  var CPOSTPATH = /(story_fbid|\/posts\/|\/permalink|\/photo(?:\.php|\/|$)|\/videos?\/|\/reel\/|\/watch)/i;
  function fbcPostView() {
    try {
      return CPOSTPATH.test(location.pathname + (location.search || ''));
    } catch (x) { return false; }
  }
  window.__fbcPostView = fbcPostView;
  // [why] is what he sees in the dialog: which signal decided, and - on a listing - how many posts were
  // found. A run that says "listing:multi 3" can be told apart from one that thinks it is a post.
  function fbcKind() {
    var kind = 'other', name = '', why = '';
    try {
      if (/^\/groups\//.test(location.pathname)) {
        kind = 'group'; why = 'url:groups';
        try {
          var h = document.querySelector('h1');
          if (h) name = (h.innerText || h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        } catch (x) {}
      } else if (fbcHomePath()) {
        kind = 'feed'; why = 'url:home';
      } else if (fbcPostView()) {
        kind = 'post'; why = 'url:post';
      } else {
        var sc = cScope();
        if (sc.el) { kind = 'post'; why = 'scope:' + sc.how; }
        else { kind = 'listing'; why = 'listing:' + (sc.error || 'none') + (sc.n ? ' ' + sc.n : ''); }
      }
    } catch (x) { why = 'err'; }
    return { kind: kind, name: name, why: why };
  }
  window.__fbcKind = fbcKind;
  // The Discussion tab, when the group page opened on another one. A tab is navigation, not an action
  // on anyone's post: it changes which view of the same group is shown.
  function fbcGroupTab() {
    try {
      var ts = document.querySelectorAll('[role="tab"], [role="link"], [role="button"]');
      for (var i = 0; i < ts.length && i < 200; i++) {
        var t = (ts[i].innerText || ts[i].textContent || '').replace(/\s+/g, ' ').trim();
        if (!GTAB.test(t)) continue;
        var sel = ts[i].getAttribute('aria-selected') || ts[i].getAttribute('aria-current');
        if (sel === 'true' || sel === 'page') return 'already';
        ts[i].click();
        return 'clicked';
      }
    } catch (x) {}
    return 'none';
  }
  window.__fbcGroupTab = fbcGroupTab;
  // A closed group shows the wall and no posts. Saying that is better than "no posts found".
  function asPrivate() {
    try {
      if (!/^\/groups\//.test(location.pathname)) return '';
      var host = document.querySelector('[role="main"]') || document.body;
      if (!host) return '';
      if (document.querySelector('[role="feed"] [role="article"]')) return '';
      var t = (host.innerText || '').slice(0, 3000);
      if (GPRIV.test(t)) return 'private';
    } catch (x) {}
    return '';
  }

  // A logged-out WebView shows the login form and nothing else. That is not a page to scroll: it is a
  // session that is not there, and saying so is better than scrolling a login screen for two minutes.
  function asLogin() {
    try {
      if (/^\/(login|checkpoint|recover)/.test(location.pathname)) return 'login';
      var f = document.querySelector('input[name="email"], input[name="pass"], form[action*="login"]');
      if (f && !document.querySelector('[role="feed"]')) return 'login';
    } catch (x) {}
    return '';
  }
  function asSay(state, n, why) {
    try { if (window.FBC && FBC.scroll) FBC.scroll(state, n | 0, why || ''); } catch (x) {}
  }
  function asCount() {
    try {
      // On a listing (a page, a group) what grows is the number of posts; inside one post it is the
      // number of comments. Counting the wrong one would end the run on its first quiet step.
      if (AS.mode === 'listing') return document.querySelectorAll('[role="article"]').length;
      // The scope is decided once per run, by the same rule the collector uses, and then reused: a post
      // whose comments live outside its own article still counts.
      if (!AS.scope) { var b = cScopeBest(); AS.scope = b.el || null; }
      if (!AS.scope) return 0;
      // The counter runs every 1.5 s, so it counts reply controls - one per comment - instead of
      // extracting every row again. A five-hundred-comment post would otherwise re-read the whole list
      // on every step. The full read happens once, at the end.
      var rn = cReplyNodes(AS.scope);
      if (rn.length > 0) return rn.length;
      return cComments(AS.scope).list.length;
    } catch (x) { return 0; }
  }
  // ---- where the page actually scrolls (his 20 December report: «مش عارف يعمل اسكرول») ----
  // window.scrollBy is the obvious call and on Facebook's desktop layout it is usually the wrong one:
  // the page is a fixed-height shell with its own scroller inside. So every step tries a ladder and
  // keeps the first rung that really moved something: the window, then the nearest scrollable
  // ancestor of the middle of the screen, then the last post in view (scrollIntoView), then a wheel
  // event over that ancestor. The rung that worked is remembered and tried first next time.
  function asPos(el) {
    try {
      if (el === window) return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      return el.scrollTop || 0;
    } catch (x) { return 0; }
  }
  function asH(el) {
    try {
      if (el === window) return document.documentElement.scrollHeight || document.body.scrollHeight || 0;
      return el.scrollHeight || 0;
    } catch (x) { return 0; }
  }
  // Which element a scroll should be applied to, and what to call it in the report. A group page and a
  // profile do not scroll where the feed does, so the net is wide: everything from the middle of the
  // screen upwards that can hold more than it shows, plus the page's own main column and the document
  // scroller - and an element whose computed overflow says it scrolls is taken even before it overflows.
  function asName(el) {
    try {
      if (el === window) return 'window';
      var t = (el.tagName || 'div').toLowerCase();
      var role = el.getAttribute && el.getAttribute('role');
      var lab = el.getAttribute && el.getAttribute('aria-label');
      if (role) t += '[role=' + role + ']';
      else if (lab && lab.length <= 20) t += '[' + lab + ']';
      return t;
    } catch (x) { return 'el'; }
  }
  function asScrollables() {
    var out = [];
    function add(el) {
      if (!el || el === document.body || el === document.documentElement) return;
      for (var i = 0; i < out.length; i++) if (out[i] === el) return;
      out.push(el);
    }
    try {
      var el = document.elementFromPoint(Math.round(innerWidth / 2), Math.round(innerHeight / 2));
      var n = 0;
      while (el && el !== document.body && n < 20) {
        var sh = el.scrollHeight || 0, ch = el.clientHeight || 0;
        var ov = '';
        try { ov = (getComputedStyle(el).overflowY || ''); } catch (x) {}
        if (sh > ch + 40 || /auto|scroll|overlay/.test(ov)) add(el);
        el = el.parentElement; n++;
      }
    } catch (x) {}
    // The page's main column is the scroller on a group or a profile. The document scroller itself is
    // already covered by the window rung, and adding it here would credit the container for it.
    try { add(document.querySelector('[role="main"]')); } catch (x) {}
    return out;
  }
  // Facebook's own «عرض المزيد من التعليقات». The run clicks nothing else, and never on a listing.
  var CMORE = /^(view more comments|view \d+ more comments|see more comments|view previous comments|view more replies|عرض المزيد من التعليقات|عرض التعليقات السابقة|عرض المزيد من الردود|المزيد من التعليقات)$/i;
  function asMore() {
    try {
      var els = document.querySelectorAll('[role="button"], span[role="button"], a[role="link"]');
      for (var i = 0; i < els.length; i++) {
        var t = (els[i].textContent || els[i].innerText || '').replace(/\s+/g, ' ').trim();
        if (!CMORE.test(t)) continue;
        els[i].click();
        return true;
      }
    } catch (x) {}
    return false;
  }

  // The number under the post - «537» beside the comment icon. Best effort: it is what lets the closing
  // summary say "collected X of Y" instead of only X.
  function cPostTotal() {
    try {
      var sc = (AS && AS.scope) ? { el: AS.scope } : cScope();
      if (!sc.el) return 0;
      return cTotalOf(sc.el);
    } catch (x) {}
    return 0;
  }
  // The counter of one given element. cProbe asks it about the scope it actually read: cPostTotal() on
  // a page of several posts has no single scope and always said 0, which proved nothing.
  function cTotalOf(el) {
    try {
      if (!el) return 0;
      var els = el.querySelectorAll('[aria-label]');
      for (var i = 0; i < els.length && i < 120; i++) {
        var l = els[i].getAttribute('aria-label') || '';
        var m = l.match(/([\d.,]{1,9})\s*(comment|تعليق)/i);
        if (m) { var v = parseInt(m[1].replace(/[.,]/g, ''), 10); if (v > 0) return v; }
      }
      var t = (el.innerText || '').slice(0, 8000);
      var m2 = t.match(/([\d.,]{2,9})\s*(comments?|تعليق)/i);
      if (m2) { var v2 = parseInt(m2[1].replace(/[.,]/g, ''), 10); if (v2 > 0) return v2; }
    } catch (x) {}
    return 0;
  }
  window.__fbcTotal = cPostTotal;

  function asTry(el, step) {
    var before = asPos(el);
    try {
      if (el === window) window.scrollBy(0, step);
      else el.scrollTop = before + step;
    } catch (x) {}
    var after = asPos(el);
    return Math.abs(after - before) >= 4;
  }
  function asScrollOnce() {
    var step = Math.round(innerHeight * 0.55);
    var list = asScrollables();
    // The rung that worked last time goes first; the window is always tried.
    var order = [];
    if (AS.how === 'window') order.push(window);
    for (var i = 0; i < list.length; i++) order.push(list[i]);
    if (AS.how !== 'window') order.push(window);
    for (var k = 0; k < order.length; k++) {
      if (asTry(order[k], step)) { AS.how = (order[k] === window) ? 'window' : 'container:' + asName(order[k]); return true; }
    }
    // Last post in view: ask the browser to bring it to the bottom of its scroller.
    try {
      var arts = document.querySelectorAll('[role="article"]');
      var lastArt = null;
      for (var a = 0; a < arts.length; a++) {
        var r = arts[a].getBoundingClientRect();
        if (r.top < innerHeight - 40 && r.bottom > 0) lastArt = arts[a];
      }
      if (lastArt) {
        var p0 = asPos(window);
        lastArt.scrollIntoView({ block: 'end', behavior: 'auto' });
        if (Math.abs(asPos(window) - p0) >= 4) { AS.how = 'into'; return true; }
        for (var c = 0; c < list.length; c++) {
          var q0 = asPos(list[c]);
          if (Math.abs(asPos(list[c]) - q0) >= 4) { AS.how = 'into'; return true; }
        }
        // scrollIntoView on a container that is not the window: check the containers' own positions.
        for (var d = 0; d < list.length; d++) {
          if (list[d].scrollTop > 0) { AS.how = 'into'; return true; }
        }
      }
    } catch (x) {}
    // Wheel over the container: some scrollers listen for it and do the scrolling themselves.
    try {
      var t = list[0] || document.body;
      var p1 = asPos(t === document.body ? window : t);
      var ev = null;
      try { ev = new WheelEvent('wheel', { deltaY: step, bubbles: true, cancelable: true }); } catch (x) {}
      if (ev && t) {
        t.dispatchEvent(ev);
        var p2 = asPos(t === document.body ? window : t);
        if (Math.abs(p2 - p1) >= 4) { AS.how = 'wheel'; return true; }
      }
      AS.how = 'wheel';
      return false;
    } catch (x) {}
    return false;
  }
  function asStop(state, why) {
    if (AS.timer) { clearTimeout(AS.timer); AS.timer = 0; }
    AS.on = 0;
    asSay(state, AS.steps, why || '');
  }
  function asStep() {
    AS.timer = 0;
    if (!AS.on) return;
    var ch = asChallenge();
    if (ch) { asStop('challenge', ch); return; }
    var lg = asLogin();
    if (lg) { asStop('login', lg); return; }
    // A post of five hundred comments is behind hundreds of clicks on Facebook's own «عرض المزيد من
    // التعليقات». The budget follows the comments on screen - three clicks per comment, so it grows as
    // they load and stops when they stop - and it is one click per step, never a burst. On a listing
    // nothing is clicked at all.
    if (AS.mode === 'post') {
      var budget = Math.min(1500, Math.max(40, 3 * asCount()));
      if (AS.more < budget && asMore()) AS.more++;
    }
    var n = asCount();
    var total = cPostTotal();
    var tail = ' h+' + Math.max(0, asH(window) - AS.h0) + ' k' + AS.more + ' t' + total + ' p' + AS.patient;
    if (AS.tmax && Date.now() - AS.t0 > AS.tmax) { asStop('time', 'cap' + tail); return; }
    // A post that says it holds more comments than are on screen is still loading them, and stopping on
    // silence would be the run giving up on Facebook rather than on the page. While the counter is ahead
    // of the screen, a quiet step is not a stall - it is a wait - bounded so a wrong counter cannot keep
    // the run going for ever. The first three steps are always a grace period: the comments on mobile
    // arrive after the post is drawn.
    if (n > AS.last) { AS.last = n; AS.stall = 0; }
    else if (AS.mode === 'post' && (AS.steps < 3 || (total > n && AS.patient < 40))) {
      if (total > n) AS.patient++;
      AS.stall = 0;
    } else { AS.stall++; }
    if (AS.stall >= AS.stallMax) { asStop('done', 'nomore ' + AS.how + tail); return; }
    if (AS.steps >= AS.max) { asStop('done', 'max ' + AS.how + tail); return; }
    var moved = asScrollOnce();
    AS.steps++;
    if (!moved) AS.dead++; else AS.dead = 0;
    // The dialog gets the truth every step: which rung moved the page, how far the document has grown,
    // and whether the last attempt moved anything at all.
    asSay('step', n, (AS.how || '?') + (moved ? '+' : '-') + ' h+' + Math.max(0, asH(window) - AS.h0) +
      ' s' + AS.steps + ' k' + AS.more +
      (AS.mode === 'post' ? ' t' + cPostTotal() + (AS.patient > 0 ? ' p' + AS.patient : '') : ''));
    if (AS.dead >= 3) { asStop('noscroll', 'tried window,container,into,wheel h+' + Math.max(0, asH(window) - AS.h0)); return; }
    AS.timer = setTimeout(asStep, 1500);
  }
  // [mode] is 'listing' (a page or a group: posts grow) or 'post' (one post: comments grow). Without
  // it the page decides. A listing needs no single post, which is what made a group page answer
  // «ملقتش بوستات»: it has several posts, so cScope said 'multi' and the run refused before scrolling.
  function fbcAutoScroll(maxSteps, mode, timeMs) {
    if (AS.on) return 'busy';
    if (asLogin()) return 'login';
    // The home feed is still refused: a run collects one page's or one group's posts, never the feed.
    if (fbcHomePath()) return 'feed';
    var m = (mode === 'listing' || mode === 'post') ? mode : (fbcKind().kind === 'post' ? 'post' : 'listing');
    if (m === 'post') {
      var sc = cScope();
      if (!sc.el) return sc.error || 'nopost';
      AS.why = sc.how;
    } else {
      var pr = asPrivate();
      if (pr) return pr;
      if (!document.querySelector('[role="article"]') && !document.querySelector('[role="feed"]')) return 'nopost';
      AS.why = fbcKind().kind;
    }
    AS.on = 1; AS.steps = 0; AS.max = Math.max(1, Math.min(200, +maxSteps || 60));
    AS.mode = m; AS.last = -1; AS.stall = 0; AS.how = ''; AS.dead = 0; AS.h0 = asH(window); AS.more = 0; AS.scope = null; AS.patient = 0;
    // A post is given the wall clock it needs and a stall rule of three; a listing keeps its short run.
    AS.t0 = Date.now(); AS.tmax = Math.max(0, +timeMs || 0);
    AS.stallMax = (m === 'post') ? 3 : 4;
    asSay('start', asCount(), AS.why);
    asStep();
    return 'go';
  }
  window.__fbcAutoScroll = fbcAutoScroll;
  window.__fbcAutoScrollStop = function () {
    if (!AS.on) return 'idle';
    asStop('stopped', 'byhim');
    return 'stopped';
  };
  window.__fbcScrollState = function () { return AS.on ? 'on' : 'off'; };

  // The permalinks of the posts currently on a page, in order, up to [max]. The timestamp of a post is
  // a link to the post itself; that is what is read, never a "like" or a profile link.
  // A post's own permalink. Video posts are the ones that broke this: /reel/ and /watch were not in the
  // pattern, so a page of videos yielded no posts at all. And on this build the timestamp link is
  // href="#" until it is hovered - the anchor still carries data-ft with the post id, so the permalink
  // is built from that rather than dropping the post.
  var CLINK = /(\/posts\/|story_fbid=|\/permalink\.php|\/permalink\/|\/videos?\/|\/reel\/|\/watch\/?|\/photo\/|\/photo\.php|\/share\/)/;
  function cPostUrl(a) {
    var pick = '';
    try {
      var as = a.querySelectorAll('a[href]');
      for (var j = 0; j < as.length && j < 30; j++) {
        var h = as[j].getAttribute('href') || '';
        if (!h || h === '#' || h.indexOf('javascript:') === 0) continue;
        if (!CLINK.test(h)) continue;
        pick = h;
        if (/\/posts\/|story_fbid=/.test(h)) break;
      }
    } catch (x) {}
    if (pick) return pick;
    try {
      var fs = a.querySelectorAll('[data-ft]');
      for (var k = 0; k < fs.length && k < 12; k++) {
        var raw = (fs[k].getAttribute('data-ft') || '').replace(/&quot;/g, '"');
        var pm = raw.match(/"top_level_post_id":"?(\d+)/);
        if (!pm) continue;
        var om = raw.match(/"content_owner_id_new":"?(\d+)/) || raw.match(/"page_id":"?(\d+)/);
        return om ? ('https://www.facebook.com/' + om[1] + '/posts/' + pm[1])
                  : ('https://www.facebook.com/permalink.php?story_fbid=' + pm[1]);
      }
    } catch (x) {}
    return '';
  }
  window.__fbcPostUrl = cPostUrl;

  function fbcPostLinks(max) {
    var out = [], seen = {};
    var lim = Math.max(1, Math.min(8, +max || 4));
    try {
      // Every article worth checking, in one list, whatever container it sits in: the feed's first, then
      // every other top-level article on the page. The old code widened only when the feed held NOTHING,
      // so a page with three linkless feed articles never looked at the ten that carried the permalinks.
      var feed = document.querySelectorAll('[role="feed"] [role="article"]');
      var all = document.querySelectorAll('[role="article"]');
      var arts = [], added = [];
      function push(a) {
        for (var z = 0; z < added.length; z++) if (added[z] === a) return;
        added.push(a); arts.push(a);
      }
      function usable(a) {
        try { if (a.parentElement && a.parentElement.closest('[role="article"]')) return false; } catch (x) {}
        // Featured and the admin's Pending queue are not the discussion.
        var near = '';
        try {
          var par = a.parentElement, n2 = 0;
          while (par && n2 < 4) {
            var hd = par.querySelector && par.querySelector('h1,h2,h3,[role="heading"]');
            if (hd) { near = (hd.innerText || '').trim(); break; }
            par = par.parentElement; n2++;
          }
        } catch (x) {}
        if (/^(featured|مميز|مميّز|pending|pending posts|منشورات قيد الانتظار|قيد الانتظار|في انتظار الموافقة)$/i.test(near)) return false;
        return true;
      }
      for (var f = 0; f < feed.length; f++) if (usable(feed[f])) push(feed[f]);
      for (var q = 0; q < all.length; q++) if (usable(all[q])) push(all[q]);
      for (var i = 0; i < arts.length && out.length < lim; i++) {
        var a = arts[i];
        try { if (a.parentElement && a.parentElement.closest('[role="article"]')) continue; } catch (x) {}
        var pick = cPostUrl(a);
        if (!pick) {
          // Last resort: one article on a post URL is the post itself.
          try { if (arts.length === 1 && CPOSTPATH.test(location.pathname + (location.search || ''))) pick = location.href; } catch (x) {}
        }
        if (!pick) continue;
        try { pick = new URL(pick, location.href).href; } catch (x) {}
        if (seen[pick]) continue;
        seen[pick] = 1; out.push(pick);
      }
    } catch (x) {}
    return out;
  }
  window.__fbcPostLinks = fbcPostLinks;
  // Why a page gave no permalinks. Numbers only: no address, no name, no word anyone wrote.
  window.__fbcLinkProbe = function () {
    var o = { feedArts: 0, arts: 0, cmtArts: 0, artLens: [], posinset: 0, a: 0, noHref: 0, hash: 0, cftOnly: 0,
              link: 0, timeA: 0, timeHash: 0, timeCft: 0, timeLink: 0, dataFt: 0 };
    try {
      var q = function (s) { return document.querySelectorAll(s); };
      o.feedArts = q('[role="feed"] [role="article"]').length;
      var arts = q('[role="article"]');
      o.arts = arts.length;
      for (var i = 0; i < arts.length; i++) {
        if (/^(comment by|reply by|تعليق|رد من)/i.test(arts[i].getAttribute('aria-label') || '')) o.cmtArts++;
        if (o.artLens.length < 8) o.artLens.push((arts[i].textContent || '').length);
      }
      o.posinset = q('[aria-posinset]').length;
      o.dataFt = q('[data-ft]').length;
      var as = q('a');
      for (var j = 0; j < as.length; j++) {
        var h = as[j].getAttribute('href'), t = (as[j].textContent || '').trim();
        var kind = h === null ? 'noHref' : (h === '#' || h === '') ? 'hash' : CLINK.test(h) ? 'link' : /__cft__/.test(h) ? 'cftOnly' : '';
        o.a++;
        if (kind) o[kind]++;
        if (t.length <= 20 && /\d/.test(t) && !/^[\d.,\sKkMm]+$/.test(t)) {
          o.timeA++;
          if (kind === 'hash') o.timeHash++; else if (kind === 'cftOnly') o.timeCft++; else if (kind === 'link') o.timeLink++;
        }
      }
    } catch (x) {}
    return o;
  };
  window.__fbcChallenge = function () { return asChallenge(); };

  // ---------- what the page itself does, counted for the report ----------
  // Nothing is blocked and nothing is changed: each of these is a counter on the native side. A
  // navigation the page starts is a different fault from a document Chrome restores, and whether the
  // page was told it was leaving is the difference between the two.
  function evn(k) { try { if (window.FBC && FBC.ev) FBC.ev(k); } catch (x) {} }
  evn('doc');
  try {
    var loc = window.location;
    ['reload', 'assign', 'replace'].forEach(function (n) {
      var f = loc[n];
      if (typeof f !== 'function') return;
      try {
        Object.defineProperty(loc, n, {
          configurable: true,
          value: function () { evn('js'); return f.apply(loc, arguments); }
        });
      } catch (x) {}
    });
    var lproto = Object.getPrototypeOf(loc);
    var hd = lproto && Object.getOwnPropertyDescriptor(lproto, 'href');
    if (hd && hd.set) {
      Object.defineProperty(loc, 'href', {
        configurable: true, get: hd.get,
        set: function (v) { evn('js'); hd.set.call(loc, v); }
      });
    }
  } catch (x) {}
  // The SPA's own history moves: a pushState/replaceState/back is not a page load, and Facebook uses
  // them constantly. Counted only, so the report can say whether the page walked its own history.
  try {
    var h = window.history;
    [['pushState', 'hp'], ['replaceState', 'hr'], ['back', 'hb'], ['go', 'hg'], ['forward', 'hf']].forEach(function (pair) {
      var f = h[pair[0]];
      if (typeof f !== 'function') return;
      try {
        Object.defineProperty(h, pair[0], {
          configurable: true,
          value: function () { evn(pair[1]); return f.apply(h, arguments); }
        });
      } catch (x) {}
    });
  } catch (x) {}
  window.addEventListener('pagehide', function () { evn('ph'); }, true);
  window.addEventListener('unload', function () { evn('ul'); }, true);
  window.addEventListener('beforeunload', function () { evn('bu'); }, true);
  window.addEventListener('freeze', function () { evn('fz'); }, true);
  window.addEventListener('resume', function () { evn('rs'); }, true);

  // ---------- the app coming back must not refresh the feed ----------
  // Facebook revalidates the feed when the page becomes visible again, so a trip to another app
  // and back lands the reader at the top. The page is therefore never told it left: the lifecycle
  // events are stopped before any page handler sees them, and the visibility getters keep saying
  // "visible". Our own code reads the real state through the getters saved here first, so nothing
  // of ours starts running in the background. C.noreload turns the whole thing off.
  var realHidden = null, realState = null;
  try {
    var dh = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    if (dh && dh.get) realHidden = function () { return dh.get.call(document); };
    var ds = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    if (ds && ds.get) realState = function () { return ds.get.call(document); };
  } catch (x) {}
  function pageHidden() {
    try { return realHidden ? realHidden() : !!document.hidden; } catch (x) { return false; }
  }
  var visBlocked = 0;
  if (C.noreload !== false) {
    try {
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return false; } });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return 'visible'; } });
    } catch (x) {}
    ['visibilitychange', 'webkitvisibilitychange', 'freeze', 'resume'].forEach(function (n) {
      window.addEventListener(n, function (e) {
        visBlocked++;
        try { e.stopImmediatePropagation(); } catch (x) {}
      }, true);
    });
  }
  window.__fbcVis = function () {
    var st = 'visible';
    try { st = realState ? realState() : (pageHidden() ? 'hidden' : 'visible'); } catch (x) {}
    return { on: C.noreload !== false, blocked: visBlocked, hidden: pageHidden(), state: st };
  };

  // ---------- auto refresh, softly ----------
  // «اعمل اوتو ريفريش اتوماتيك ويفضلوا فى الكاش» (2026-12-18), and the rule it has to live with, from
  // before: «ميرجعش لأول الفيد». A reload is the only way to make Facebook fetch a whole new feed, and
  // a reload is also what throws the posts away - the DOM is the cache. So the refresh is Facebook's
  // own "new posts" control: it inserts what arrived above the feed and leaves every post already
  // loaded exactly where it is. Nothing is dropped, nothing is fetched twice, and the place he was
  // reading stays.
  //
  // It runs only where it cannot cost him anything: on the feed, at the top of it (clicking the control
  // from deep in the feed is the one case that moves him), and not more than once every five minutes.
  // Kotlin calls it on return from another app, because with noreload on the page is never told it was
  // away - the visibility events are stopped before the page sees them.
  var autoAt = 0, autoLast = 'none', autoTries = 0;
  function atFeedTop() {
    try { return (window.scrollY || document.documentElement.scrollTop || 0) <= 200; } catch (x) { return false; }
  }
  // Facebook's "new posts" control, found by its own words. The label is the element's whole text: a
  // post that talks about new posts is not one.
  var PILL = /^(new posts|see new posts|show new posts|منشورات جديدة|منشورات جديده|عرض المنشورات الجديدة|مشاهدة المنشورات الجديدة)$/i;
  function findPill() {
    var host = null;
    try { host = document.querySelector('[role="feed"]') || document.body; } catch (x) {}
    if (!host) return null;
    var all;
    try { all = host.querySelectorAll('[role="button"],a,div[tabindex]'); } catch (x) { return null; }
    for (var i = 0; i < all.length && i < 400; i++) {
      var e = all[i], t = '';
      try { t = (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' '); } catch (x) {}
      if (!t || t.length > 40) continue;
      if (!PILL.test(t)) continue;
      var r = null;
      try { r = e.getBoundingClientRect(); } catch (x) {}
      if (r && r.width > 0 && r.height > 0) return e;
    }
    return null;
  }
  // The first post on the feed, as a short fingerprint, so the report can say whether the click moved
  // anything: a control that ignores script clicks is the one thing this cannot tell from the outside.
  function firstArticleKey() {
    try {
      var a = document.querySelector('[role="feed"] [role="article"]');
      return a ? (a.textContent || '').slice(0, 80) : '';
    } catch (x) { return ''; }
  }
  function softRefresh() {
    var now = Date.now();
    if (now - autoAt < 5 * 60 * 1000) { autoLast = 'throttled'; return 'throttled'; }
    if (!fbcHomePath()) { autoLast = 'not-feed'; return 'not-feed'; }
    if (!atFeedTop()) { autoLast = 'not-top'; return 'not-top'; }
    var p = findPill();
    if (!p) { autoLast = 'no-pill'; return 'no-pill'; }
    var before = firstArticleKey();
    autoAt = now;
    try { p.click(); } catch (x) {}
    autoLast = 'clicked';
    setTimeout(function () { autoLast = firstArticleKey() !== before ? 'ok' : 'no-move'; }, 2500);
    return 'clicked';
  }
  // Kotlin's call, on return from another app: try now, and twice more while Facebook's own poll
  // brings the control in - it does not exist until there is something new to show.
  window.__fbcSoftRefresh = function () {
    autoTries = 0;
    var step = function () {
      var r = softRefresh();
      if (r === 'no-pill' && autoTries < 2) { autoTries++; setTimeout(step, 4000); }
    };
    step();
  };
  window.__fbcAuto = function () { return autoLast; };

  // Tap probe (passive): remembers the last 6 taps as tag/role/size/short UI label, nothing else.
  var taps = [];
  function noteTap(e) {
    try {
      var t = e.target, el = t, lab = '', role = '';
      for (var i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
        var l = el.getAttribute && el.getAttribute('aria-label');
        var rl = el.getAttribute && el.getAttribute('role');
        if (rl && !role) role = rl;
        if (l && l.length <= 24) { lab = l; break; }
      }
      var b = t.getBoundingClientRect();
      taps.push(e.type + ':' + t.tagName.toLowerCase() + ':' + role + ':' + lab + ':' + Math.round(b.width) + 'x' + Math.round(b.height) +
        '@' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + (e.defaultPrevented ? ':P' : ''));
      // Tap audit (his 1.2.5 report): what the finger was actually on, what the nearest clickable
      // row above it says, and where that row sits on the screen. Nothing here changes the page.
      try {
        var who = ((t.textContent || '').trim() || lab).slice(0, 30);
        var rowEl = t, rowTxt = '';
        for (var w2 = 0; w2 < 5 && rowEl && rowEl !== document.body; w2++, rowEl = rowEl.parentElement) {
          var rl2 = rowEl.getAttribute && rowEl.getAttribute('role');
          var tg2 = (rowEl.tagName || '').toUpperCase();
          if (rl2 === 'button' || rl2 === 'link' || tg2 === 'A' || tg2 === 'BUTTON') {
            rowTxt = ((rowEl.textContent || '').trim() || (rowEl.getAttribute('aria-label') || '')).slice(0, 30);
            break;
          }
        }
        var rr2 = t.getBoundingClientRect();
        window.__fbcWho = who + ' | ' + (rowTxt || '-') + ' | y=' + Math.round(rr2.top) + '..' + Math.round(rr2.bottom);
        // Where the page went in the next three seconds, if it went anywhere.
        var fromUrl = location.pathname + location.search;
        window.__fbcAfter = 'pending';
        setTimeout(function () {
          var nowUrl = location.pathname + location.search;
          window.__fbcAfter = (nowUrl === fromUrl) ? 'same' : nowUrl.slice(0, 60);
        }, 3000);
      } catch (x) {}
      if (taps.length > 6) taps.shift();
    } catch (x) {}
  }
  document.addEventListener('click', noteTap, true);

  document.addEventListener('pointerup', noteTap, true);
  window.__fbcTaps = function () { return taps.join(' ; '); };

  // His report that a post's photo is cut on both sides (2026-12-22). This says which kind of cut it
  // is: a photo drawn bigger than its box (object-fit: cover), or a box wider than the screen.
  // Nothing is changed here. It is measured on every report, video or no video: until 1.2.9 it sat
  // inside the video branch, so a post with a photo and no video never carried the numbers.
  function imgReport() {
    try {
      var best = null, ba = 0, ims = document.querySelectorAll('img,[role=img]');
      for (var i = 0; i < ims.length; i++) {
        var r = ims[i].getBoundingClientRect();
        var a = Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight);
        if (a > ba) { ba = a; best = ims[i]; }
      }
      if (!best) return 'none';
      var br = best.getBoundingClientRect();
      var cs = getComputedStyle(best);
      var par = best.parentElement ? best.parentElement.getBoundingClientRect() : null;
      var nw = best.naturalWidth || 0, nh = best.naturalHeight || 0;
      // cut=1: the box runs past the screen on either side, so the picture is clipped by the screen
      // itself; of=cover: the picture is drawn bigger than its box and clipped by the box.
      return 'nat=' + nw + 'x' + nh + ' box=' + Math.round(br.width) + 'x' + Math.round(br.height) +
        ' par=' + (par ? Math.round(par.width) + 'x' + Math.round(par.height) : '-') +
        ' of=' + (cs.objectFit || '-') + ' iw=' + Math.round(innerWidth) +
        ' cut=' + ((br.left < -1 || br.right > innerWidth + 1) ? 1 : 0);
    } catch (x) { return 'err'; }
  }

  // Numbers for the diagnostic report (no text, no links, no class names).
  // What the next report has to carry for the two things he photographed: the feed's own column and
  // whether any post runs past the screen, and the panel whose last rows he could not reach.
  // The route the numbers belong to, because a report copied on /saved says nothing about the feed
  // and used to read like a broken measurement (`feed[col=0 arts=0]`, his 2026-12-26 report).
  function routeTag() {
    try {
      var p = location.pathname || '';
      if (/^\/saved(\/|$)/.test(p)) return 'saved';
      if (/^\/(home\.php)?\/?$/.test(p)) return 'home';
      if (/^\/notifications(\/|$)/.test(p)) return 'notify';
      if (/^\/messages(\/|$)/.test(p)) return 'msgs';
      if (/^\/settings(\/|$)/.test(p)) return 'settings';
      return 'other';
    } catch (x) { return '?'; }
  }
  function feedReport() {
    var col = 0, over = 0, n = 0;
    try {
      var f = document.querySelector('[role="feed"]');
      if (!f) return 'feed[none rt=' + routeTag() + ']';
      if (f) col = Math.round(f.getBoundingClientRect().width);
      var arts = document.querySelectorAll('[role="feed"] [role="article"]');
      for (var i = 0; i < arts.length && i < 12; i++) {
        var r = arts[i].getBoundingClientRect();
        if (r.width > col) col = Math.round(r.width);
        if (r.right > innerWidth + 1 || r.left < -1) over++;
        n++;
      }
    } catch (x) {}
    return 'feed[col=' + col + ' arts=' + n + ' over=' + over + ' rt=' + routeTag() + ']';
  }
  function panelReport() {
    var ch = 0, sh = 0, top = 0;
    try {
      var fx = document.querySelectorAll('div,section,aside');
      for (var i = 0; i < fx.length && i < 600; i++) {
        var f = fx[i], cs = null;
        try { cs = getComputedStyle(f); } catch (x) { continue; }
        if (!cs || cs.position !== 'fixed') continue;
        var h = Math.round(f.getBoundingClientRect().height);
        if (h < innerHeight * 0.6) continue;
        if (h > ch) { ch = h; sh = Math.round(f.scrollHeight || 0); top = Math.round(f.scrollTop || 0); }
      }
    } catch (x) {}
    if (!ch) return 'panel[none rt=' + routeTag() + ']';
    return 'panel[ch=' + ch + ' sh=' + sh + ' top=' + top + ' max=' + Math.max(0, sh - ch) + ' rt=' + routeTag() + ']';
  }
  window.__fbcMeasure = function () {
    var vs = document.querySelectorAll('video'), best = null, area = 0, all = vs.length;
    for (var i = 0; i < vs.length; i++) {
      var r = vs[i].getBoundingClientRect();
      var vw = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      var vh = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (vw * vh > area) { area = vw * vh; best = vs[i]; }
    }
    var navType = '?';
    try {
      var ne = performance.getEntriesByType && performance.getEntriesByType('navigation');
      if (ne && ne.length && ne[0].type) navType = ne[0].type;
    } catch (x) {}
    var out = 'nav=' + navType + ' path=' + (onReelPath() ? 'reel' : 'other') + ' ovl=' + (onFullscreenVideo() ? 1 : 0) +
      ' ' + fitState() + barReport(best) +
      ' inner=' + innerWidth + 'x' + innerHeight + ' dpr=' + devicePixelRatio +
      ' dark=' + (C.dark ? 1 : 0) + ' bold=' + (C.bold ? 1 : 0) + ' textzoomAtLoad=' + (C.tz || '') +
      ' noreload=' + (C.noreload !== false ? 1 : 0) + '/vis=' + visBlocked +
      ' hidden=' + hiddenN + ' fit=' + (C.fit ? 1 : 0) + ' pz=' + (C.pz || 100) + ' pz[pzw=' + pzW + ' natw=' + pzNat + ' base=' + pzBase + ' writes=' + pzSet + '] setroute=' + (settingsRoute() ? 1 : 0) + ' videos=' + all +
      ' vpage=' + (onVideoPage() ? 1 : 0) + ' row[f=' + rowFound + ' s=' + rowSet + ' x=' + rowExtra + ' w=' + rowWhy + ']' +
      ' r=' + rowRule + ' n=' + rowCounts + ' bar[' + barState + ']' + ' auto[' + autoLast + ']' +
      ' ads[m=' + adHideN + ' s=' + scanN + ']' + ' tick[' + tickMs + 'ms]' + ' scan[reads=' + scanReads + ' ms=' + scanMs + ']' +
      ' ' + feedReport() + ' ' + panelReport() +
      // Which video the report is talking about, whether any of our sizing is on it, and what is
      // actually on top of its centre - the three things that separate "we resized it" from "one of
      // our elements swallowed the tap" from "Facebook's own player is not starting".
      (function () {
        var bv = null, ba = 0;
        try {
          var vs = document.querySelectorAll('video');
          for (var i = 0; i < vs.length; i++) {
            var r = vs[i].getBoundingClientRect(), a = fbcOnScreen(r);
            if (a > ba) { ba = a; bv = vs[i]; }
          }
        } catch (x) {}
        if (!bv) return ' vids[none] img[' + imgReport() + ']';
        var u = '';
        try {
          var rr = bv.getBoundingClientRect();
          var el = document.elementFromPoint(Math.round((rr.left + rr.right) / 2), Math.round((rr.top + rr.bottom) / 2));
          if (el) u = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && el.className.length < 30 ? '.' + String(el.className).split(' ')[0] : '');
        } catch (x) {}
        return ' vids[fit=' + (bv.__fbcFit ? 1 : 0) + ' h=' + (bv.__fbcH ? 1 : 0) + ' pz=' + (C.pz || 100) + ']' +
          ' under=' + (u || '-') +
          ' play[paused=' + (bv.paused ? 1 : 0) + ' rs=' + (bv.readyState || 0) + ' ns=' + (bv.networkState || 0) +
          ' err=' + (bv.error ? bv.error.code : 0) + ']' +
          ' img[' + imgReport() + ']' +
          ' autoplay[stopped=' + (window.__fbcAutoStop || 0) + ']' +
          ' who=[' + (window.__fbcWho || '-') + '] after=[' + (window.__fbcAfter || '-') + ']' +
          ' vtap[took=' + (window.__fbcVT || 0) + ' play=' + (window.__fbcVP || 0) +
          ' pause=' + (window.__fbcVS || 0) + ' skip=' + (window.__fbcVC || 0) +
          ':' + (window.__fbcVX || '-') + ' last=[' + (window.__fbcVLast || '-') + ']]';
      })() +
      (rowSeen ? ' lbl=[' + rowSeen.replace(/,$/, '') + ']' : '') +
      ' harvest=' + (window.__fbcHStats ? (window.__fbcHStats.n + '/' + Math.round(window.__fbcHStats.bytes / 1024) + 'KB/' + Math.round(window.__fbcHStats.ms) + 'ms') : 'off');
    if (!best) return out + ' taps=[' + taps.join(' ; ') + '] visible=none';
    var chain = [], el = best, n = 0, zbox = '';
    while (el && el !== document.body && n < 12) {
      var b = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (el.style.zoom) zbox = ' zoomedAt=' + n + ' k=' + el.style.zoom;
      chain.push(el.tagName.toLowerCase() + ':' + Math.round(b.left) + ',' + Math.round(b.top) + ',' +
        Math.round(b.width) + 'x' + Math.round(b.height) + ':' + cs.position.charAt(0) + ':' +
        (cs.transform !== 'none' ? 'T' : '-') + (cs.overflow !== 'visible' ? 'o' : '-') +
        ':' + cs.display.charAt(0) + ':k' + el.children.length);
      el = el.parentElement; n++;
    }
    // children of the zoomed box (or of the last ancestor)
    var holder = best.__fbcWrap || el || best.parentElement, kids = [];
    if (holder && holder.children) {
      for (var j = 0; j < holder.children.length && j < 5; j++) {
        var kb = holder.children[j].getBoundingClientRect();
        kids.push(Math.round(kb.left) + ',' + Math.round(kb.top) + ',' + Math.round(kb.width) + 'x' + Math.round(kb.height));
      }
    }
    // Caption check: where the text layers that sit over the video actually are (top-bottom, L = lifted).
    var caps = '';
    try {
      var vrc = best.getBoundingClientRect();
      var cbox = best;
      for (var q = 0; q < 8 && cbox.parentElement; q++) {
        cbox = cbox.parentElement;
        if (cbox.getBoundingClientRect().width >= vrc.width + 60) break;
      }
      var ctw = document.createTreeWalker(cbox, NodeFilter.SHOW_TEXT), cn, found = 0, cparts = [];
      while ((cn = ctw.nextNode()) && found < 2) {
        if (!cn.nodeValue || cn.nodeValue.trim().length < 2) continue;
        var cel = cn.parentElement; if (!cel) continue;
        var cr = cel.getBoundingClientRect();
        if (cr.width === 0 || cr.bottom < vrc.top || cr.top > vrc.bottom || cr.right < vrc.left || cr.left > vrc.right) continue;
        cparts.push(Math.round(cr.top) + '-' + Math.round(cr.bottom) + (cel.__fbcCap ? 'L' : ''));
        found++;
      }
      if (cparts.length) caps = ' caps=' + cparts.join('|') + '@v' + Math.round(vrc.top) + '-' + Math.round(vrc.bottom);
    } catch (x) {}
    var barRect = '';
    try {
      if (bar && bar.style.display !== 'none') {
        var br2 = bar.getBoundingClientRect();
        barRect = ' bar=' + Math.round(br2.left) + ',' + Math.round(br2.top) + ',' + Math.round(br2.width) + 'x' + Math.round(br2.height) + ' n=' + bar.children.length;
      } else barRect = ' bar=hidden';
    } catch (x) {}
    // Where the visible picture is, and how the reel player was sized: this is what the small-video
    // question needs (the element box, the letterboxed picture and the page zoom in one line).
    var pic = '';
    try {
      var pr3 = pictureRect(best), of3 = '';
      try { of3 = getComputedStyle(best).objectFit || ''; } catch (x) {}
      pic = ' pic=' + Math.round(pr3.left) + ',' + Math.round(pr3.top) + ',' + Math.round(pr3.width) + 'x' + Math.round(pr3.height) +
        ' of=' + of3 + ' vg=' + (best.videoWidth || 0) + 'x' + (best.videoHeight || 0) +
        ' zh=' + (document.documentElement.style.zoom || '1') + ' barTop=' + (bar && bar.__fbcTop != null ? bar.__fbcTop : '-') +
        // cut=1: the picture runs past the bottom of the screen, so "under the video" is off-screen.
        ' cut=' + (pr3.bottom > innerHeight ? 1 : 0) +
        // in=1: the row is drawn inside the picture; 0: under it (picture too short to hold it).
        ' in=' + (bar && bar.__fbcIn != null ? bar.__fbcIn : '-') +
        // fs=1: the row is drawn in true fullscreen (above Facebook's seek bar); 0: not fullscreen.
        ' fs=' + (bar && bar.__fbcFs != null ? bar.__fbcFs : '-') + ' fbrow=' + movedN;
    } catch (x) {}
    return out + ' taps=[' + taps.join(' ; ') + ']' + zbox + ' capN=' + capN + ' fitwhy=' + (best.__fbcWhy || 'none') + ' visible=' + Math.round(best.getBoundingClientRect().width) + 'x' +
      Math.round(best.getBoundingClientRect().height) + caps + barRect + pic + ' chain=' + chain.join(' > ') + ' boxkids=' + kids.join(' | ');
  };

  // ---------- which post is on screen, so a rebuilt page can come back to it ----------
  // Element identities do not survive a re-render, so the only stable name for a post is its
  // permalink id, plus how far the page is scrolled into it.
  function postKey(el) {
    var as = el.querySelectorAll('a[href]');
    for (var i = 0; i < as.length && i < 40; i++) {
      var h = as[i].getAttribute('href') || '';
      var m = h.match(/\/(?:posts|reel|reels|videos?)\/[A-Za-z0-9._-]{4,}/);
      if (m) return m[0];
      m = h.match(/[?&]v=(\d{4,})/);
      if (m) return 'v=' + m[1];
      // Photo, shared and permalink posts carry no /posts/ path. Without a key for them the saved
      // position stayed on the last post that did have one, an older post far above.
      m = h.match(/[?&](fbid|story_fbid|multi_permalinks)=(\d{4,})/);
      if (m) return m[1] + '=' + m[2];
      m = h.match(/\/(?:permalink|share\/[prv])\/[A-Za-z0-9._-]{4,}/);
      if (m) return m[0];
    }
    return '';
  }

  // What identifies a post when its link is gone: author and the start of its text, without any
  // word that holds a digit (times, counts and reactions change between visits). Cached per element.
  function fpOf(el) {
    if (el.__fbcFp) return el.__fbcFp;
    var toks = (el.textContent || '').split(/\s+/), keep = [];
    for (var i = 0; i < toks.length && keep.length < 40; i++) if (toks[i] && !/\d/.test(toks[i])) keep.push(toks[i]);
    var f = keep.join(' ').slice(0, 48);
    if (f.length < 24) return '';
    el.__fbcFp = f;
    return f;
  }
  function fpMatch(a, b) {
    if (!a || !b) return false;
    var n = Math.min(a.length, b.length);
    return n >= 24 && a.slice(0, n) === b.slice(0, n);
  }

  // The three topmost visible posts, each with its link (if any), fingerprint and offset. A post
  // that cannot be found again is replaced in the restore by the next one down, so a single missing
  // post no longer sends the reader to the top.
  function topPosts() {
    var arts = document.querySelectorAll(SEL), vis = [];
    for (var i = 0; i < arts.length; i++) {
      var r = arts[i].getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= window.innerHeight || r.height < 40) continue;
      vis.push({ el: arts[i], top: r.top });
    }
    vis.sort(function (a, b) { return a.top - b.top; });
    var out = [];
    for (var j = 0; j < vis.length && out.length < 3; j++) {
      var k = postKey(vis[j].el), f = fpOf(vis[j].el);
      if (k || f) out.push({ k: k, f: f, off: Math.round(vis[j].top) });
    }
    return out;
  }

  var lastSig = '', lastOff = 0, pushTimer = 0;
  function pushPos() {
    pushTimer = 0;
    try {
      if (window.FBC && FBC.pos) FBC.pos(Math.round(window.scrollY || 0), Math.round(document.documentElement.scrollHeight || 0));
    } catch (e) {}
    try {
      var list = topPosts();
      if (!list.length) return;
      var sig = list.map(function (e) { return (e.k || '') + '~' + (e.f || ''); }).join('|');
      if (sig === lastSig && Math.abs(list[0].off - lastOff) < 8) return;
      lastSig = sig; lastOff = list[0].off;
      if (window.FBC && FBC.anchors) FBC.anchors(JSON.stringify(list));
    } catch (e) {}
  }
  // Capture, because the feed scrolls inside a container as well as the window.
  window.addEventListener('scroll', function () {
    if (!pushTimer) pushTimer = setTimeout(pushPos, 200);
  }, true);
  setTimeout(pushPos, 1500);

  // Called by the app after a rebuilt or recreated page finishes loading. Polls for the post for
  // up to 15 s, then re-asserts the offset at about 0.5, 1.5 and 3 s because Facebook re-lays-out
  // after the first scroll. Any touch stops it: the reader is driving from then on.
  // One shot after he comes back from another app: the WebView sometimes walks its own history back
  // to the first entry, which lands him at the top of the feed. Same restore as above, but only on the
  // feed, never with a video on screen (scrolling there changes which video plays), and only twice.
  window.__fbcRestoreResume = function (list, y, h) {
    function say(status) { try { if (window.FBC && FBC.restored) FBC.restored('resume/' + status); } catch (x) {} }
    window.__fbcSavedY = +y || 0; window.__fbcSavedH = +h || 0;
    var skip = false;
    try { if (onReelPath() || fbcVideoPath()) skip = true; } catch (x) {}
    // A video that is merely visible in the feed is not a reason to skip: the feed scrolls under it,
    // and putting him back on his post does not change which video plays. What must not be scrolled is
    // a video he opened - the player in a fixed layer that covers the screen. Skipping for any visible
    // video meant this restore almost never ran on the feed (his reports read resume/skipped), which
    // is exactly where Facebook drops him back to the top.
    try {
      var vs = document.querySelectorAll('video');
      for (var i = 0; i < vs.length; i++) {
        var v = vs[i], r = v.getBoundingClientRect();
        if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.3) continue;
        var el = v, n = 0, fixed = false;
        while (el && el !== document.body && n < 10) {
          try { if (getComputedStyle(el).position === 'fixed') { fixed = true; break; } } catch (x) {}
          el = el.parentElement; n++;
        }
        if (fixed) { skip = true; break; }
      }
    } catch (x) {}
    if (skip) { say('skipped'); return 'skipped'; }
    if (!list || !list.length) { say('skipped'); return 'skipped'; }
    window.__fbcRestore(list, 0, 'resume');
    return 'go';
  };

  // Pixel position is only a rough stand-in: a rebuilt feed has a different height, so when the page
  // grew or shrank by more than a fifth, keep the fraction of the list instead of the raw pixel.
  function resumeFallback() {
    var y = window.__fbcSavedY || 0, h = window.__fbcSavedH || 0;
    if (!(y > 0)) return;
    var now = 0, view = 0;
    try {
      now = document.documentElement.scrollHeight || 0;
      view = window.innerHeight || 0;
    } catch (e) {}
    // A document that does not scroll has no place to put him: scrolling it only moves the page off
    // its own content, which is how a return ended on an empty dark screen.
    if (now > 0 && view > 0 && now - view < 40) return;
    var target = y;
    if (h > 0 && now > 0 && Math.abs(now - h) > h * 0.2) target = Math.round(y / h * now);
    var max = now > 0 && view > 0 ? Math.max(0, now - view) : target;
    if (target > max) target = max;
    if (!(target > 0)) return;
    try { window.scrollTo(0, target); } catch (e) {}
  }

  window.__fbcRestore = function (list, off0, mode) {
    if (typeof list === 'string') list = [{ k: list, f: '', off: off0 || 0 }];
    if (!list || !list.length) list = [];
    var el = null, off = 0, how = '', stopped = false, done = false, timer = 0, ri = 0, tStart = Date.now(), tPlace = 0, touched = false;
    var targets = mode === 'resume' ? [500, 1500] : [500, 1500, 3000];
    function report(status) {
      if (done) return;
      done = true;
      // The feed was rebuilt with different posts, so the anchor is gone. Put him back at roughly the
      // same place in the list rather than leaving him at the top. Never after a touch: he is driving.
      if (mode === 'resume' && !touched && (status === 'miss' || status === 'none')) {
        status = 'fallback';
        try { resumeFallback(); } catch (e) {}
      }
      if (mode === 'resume') status = 'resume/' + status;
      // How the post was found: nothing = by its link, fp = by its text, nbN = the Nth neighbour.
      if (how && (status === 'ok' || status === 'moved')) status = status + '/' + how;
      try { if (window.FBC && FBC.restored) FBC.restored(status); } catch (e) {}
    }
    function clear() { if (timer) { clearTimeout(timer); timer = 0; } }
    function stop(status) {
      if (stopped) return;
      stopped = true;
      clear();
      ['touchstart', 'pointerdown', 'wheel', 'keydown'].forEach(function (n) {
        window.removeEventListener(n, onUser, true);
      });
      report(status);
    }
    function landed() {
      return el ? Math.abs(el.getBoundingClientRect().top - off) <= 60 : false;
    }
    function onUser() { touched = true; stop(el ? (landed() ? 'ok' : 'moved') : 'miss'); }
    function place() {
      if (!el) return;
      try { el.scrollIntoView({ block: 'start' }); } catch (e) {}
      var d = el.getBoundingClientRect().top - off;
      if (Math.abs(d) > 2) { try { window.scrollBy(0, d); } catch (e) {} }
    }
    // Entry by entry (the post, then the ones just below it): by link first, then by text. The
    // post is placed at the offset it had when it was saved.
    function find() {
      var arts = document.querySelectorAll(SEL);
      for (var n = 0; n < list.length; n++) {
        // The posts below are only a fallback: give the feed a few seconds to bring the post itself.
        if (n > 0 && Date.now() - tStart < 4000) break;
        var e = list[n];
        if (e.k) {
          for (var i = 0; i < arts.length; i++) {
            if (postKey(arts[i]) === e.k) { off = e.off; how = n ? 'nb' + n : ''; return arts[i]; }
          }
        }
        if (e.f) {
          for (var j = 0; j < arts.length; j++) {
            if (fpMatch(fpOf(arts[j]), e.f)) { off = e.off; how = n ? 'nb' + n + 'fp' : 'fp'; return arts[j]; }
          }
        }
      }
      return null;
    }
    function reassert() {
      timer = 0;
      if (stopped) return;
      if (ri >= targets.length) { stop(landed() ? 'ok' : 'moved'); return; }
      var wait = Math.max(50, targets[ri] - (Date.now() - tPlace));
      timer = setTimeout(function () {
        timer = 0;
        if (stopped) return;
        place();
        ri++;
        reassert();
      }, wait);
    }
    function poll() {
      timer = 0;
      if (stopped) return;
      el = find();
      if (el) {
        tPlace = Date.now();
        place();
        reassert();
        return;
      }
      if (Date.now() - tStart > 15000) {
        // Do not fight the page. On a resume the page must not be thrown to the top first: the
        // fallback below scrolls to the saved offset, and jumping to 0 in between is a visible lurch
        // he did not ask for. Only a fresh load goes to the top.
        if (mode !== 'resume') { try { window.scrollTo(0, 0); } catch (e) {} }
        stop('miss');
        return;
      }
      timer = setTimeout(poll, 300);
    }
    if (!list.length) { report('none'); return; }
    ['touchstart', 'pointerdown', 'wheel', 'keydown'].forEach(function (n) {
      window.addEventListener(n, onUser, true);
    });
    poll();
  };

})();
