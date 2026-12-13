(function () {
  if (window.__fbcH) return;
  window.__fbcH = true;
  var seen = {};

  function unesc(s) { try { return JSON.parse('"' + s + '"'); } catch (e) { return null; } }
  function send(groups) { if (groups.length) { try { FBC.reps(JSON.stringify(groups)); } catch (e) {} } }

  function harvest(text) {
    if (!text || text.length < 50) return;
    if (text.indexOf('manifest') < 0 && text.indexOf('progressive_url') < 0 &&
        text.indexOf('browser_native') < 0 && text.indexOf('playable_url') < 0) return;
    var groups = [], m;

    // DASH manifests: all qualities + audio
    var re1 = /"(?:manifest_xml|dash_manifest)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    while ((m = re1.exec(text))) {
      var xml = unesc(m[1]);
      if (!xml || xml.indexOf('<MPD') < 0) continue;
      var key = xml.length + ':' + xml.slice(0, 300);
      if (seen[key]) continue;
      seen[key] = 1;
      try {
        var doc = new DOMParser().parseFromString(xml, 'text/xml');
        var rs = doc.getElementsByTagName('Representation'), reps = [];
        for (var i = 0; i < rs.length; i++) {
          var r = rs[i], p = r.parentNode;
          var mime = (r.getAttribute('mimeType') || '') + ' ' +
                     (p && p.getAttribute ? (p.getAttribute('mimeType') || '') + ' ' + (p.getAttribute('contentType') || '') : '');
          var base = r.getElementsByTagName('BaseURL')[0];
          if (!base || !base.textContent) continue;
          var h = r.getAttribute('height');
          reps.push({
            u: base.textContent.trim(),
            k: mime.indexOf('audio') >= 0 ? 'a' : 'v',
            b: parseInt(r.getAttribute('bandwidth') || '0', 10),
            h: parseInt(h || '0', 10),
            l: r.getAttribute('FBQualityLabel') || (h ? h + 'p' : ''),
            c: (r.getAttribute('codecs') || (p && p.getAttribute ? p.getAttribute('codecs') : '') || '')
          });
        }
        if (reps.length) {
          // Duration and video id: what tells this video apart from the next reel Facebook preloads
          // in the background, so the download does not save a different video than the one on screen.
          var dur = 0, dm = /mediaPresentationDuration="([^"]+)"/.exec(xml);
          if (dm) {
            var hh = /(\d+(?:\.\d+)?)H/.exec(dm[1]), mm = /(\d+(?:\.\d+)?)M/.exec(dm[1]), ss = /(\d+(?:\.\d+)?)S/.exec(dm[1]);
            dur = (hh ? parseFloat(hh[1]) * 3600 : 0) + (mm ? parseFloat(mm[1]) * 60 : 0) + (ss ? parseFloat(ss[1]) : 0);
          }
          var vid = '', before = text.slice(Math.max(0, m.index - 6000), m.index);
          var vm = /"video_id"\s*:\s*"?(\d{5,})"?/g, vt, vlast = null;
          while ((vt = vm.exec(before))) vlast = vt[1];
          if (vlast) vid = vlast;
          groups.push({ reps: reps, d: Math.round(dur * 10) / 10, id: vid });
        }
      } catch (e) {}
    }

    // Single-file urls (video+audio together)
    var re2 = /"(progressive_url|browser_native_hd_url|browser_native_sd_url|playable_url_quality_hd|playable_url)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    var prog = [];
    while ((m = re2.exec(text))) {
      var u = unesc(m[2]);
      if (!u || u.indexOf('fbcdn') < 0) continue;
      var k2 = 'p:' + u.slice(0, 200);
      if (seen[k2]) continue;
      seen[k2] = 1;
      var q = /hd/.test(m[1]) ? 'HD' : (/sd/.test(m[1]) ? 'SD' : 'عادي');
      prog.push({ u: u, k: 'p', b: 0, l: q });
    }
    if (prog.length) groups.push({ reps: prog });
    send(groups);
  }

  window.__fbcScan = function () {
    var ss = document.querySelectorAll('script');
    for (var i = 0; i < ss.length; i++) {
      var s = ss[i];
      if (s.__fbcDone) continue;
      s.__fbcDone = 1;
      harvest(s.textContent);
    }
  };

  // Counters for the diagnostic report: how much this layer reads and what it costs.
  var HS = { n: 0, bytes: 0, ms: 0 };
  window.__fbcHStats = HS;

  // Only JSON / plain-text bodies can carry a video manifest. Reading every JavaScript bundle too
  // made the page slow to react right after opening a video (the close button in particular), so
  // static .js files are skipped; a dynamic JS response is still read.
  function useful(ct, url) {
    if (/javascript/.test(ct)) return !/\.js(\?|#|$)/.test(url || '');
    return /json|text/.test(ct);
  }

  var of = window.fetch;
  if (of) {
    window.fetch = function () {
      var p = of.apply(this, arguments);
      try {
        p.then(function (r) {
          try {
            var h = r.headers, ct = (h && h.get('content-type')) || '';
            if (!useful(ct, r.url)) return;
            var cl = parseInt((h && h.get('content-length')) || '0', 10) || 0;
            if (cl > 3000000) return;
            var t0 = Date.now();
            r.clone().text().then(function (body) {
              HS.n++; HS.bytes += body.length; HS.ms += Date.now() - t0;
              harvest(body);
            }).catch(function () {});
          } catch (e) {}
        }, function () {});
      } catch (e) {}
      return p;
    };
  }

  var xo = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', function () {
      try {
        var t = this.responseType;
        if ((t === '' || t === 'text') && typeof this.responseText === 'string') {
          var ct = '';
          try { ct = this.getResponseHeader('content-type') || ''; } catch (e) {}
          if (ct && !useful(ct, this.responseURL)) return;
          HS.n++; HS.bytes += this.responseText.length;
          harvest(this.responseText);
        }
      } catch (e) {}
    });
    return xo.apply(this, arguments);
  };

  setTimeout(window.__fbcScan, 1500);
  setInterval(window.__fbcScan, 4000);
})();
