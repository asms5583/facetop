package com.ahmed.fbclean5

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebChromeClient
import android.webkit.WebViewClient
import android.view.View
import android.widget.FrameLayout
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.ScriptHandler
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream
import java.util.Collections
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : Activity(), ShellView.Callbacks {
    private lateinit var web: WebView
    // Read on first use, not at start: the first paint does not wait for the page's scripts.
    private val cleanJs: String by lazy { assets.open("clean.js").bufferedReader().use { it.readText() } }
    private val harvestJs: String by lazy { assets.open("harvest.js").bufferedReader().use { it.readText() } }
    private lateinit var sp: SharedPreferences

    companion object {
        /** Built the screen / the page's process died / went to the background, in this process. */
        @Volatile private var createN = 0
        @Volatile private var rendN = 0
        @Volatile private var bgN = 0
        /** Documents started and finished, and the navigations we start, by the place that starts them. */
        @Volatile private var loadN = 0
        @Volatile private var finN = 0
        @Volatile private var homeN = 0
        @Volatile private var reloadMenuN = 0
        @Volatile private var reloadPanelN = 0
        @Volatile private var reloadResumeN = 0
        @Volatile private var reloadSettingsN = 0
        /** The settings button «تحديث الفيد الآن»: a reload he asked for, not one that happened to him. */
        @Volatile private var reloadNowN = 0
        /** Times the app asked the page to pull in new posts on return from another app. */
        @Volatile private var autoRefreshN = 0
        /** Page dialogs the WebView showed (a beforeunload guard is one). */
        @Volatile private var dialogN = 0
        @Volatile private var dialogKind = "-"
        @Volatile private var panelAtResume = 0

        /**
         * Who replaced the document. A main-frame request is the only thing a new document must
         * pass, so it is counted on its own; `same` says the URL was the one already loaded (a
         * restore or a reload, not a navigation), and `cache` classifies the request header as the
         * weak reload hint it is. The rest counts what the page itself did: a navigation it started,
         * whether it was told it was leaving, and whether Chrome froze it.
         */
        @Volatile private var docReqN = 0
        @Volatile private var sameReqN = 0
        @Volatile private var reqClass = "-"
        @Volatile private var reqMethod = "-"
        @Volatile private var reqGesture = -1
        @Volatile private var reqRedirect = -1
        @Volatile private var lastDocReqAt = 0L
        @Volatile private var reqsAtLastDoc = 0
        @Volatile private var histN = 0
        @Volatile private var histReload = -1
        @Volatile private var histClass = "-"
        @Volatile private var docReqCache = "-"
        @Volatile private var commitN = 0
        @Volatile private var httpErrN = 0
        @Volatile private var trimLevel = 0
        @Volatile private var trimN = 0
        @Volatile private var docSeenN = 0
        @Volatile private var pageJsN = 0
        @Volatile private var byePhN = 0
        @Volatile private var byeUlN = 0
        @Volatile private var byeBuN = 0
        @Volatile private var frzN = 0
        @Volatile private var rsN = 0
        /** The page's own history moves: pushState, replaceState, back, go, forward. */
        @Volatile private var hpN = 0
        @Volatile private var hrN = 0
        @Volatile private var hbN = 0
        @Volatile private var hgN = 0
        @Volatile private var hfN = 0
        /** The page's own beforeunload guard: how often it asked, and what we did with the answer. */
        @Volatile private var jsrN = 0
        @Volatile private var jsrState = "none"   // none | default
    }

    /**
     * Compress the next download. On for every pick, because that is how he wants it now; the row at
     * the end of the quality list shows the tick and one tap takes it off for this download only.
     */
    private var compressNext = true
    /** True while the screen is in front; a rebuild asked for in the background waits for it. */
    private var resumed = false
    /** When the last back press on the feed happened: the second one leaves the app. */
    private var lastBack = 0L
    private var pendingRebuildUrl: String? = null
    /** clean.js installs once per document, so it is not sent again for an in-page navigation. */
    private var cleanInjected = false
    /**
     * The page layer as a document-start script, and the handle that replaces it when the settings
     * change. Null on a WebView without DOCUMENT_START_SCRIPT, where the layer is injected at
     * onPageFinished exactly as it was before.
     */
    private var cleanHandler: ScriptHandler? = null
    /** Which path installed the page layer: "doc-start" or "late". It goes in the report. */
    private var layerSrc = "late"

    private var fullscreenLossN = 0
    /** elapsedRealtime of the last onPageFinished, so the report can say how old the document is. */
    private var lastFinishAt = 0L
    /** A document is on its way and has not finished: the state the automatic retry must not reload in. */
    private var loadingNow = false
    /** The history list as it stood at the last visited-history event: size and index say whether
     *  the entry was a new navigation, a reload, or a walk back/forward through entries we already had. */
    private var histDir = "-"
    private var histIdx = -1
    private var histSize = 0
    /**
     * The frame that was on screen when he left, shown over the WebView for the moment a return spends
     * repainting. The black is that moment: the WebView has no frame of its own until the document
     * commits, so it paints its dark background. This covers the gap with the picture he was already
     * looking at, and comes off on the first commit, on a touch, or after 1.2 s - whichever is first.
     */
    private var curtain: android.widget.ImageView? = null
    private var curtainShot: Bitmap? = null
    private var resumedAt = 0L
    /** load/fin/document age at our own events, so the report can say what moved around them. */
    private var atPause = "-"

    private var atResume = "-"
    private var atNav = "-"
    private var customView: View? = null
    private var customCb: WebChromeClient.CustomViewCallback? = null

    // The page's open file input, and its camera/microphone question. Both wait on something outside
    // the app (the system picker, the Android permission dialog), so the callback is kept here and
    // must be answered exactly once - with null when nothing was picked, or the page's upload button
    // stays dead until the app is restarted.
    private var fileCb: ValueCallback<Array<Uri>>? = null
    // The userAgentData script, and whether it has to be pushed by hand because this WebView is too
    // old for a document-start script.
    private val agentJs: String by lazy { Hints.js(Cfg.MAJOR, Cfg.FULL_VERSION) }
    private var agentFallback = false
    private var pendingPerm: PermissionRequest? = null
    private val REQ_FILE = 3
    private val REQ_MEDIA = 2

    private fun enterFullscreen(view: View, cb: WebChromeClient.CustomViewCallback) {
        if (customView != null) { cb.onCustomViewHidden(); return }
        customView = view
        customCb = cb
        (window.decorView as FrameLayout).addView(
            view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.also {
                it.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // WebView does not rotate by itself: landscape clips go to landscape, vertical ones stay upright.
        web.evaluateJavascript(
            "(function(){var vs=document.querySelectorAll('video'),b=null;" +
            "for(var i=0;i<vs.length;i++){var v=vs[i];if(!v.videoWidth)continue;" +
            "if(!b||(!v.paused&&b.paused))b=v;}" +
            "return b?(b.videoWidth>b.videoHeight?'L':'P'):'?';})()"
        ) { res ->
            if (customView === view && (res ?: "").contains("L")) {
                requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            }
        }
    }

    private fun exitFullscreen(notifyRenderer: Boolean = true) {
        val v = customView ?: return
        (window.decorView as FrameLayout).removeView(v)
        customView = null
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
        requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val cb = customCb
        customCb = null
        if (notifyRenderer) cb?.onCustomViewHidden()
    }

    private val allowedHosts = Cfg.HOSTS

    private var onReelNow = false

    // Recovery surface for a blank or failed page (white screen with no way out).
    private var errPanel: LinearLayout? = null
    private lateinit var frame: android.widget.FrameLayout
    private var lastUrl: String? = null
    // A cold return: Android killed the process while he was in another app, so there is no page to
    // keep. The page he was reading is loaded again instead of the feed - coming back to the feed from
    // a reel or a profile is the "I lost my place" he keeps describing. If that URL does not commit or
    // it errors, the feed is loaded once, silently, with no error panel in between.
    private var coldMode = "-"
    private var coldTries = 0
    private var launchId = "?"
    private var lastCollect = "none"
    private val coldTimer = Runnable { coldFallback() }
    /**
     * host + path of the current document, kept on the UI thread so `shouldInterceptRequest` can
     * compare against it. That callback runs on an interception thread, where touching the WebView at
     * all is not allowed. host + path and not the whole URL: a reload keeps both, and a redirect hop
     * cannot change the answer.
     */
    @Volatile private var pageKey: String? = null

    /** host + path only, so query strings and an m./www. swap do not read as a different document. */
    private fun keyOf(url: String?): String? {
        if (url == null) return null
        return try {
            val u = android.net.Uri.parse(url)
            (u.host ?: "") + (u.path ?: "")
        } catch (_: Exception) { null }
    }

    /** The report never carries a URL: only whether it is the same path as now, or another one. */
    private fun classOf(key: String?): String {
        if (key == null) return "-"
        return if (key == pageKey) "same" else "diff"
    }
    private var lastPick = ""

    // Which post was on screen, and how this launch got here. The report line carries both so a
    // "came back to the top" report says why instead of needing a guess.
    private var returnMode = "normal"      // normal | activity | renderer
    @Volatile private var restoreState = "na"   // na | pending | ok | moved | miss | none | resume/<same>|fallback|skipped
    private var lastRendererLossAt = 0L   // elapsedRealtime of the last renderer loss, 0 = never
    private var lastRetryAt = 0L          // elapsedRealtime of the last automatic retry
    private var restoreAnchor = ""
    // How long an armed anchor may wait for a page to finish. Without it, an anchor armed for a return
    // that never reloaded would fire on the NEXT page load and jump him to an old post.
    private var restoreUntil = 0L
    /**
     * This process's own id, written into the saved state. A bundle that comes back carrying a
     * different one was restored after Android killed the process, not after the screen was rebuilt,
     * and the report says which of the two it was instead of calling both an activity rebuild.
     */
    private val procId: String = Integer.toHexString(android.os.Process.myPid()) + "." +
        Integer.toHexString((System.nanoTime() and 0xFFFFFF).toInt())
    private var backChip: android.widget.TextView? = null
    /** True when the battery restriction is off for this app: the report says which state he is in. */
    private var keepAlive = false

    /** The saved place as a JSON list; a 1.4 install only has the single link, which still works. */
    private fun savedAnchors(): String {
        val j = sp.getString("aJson", "") ?: ""
        if (j.isNotEmpty()) return j
        val k = sp.getString("aKey", "") ?: ""
        if (k.isEmpty()) return ""
        return JSONArray().put(JSONObject().put("k", k).put("f", "").put("off", sp.getInt("aOff", 0))).toString()
    }
    private var restorePending = false
    // One restore per return from another app, on the feed only: the page can refresh itself while he
    // is away and drop him at the top. Armed on resume, fired once the document has finished (or, if
    // it never does, shortly after the return), then never again until the next return.
    private var restoreOnResume = false

    // The resume path, as numbers, because that is the only way a report can say which site he was
    // on and whether the page was alive when he came back. hostOf() is Recovery.kt's own parser.
    private var pauseHost = ""
    private var resumeHost = ""
    private var resumeArmN = 0
    private var resumeFireN = 0
    private var resumeDeadN = 0
    private var resumeReloadN = 0

    // The surface, measured in pixels. A page can answer every script, say it is visible and still
    // draw nothing: what is left on screen then is the window's own background (#18191A), which is
    // the black screen he reports. PixelCopy is the only way to tell that from a page that is simply
    // dark, and it is the same call the curtain already uses.
    private var surfaceCheckN = 0
    private var surfaceBlackN = 0
    private var surfaceFixN = 0
    private var surfaceLayerN = 0
    private var surfaceSkipN = 0
    private var surfaceState = "-"
    private var resumeSurf = ""

    // The link shim: how often a destination was opened instead of the shim page, and how often the
    // app had to step back off one.
    private var shimOpenN = 0
    private var shimBackN = 0

    /**
     * The one place a restore is armed: the anchor, the pending flag and its deadline move together.
     * Four paths used to set the first two by hand - a cold start, a screen Android rebuilt, the
     * dead-page probe and a lost renderer - and none of them set the deadline, so the document that
     * followed them dropped the post: his place came back from Back and Home only. Each path now calls
     * this with the deadline its own page needs: [RESTORE_COLD_MS] when the page is built from nothing,
     * [RESTORE_RETURN_MS] when it is already there.
     */
    private fun armRestore(deadlineMs: Long) {
        restoreAnchor = savedAnchors()
        restorePending = restoreAnchor.isNotEmpty()
        restoreUntil = if (restorePending)
            restoreDeadline(android.os.SystemClock.elapsedRealtime(), deadlineMs) else 0L
        restoreOnResume = false
    }

    /** The one resume restore: the saved post, else the saved place, else nothing. Runs once. */
    private fun fireResumeRestore() {
        if (!restoreOnResume) return
        restoreOnResume = false
        resumeFireN++
        val a = savedAnchors()
        if (a.isEmpty()) return
        restoreState = "resume/pending"
        val json = JSONObject.quote(a)
        val y = sp.getInt("aY", 0)
        val h = sp.getInt("aH", 0)
        try {
            web.evaluateJavascript("window.__fbcRestoreResume&&window.__fbcRestoreResume(JSON.parse($json),$y,$h);", null)
        } catch (_: Exception) {}
    }

    /**
     * Arm the resume restore after a real return, and fire it even if no document finishes: a page
     * that only scrolled itself back to the top never reports a new document.
     */
    private fun armResumeRestore() {
        if (restorePending || customView != null) return
        // The saved post is a Facebook post. On any other page there is nothing to find there, and the
        // pixel fallback would scroll that page to a height that belongs to a different document.
        if (!Cfg.isFacebook(web.url)) return
        if (savedAnchors().isEmpty()) return
        restoreOnResume = true
        resumeArmN++
        val h = web.handler ?: return
        h.postDelayed({ if (restoreOnResume && !loadingNow) fireResumeRestore() }, 1200)
        h.postDelayed({ fireResumeRestore() }, 4500)
    }

    /**
     * Is the page still running? A WebView that came back from the background can hold a page whose
     * renderer is frozen: the surface is never drawn again, and every script the app sends is queued
     * and never answered. That is a black screen with no way out, so it is worth one question.
     *
     * The question is trivial (the literal 1) and the answer has 3 s to arrive - long enough that a
     * phone busy with a big page and a garbage collection is not mistaken for a dead one. No answer, while
     * the app is still in front and the page has not changed under us, means the page is not running:
     * reload it once, with the saved place armed so he lands where he was. A slow page that does
     * answer is never touched, which is the rule that stopped the reloads he complained about.
     */
    private fun probeAlive(deadlineMs: Long = 4500) {
        if (loadingNow) return
        val answered = java.util.concurrent.atomic.AtomicBoolean(false)
        val atUrl = web.url
        try { web.evaluateJavascript("1", { answered.set(true) }) } catch (_: Exception) { return }
        web.postDelayed({
            if (answered.get() || isFinishing || isDestroyed || !resumed) return@postDelayed
            // A page that is still fetching is busy, not dead: reloading it here is the forced
            // refresh he reported on coming back.
            if (loadingNow) return@postDelayed
            if (web.url != atUrl) return@postDelayed
            resumeDeadN++
            resumeReloadN++
            // The reload builds the document from nothing, so it gets the cold deadline.
            armRestore(RESTORE_COLD_MS)
            restoreState = "resume/reload"
            atNav = snap()
            try { web.reload() } catch (_: Exception) {}
        }, deadlineMs)
    }

    /**
     * Is anything actually drawn? A small square in the middle of the WebView is copied out of the
     * window and compared with the window's own background colour. Every pixel that colour means the
     * page drew nothing there - the screen he is looking at is the app's dark surface, not a page.
     *
     * Then two fixes, in order of cost:
     *  round 0 - a visibility cycle (INVISIBLE, one frame, VISIBLE + invalidate). This re-attaches the
     *            WebView's layer to the window's compositor, which is what a window that went away and
     *            came back does not always do by itself. Cheap: one frame of the dark background,
     *            which is what he was looking at anyway.
     *  round 1 - a layer-type cycle (software, 120 ms, hardware). Rebuilding the layer forces a full
     *            repaint of everything on screen. It is the heavier hammer: the software pass draws
     *            the whole page on the CPU once, so it costs a visible moment on a busy page.
     * Both rounds only run when the pixels say nothing was drawn, so a normal return is untouched.
     */
    private fun checkSurface(round: Int) {
        if (isFinishing || isDestroyed || !resumed || customView != null) return
        // Still loading is not the same as dead: nothing has been painted yet, and a pixel test cannot
        // tell the difference. Say so in the report instead of recovering from a page that is coming.
        if (loadingNow || loadN > finN) { surfaceSkipN++; surfaceState = "skip-load load=$loadN fin=$finN"; return }
        surfaceState = "judged load=$loadN fin=$finN docAge=" + (if (lastFinishAt == 0L) -1L else android.os.SystemClock.elapsedRealtime() - lastFinishAt)
        val v = web
        if (v.width <= 0 || v.height <= 0) return
        val size = 24
        val loc = IntArray(2)
        try { v.getLocationInWindow(loc) } catch (_: Exception) { return }
        // Three samples down the middle of the page, not one: a page can leave its own centre empty
        // (a photo with margins, a column layout) and still be drawing. Every one of them has to be
        // the window's background before the screen counts as empty.
        val rects = ArrayList<android.graphics.Rect>(3)
        for (f in doubleArrayOf(0.25, 0.5, 0.75)) {
            val cx = loc[0] + v.width / 2
            val cy = loc[1] + (v.height * f).toInt()
            val left = (cx - size / 2).coerceAtLeast(0)
            val top = (cy - size / 2).coerceAtLeast(0)
            if (left + size > v.width + loc[0] || top + size > v.height + loc[1]) continue
            rects.add(android.graphics.Rect(left, top, left + size, top + size))
        }
        if (rects.isEmpty()) return
        surfaceCheckN++
        val left = java.util.concurrent.atomic.AtomicInteger(rects.size)
        val allBlank = java.util.concurrent.atomic.AtomicBoolean(true)
        val handler = android.os.Handler(android.os.Looper.getMainLooper())
        for (r in rects) {
            val bmp = try { Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888) } catch (_: Exception) { continue }
            try {
                android.view.PixelCopy.request(window, r, bmp, { result ->
                    if (result != android.view.PixelCopy.SUCCESS || !isWindowBackground(bmp)) allBlank.set(false)
                    bmp.recycle()
                    if (left.decrementAndGet() == 0) onSurfaceResult(allBlank.get(), round)
                }, handler)
            } catch (_: Exception) { bmp.recycle() }
        }
    }

    /** What the pixel check found: an empty screen gets one redraw, then one layer rebuild. */
    private fun onSurfaceResult(blank: Boolean, round: Int) {
        if (!blank) return
        surfaceBlackN++
        if (round == 0) {
            surfaceFixN++
            forceRedraw()
            web.postDelayed({ checkSurface(1) }, 800)
        } else if (round == 1) {
            surfaceLayerN++
            forceLayer()
        }
    }

    /** Every pixel the window's own background: nothing was drawn over it. */
    private fun isWindowBackground(b: Bitmap): Boolean {
        val bg = 0xFF18191A.toInt()
        for (yy in 0 until b.height) for (xx in 0 until b.width) if (b.getPixel(xx, yy) != bg) return false
        return true
    }

    private fun forceRedraw() {
        try {
            web.setVisibility(View.INVISIBLE)
            web.postDelayed({
                try {
                    web.setVisibility(View.VISIBLE)
                    web.invalidate()
                    web.postInvalidateOnAnimation()
                } catch (_: Exception) {}
            }, 48)
        } catch (_: Exception) {}
    }

    private fun forceLayer() {
        try {
            web.setLayerType(View.LAYER_TYPE_SOFTWARE, null)
            web.postDelayed({
                try {
                    web.setLayerType(View.LAYER_TYPE_HARDWARE, null)
                    web.invalidate()
                } catch (_: Exception) {}
            }, 120)
        } catch (_: Exception) {}
    }

    private fun bumpText(d: Int) {
        // One text size everywhere: a reel no longer has a size of its own, so the gesture changes the
        // one that is actually in use.
        val v = (sp.getInt("text", 100) + d).coerceIn(50, 300)
        sp.edit().putInt("text", v).apply()
        web.settings.textZoom = v
        android.widget.Toast.makeText(this, "text $v%", android.widget.Toast.LENGTH_SHORT).show()
    }

    inner class Bridge {
        @JavascriptInterface
        fun reps(json: String) {
            try { Manifests.add(json) } catch (_: Exception) {}
        }

        /**
         * The three topmost posts on screen as JSON [{k: link, f: text fingerprint, off: px}], pushed
         * by clean.js on scroll. Stored so a rebuilt page can come back to the same post, or to the
         * one beside it when that post is not served again. Anything that is not a short list of
         * small objects is dropped: the bridge can be called by any frame.
         */
        @JavascriptInterface
        fun anchors(json: String) {
            try {
                if (json.length > 3000) return
                val arr = JSONArray(json)
                if (arr.length() !in 1..3) return
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    if (o.optString("k").isEmpty() && o.optString("f").isEmpty()) return
                    o.optInt("off", 0)
                }
                sp.edit().putString("aJson", arr.toString()).apply()
            } catch (_: Exception) {}
        }

        /**
         * Where the feed was scrolled to, in pixels, with the height of the list at that moment, so a
         * return that cannot find the post itself can still land near it. Two numbers, range-checked:
         * the bridge can be called by any frame.
         */
        @JavascriptInterface
        fun pos(y: Int, h: Int) {
            if (y < 0 || y > 400000 || h < 0 || h > 400000) return
            sp.edit().putInt("aY", y).putInt("aH", h).apply()
        }

        /** How the position restore ended, for the report line. */
        @JavascriptInterface
        fun restored(status: String) {
            restoreState = status
        }

        /**
         * Page-side events for the report, as one word each: a navigation the page started (`js`),
         * the leave handlers firing (`ph`/`ul`/`bu`), Chrome freezing or resuming it (`fz`/`rs`), and
         * a document announcing itself when clean.js installs (`doc`). The bridge can be called by
         * any frame, so the word list is fixed, long input is dropped, and nothing is stored but a
         * counter.
         */
        @JavascriptInterface
        fun ev(kind: String) {
            if (kind.length > 4) return
            when (kind) {
                "doc" -> docSeenN++
                "js" -> pageJsN++
                "ph" -> byePhN++
                "ul" -> byeUlN++
                "bu" -> byeBuN++
                "fz" -> frzN++
                "rs" -> rsN++
                "hp" -> hpN++
                "hr" -> hrN++
                "hb" -> hbN++
                "hg" -> hgN++
                "hf" -> hfN++
            }
        }

        /**
         * How tall the bar docked at the bottom of the page is, in CSS px (0 = there is none). The
         * menu button is anchored above it instead of at a fixed height: 120 dp is right on the feed,
         * where Facebook's comment composer sits there, and wrong on a reel page, where nothing does.
         */
        /**
         * The comment collector's result, as JSON. It arrives only after he taps the menu entry; the
         * page side reads what is rendered and nothing else.
         */
        @JavascriptInterface
        fun collect(json: String) {
            if (json.length > 400_000) return
            runOnUiThread {
                try {
                    // Inside a batch run the same report is a step in the run, not a dialog for him.
                    if (batchState == "post") onPostCollected(json) else showCollect(json)
                } catch (_: Exception) {}
            }
        }

        /** The page's slow-scroll progress: start, step, done, stopped, or a challenge. */
        @JavascriptInterface
        fun scroll(state: String, n: Int, why: String) {
            runOnUiThread { try { onBatchScroll(state, n, why) } catch (_: Exception) {} }
        }

        @JavascriptInterface
        fun chrome(h: Int) {
            if (h < 0 || h > 400) return
            if (h == chromeH) return
            chromeH = h
            runOnUiThread { try { placeMenu() } catch (_: Exception) {} }
        }

        /**
         * A video he opened is on screen (true) or not (false): the only time the corner button shows.
         * [why] is the page's own route and strip state, kept for the report and the log - the button
         * appearing where it should not is exactly the case that needs evidence, not a guess.
         */
        @JavascriptInterface
        fun player(on: Boolean, why: String) {
            runOnUiThread {
                // Recorded only: the button is always there now, so this is evidence for the report,
                // not something that changes the screen.
                fabWhy = (if (on) "on:" else "off:") + why
            }
        }

        @JavascriptInterface
        fun reel(on: Boolean) {
            runOnUiThread {
                onReelNow = on
                // The text size no longer changes with the page either: opening a reel used to switch
                // the whole document to the reels size and back, the second half of the visible jump.
                // The reels slider stays in the settings for the day he wants it back.
                web.settings.textZoom = sp.getInt("text", 100)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sp = getSharedPreferences("s", MODE_PRIVATE)
        createN++
        // The user agent is built from the WebView's own version, so it follows the engine instead of
        // going stale. It costs nothing here: the WebView is created a few lines below anyway.
        Cfg.init(android.webkit.WebSettings.getDefaultUserAgent(this))
        // Face Two starts at the page's own text size. A stored 159 (the size slider carried over
        // from his older app) made every page huge; reset it once, and the slider still works.
        if (!sp.getBoolean("textReset1", false)) {
            sp.edit().putInt("text", 100).putBoolean("textReset1", true).apply()
        }
        // The page scale is one of three fixed levels now (his instruction, 2026-12-22). A value
        // stored by an older build - his phone still held 93 - is not a level, so it is replaced by
        // the first one instead of being handed to the page: that is why the report still showed
        // pz=93 after the zoom itself had been rewritten.
        if (PZ_LEVELS.indexOf(sp.getInt("pz", PZ_LEVELS[0])) < 0) {
            sp.edit().putInt("pz", PZ_LEVELS[0]).putBoolean("pzReset1", true).apply()
        }

        // The notification permission is asked for at the first download, not here: a system dialog
        // over the feed at launch is exactly what he asked to stop (2026-12-25). The download
        // notification is the only thing that needs it.

        // The shell's two bars sit over the page instead of beside it: the page keeps the whole
        // screen, scrolls under them, and the page layer adds the room they take (clean.js, shellPad).
        // With the shell off this is exactly the FrameLayout the app had before.
        val root = android.widget.FrameLayout(this)
        frame = android.widget.FrameLayout(this)
        // Same dark surface as the window: nothing white shows while a page is being rebuilt.
        frame.setBackgroundColor(0xFF18191A.toInt())
        web = buildWeb()
        frame.addView(web, android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        val err = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = android.view.Gravity.CENTER
            setBackgroundColor(0xFFFFFFFF.toInt())
            visibility = View.GONE
            setPadding(48, 48, 48, 48)
            addView(TextView(this@MainActivity).apply {
                text = "The page did not load"
                textSize = 17f
                setTextColor(0xFF333333.toInt())
                gravity = android.view.Gravity.CENTER
            })
            addView(Button(this@MainActivity).apply {
                text = "Retry"
                setOnClickListener { reloadPanelN++; atNav = snap(); web.reload() }
            })
            addView(Button(this@MainActivity).apply {
                text = "Home"
                setOnClickListener { homeN++; atNav = snap(); web.loadUrl(Cfg.HOME) }
            })
        }
        errPanel = err
        frame.addView(err, android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(frame, android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        val d = resources.displayMetrics.density
        val fab = TextView(this).apply {
            fabView = this
            text = "⋯"; textSize = 22f; setTextColor(0xFFFFFFFF.toInt()); gravity = android.view.Gravity.CENTER
            background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(0x99000000.toInt()) }
            setOnClickListener { showMenu(false) }
        }
        // «٣ نقط ثابتة على الجنب الشمال، في مكان واحد» (20 December): the button is always there, on
        // the left edge, level with the middle of the screen, and it never moves - not with the page,
        // not when Facebook's bars come and go. It is the app's own door and it stays put.
        fab.visibility = View.GONE
        val lp = android.widget.FrameLayout.LayoutParams((44 * d).toInt(), (44 * d).toInt(),
            android.view.Gravity.START or android.view.Gravity.CENTER_VERTICAL)
        // A fixed inset from the left edge, and nothing else: the button is not tied to what Facebook
        // docks at the bottom any more, so nothing about the page can move it.
        lp.setMargins((6 * d).toInt(), 0, 0, 0)
        menuSrc = "left"
        menuInsetDp = 6
        fabLp = lp
        frame.addView(fab, lp)

        // His own suggestion, 2026-12-27: «فيه حل زى اكس للخروج من صفحة المحفوظات». A small X at the
        // top-left, shown only while he is on /saved, and it does exactly what Back does - one path,
        // not two. Semi-transparent so the page still reads through it, and it swallows only its own
        // 36 dp circle: every other tap reaches the page.
        val x = TextView(this).apply {
            backChip = this
            text = "✕"
            textSize = 15f
            setTextColor(0xFFFFFFFF.toInt())
            gravity = android.view.Gravity.CENTER
            background = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.OVAL
                setColor(0xCC000000.toInt())
            }
            isClickable = true
            setOnClickListener { onBackPressed() }
        }
        x.visibility = View.GONE
        val xlp = android.widget.FrameLayout.LayoutParams((36 * d).toInt(), (36 * d).toInt(),
            android.view.Gravity.START or android.view.Gravity.TOP)
        xlp.setMargins((8 * d).toInt(), (8 * d).toInt(), 0, 0)
        frame.addView(x, xlp)

        // The app's own chrome. It is added after the page, so it draws over it, and it is the last
        // word on what a tap in its own area means: nothing reaches the page underneath.
        shellOn = sp.getBoolean("shell", true)
        val sh = ShellView(this, this)
        shell = sh
        // The app's own chrome is dark by default (his 2026-12-22 instruction); the switch is in
        // Settings, and the page's own night mode is a separate setting.
        sh.setDark(sp.getBoolean("darkui", true))
        // The top bar is not added: it has no height and nothing in it any more (2026-12-22). The
        // tab bar is the app's only chrome.
        root.addView(sh.bottomBar, android.widget.FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, sh.botPx, android.view.Gravity.BOTTOM))
        sh.setShown(shellOn)
        val startTab = Shell.activeFor(sp.getString("lastUrl", null))
        sh.setActive(startTab)
        shellTab = startTab.ifEmpty { "-" }
        // The page gets the screen between the two bars, not the whole screen: with the page under
        // them its first line sat behind the top bar and its last comment behind the tabs (his
        // screenshot, 2026-12-22). The room is the app's job, so it holds whatever Facebook renders
        // and whatever the page zoom is.
        applyShellRoom()
        setContentView(root)
        // The keyboard: while it is up the tab bar goes and the page takes its place, so a comment
        // box at the bottom of the page is never half under the bar (his screenshot, 2026-12-22).
        // Measured from the window itself, so it needs no extra library and behaves the same on
        // every Android this app runs on: when the visible frame is much shorter than the window,
        // something - the keyboard - is taking the rest.
        root.viewTreeObserver.addOnGlobalLayoutListener {
            val r = android.graphics.Rect()
            root.getWindowVisibleDisplayFrame(r)
            val hidden = root.rootView.height - r.bottom
            val up = hidden > root.rootView.height / 6
            if (up != imeShown) {
                imeShown = up
                applyShellRoom()
            }
        }

        CookieManager.getInstance().setAcceptCookie(true)
        launchId = Integer.toHexString((System.currentTimeMillis() and 0xFFFFF).toInt())
        Log.event(this, "start id=" + launchId + " vc=" + runCatching { packageManager.getPackageInfo(packageName, 0).versionCode }.getOrDefault(0))


        // Coming back from another app (for example after sharing to WhatsApp) must not restart on
        // the feed. When Android has to recreate the activity it keeps the saved state, so restore
        // the page and its history instead of loading the home page again.
        restoreAnchor = savedAnchors()
        coldMode = "-"
        Log.event(this, "resume id=" + launchId + " url=" + (web.url ?: "?"))
        val bgAt = sp.getLong("bgAt", 0L)
        val away = if (bgAt > 0) System.currentTimeMillis() - bgAt else Long.MAX_VALUE
        if (savedInstanceState != null && savedInstanceState.containsKey("fbcUrl")) {
            // The screen was rebuilt: put the page and its history back, and clean.js puts the reader
            // back on the post he was reading. The process id in the bundle is what tells a rebuild
            // from a kill - Android hands a bundle back in both cases.
            returnMode = if (sameProcess(savedInstanceState.getString("fbcProc"), procId)) "activity" else "process"
            armRestore(RESTORE_COLD_MS)
            web.restoreState(savedInstanceState)
            if (web.url == null) web.loadUrl(savedInstanceState.getString("fbcUrl") ?: Cfg.HOME)
        } else if (bgAt > 0 && away < 10 * 60 * 1000) {
            // He was in another app and the process did not survive: there is no page to keep. The page
            // he was reading is loaded again rather than the feed, and the saved post still brings him
            // back to his place inside it.
            returnMode = "cold"
            armRestore(RESTORE_COLD_MS)
            val saved = sp.getString("lastUrl", null)
            val target = if (saved != null && Cfg.isFacebook(saved) && !Shim.isShim(saved)) saved else null
            if (target != null) {
                coldMode = "same"
                coldTries = 0
                Log.event(this, "cold-same id=" + launchId + " url=" + target)
                // Twelve seconds, not five: a cold Facebook load on mobile data can take longer than a
                // warm one, and falling back to the feed while his page was still coming would lose
                // exactly the place this change exists to keep.
                try { web.postDelayed(coldTimer, 12000) } catch (_: Exception) {}
                web.loadUrl(target)
            } else {
                coldMode = "home-ok"
                homeN++
                Log.event(this, "cold-home id=" + launchId)
                web.loadUrl(Cfg.HOME)
            }
        } else {
            homeN++
            web.loadUrl(Cfg.HOME)
        }
    }

    // A WebView with all of the app's wiring. Called at start and again if the page's process is
    // killed under memory pressure, so the page comes back instead of the whole app going down.
    /** Facebook's own origins: the page layer has nothing to say anywhere else. */
    private val PAGE_ORIGINS = setOf(
        "https://facebook.com", "https://*.facebook.com",
        "https://messenger.com", "https://*.messenger.com"
    )

    /**
     * The page layer, installed before the page's own scripts when the WebView can do that
     * (DOCUMENT_START_SCRIPT, Chrome 87+).
     *
     * Until 1.10.0 clean.js was only sent at onPageFinished: the rules, the hiding and the page zoom
     * all landed after Facebook had built and painted the page, so the feed was restyled in front of
     * him on every load. From document start the same pass runs on a page that has not been drawn yet.
     *
     * The config goes with it in the same script, because clean.js reads its settings once, when it
     * starts. A settings change therefore replaces the script and reloads the page (showSettings does
     * both), which is also how it worked before.
     *
     * The origins are Facebook's own, not "*": the late injection only ever ran when the finished page
     * was a Facebook URL, and this keeps that promise in the frames that are not ours to touch.
     */
    private fun installPageScript(w: WebView) {
        try { cleanHandler?.remove() } catch (_: Exception) {}
        cleanHandler = null
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        cleanHandler = try {
            WebViewCompat.addDocumentStartJavaScript(w, "window.__fbcCfg=" + cfgJson() + ";" + cleanJs, PAGE_ORIGINS)
        } catch (_: Exception) { null }
        layerSrc = if (cleanHandler != null) "doc-start" else "late"
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWeb(): WebView {
        // A WebView that refuses the second tap of a double tap: Chromium's double-tap zoom is decided
        // before any page style, so the CSS alone could not stop it. See Touch.kt.
        val w = FbWebView(this)
        // Keep the page alive while another app is in front. Without this the WebView can be dropped
        // in the background and has to load the page again on return (the white screen followed by
        // the Facebook logo after sharing a post to WhatsApp).
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        // Same colour as the window, so the moment before the page paints is dark, not white.
        w.setBackgroundColor(0xFF18191A.toInt())
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
        with(w.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            userAgentString = Cfg.UA
            // «مش عاوزه خالص ... الغى الاتنين» (19 December): no finger zoom and no double-tap zoom in
            // the WebView at all. The settings sliders stay exactly as they are - page zoom still lays
            // the page out narrower, text zoom still changes the font - this only takes away the
            // gesture. FbWebView keeps refusing a second tap as well, so the double tap stays a double
            // tap even if this is ever turned back on.
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            // The other half of the page scale. A viewport meta with a width wider than the phone only
            // shrinks the page when the WebView is allowed to fit it to the screen, and that is what
            // this flag is; it is off by default, which is why 1.3.3 laid his page out at 500 px and
            // drew it at 100% - bigger and more cut, his 2026-12-25 report. The page layer writes an
            // explicit initial-scale as well, so either mechanism alone is enough.
            loadWithOverviewMode = true
            textZoom = sp.getInt("text", 100)
            // A feed video has to be able to start from our own call after we cancel the navigation
            // its tap asked for; without this a play() the page did not ask for is refused and the
            // element stays at paused=1 (his 1.1.4 report).
            mediaPlaybackRequiresUserGesture = false
            // Pinned so a WebView or OS default change cannot quietly widen what the page can reach.
            // Downloads go through MediaStore content URIs, so nothing here needs file access.
            allowFileAccess = false
            allowContentAccess = true
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            if (Build.VERSION.SDK_INT >= 26) safeBrowsingEnabled = true
        }
        w.settings.setGeolocationEnabled(false)
        // The client hints, filled from the same two numbers as the user agent: one browser, one
        // answer, whether a page reads the headers or navigator.userAgentData. Both calls are
        // feature-gated: an older WebView simply does not get them.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.USER_AGENT_METADATA)) {
            try {
                WebSettingsCompat.setUserAgentMetadata(w.settings, Hints.metadata(Cfg.MAJOR, Cfg.FULL_VERSION))
            } catch (_: Exception) {}
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            // Before the page's own scripts run, which is the only time this is worth doing.
            try { WebViewCompat.addDocumentStartJavaScript(w, agentJs, setOf("*")) } catch (_: Exception) {}
        } else {
            agentFallback = true
        }
        installPageScript(w)
        w.addJavascriptInterface(Bridge(), "FBC")
        w.webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View, callback: CustomViewCallback) = enterFullscreen(view, callback)
            override fun onHideCustomView() = exitFullscreen()

            // Upload: a photo, a video or any file, through the page's own file input. The system
            // picker is what he already knows from the official app, so images, videos and files all
            // arrive through it. A second request while one is open answers the first with null, so
            // no callback is left hanging.
            override fun onShowFileChooser(
                view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                val intent = try { params.createIntent() } catch (e: Exception) { null }
                if (intent == null) {
                    fileCb = null
                    cb.onReceiveValue(null)
                    return true
                }
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_FILE)
                    true
                } catch (e: Exception) {
                    // No picker at all on this device: answer the page, or its upload button is dead.
                    fileCb = null
                    cb.onReceiveValue(null)
                    Toast.makeText(this@MainActivity, "No file app found", Toast.LENGTH_SHORT).show()
                    true
                }
            }

            // Camera and microphone for the page itself (recording a video, a voice note, a call).
            // Facebook's own hosts only; any other page is denied without a dialog.
            override fun onPermissionRequest(request: PermissionRequest) {
                val host = request.origin?.host ?: ""
                if (host.isEmpty() || allowedHosts.none { host == it || host.endsWith(".$it") }) {
                    request.deny()
                    return
                }
                val need = ArrayList<String>()
                for (r in request.resources) when (r) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> need.add(Manifest.permission.CAMERA)
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> need.add(Manifest.permission.RECORD_AUDIO)
                }
                // Screen capture and anything else the page may ask for is not ours to hand out.
                if (need.isEmpty()) { request.deny(); return }
                val missing = need.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
                if (missing.isEmpty()) { grantMedia(request); return }
                // One Android dialog at a time: an older unanswered page request is denied first.
                pendingPerm?.deny()
                pendingPerm = request
                requestPermissions(missing.toTypedArray(), REQ_MEDIA)
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                // The page moved on or closed the input. Nothing left to answer.
                if (pendingPerm === request) pendingPerm = null
            }
            // Counted only, never answered here: super returns false, so the WebView shows its own
            // dialog exactly as it did before. The count is what tells the report that a page dialog
            // (a beforeunload guard is one) stood between a navigation and the screen.
            override fun onJsAlert(view: WebView, url: String, message: String, result: JsResult): Boolean {
                dialogN++; dialogKind = "alert"
                return super.onJsAlert(view, url, message, result)
            }
            override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean {
                dialogN++; dialogKind = "confirm"
                return super.onJsConfirm(view, url, message, result)
            }
            override fun onJsBeforeUnload(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
                // Counted, never taken over. Returning false leaves the answer with the WebView, which
                // is what keeps a share going: when we took the dialog over, a navigation carrying an
                // intent:// for WhatsApp was held and never delivered after "leave", so the share
                // stopped working altogether. The count still tells the report that the page guarded
                // an unsaved draft, which is the moment the black starts.
                jsrN++
                jsrState = "default"
                return false
            }
            override fun onJsPrompt(
                view: WebView, url: String, message: String, defaultValue: String, result: JsPromptResult
            ): Boolean {
                dialogN++; dialogKind = "prompt"
                return super.onJsPrompt(view, url, message, defaultValue, result)
            }
        }
        w.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                loadN++
                maybeCurtain()
                loadingNow = true
                hideError()
                cleanInjected = false
                fabWhy = "nav"
                if (url != null) { lastUrl = url; pageKey = keyOf(url) }
                shellTab = Shell.activeFor(url).ifEmpty { "-" }
                runOnUiThread {
                    try { shell?.setActive(Shell.activeFor(url)) } catch (_: Exception) {}
                    updateBackChip()
                }
                // harvest.js is not injected here: at onPageStarted the document is empty, so there is
                // nothing to harvest and the script was parsed for nothing. onPageFinished injects it
                // once, when the page is actually there.
                // Only when the WebView could not take a document-start script: late, but before the
                // page has finished, which is the best this engine can do.
                if (agentFallback) view.evaluateJavascript(agentJs, null)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                // -3 is an aborted load (a redirect or the user moving on), not a failure.
                // Only the errors that mean Facebook cannot be reached. A failed redirect during
                // Facebook's own start used to put the panel over a page that was about to load.
                if (request.isForMainFrame && coldMode == "same") { coldFallback(); return }
                if (request.isForMainFrame && Errs.isConnectionError(error.errorCode)) showError()
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                // The one callback that says whether a navigation was a reload, and it arrives even
                // when clean.js is not in the new document.
                histN++
                maybeCurtain()
                // The one callback that also fires for a route change inside the page (Facebook's own
                // pushState), so the X appears the moment he is on /saved and leaves with it.
                try { updateBackChip() } catch (_: Exception) {}
                histReload = if (isReload) 1 else 0
                histClass = classOf(keyOf(url))
                try {
                    val list = view.copyBackForwardList()
                    val idx = list.currentIndex
                    val size = list.size
                    histDir = when {
                        isReload -> "reload"
                        histSize > 0 && size == histSize && idx < histIdx -> "back"
                        histSize > 0 && size == histSize && idx > histIdx -> "fwd"
                        size > histSize -> "new"
                        else -> "-"
                    }
                    histIdx = idx
                    histSize = size
                } catch (_: Exception) {}
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) {
                    httpErrN++
                    if (response.statusCode >= 400) showError()
                }
            }

            override fun onPageCommitVisible(view: WebView, url: String?) {
                commitN++
                hideCurtain()
                // The remembered page has committed: it came back, so the fallback is not needed even
                // if the document finishes slowly.
                if (coldMode == "same") { coldMode = "same-ok"; try { web.removeCallbacks(coldTimer) } catch (_: Exception) {} }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                finN++
                hideCurtain()
                loadingNow = false
                lastFinishAt = android.os.SystemClock.elapsedRealtime()
                if (url != null) { lastUrl = url; pageKey = keyOf(url); rememberUrl(url) }
                // A cold return that reached a finished page is a success.
                if (coldMode == "same") {
                    coldMode = "same-ok"
                    Log.event(this@MainActivity, "cold-ok id=" + launchId + " url=" + (url ?: "?"))
                    try { web.removeCallbacks(coldTimer) } catch (_: Exception) {}
                }
                // The whole page layer belongs to Facebook. On any other page it is a set of rules
                // written for a markup that is not there: its hiding rules match the same words and
                // the same links on Instagram and take the post being read off the screen, and its
                // restore looks for a Facebook post that cannot exist there.
                // If a shim page ever does get shown, step off it: it has nothing to draw, and the
                // screen it leaves is the app's dark background. Twice at most, so a history full of
                // shims cannot become a loop.
                if (url != null && Shim.isShim(url) && shimBackN < 2 && web.canGoBack()) {
                    shimBackN++
                    web.goBack()
                    return
                }
                val fb = Cfg.isFacebook(url)
                if (fb) {
                    view.evaluateJavascript(harvestJs, null)
                    view.evaluateJavascript("window.__fbcCfg=" + cfgJson() + ";", null)
                    // The layer is normally already installed at document start; this is the fallback
                    // for a WebView without it, and asking first keeps the 50 KB from being sent on
                    // every page load for nothing.
                    if (!cleanInjected) {
                        view.evaluateJavascript("!!window.__fbc5") { on ->
                            if (on != "true" && !cleanInjected) {
                                layerSrc = "late"
                                cleanInjected = true
                                view.evaluateJavascript(cleanJs, null)
                            } else if (on == "true") {
                                layerSrc = "doc-start"
                            }
                        }
                    }
                    view.evaluateJavascript("window.__fbcScan&&window.__fbcScan();", null)
                }
                if (batchState.isNotEmpty()) { try { batchOnFinished(url) } catch (_: Exception) {} }
                if (fb && restorePending && android.os.SystemClock.elapsedRealtime() <= restoreUntil) {
                    restorePending = false
                    restoreOnResume = false   // the launch restore covers this one; never both
                    restoreState = "pending"
                    val json = JSONObject.quote(restoreAnchor)
                    view.evaluateJavascript("window.__fbcRestore&&window.__fbcRestore(JSON.parse($json));", null)
                } else if (fb && restorePending) {
                    // Armed for a return that never reloaded: the deadline has passed, so the anchor
                    // is dropped rather than jumping him to an old post on some later page.
                    restorePending = false
                } else if (fb && restoreOnResume) {
                    fireResumeRestore()
                }
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                // Ad and tracker hosts are answered with an empty body before the page ever loads them.
                // Only hosts that carry no page data are listed: Facebook serves the feed itself from
                // facebook.com and fbcdn, so this removes tracking and third-party ad calls, not the
                // feed. Anything blocked is counted for the report line.
                val host = request.url.host ?: ""
                reqN.incrementAndGet()
                if (request.isForMainFrame) {
                    // Nothing here may touch the WebView: this runs on an interception thread, not the
                    // UI thread, and a WebView call from here crashes the app.
                    try {
                        docReqN++
                        val k = keyOf(request.url.toString())
                        reqClass = when {
                            allowedHosts.none { host == it || host.endsWith(".$it") } -> "off"
                            k != null && k == pageKey -> "same"
                            else -> "diff"
                        }
                        if (reqClass == "same") sameReqN++
                        reqMethod = request.method ?: "-"
                        reqGesture = if (request.hasGesture()) 1 else 0
                        reqRedirect = if (request.isRedirect()) 1 else 0
                        lastDocReqAt = android.os.SystemClock.elapsedRealtime()
                        reqsAtLastDoc = reqN.get()
                        val cc = request.requestHeaders?.entries
                            ?.firstOrNull { it.key.equals("Cache-Control", true) }?.value ?: ""
                        docReqCache = when {
                            cc.isEmpty() -> "none"
                            cc.contains("max-age=0", true) || cc.contains("no-cache", true) -> "max0"
                            else -> "norm"
                        }
                    } catch (_: Exception) {}
                }
                // Every host the page reaches for that is not Facebook's own. The block list can only
                // ever match one of these, so the count and the first few names are what say whether
                // it can do anything at all on this app.
                if (host.isNotEmpty() && allowedHosts.none { host == it || host.endsWith(".$it") }) {
                    synchronized(otherHosts) { if (otherHosts.size < 400) otherHosts.add(host) }
                }
                if (Block.isBlocked(host)) {
                    blockedN.incrementAndGet()
                    return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
                }
                Sniffer.offer(request.url.toString())
                return null
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val s = request.url.toString()
                // The link shim is a redirect, not a page. Letting the WebView load it and then
                // handing the redirect to Chrome left the app sitting on the shim's empty document,
                // which is the black screen. Its destination is opened instead, and the page he was
                // reading stays where it was.
                if (Shim.isShim(s)) {
                    val t = Shim.target(s)
                    if (t != null) { shimOpenN++; openExternal(t); return true }
                }
                // A tap on a video in the feed must not take him into the post's own page: Facebook
                // turns that tap into a navigation, and cancelling it here is the one place where the
                // cancel cannot be faked - it is the WebView's own hook, not a synthetic click.
                // Tight on purpose: only when the last touch really landed on a video a moment ago,
                // and only for the post, permalink, reel and watch addresses.
                val w = web as? FbWebView
                if (w != null && w.videoTapGuardActive() && isVideoTapTarget(request.url)) {
                    videoTapN++
                    w.playVisibleVideo()
                    return true
                }
                val host = request.url.host ?: return openExternal(s)
                if (allowedHosts.any { host == it || host.endsWith(".$it") }) return false
                openExternal(s)
                return true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // The page's process died (usually memory pressure). Returning true keeps the app
                // alive; a fresh WebView is built and a page is loaded again - the same one, unless
                // it was lost a moment ago, in which case the page itself may be the killer and the
                // feed opens instead of reloading the same thing into the same death.
                if (view !== web) return true
                val back = runCatching { view.url }.getOrNull() ?: lastUrl
                val now = android.os.SystemClock.elapsedRealtime()
                val target = rendererRecoveryUrl(back, Cfg.HOME, lastRendererLossAt.takeIf { it > 0 }, now)
                lastRendererLossAt = now
                // Remove the native overlay as soon as the renderer is lost, even if the
                // replacement page has to wait until resume. Do not call the dead renderer back.
                if (customView != null) {
                    exitFullscreen(notifyRenderer = false)
                    fullscreenLossN++
                }
                rebuildWeb(target)
                return true
            }
        }
        w.setOnLongClickListener {
            val h = w.hitTestResult
            if (h.type == WebView.HitTestResult.IMAGE_TYPE ||
                h.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
            ) {
                h.extra?.let { askImage(it) }
                true
            } else false
        }
        return w
    }

    // Hosts that never carry page content live in Block.kt, with their own tests. These counters run
    // on the interception threads, so they are atomic and the host set is synchronized.
    private val blockedN = AtomicInteger(0)
    // The menu button's place depends on what is under it. chromeH is the height of the bar the page
    // reports at the bottom of the screen, in CSS px; 0 means there is none.
    @Volatile private var chromeH = 0
    private var lastDlWhy = "none"
    private var fabView: TextView? = null
    /** Why the corner button is in the state it is in: the page's route and strip state, last reported. */
    private var fabWhy = "-"

    // ---------- batch collector (20 December) ----------
    /** "" when no run is going; "listing" while the page is scrolled, "post" while a post is read. */
    private var batchState = ""
    private val batchQueue = ArrayDeque<String>()
    private val batchRows = ArrayList<RawComment>()
    private var batchPosts = 0
    private var batchMax = CollectJob.DEFAULT_POSTS
    private var batchDlg: AlertDialog? = null
    private var batchMsgView: TextView? = null
    private var batchStopped = "done"
    /** The group or page being read, for the dialog and the closing summary. */
    private var batchWhere = ""
    /** group, feed, post or other - what the page said it was. A post is read where it stands. */
    private var batchKind = ""
    /** Why the page was called that, as the page itself explained it. */
    private var batchWhy = ""
    /** The post's own comment counter, when the page showed one. */
    private var batchTotal = 0
    /** How many times the run pressed "view more comments". */
    private var batchClicks = 0
    /** True when the clock, not the page, ended the scroll: the summary says how much of how many. */
    private var batchTimeCapped = false
    /** What the page looked like when a post read as zero comments. */
    private var batchProbe = ""
    /** How many post links the listing produced. */
    private var batchLinks = 0
    /** How many comments each strategy found on the last post read: the line that explains a low count. */
    private var batchCounts = ""
    /** The post being read, so the closing dialog can say which one it was. */
    private var batchPostUrl = ""
    /** True when no post link was found and the post on screen was read instead. */
    private var batchFallback = false
    /** How long the run waited for the page to paint, in milliseconds. */
    private var batchWaitMs = 0L
    /** The longest article text seen when the run began: 0 means the document was still empty shells. */
    private var batchStartLen = -1
    /** A page that never finishes must not leave a run hanging: each step gets its own ceiling. */
    private val batchWatch = Runnable { if (batchState.isNotEmpty()) batchStop("timeout") }

    // ---------- the app's own shell (2026-12-22) ----------
    /**
     * The top bar and the five tabs. Built once at start and only shown or hidden by the setting, so
     * turning the shell off never rebuilds the screen or the page.
     */
    private var shell: ShellView? = null
    private var shellOn = false
    /** Tab taps since the app started, and the tab that was last lit. Both go in the report. */
    private var tabN = 0
    private var shellTab = "-"

    /** True while the soft keyboard is up: the tab bar is out of the page's way then. */
    private var imeShown = false

    /** Video taps whose navigation into the post/video page was cancelled. It goes in the report. */
    private var videoTapN = 0

    /**
     * True for the addresses Facebook navigates to when a feed video is tapped: the post itself, a
     * permalink, a reel, or the watch page with a video id. Nothing else is treated as a video tap.
     */
    private fun isVideoTapTarget(u: android.net.Uri): Boolean {
        val p = (u.path ?: "").lowercase()
        if (p.contains("/posts/") || p.contains("/permalink.php")) return true
        if (p.startsWith("/reel/") || p.contains("/reels/")) return true
        if (p.startsWith("/watch") && u.getQueryParameter("v") != null) return true
        if (p.contains("/videos/")) return true
        return false
    }

    private var fabLp: android.widget.FrameLayout.LayoutParams? = null
    /** The menu that is open, so Back can close it instead of leaving the page. */
    private var menuDlg: AlertDialog? = null
    private var menuInsetDp = 120
    private var menuSrc = "composer"

    /** Where the menu button sits: above a bottom bar when there is one, in the corner when there is not. */
    private fun menuLiftDp(d: Float, h: Int): Int {
        val has = h > 0
        menuSrc = if (has) "composer" else "corner"
        val inset = if (has) Math.max(120, Math.round(h + 8f)) else 8
        menuInsetDp = inset
        return inset
    }

    /**
     * Keeping the app alive in the background without a notification.
     *
     * He chose no foreground service (2026-12-24), so nothing here can promise the process survives:
     * Android may still kill it. What this does is the strongest thing left - it asks the system to
     * stop putting the app to sleep when he leaves it. Without the exemption Doze freezes the app and
     * drops its sockets within minutes, which is what brings back the reload and the top of the feed.
     * With it, the app is only killed under real memory pressure.
     *
     * [ask] false is the quiet call made once on first run; true is the menu entry, which always
     * answers with a toast so he can see the state.
     */
    private fun askKeepAlive(ask: Boolean) {
        val pm = getSystemService(android.content.Context.POWER_SERVICE) as? android.os.PowerManager
        val free = try { pm?.isIgnoringBatteryOptimizations(packageName) == true } catch (_: Exception) { false }
        keepAlive = free
        if (free) {
            if (ask) android.widget.Toast.makeText(this, "Battery restriction is already off", android.widget.Toast.LENGTH_SHORT).show()
            return
        }
        if (!ask && sp.getBoolean("battAsked", false)) return
        sp.edit().putBoolean("battAsked", true).apply()
        try {
            val i = android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
            i.data = android.net.Uri.parse("package:" + packageName)
            startActivity(i)
        } catch (_: Exception) {
            try {
                startActivity(android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: Exception) {
                if (ask) android.widget.Toast.makeText(this, "Not available on this phone", android.widget.Toast.LENGTH_SHORT).show()
            }
        }
    }

    /** The menu behind the corner button, also opened by Back on the feed. [withExit] adds a way out. */
    private fun showMenu(withExit: Boolean) {
        val b = AlertDialog.Builder(this@MainActivity)
            .setItems(Menu.labels) { _, i ->
                when (Menu.actionFor(i)) {
                    MenuAction.PICK_VIDEO -> pickVideo()
                    MenuAction.SETTINGS -> showSettings()
                    MenuAction.RELOAD -> { reloadMenuN++; atNav = snap(); web.reload() }
                    MenuAction.REPORT -> copyReport()
                    MenuAction.SHARE_LOG -> shareLog()
                    MenuAction.COLLECT -> collectComments()
                    MenuAction.COLLECT_AUTO -> startBatchCollect()
                    MenuAction.LINK_PROBE -> runLinkProbe()
                    MenuAction.KEEPALIVE -> askKeepAlive(true)
                }
            }
        if (withExit) b.setNegativeButton("Exit app") { _, _ -> finish() }
        val d = b.create()
        d.setOnDismissListener { if (menuDlg === d) menuDlg = null }
        menuDlg = d
        d.show()
    }

    private fun placeMenu() {
        // The button sits at a fixed place on the left edge now: what Facebook docks at the bottom no
        // longer moves it, which is what «مش بيتحرك مع الصفحة» asked for.
    }
    private val reqN = AtomicInteger(0)
    private val otherHosts = Collections.synchronizedSet(LinkedHashSet<String>())

    /** The page he was on, remembered across a process death. Only Facebook pages, never a link shim. */
    private fun rememberUrl(url: String) {
        try {
            if (!Cfg.isFacebook(url) || Shim.isShim(url)) return
            if (url.length > 600) return
            sp.edit().putString("lastUrl", url).apply()
        } catch (_: Exception) {}
    }

    /**
     * The remembered page did not come back - it timed out or the main frame errored. Load the feed
     * once, with no error panel in between, and never try the same URL again in this return.
     */
    private fun coldFallback() {
        if (coldMode != "same") return
        coldMode = "same-fail->home"
        Log.event(this, "cold-fail-home id=" + launchId)
        if (coldTries >= 1) return
        coldTries++
        try { web.removeCallbacks(coldTimer) } catch (_: Exception) {}
        homeN++
        try { web.loadUrl(Cfg.HOME) } catch (_: Exception) {}
    }

    private fun rebuildWeb(url: String) {
        if (isFinishing || isDestroyed) return
        rendN++
        Log.event(this, "renderer-gone id=" + launchId + " url=" + (web.url ?: "?"))
        // The page's process died, so the page comes back fresh: remember the post that was on
        // screen and put the reader back on it instead of the top of the feed.
        returnMode = "renderer"
        // A new renderer builds the page from nothing: the same cold deadline as a cold start.
        armRestore(RESTORE_COLD_MS)
        if (!resumed) {
            // He is in another app: loading the whole feed now is work nobody sees, and the page
            // would be loaded again the moment he comes back. Wait for the screen.
            pendingRebuildUrl = url
            return
        }
        try {
            (web.parent as? ViewGroup)?.removeView(web)
            web.destroy()
        } catch (_: Exception) {}
        val w = buildWeb()
        web = w
        frame.addView(w, 0, android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        hideError()
        w.loadUrl(url)
    }

    /** Open a link in whatever app handles it, and never crash when nothing does. Sharing out to
     *  WhatsApp goes through here; a link with no handler used to take the whole app down. */
    private fun openExternal(url: String): Boolean {
        try {
            val i = if (url.startsWith("intent:", true)) {
                Intent.parseUri(url, Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                }
            } else {
                Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))
            }
            startActivity(i)
            return true
        } catch (e: Exception) {
            // intent:// links carry their own fallback for exactly this case.
            val fallback = try {
                Intent.parseUri(url, Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url")
            } catch (_: Exception) { null }
            if (fallback != null) {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(fallback)))
                    return true
                } catch (_: Exception) {}
            }
            Toast.makeText(this, "Can't open this app", Toast.LENGTH_SHORT).show()
            return true
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
        outState.putString("fbcUrl", web.url ?: Cfg.HOME)
        // Which process wrote this bundle: a different id on the way back means Android killed the
        // process, and the report can say so instead of reporting every return as an activity rebuild.
        outState.putString("fbcProc", procId)
    }

    // ---------- blank / failed page recovery ----------

    private fun showError() {
        runOnUiThread { errPanel?.visibility = View.VISIBLE }
    }

    private fun hideError() {
        runOnUiThread { errPanel?.visibility = View.GONE }
    }

    // ---------- settings ----------

    private fun cfgJson(): String {
        val words = JSONArray()
        sp.getString("words", "")!!.split(',').map { it.trim() }.filter { it.isNotEmpty() }.forEach { words.put(it) }
        return JSONObject()
            .put("ads", sp.getBoolean("ads", true))
            .put("sugg", sp.getBoolean("sugg", true))
                        .put("reels", sp.getBoolean("reels", true))
            .put("stories", sp.getBoolean("stories", true))
            .put("bold", sp.getBoolean("bold", true))
            .put("dark", sp.getBoolean("dark", false))
            .put("fit", sp.getBoolean("fit", true))
            .put("stranger", sp.getBoolean("stranger", true))
            .put("noreload", sp.getBoolean("noreload", true))
            // A video in the feed does not start by itself any more; it starts when he taps it
            // (his instruction, 2026-12-22). A setting, on by default, so he can have it back.
            .put("noauto", sp.getBoolean("noauto", true))
            .put("pz", pzLevel())
            .put("tz", sp.getInt("text", 100))
                        .put("words", words)
            // The shell's own room in the page: the page layer pads the document by these, in CSS px,
            // so the first post is not under the top bar and the last one is not under the tabs.
            .put("shell", sp.getBoolean("shell", true))
            .put("shellTop", 0)
            .put("shellBottom", 0)
            .toString()
    }

    private fun showSettings() {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 20, 40, 20)
        }
        fun cb(text: String, key: String, def: Boolean): CheckBox {
            val c = CheckBox(this).apply { this.text = text; isChecked = sp.getBoolean(key, def); textSize = 16f }
            box.addView(c)
            return c
        }
        val ads = cb("Hide sponsored posts", "ads", true)
        val sugg = cb("Hide suggestions (people/groups/pages)", "sugg", true)
        val stranger = cb("Hide strangers' posts (Follow / Add friend / Join buttons)", "stranger", true)
        val reels = cb("Hide reels", "reels", true)
        val stories = cb("Hide the stories bar", "stories", true)
        val bold = cb("Bold text", "bold", true)
        val dark = cb("Night mode", "dark", false)
        val fit = cb("Fit the reels player to the screen", "fit", true)
        val noreload = cb("Keep my place: don't refresh the feed when I come back", "noreload", true)
        // The auto refresh, as he chose it: one switch for both triggers - once a day, and once when
        // he comes back after a long absence. It is never a reload: it clicks Facebook's own "new
        // posts" control, so every post already loaded stays where it is and so does his place.
        val auto = cb("Auto refresh: once a day, and when I come back after a long absence", "auto", false)
        // The way out of the shell without a new build: off means the page is exactly as it was
        // before 1.14.0 - no top bar, no tabs, and the page's own top banner back in place.
        val shellCb = cb("Official app look (top bar + tabs)", "shell", true)
        val darkUi = cb("Dark app menus and tabs", "darkui", true)
        // Data saver (his 2026-12-22 instruction): a video in the feed does not start by itself and
        // does not preload, so the megabytes are spent only when he taps one. Downloading and the
        // player itself are not touched.
        val noAuto = cb("Data saver: videos don't play until I tap them", "noauto", true)

        fun slider(title: String, min: Int, max: Int, cur: Int): SeekBar {
            val tv = TextView(this).apply { text = "$title: $cur%"; setPadding(0, 24, 0, 0) }
            val sb = SeekBar(this).apply { this.max = max - min; progress = cur - min }
            sb.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(s: SeekBar?, p: Int, u: Boolean) { tv.text = "$title: ${p + min}%" }
                override fun onStartTrackingTouch(s: SeekBar?) {}
                override fun onStopTrackingTouch(s: SeekBar?) {}
            })
            box.addView(tv); box.addView(sb)
            return sb
        }
        // Page scale: three levels only, and none of them far from 100 (his instruction, 2026-12-22).
        // The text size is a separate setting and stays where he put it, so the page gets narrower
        // without the words getting smaller.
        val PZ = PZ_LEVELS
        val pzIdx = PZ.indexOf(sp.getInt("pz", PZ[0])).let { if (it < 0) 0 else it }
        val pzLabel = TextView(this).apply { text = "Page scale: ${PZ[pzIdx]}%"; setPadding(0, 24, 0, 0) }
        val pz = SeekBar(this).apply { max = PZ.size - 1; progress = pzIdx }
        pz.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(s: SeekBar?, p: Int, u: Boolean) { pzLabel.text = "Page scale: ${PZ[p]}%" }
            override fun onStartTrackingTouch(s: SeekBar?) {}
            override fun onStopTrackingTouch(s: SeekBar?) {}
        })
        box.addView(pzLabel); box.addView(pz)
        // "Text size in reels" is gone (his 2026-12-22 instruction): the reels open inside the feed,
        // so one text size covers them - the general one below, untouched.
        val text = slider("Text size", 50, 300, sp.getInt("text", 100))

        val words = EditText(this).apply {
            hint = "Words that hide any post containing them (comma separated)"
            setText(sp.getString("words", ""))
        }
        box.addView(words)

        // «الريفريش اليدوي يفضل موجود في الإعدادات» (2026-12-18): the automatic one is quiet and only
        // acts at the top of the feed, so the way to fetch a whole new feed on demand stays one tap
        // away, here as well as in the menu.
        var dlg: AlertDialog? = null
        // Facebook's own settings, opened in the app: the switches this app cannot offer (language,
        // who may message him, autoplay) live there, and he should not have to leave to change them.
        val fbSettings = Button(this).apply {
            setText("Facebook settings")
            setOnClickListener {
                dlg?.dismiss()
                atNav = snap()
                try { web.loadUrl("https://www.facebook.com/settings") } catch (_: Exception) {}
            }
        }
        box.addView(fbSettings)
        val refreshNow = Button(this).apply {
            setText("Refresh the feed now")
            setOnClickListener {
                dlg?.dismiss()
                reloadNowN++
                atNav = snap()
                web.reload()
            }
        }
        box.addView(refreshNow)

        dlg = AlertDialog.Builder(this)
            .setTitle("Settings")
            .setView(ScrollView(this).apply { addView(box) })
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                sp.edit()
                    .putBoolean("ads", ads.isChecked).putBoolean("sugg", sugg.isChecked)
                    .putBoolean("reels", reels.isChecked).putBoolean("stranger", stranger.isChecked)
                    .putBoolean("stories", stories.isChecked).putBoolean("bold", bold.isChecked)
                    .putBoolean("dark", dark.isChecked).putBoolean("fit", fit.isChecked)
                    .putBoolean("noreload", noreload.isChecked)
                    .putBoolean("auto", auto.isChecked)
                    .putBoolean("shell", shellCb.isChecked)
                    .putBoolean("darkui", darkUi.isChecked)
                    .putBoolean("noauto", noAuto.isChecked)
                    .putInt("pz", PZ[pz.progress]).putInt("text", text.progress + 50)
                    .putString("words", words.text.toString())
                    .apply()
                web.settings.textZoom = sp.getInt("text", 100)
                // The shell is a view, not a setting the page reads: it is shown or hidden here, and
                // the page layer is told in the config below whether to hide its own top banner.
                shellOn = sp.getBoolean("shell", true)
                shell?.setShown(shellOn)
                shell?.setDark(sp.getBoolean("darkui", true))
                applyShellRoom()
                // The layer carries the settings it started with, so it is replaced before the reload
                // that applies them.
                installPageScript(web)
                reloadSettingsN++
                atNav = snap()
                web.reload()
            }
            .create()
        dlg.show()
    }

    // ---------- UI helpers ----------

    private fun askImage(url: String) {
        AlertDialog.Builder(this)
            .setTitle("Save the photo?")
            .setPositiveButton("Save") { _, _ -> startDownload("image", url, null) }
            .setNegativeButton("Cancel", null)
            .show()
    }

    // ---------- video ----------

    // Which video is really on screen: the largest visible one. Its duration is what tells it apart
    // from the next reel Facebook preloads in the background, so the download stops saving a
    // different video than the one being watched.
    private fun pickVideo() {
        // Every new pick starts compressed: he unticks the row when he does not want it.
        compressNext = true
        web.evaluateJavascript(
            "(function(){var v=null,a=0,vs=document.querySelectorAll('video');" +
            "for(var i=0;i<vs.length;i++){var r=vs[i].getBoundingClientRect();" +
            "var w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0));" +
            "var h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));" +
            "var s=w*h;if(!vs[i].paused)s=s*1.25;" +
            "if(s>a){a=s;v=vs[i];}}" +
            "return (v&&isFinite(v.duration)&&v.duration>0)?String(Math.round(v.duration*10)/10):'0';})()"
        ) { res ->
            val d = (res ?: "0").trim('"').toDoubleOrNull() ?: 0.0
            runOnUiThread { pickVideoFor(d) }
        }
    }

    private fun pickVideoFor(onScreen: Double) {
        // Every stream still in memory, not the newest ten: on a reel feed the ten newest are usually
        // the reels Facebook preloaded ahead, while the one being watched was sniffed earlier.
        val vids = Sniffer.allVideos()
        if (vids.isEmpty()) {
            Toast.makeText(this, "Play the video for a few seconds first, then tap again", Toast.LENGTH_LONG).show()
            return
        }
        // Every sniffed stream is a candidate, not just the newest few: on a reel feed Facebook
        // preloads the reels after this one, so the newest streams are often a different video while
        // the one being watched was sniffed earlier. The choice itself lives in Pick, which prefers
        // the stream that is streaming right now and refuses to guess when nothing is certain.
        val now = System.currentTimeMillis()
        val cands = ArrayList<Pick.Cand>()
        for (v in vids) {
            // Every group Facebook published for this video, not only the newest one: a reel can be
            // offered as an AV1 manifest and an H.264 manifest at once, and taking only the last one
            // is how the app came to refuse a video it could have downloaded.
            val g = Manifests.mergeGroups(Manifests.groupsFor(Manifests.pathOf(v.url))) ?: continue
            cands.add(Pick.Cand(v.seq, g.dur, v.lastSeg, g))
        }
        val pick = Pick.choose(cands, onScreen, now)
        // seg= is the age of the newest segment inside the live window (-1 = nothing was live), and
        // new= is the age of the newest segment of any candidate, so a report says which rule could
        // have fired instead of only that none did.
        lastPick = "on=" + onScreen + " cands=" + cands.size +
            " durs=" + cands.joinToString(",") { it.dur.toString() } +
            " seg=" + pick.liveAgeSec + "s new=" + pick.newestAgeSec + "s by=" + pick.by
        val group = pick.group
        if (group != null && group.reps.any { it.kind != "a" }) { showGroup(group, onScreen); return }
        // Nothing certain: offer only single files that carry sound themselves.
        // Nothing matched: show what was harvested, with lengths, and let him pick. The app never
        // guesses; he decides, and the report says so. 1.3 offered the list of single files first
        // whenever any existed, and that list carries no length, so he could not tell which was his.
        if (cands.isNotEmpty()) { showPickList(cands, onScreen); return }
        val withSound = vids.filter { it.progressive }
        if (withSound.isNotEmpty()) { showSniffed(withSound); return }
        AlertDialog.Builder(this)
            .setTitle("Nothing to download")
            .setMessage("No video file found yet. Let the video play for a couple of seconds and tap again, or tap Report and send it.")
            .setPositiveButton("Report") { _, _ -> copyReport() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    /** Seconds as m:ss (or h:mm:ss), so a duration in a pick row reads at a glance. */
    private fun fmtDur(sec: Double): String {
        val t = Math.round(sec).toInt()
        val h = t / 3600
        val m = (t % 3600) / 60
        val ss = t % 60
        return if (h > 0) String.format("%d:%02d:%02d", h, m, ss) else String.format("%d:%02d", m, ss)
    }

    /**
     * The pick list: what the sniffer actually harvested, so a video the picker cannot identify can
     * still be downloaded. Every row says its length and its best video quality; the row whose length
     * matches what is on screen is marked, because that is the one worth trying first.
     */
    private fun showPickList(cands: List<Pick.Cand>, onScreen: Double) {
        val rows = cands.sortedByDescending { it.seq }
        val labels = rows.map { c ->
            val dur = if (c.dur > 0) fmtDur(c.dur) else "unknown length"
            val q = c.group.reps.filter { it.kind == "v" }.maxByOrNull { it.bw }?.label?.ifEmpty { null }
                ?: c.group.reps.filter { it.kind == "p" }.maxByOrNull { it.bw }?.label
                ?: "unknown quality"
            val near = if (onScreen > 0 && c.dur > 0 && Math.abs(c.dur - onScreen) <= 1.0) "  ← on screen" else ""
            "$dur · $q$near"
        }.toTypedArray()
        val on = if (onScreen > 0) fmtDur(onScreen) else "unknown"
        AlertDialog.Builder(this)
            .setTitle("Choose the video")
            .setMessage("I couldn't tell which video is on screen (its length is $on). These are the files found on the page; the one closest to the on-screen length is marked. Pick one and it downloads.")
            .setItems(labels) { _, i ->
                // Record that this was his choice, not a rule: pick[... manual=<seq>].
                lastPick = lastPick + " manual=" + rows[i].seq
                showGroup(rows[i].group, onScreen)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    /** Collect the comments of the post he is looking at. Reads the page; writes nothing to Facebook. */
    private fun collectComments() {
        try {
            web.evaluateJavascript("(window.__fbcCollect ? window.__fbcCollect(4) : 'nojs')") { r ->
                if (r != null && r.contains("nojs")) {
                    Toast.makeText(this, "The page hasn't loaded yet", Toast.LENGTH_SHORT).show()
                }
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Can't collect right now", Toast.LENGTH_SHORT).show()
        }
    }

    /** What came back: a summary, the prices with their comment, and an export. */
    private fun showCollect(json: String) {
        val o = org.json.JSONObject(json)
        if (o.has("error")) {
            val e = o.optString("error", "")
            val msg = when (e) {
                "multi" -> "You are on a page with " + o.optInt("tops", 0) + " posts. Open the post itself first, then collect its comments."
                else -> "No open post found. Open the post itself first, then collect its comments."
            }
            Log.event(this, "collect-refused id=" + launchId + " why=" + e)
            lastCollect = "refused:" + e
            AlertDialog.Builder(this)
                .setTitle("Not collecting")
                .setMessage(msg)
                .setPositiveButton("OK", null)
                .show()
            return
        }
        val n = o.optInt("n", 0)
        val clicks = o.optInt("clicks", 0)
        val how = o.optString("how", "?")
        val counts = o.optString("counts", "?")
        val scope = o.optString("scope", "?")
        val prices = o.optJSONArray("prices") ?: org.json.JSONArray()
        lastCollect = "n=" + n + " clicks=" + clicks + " prices=" + prices.length() + " how=" + how + " [" + counts + "]"
        Log.event(this, "collect id=" + launchId + " " + lastCollect)
        if (n == 0) {
            // What the page actually looks like where a comment should be: tag and attributes only,
            // never the text. That is what the next build targets instead of another guess.
            val diag = o.optJSONArray("diag") ?: org.json.JSONArray()
            val sb = StringBuilder("No comments were read on this page.\n\n")
            sb.append("Method: ").append(scope).append(" — ").append(counts).append("\n\n")
            if (diag.length() > 0) {
                sb.append("Page shape at the comments:\n")
                for (i in 0 until diag.length()) sb.append("• ").append(diag.optString(i)).append("\n")
                Log.event(this, "collect-diag " + diag.toString().take(600))
            }
            sb.append("\nSend Copy report and I will fit the collector to this shape.")
            AlertDialog.Builder(this)
                .setTitle("No comments")
                .setMessage(sb.toString())
                .setPositiveButton("Copy report") { _, _ -> copyReport() }
                .setNegativeButton("Close", null)
                .show()
            return
        }
        val sb = StringBuilder()
        sb.append("Comments: ").append(n).append("  [").append(how).append("]")
        if (clicks > 0) sb.append(" (expanded the comments ").append(clicks).append(" times)")
        sb.append("\nPrices: ").append(prices.length()).append("\n\n")
        for (i in 0 until Math.min(prices.length(), 12)) {
            val p = prices.optJSONObject(i) ?: continue
            sb.append("• ").append(p.optString("v")).append(" EGP")
            val u = p.optString("u"); if (u.isNotEmpty()) sb.append(" / ").append(u)
            val r = p.optString("r"); if (r.isNotEmpty()) sb.append(" — ").append(r)
            val a = p.optString("a"); if (a.isNotEmpty()) sb.append(" — ").append(a)
            sb.append("\n")
        }
        if (prices.length() > 12) sb.append("…and ").append(prices.length() - 12).append(" more prices in the export\n")
        AlertDialog.Builder(this)
            .setTitle("Post comments")
            .setMessage(sb.toString())
            .setPositiveButton("Export CSV") { _, _ -> exportCollect(o) }
            .setNegativeButton("Close", null)
            .show()
    }

    // ---------- batch collector: open, scroll slowly, read the first few posts ----------

    /**
     * «لو متاح اعمل اسكرول» (20 December): he gives the page once, and the app opens it, scrolls it
     * slowly, opens the first few posts and reads their comments - without him scrolling or opening
     * anything. It reads only: no posting, no liking, no joining, and the feed is never touched.
     *
     * The run is capped ([CollectJob.MAX_POSTS]), every step is spaced, and a verification stops it
     * on the spot with no retry.
     */
    private fun startBatchCollect() {
        if (batchState.isNotEmpty()) { Toast.makeText(this, "A collection is already running", Toast.LENGTH_SHORT).show(); return }
        // The page is the only one that knows where it really is: web.url is the last committed URL and
        // he reported it coming back as the bare home page. Read location.href from the WebView itself,
        // and only then show the dialog.
        var done = false
        val show: (String) -> Unit = { here -> if (!done) { done = true; batchAsk(here) } }
        try {
            web.evaluateJavascript("location.href") { r ->
                runOnUiThread { show((r ?: "").trim('"')) }
            }
            web.postDelayed({ runOnUiThread { show(web.url ?: "") } }, 700)
        } catch (e: Exception) { show(web.url ?: "") }
    }

    /** What he is on, in three words: a long URL in a dialog is unreadable and pushes the buttons off. */
    private fun shortTarget(url: String?): String {
        val u = (url ?: "").trim()
        if (u.isEmpty()) return "the page you are on"
        val path = try { java.net.URI(u).path ?: "" } catch (e: Exception) { "" }
        val segs = path.split('/').filter { it.isNotEmpty() }
        val owner = segs.firstOrNull() ?: ""
        return when {
            CollectJob.isPostUrl(u) -> if (owner.isEmpty() || owner == "permalink.php") "post" else "post on " + owner
            segs.firstOrNull() == "groups" -> "group"
            owner.isEmpty() -> "the page you are on"
            else -> "page " + owner
        }
    }

    private fun batchAsk(here: String) {
        val input = EditText(this).apply {
            hint = "Page, group or post link"
            setText(CollectJob.usableUrl(here) ?: here)
            setTextColor(0xFF000000.toInt())
        }
        AlertDialog.Builder(this)
            .setTitle("Collect comments")
            .setMessage("I will scroll slowly and read the comments - reading only, no posting or reacting.\n" +
                "You are on: " + shortTarget(here) + "\n" +
                "If Facebook asks for a check I stop at once.")
            .setView(android.widget.FrameLayout(this).apply { addView(input) })
            .setPositiveButton("Start") { _, _ ->
                val url = CollectJob.usableUrl(input.text?.toString())
                if (url == null) {
                    AlertDialog.Builder(this)
                        .setTitle("Open the page first")
                        .setMessage(CollectJob.summary(0, 0, "home"))
                        .setPositiveButton("OK", null)
                        .show()
                    return@setPositiveButton
                }
                batchStart(url)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun batchStart(url: String) {
        batchState = "listing"
        batchStopped = "done"
        batchQueue.clear()
        batchRows.clear()
        batchPosts = 0
        batchWhere = ""
        batchKind = ""
        batchWhy = ""
        batchTotal = 0
        batchClicks = 0
        batchTimeCapped = false
        batchProbe = ""
        batchLinks = 0
        batchCounts = ""
        batchPostUrl = ""
        batchFallback = false
        batchWaitMs = 0L
        batchStartLen = -1
        batchMax = CollectJob.clampPosts(CollectJob.DEFAULT_POSTS)
        Log.event(this, "batch-start id=" + launchId + " max=" + batchMax + " url=" + url.take(120))
        showBatchDialog()
        armBatchWatch()
        // If the page is already the one he means, nothing is reloaded: the run starts on the document
        // that is open, with his session exactly as it is. A reload here is what put him on Facebook's
        // black splash screen in 1.13.0.
        web.evaluateJavascript("location.href") { r ->
            val now = (r ?: "").trim('"')
            runOnUiThread {
                if (sameUrl(now, url)) {
                    batchSay("Scrolling the page you are on…")
                    startScrollHere()
                } else {
                    batchSay("Opening the page…")
                    atNav = snap()
                    web.loadUrl(url)
                }
            }
        }
    }

    private fun sameUrl(a: String, b: String): Boolean {
        fun norm(u: String) = u.trim().trimEnd('/').substringBefore('#')
        return norm(a).equals(norm(b), ignoreCase = true)
    }

    /**
     * «ومعرفش يسكرول» (20 December): a group page is not a feed and not a post. It opens on whatever tab
     * it likes, its posts sit under Discussion, and its scroller is often the main column rather than the
     * window. So the page is asked what it is first, the group is named in the dialog, and only then does
     * the scroll start. Selecting the Discussion tab is navigation inside the same group, not an action
     * on anyone's post; nothing is posted, liked or joined either way.
     */
    /**
     * A WebView can hand over a document whose articles are still empty shells: every strategy then
     * finds nothing, correctly, and the run answers "no posts" about a page that plainly has them. So
     * the page is given a moment to become real - an article with text or a reply control - with a
     * ceiling, and the wait is shown instead of running silently.
     */
    private fun startScrollHere() {
        if (batchState.isEmpty()) return
        batchState = "listing"
        armBatchWatch()
        waitForPage(0)
    }

    private fun waitForPage(attempt: Int) {
        if (batchState.isEmpty()) return
        armBatchWatch()
        web.evaluateJavascript(
            "(function(){try{return JSON.stringify(window.__fbcReady?window.__fbcReady():{});}catch(e){return '{}';}})()"
        ) { r ->
            val o = try {
                org.json.JSONObject(org.json.JSONTokener(r ?: "{}").nextValue().toString())
            } catch (e: Exception) { org.json.JSONObject() }
            val ready = o.optInt("ready", 0) == 1
            val consent = o.optInt("consent", 0) == 1
            val maxLen = o.optInt("maxLen", 0)
            val articles = o.optInt("articles", 0)
            runOnUiThread {
                if (batchState.isEmpty()) return@runOnUiThread
                if (batchStartLen < 0) batchStartLen = maxLen
                // A consent or cookie wall with nothing behind it: say so, do not scroll it.
                if (consent && articles == 0) { batchStop("consent"); return@runOnUiThread }
                // The wait is only for a document that has no articles at all. A page that has them is
                // read at once: the 537-comment run had loaded hundreds of comments and still found no
                // reply block, so a slow paint was never the explanation.
                if (articles > 0 || ready || attempt >= CollectJob.WAIT_TRIES) {
                    batchWaitMs = attempt * CollectJob.WAIT_STEP_MS
                    Log.event(this, "batch-ready id=" + launchId + " attempt=" + attempt +
                        " ready=" + ready + " maxLen=" + maxLen + " startLen=" + batchStartLen +
                        " articles=" + o.optInt("articles", 0) + " reply=" + o.optInt("reply", 0) +
                        " body=" + o.optInt("bodyLen", 0))
                    if (!ready) batchSay("The page is still empty - trying to read it as it is…")
                    beginScroll()
                    return@runOnUiThread
                }
                batchSay("Waiting for the page to load… (" + ((attempt + 1) * CollectJob.WAIT_STEP_MS / 1000) +
                    " s · longest text " + maxLen + " characters)")
                web.postDelayed({ waitForPage(attempt + 1) }, CollectJob.WAIT_STEP_MS)
            }
        }
    }

    private fun beginScroll() {
        if (batchState.isEmpty()) return
        batchState = "listing"
        armBatchWatch()
        web.evaluateJavascript(
            "(function(){try{var k=(window.__fbcKind?window.__fbcKind():null)||{};return JSON.stringify(k);}catch(e){return '{}';}})()"
        ) { r ->
            val o = try {
                org.json.JSONObject(org.json.JSONTokener(r ?: "{}").nextValue().toString())
            } catch (e: Exception) { org.json.JSONObject() }
            val kind = o.optString("kind", "")
            val name = o.optString("name", "")
            val why = o.optString("why", "")
            runOnUiThread {
                if (batchState.isEmpty()) return@runOnUiThread
                batchKind = kind
                batchWhy = why
                val label = when (kind) {
                    "group" -> if (name.isEmpty()) "group" else "group: " + name
                    "post" -> "post"
                    "feed" -> "the main feed"
                    "listing" -> "page"
                    else -> "page"
                }
                if (kind == "group") batchWhere = label
                // The dialog says what the page looked like and why, so a run that reads the wrong thing
                // can be told apart from one that is simply slow.
                batchSay(label + " (" + (if (why.isEmpty()) kind else why) + ")" +
                    if (kind == "group") " - choosing the discussion tab…" else " - scrolling…")
                if (kind == "group") {
                    web.evaluateJavascript("(window.__fbcGroupTab ? window.__fbcGroupTab() : 'none')") { _ ->
                        runOnUiThread {
                            if (batchState.isEmpty()) return@runOnUiThread
                            // A moment for the tab's posts to render before the first step.
                            web.postDelayed({ scrollNow() }, 1800L)
                        }
                    }
                } else {
                    scrollNow()
                }
            }
        }
    }

    private fun scrollNow() {
        if (batchState.isEmpty()) return
        batchState = "listing"
        armBatchWatch()
        // A post gets a long plan bounded by the clock; a page keeps its short one.
        val plan = CollectJob.scrollPlan(batchKind)
        val mode = if (batchKind == "post") "post" else "listing"
        web.evaluateJavascript(
            "(window.__fbcAutoScroll ? window.__fbcAutoScroll(" + plan.first + ",\"" + mode + "\"," + plan.second + ") : 'nojs')"
        ) { r ->
            var stop = CollectJob.startFailure(r)
            // On a post the same refusal means "nothing to read here", not "no posts on this page".
            if (stop == "noposts" && batchKind == "post") stop = "nocomments"
            val why = stop
            if (why != null) runOnUiThread { if (batchState.isNotEmpty()) batchStop(why) }
        }
    }

    /**
     * What every closing dialog says, whatever path ran: which post was read, how much of it, which
     * strategy found the comments, and which path the run took. A low count has to explain itself.
     */
    private fun reportLines(): String {
        val sb = StringBuilder()
        sb.append("\n\nPost read: ")
        sb.append(if (batchPostUrl.isEmpty() || !CollectJob.isPostUrl(batchPostUrl)) "post on screen (no link)" else batchPostUrl)
        if (batchTotal > 0) sb.append("\nRead ").append(batchRows.size).append(" of ").append(batchTotal)
        else if (batchRows.isNotEmpty()) sb.append("\nRead ").append(batchRows.size)
        sb.append("\nStrategies: ").append(if (batchCounts.isEmpty()) "-" else batchCounts)
        sb.append("\n").append(pathLine())
        return sb.toString()
    }

    /** Which path ran, why, and what it found - the line that makes the next failure self-explaining. */
    private fun pathLine(): String =
        "Route: " + (if (batchKind.isEmpty()) "?" else batchKind) +
            " (" + (if (batchWhy.isEmpty()) "-" else batchWhy) + ")" +
            " · post links: " + batchLinks +
            (if (batchFallback) " · fallback:on-screen" else "") +
            " · waited " + (batchWaitMs / 1000) + " s" +
            " · text at start: " + (if (batchStartLen < 0) "?" else batchStartLen.toString()) + " characters"

    private fun showBatchDialog() {
        try { batchDlg?.dismiss() } catch (_: Exception) {}
        // The body scrolls and the button stays put: a long message used to push "Stop" off the screen.
        val tv = TextView(this).apply {
            setPadding(48, 32, 48, 32)
            textSize = 17f
            setTextColor(0xFF000000.toInt())
            text = "Opening the page…"
        }
        val sv = ScrollView(this).apply { addView(tv) }
        batchMsgView = tv
        batchDlg = AlertDialog.Builder(this)
            .setTitle("Collecting comments")
            .setView(sv)
            .setNegativeButton("Stop") { _, _ -> batchStop("him") }
            .setCancelable(false)
            .create()
        batchDlg?.show()
        // Cap the body so the button is always on screen.
        try {
            val h = (resources.displayMetrics.heightPixels * 0.38).toInt()
            sv.layoutParams = sv.layoutParams.apply { height = h }
        } catch (_: Exception) {}
    }

    private fun batchSay(msg: String) {
        try { batchMsgView?.text = msg } catch (_: Exception) {}
    }

    /** Every page load during a run comes through here, so the run can never wander off. */
    private fun batchOnFinished(url: String?) {
        when (batchState) {
            "listing" -> {
                if (!Cfg.isFacebook(url)) { batchStop("left"); return }
                batchSay("Opening the page… then scrolling slowly")
                startScrollHere()
            }
            "post" -> {
                if (!Cfg.isFacebook(url)) { batchOpenNext(); return }
                // A post opened from a listing is read exactly like a post he opened himself: it is given
                // time, scrolled, and its "view more comments" pressed before anything is counted. A
                // second and a half with no clicks is what answered "1 comment" on a post with four.
                web.postDelayed({
                    if (batchState != "post") return@postDelayed
                    startPostScroll()
                }, 1200)
            }
        }
    }

    private fun startPostScroll() {
        if (batchState != "post") return
        val plan = CollectJob.postReadPlan()
        armBatchWatch()
        web.evaluateJavascript(
            "(window.__fbcAutoScroll ? window.__fbcAutoScroll(" + plan.first + ",\"post\"," + plan.second + ") : 'nojs')"
        ) { r ->
            val stop = CollectJob.startFailure(r)
            // If the page will not scroll, read what is on it rather than nothing.
            if (stop != null) runOnUiThread { if (batchState == "post") collectNow() }
        }
    }

    private fun collectNow() {
        if (batchState != "post") return
        batchSay("Reading the comments…")
        armBatchWatch()
        web.evaluateJavascript("(window.__fbcCollect ? window.__fbcCollect(0) : 'nojs')", null)
    }

    private fun onBatchScroll(state: String, n: Int, why: String) {
        if (batchState.isEmpty()) return
        when (CollectJob.onScroll(state, batchState == "listing")) {
            CollectJob.Next.STOP_CHALLENGE -> batchStop("challenge")
            CollectJob.Next.SCROLL_DONE -> {
                batchTotal = CollectJob.reportedTotal(why)
                batchClicks = CollectJob.reportedClicks(why)
                // Inside a post the scroll is done: read it now, wherever the run came from.
                if (batchState == "post") { collectNow(); return }
                // He opened a post: the post is already here. Looking for post links on it was what
                // answered «ملقتش بوستات» over a thread full of comments.
                if (batchKind == "post") {
                    batchState = "post"
                    batchSay("Reading the post's comments…")
                    armBatchWatch()
                    web.evaluateJavascript("(window.__fbcCollect ? window.__fbcCollect(0) : 'nojs')", null)
                    return
                }
                batchSay("Picking up posts…")
                web.evaluateJavascript("(window.__fbcPostLinks ? JSON.stringify(window.__fbcPostLinks(" + batchMax + ")) : '[]')") { r ->
                    runOnUiThread {
                        val arr = try {
                            org.json.JSONArray(r?.let { org.json.JSONTokener(it).nextValue().toString() } ?: "[]")
                        } catch (e: Exception) { org.json.JSONArray() }
                        batchQueue.clear()
                        for (i in 0 until arr.length()) {
                            val u = arr.optString(i, "")
                            if (u.isNotEmpty()) batchQueue.add(u)
                        }
                        batchLinks = batchQueue.size
                        Log.event(this, "batch-links id=" + launchId + " n=" + batchLinks +
                            " kind=" + batchKind + " why=" + batchWhy)
                        // No permalink: do not guess which block on screen is a post. Say so, with
                        // the page's shape in numbers, and let him open the post himself.
                        if (batchQueue.isEmpty() && batchPosts == 0) {
                            web.evaluateJavascript("(window.__fbcLinkProbe ? JSON.stringify(window.__fbcLinkProbe()) : '')") { p ->
                                runOnUiThread {
                                    if (batchState.isEmpty()) return@runOnUiThread
                                    batchProbe = "Link probe: " + (p ?: "").trim('"').replace("\\\"", "")
                                    batchStop("openpost")
                                }
                            }
                            return@runOnUiThread
                        }
                        batchOpenNext()
                    }
                }
            }
            // The clock ran out. What is loaded is still read before the run says how much of how many.
            CollectJob.Next.STOP_TIME -> {
                batchTotal = CollectJob.reportedTotal(why)
                batchClicks = CollectJob.reportedClicks(why)
                batchTimeCapped = true
                if (batchState == "post") { collectNow(); return }
                if (batchKind == "post") {
                    batchState = "post"
                    batchSay("Out of time - reading what has loaded…")
                    armBatchWatch()
                    web.evaluateJavascript("(window.__fbcCollect ? window.__fbcCollect(0) : 'nojs')", null)
                } else {
                    batchStop("timecap")
                }
            }
            CollectJob.Next.STOP_NOSCROLL -> batchStop("noscroll")
            CollectJob.Next.STOP_LOGIN -> batchStop("login")
            // The page says which rung of the ladder moved it, how much the document has grown, and
            // which step this is - the three numbers that say whether a run is working or stuck.
            // On a listing the number is posts, inside a post it is comments: saying the wrong one made a
            // working group run look broken.
            CollectJob.Next.STEP -> batchSay(
                when {
                    batchState != "listing" -> "Loading comments… (" + n + " comments visible · scroll: " + why + ")"
                    batchKind == "post" -> "Scrolling the comments (" + batchWhy + ")… (" + n + " comments visible · " + why + ")"
                    else -> "Scrolling " + (if (batchWhere.isEmpty()) "the page" else batchWhere) +
                        " (" + batchWhy + ")… (" + n + " posts visible · " + why + ")"
                }
            )
            CollectJob.Next.IGNORE -> {}
        }
    }

    private fun batchOpenNext() {
        if (batchState.isEmpty()) return
        if (batchQueue.isEmpty() || batchPosts >= batchMax) { batchFinish(); return }
        val next = batchQueue.removeFirst()
        // The first post follows the scroll straight away; every one after it waits a drawn 40-90 s, so
        // five posts are never opened at one rhythm. The watchdog is off while it waits - the wait is
        // the plan, not a stuck page.
        if (batchPosts == 0) { batchOpenPost(next); return }
        val wait = CollectJob.pauseMs(Math.random())
        batchState = "wait"
        disarmBatchWatch()
        batchSay("Waiting " + Math.round(wait / 1000.0) + " s before the next post (" + (batchPosts + 1) + " of " + batchMax + ")")
        web.postDelayed({
            if (batchState == "wait") batchOpenPost(next)
        }, wait)
    }

    private fun batchOpenPost(url: String) {
        batchState = "post"
        batchPostUrl = url
        batchSay("Opening post " + (batchPosts + 1) + " of " + batchMax + "…")
        atNav = snap()
        armBatchWatch()
        web.loadUrl(url)
    }

    /** One post's report: its comments become rows, exactly as they were read. */
    private fun onPostCollected(json: String) {
        val o = try { org.json.JSONObject(json) } catch (e: Exception) { null }
        val url = web.url ?: ""
        var added = 0
        val cs = o?.optJSONArray("comments")
        if (cs != null) {
            for (i in 0 until cs.length()) {
                val c = cs.optJSONObject(i) ?: continue
                val text = c.optString("t", "")
                if (text.isEmpty()) continue
                // The link column says what it points at: a post permalink, or the page the post was
                // read on. It used to write a page address under a post header.
                val src = when {
                    CollectJob.isPostUrl(url) -> "post"
                    batchKind == "post" -> "page (post on screen)"
                    else -> "page"
                }
                batchRows.add(RawComment(url, c.optString("a", ""), c.optString("w", ""), text, src,
                    c.optBoolean("r", false)))
                added++
            }
        }
        if (o == null || o.has("error")) batchStopped = "error"
        // When a post with hundreds of comments reads as zero, the shape of the page travels with it -
        // counts and flags only, never a word a person wrote.
        batchCounts = o?.optString("counts", "") ?: ""
        val probe = o?.optJSONObject("probe")
        if (probe != null && added == 0) {
            batchProbe = "Page shape: " + probe.optInt("articles", 0) + " article (" +
                probe.optInt("nested", 0) + " nested) · reply blocks: " + probe.optInt("blocks", 0) +
                " · deepest nesting: " + probe.optInt("depth", 0) +
                " · with label: " + probe.optInt("labels", 0) +
                " · with digits: " + probe.optInt("digits", 0) +
                " · phone-shaped: " + probe.optInt("phone", 0) +
                " · longest block: " + probe.optInt("len", 0) + " characters" +
                " · longest article: " + probe.optInt("artLen", 0) + " characters" +
                " · scope: " + (o?.optString("scope", "") ?: "") + " " + probe.optString("scopeTag", "") +
                " (" + probe.optInt("scopeLen", 0) + " characters)" +
                " · reply word: " + probe.optInt("replyWords", 0) + " [" + probe.optString("replyTags", "") + "]" +
                " · article lengths: " + probe.optString("artLens", "") +
                " · post counter: " + probe.optInt("total", 0) +
                (if (probe.optString("roles", "").isEmpty()) "" else " · " + probe.optString("roles", ""))
        }
        batchPosts++
        Log.event(this, "batch-post id=" + launchId + " n=" + added + " total=" + batchRows.size)
        batchOpenNext()
    }

    private fun armBatchWatch() {
        try { web.removeCallbacks(batchWatch) } catch (_: Exception) {}
        try { web.postDelayed(batchWatch, 45_000L) } catch (_: Exception) {}
    }

    private fun disarmBatchWatch() {
        try { web.removeCallbacks(batchWatch) } catch (_: Exception) {}
    }

    private fun batchStop(why: String) {
        if (batchState.isEmpty()) return
        batchState = ""
        batchStopped = why
        disarmBatchWatch()
        try { web.evaluateJavascript("window.__fbcAutoScrollStop&&window.__fbcAutoScrollStop()", null) } catch (_: Exception) {}
        try { batchDlg?.dismiss() } catch (_: Exception) {}
        batchDlg = null
        Log.event(this, "batch-stop id=" + launchId + " why=" + why + " posts=" + batchPosts +
            " rows=" + batchRows.size + " kind=" + batchKind + " whyKind=" + batchWhy + " links=" + batchLinks)
        if (why == "challenge") {
            AlertDialog.Builder(this)
                .setTitle("Stopped")
                .setMessage("Facebook asked for a check or warned. I stopped at once and will not try again.\n\nCollected before that: " +
                    batchRows.size + " comments from " + batchPosts + " posts.")
                .setPositiveButton("Export what was collected") { _, _ -> exportRaw() }
                .setNegativeButton("Close", null)
                .show()
            return
        }
        if (why == "openpost") {
            AlertDialog.Builder(this)
                .setTitle("Open the post itself")
                .setMessage(CollectJob.summary(0, 0, why) + "\n\n" + batchProbe)
                .setPositiveButton("OK", null)
                .show()
            return
        }
        if (batchRows.isNotEmpty()) exportRaw()
        else Toast.makeText(this, CollectJob.summary(batchPosts, 0, why, batchWhere, batchTotal),
            Toast.LENGTH_LONG).show()
    }

    private fun batchFinish() {
        if (batchState.isEmpty()) return
        batchState = ""
        batchStopped = "done"
        disarmBatchWatch()
        try { batchDlg?.dismiss() } catch (_: Exception) {}
        batchDlg = null
        Log.event(this, "batch-done id=" + launchId + " posts=" + batchPosts + " rows=" + batchRows.size +
            " kind=" + batchKind + " whyKind=" + batchWhy + " links=" + batchLinks)
        Log.event(this, "batch-detail id=" + launchId + " total=" + batchTotal + " fallback=" + batchFallback +
            reportLines().replace("\n", " "))
        if (batchRows.isEmpty()) {
            AlertDialog.Builder(this)
                .setTitle("No comments")
                .setMessage(CollectJob.summary(batchPosts, 0,
                    if (batchTimeCapped) "timecap" else if (batchKind == "post") "nocomments" else "noposts",
                    batchWhere, batchTotal) +
                    (if (batchProbe.isEmpty()) "" else "\n" + batchProbe) +
                    "\n(full details are in the app log)")
                .setPositiveButton("Close", null)
                .show()
            return
        }
        exportRaw()
    }

    /** Comments and replies counted apart: a reply is a row inside a row, not a comment. */
    private fun countsLine(): String {
        val replies = batchRows.count { it.reply }
        val comments = batchRows.size - replies
        return "The file has $comments comments and $replies replies (total " + batchRows.size + ")."
    }

    /** The raw export: every comment as it was read, no filtering of any kind. */
    private fun exportRaw() {
        try {
            val f = java.io.File(cacheDir, "facetop-comments-raw.csv")
            f.writeText(CollectJob.csv(batchRows), Charsets.UTF_8)
            val uri = androidx.core.content.FileProvider.getUriForFile(this, packageName + ".log", f)
            val i = Intent(Intent.ACTION_SEND).apply {
                type = "text/csv"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            AlertDialog.Builder(this)
                .setTitle("Done")
                .setMessage(CollectJob.summary(batchPosts, batchRows.size, batchStopped, batchWhere, batchTotal) +
                    "\n" + countsLine() +
                    (if (batchTotal > 0) "\nRead " + batchRows.size + " of " + batchTotal else "") +
                    (if (batchFallback) "\nCollected from the post on screen - for the exact set, open the post itself and run the collector from there" else "") +
                    "\n(full details are in the app log)")
                .setPositiveButton("Send the file") { _, _ -> startActivity(Intent.createChooser(i, "Send the comments file")) }
                .setNegativeButton("Close", null)
                .show()
        } catch (e: Exception) {
            Toast.makeText(this, "Can't export the file", Toast.LENGTH_SHORT).show()
        }
    }

    /** A CSV Excel opens without arguing: UTF-8 with a BOM, prices first, the comment beside them. */
    private fun exportCollect(o: org.json.JSONObject) {
        try {
            val f = java.io.File(cacheDir, "facetop-comments.csv")
            val prices = o.optJSONArray("prices") ?: org.json.JSONArray()
            f.outputStream().bufferedWriter(Charsets.UTF_8).use { w ->
                w.write("Price,Unit,Area,Commenter,Comment\n")
                for (i in 0 until prices.length()) {
                    val p = prices.optJSONObject(i) ?: continue
                    w.write(csv(p.optString("v")) + "," + csv(p.optString("u")) + "," + csv(p.optString("r")) +
                        "," + csv(p.optString("a")) + "," + csv(p.optString("src")) + "\n")
                }
            }
            val uri = androidx.core.content.FileProvider.getUriForFile(this, packageName + ".log", f)
            val i = Intent(Intent.ACTION_SEND).apply {
                type = "text/csv"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(i, "Send the comments file"))
        } catch (e: Exception) {
            Toast.makeText(this, "Can't export the file", Toast.LENGTH_SHORT).show()
        }
    }

    private fun csv(s: String?): String {
        val v = (s ?: "").replace("\"", "\"\"").replace("\n", " ")
        return "\"" + v + "\""
    }

    /**
     * «تشخيص الجمع»: the numbers the collector's page can report about itself, as plain text he can
     * copy. Counts and flags only - never a word a person wrote.
     */
    private fun runLinkProbe() {
        val js = "(function(){try{" +
            "if(!window.__fbcLinkProbe)return JSON.stringify({error:'no-probe'});" +
            "return JSON.stringify(window.__fbcLinkProbe());" +
            "}catch(e){return JSON.stringify({error:String(e).slice(0,120)});}})()"
        try {
            web.evaluateJavascript(js) { r ->
                val text = try {
                    org.json.JSONTokener(r ?: "\"\"").nextValue().toString()
                } catch (e: Exception) { r ?: "" }
                runOnUiThread { showProbe(text) }
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Can't run the diagnostics now", Toast.LENGTH_SHORT).show()
        }
    }

    private fun showProbe(json: String) {
        val pretty = if (json == "{\"error\":\"no-probe\"}") {
            "The function __fbcLinkProbe is not in this build."
        } else {
            json.replace(",\"", ",\n\"").replace("{\"", "{\n\"")
        }
        val tv = TextView(this).apply {
            text = pretty
            textSize = 13f
            setTextColor(0xFF000000.toInt())
            setPadding(36, 28, 36, 28)
            setTextIsSelectable(true)
            typeface = android.graphics.Typeface.MONOSPACE
        }
        val sv = ScrollView(this).apply { addView(tv) }
        val dlg = AlertDialog.Builder(this)
            .setTitle("Collection diagnostics")
            .setView(sv)
            .setPositiveButton("Copy") { _, _ ->
                try {
                    val cm = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    cm.setPrimaryClip(android.content.ClipData.newPlainText("facetop", pretty))
                    Toast.makeText(this, "Copied", Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this, "Can't copy", Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton("Close", null)
            .create()
        dlg.show()
        try {
            val h = (resources.displayMetrics.heightPixels * 0.5).toInt()
            sv.layoutParams = sv.layoutParams.apply { height = h }
        } catch (_: Exception) {}
    }

    /** Hand him the app's own log file, so a kill that left nothing in the report can still be read. */
    private fun shareLog() {
        try {
            val f = Log.file(this)
            if (!f.exists() || f.length() == 0L) {
                Toast.makeText(this, "No log yet", Toast.LENGTH_SHORT).show()
                return
            }
            val uri = androidx.core.content.FileProvider.getUriForFile(this, packageName + ".log", f)
            val i = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, "Face Two log")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(i, "Share the log"))
        } catch (e: Exception) {
            Toast.makeText(this, "Can't share the log", Toast.LENGTH_SHORT).show()
        }
    }

    private fun copyReport() {
        val others = synchronized(otherHosts) { otherHosts.toList().sorted() }
        val hostBit = "hosts=${others.size}[" + others.take(5).joinToString(",") + "] reqs=${reqN.get()} " +
            "dl=${DownloadService.stats()} "
        val info = packageManager.getPackageInfo(packageName, 0)
        val docAge = if (lastFinishAt == 0L) -1L else android.os.SystemClock.elapsedRealtime() - lastFinishAt
        val open = (loadN - finN).coerceAtLeast(0)
        val since = if (lastDocReqAt == 0L) -1L else android.os.SystemClock.elapsedRealtime() - lastDocReqAt
        val reqsSince = reqN.get() - reqsAtLastDoc
        val stall = if (open > 0 && since > 8000) 1 else 0
        val here = web.url ?: ""
        val hereHost = hostOf(here)
        val herePath = here.substringAfter(hereHost, "").substringBefore('?').take(24)
        val resumeBit = "url=$hereHost$herePath pause=$pauseHost resume=$resumeHost " +
            "resume[arm=$resumeArmN fire=$resumeFireN dead=$resumeDeadN reload=$resumeReloadN] " +
            "shim[open=$shimOpenN back=$shimBackN] " +
            "surf[check=$surfaceCheckN black=$surfaceBlackN fix=$surfaceFixN layer=$surfaceLayerN skip=$surfaceSkipN st=$surfaceState " +
            "atResume:$resumeSurf now:att=${if (web.isAttachedToWindow) 1 else 0} vis=${web.visibility} " +
            "layer=${web.layerType} focus=${if (web.hasWindowFocus()) 1 else 0} " +
            "shown=${if (web.isShown) 1 else 0} winVis=${window.decorView.visibility}] "
        val base = "Face Two report ${info.versionName} (vc${info.longVersionCode}): $resumeBit back=$returnMode proc=$procId " +
            "life[create=$createN rend=$rendN bg=$bgN fsGone=$fullscreenLossN load=$loadN fin=$finN commit=$commitN docs=$docSeenN docAge=${docAge}ms " +
            "reloads[m$reloadMenuN,p$reloadPanelN,r$reloadResumeN,s$reloadSettingsN,n$reloadNowN] auto=$autoRefreshN home=$homeN " +
            "panel=$panelAtResume dialog=$dialogN/$dialogKind] " +
            "docreq[req=$docReqN same=$sameReqN cls=$reqClass m=$reqMethod g=$reqGesture r=$reqRedirect cache=$docReqCache httpErr=$httpErrN trim=$trimLevel/$trimN open=$open since=${since}ms reqsSince=$reqsSince stall=$stall] " +
            "hist[n=$histN reload=$histReload cls=$histClass idx=$histIdx size=$histSize dir=$histDir] " +
            "pg[js=$pageJsN bye=$byePhN/$byeUlN/$byeBuN frz=$frzN/$rsN jsr=guard/$jsrState/$jsrN hist=hp$hpN/hr$hrN/hb$hbN/hg$hgN/hf$hfN] " +
            "at[pause=$atPause resume=$atResume nav=$atNav] " +
            "tap[swallow=" + ((web as? FbWebView)?.swallowed ?: 0) + " vnav=" + videoTapN + "] batt=" + (if (keepAlive) 1 else 0) + " shell[" + (if (shellOn) "on" else "off") + " tab=$shellTab taps=$tabN] fab[off] restore=$restoreState cold[$coldMode] log[n=" + Log.lineCount(this) + "] cc[" + lastCollect + "] blk=${blockedN.get()} menu[inset=${menuInsetDp}dp src=$menuSrc] pl[src=$layerSrc] " +
            "dl[mux=${DownloadService.lastMux} verify=${DownloadService.lastVerify} saved=${DownloadService.lastSaved}] dlwhy[$lastDlWhy] " + hostBit +
            "videos=${Sniffer.allVideos().size} manifests=${Manifests.count()} " +
            "matched=${Sniffer.allVideos().take(4).count { Manifests.findFor(Manifests.pathOf(it.url)) != null }} " +
            "progressive=${Sniffer.allVideos().count { it.progressive }} audioSeen=${Sniffer.audioCount()} codecs[${Manifests.codecSummary()}] pick[$lastPick]"
        val probe = "(function(){try{return (window.__fbcMeasure?window.__fbcMeasure():'no-measure')" +
            "+' live[host='+location.host+' path='+location.pathname.slice(0,20)" +
            "+' realvis='+((window.__fbcVis&&window.__fbcVis().state)||'-')" +
            "+' rs='+document.readyState+' y='+Math.round(window.scrollY||0)" +
            "+' sh='+Math.round(document.documentElement.scrollHeight||0)+' ih='+window.innerHeight" +
            "+' fbc='+(window.__fbc5?1:0)+' vids='+document.querySelectorAll('video').length+']'}" +
            "catch(e){return 'probe-failed'}})()"
        web.evaluateJavascript(probe) { res ->
            val r = base + " textzoomNow=${web.settings.textZoom} page[" + (res ?: "").trim('"') + "]"
            val cm = getSystemService(android.content.ClipboardManager::class.java)
            cm.setPrimaryClip(android.content.ClipData.newPlainText("r", r))
            Toast.makeText(this, "Copied: $r", Toast.LENGTH_LONG).show()
        }
    }

    private fun showGroup(g: Manifests.Group, onScreen: Double) {
        val audio = g.reps.filter { it.kind == "a" && Manifests.audioOk(it.codec) }.maxByOrNull { it.bw }
        // Order: AVC/HEVC first, then VP9, then AV1. AV1 is last because the phone decodes it in
        // software only, and first choice should always be the rendition that plays natively.
        fun rank(c: String): Int = when {
            Manifests.isVp9(c) -> 1
            Manifests.isAv1(c) -> 2
            else -> 0
        }
        val opts = g.reps.filter {
            (it.kind == "v" && (Manifests.videoOk(it.codec) || Manifests.isVp9(it.codec) || Manifests.isAv1(it.codec))) ||
                it.kind == "p"
        }.sortedWith(compareBy({ it.kind != "v" }, { rank(it.codec) }, { -it.bw }))
        val skipped = g.reps.filter {
            it.kind == "v" && !Manifests.videoOk(it.codec) && !Manifests.isVp9(it.codec) && !Manifests.isAv1(it.codec)
        }
        if (opts.isEmpty() || (opts.all { it.kind == "v" } && audio == null)) {
            // Name the codec that was actually skipped. The old text printed a hardcoded «مثلاً VP9»,
            // and on this reel the skipped streams were AV1, not VP9 - his phone decodes VP9 fine, and
            // the dialog sent him looking for the wrong problem.
            val fam = skipped.map { it.codec.substringBefore('.').ifEmpty { "?" } }.distinct().take(3).joinToString("/")
            val why = if (opts.isEmpty()) "The video is only offered in a format the app can't use ($fam, ${skipped.size} qualities)"
            else "No AAC audio in the list"
            lastDlWhy = "codec=" + (fam.ifEmpty { "?" }) + " skipped=" + skipped.size +
                " audio=" + (if (audio == null) "none" else "aac") + " groups=" + Manifests.groupsFor(
                    Manifests.pathOf(g.reps.firstOrNull()?.url ?: "")).size
            AlertDialog.Builder(this)
                .setTitle("Can't download")
                .setMessage("$why. I won't download a broken file. Tap Report and send it.")
                .setPositiveButton("Report") { _, _ -> copyReport() }
                .setNegativeButton("Cancel", null)
                .show()
            return
        }
        val labels = opts.map { r ->
            val q = r.label.ifEmpty { "?" }
            val c = r.codec.substringBefore('.').ifEmpty { "?" }
            if (r.kind == "p") "$q - video+audio" else "$q – $c – ${r.bw / 1000} kbps"
        } + compressLabel()

        fun download(r: Manifests.Rep, mode: String) {
            val height = Quality.height(r)
            val bytes = Quality.estimatedBytes(r, audio, g.dur)
            lastPick = lastPick.substringBefore(" quality=") + " quality=${if (height > 0) "${height}p" else "unknown"}" +
                " qMode=$mode estSourceBytes=${bytes ?: "unknown"}"
            startDownload("video", r.url, if (r.kind == "v") audio?.url else null, r.codec)
        }

        val lowest = Quality.lowestMatched(opts, audio, g.dur, onScreen)
        val dialog = AlertDialog.Builder(this)
            .setTitle("Choose the quality")
            .setItems(labels.toTypedArray()) { _, i ->
                if (i == opts.size) { compressNext = !compressNext; showGroup(g, onScreen); return@setItems }
                download(opts[i], "manual")
            }
            .setNegativeButton("Cancel", null)
        if (lowest != null) dialog.setPositiveButton("Download the lowest (${Quality.height(lowest)}p)") { _, _ ->
            download(lowest, "lowest")
        }
        dialog.show()
    }

    private fun showSniffed(vids: List<Sniffer.Item>) {
        val now = System.currentTimeMillis()
        val labels = vids.map {
            val q = if (it.height > 0) "${it.height}p" else "unknown quality"
            val kind = if (it.progressive) "video+audio" else "video without audio"
            "$q • $kind • ${(now - it.time) / 1000} s ago"
        } + compressLabel()

        AlertDialog.Builder(this)
            .setTitle("Choose the quality (what the playback offered)")
            .setItems(labels.toTypedArray()) { _, i ->
                if (i == vids.size) { compressNext = !compressNext; showSniffed(vids); return@setItems }
                val v = vids[i]
                val a: Sniffer.Item? = null
                if (!v.progressive && a == null) {
                    Toast.makeText(this, "No audio was captured; the video will be saved without sound", Toast.LENGTH_LONG).show()
                }
                startDownload("video", v.url, a?.url)
            }
            .setNeutralButton("Clear the list") { _, _ -> Sniffer.clear() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    /** The last row of every quality list: compress this one download. On unless he unticks it. */
    private fun compressLabel() = if (compressNext)
        "☑ Compress the file after download (smaller)" else "☐ Compress the file after download (smaller)"

    private fun startDownload(kind: String, v: String, a: String?, vc: String = "") {
        // Asked for here, the moment a notification is actually wanted, and never at launch.
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            try { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1) } catch (_: Exception) {}
        }
        // One download at a time, refused here so the running one is never disturbed.
        if (DownloadService.isBusy()) {
            Toast.makeText(this, "A download is running, wait for it to finish", Toast.LENGTH_SHORT).show()
            return
        }
        val i = Intent(this, DownloadService::class.java)
            .putExtra("kind", kind).putExtra("v", v).putExtra("a", a).putExtra("vc", vc)
            .putExtra("cmp", compressNext && kind == "video")
        startForegroundService(i)
        Toast.makeText(this, "Download started, follow it in the notifications", Toast.LENGTH_SHORT).show()
    }

    /** Grab what is on screen as the app leaves, for the curtain on the way back. */
    private fun captureCurtain() {
        if (customView != null) return
        val v = web
        if (v.width <= 0 || v.height <= 0) return
        try {
            val bmp = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
            val loc = IntArray(2)
            v.getLocationInWindow(loc)
            val src = android.graphics.Rect(loc[0], loc[1], loc[0] + v.width, loc[1] + v.height)
            android.view.PixelCopy.request(window, src, bmp, { result ->
                if (result == android.view.PixelCopy.SUCCESS) {
                    curtainShot?.recycle()
                    curtainShot = bmp
                } else {
                    bmp.recycle()
                }
            }, android.os.Handler(android.os.Looper.getMainLooper()))
        } catch (_: Exception) { }
    }

    /** Show the last frame if a document started right after he came back, which is when it goes dark. */
    private fun maybeCurtain() {
        if (!resumed || curtain != null) return
        if (android.os.SystemClock.elapsedRealtime() - resumedAt > 900) return
        val shot = curtainShot ?: return
        try {
            val iv = android.widget.ImageView(this).apply {
                setImageBitmap(shot)
                scaleType = android.widget.ImageView.ScaleType.FIT_XY
                setOnTouchListener { _, _ -> hideCurtain(); false }
            }
            frame.addView(iv, android.widget.FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            curtain = iv
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ hideCurtain() }, 1200)
        } catch (_: Exception) { }
    }

    private fun hideCurtain() {
        val c = curtain ?: return
        curtain = null
        try { c.setImageDrawable(null); frame.removeView(c) } catch (_: Exception) {}
    }

    /** load/fin/document age right now, for the report's `at[...]` snapshot. */
    private fun snap(): String {
        val age = if (lastFinishAt == 0L) -1L else android.os.SystemClock.elapsedRealtime() - lastFinishAt
        return "$loadN/$finN/${age}ms"
    }

    /**
     * Answers a page's permission request with only the resources the app is actually allowed to
     * use. A grant is per resource: a page that asks for camera and microphone gets whichever of the
     * two he allowed, and a refusal on both is a plain deny, which is what the page expects.
     */
    private fun grantMedia(request: PermissionRequest) {
        val ok = ArrayList<String>()
        for (r in request.resources) when (r) {
            PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) ok.add(r)
            PermissionRequest.RESOURCE_AUDIO_CAPTURE ->
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) ok.add(r)
        }
        if (ok.isEmpty()) request.deny() else request.grant(ok.toTypedArray())
    }

    // The answer to the Android permission dialog a page's camera/microphone request opened.
    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        if (code != REQ_MEDIA) return
        val r = pendingPerm ?: return
        pendingPerm = null
        grantMedia(r)
    }

    // The system picker's answer for a page's file input. A cancel, or a picker that returns nothing,
    // is answered with null: the page gets its answer either way.
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        if (code == REQ_FILE) {
            val cb = fileCb
            fileCb = null
            cb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data))
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(code, result, data)
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        resumedAt = android.os.SystemClock.elapsedRealtime()
        // If the renderer was lost while stopped, resume the replacement, not the dead view.
        val u = pendingRebuildUrl
        if (u != null) { pendingRebuildUrl = null; rebuildWeb(u) }
        try { web.onResume() } catch (_: Exception) {}
        // onPause pauses this WebView's JavaScript timers; onResume is meant to resume them, and when
        // it does not the page sits there with its timers dead - the "it goes stale, I have to
        // refresh" case. resumeTimers() is the explicit call for that and costs nothing when they are
        // already running.
        try { web.resumeTimers() } catch (_: Exception) {}
        // Back from another app: if the phone has a network, the page is told so. Facebook's socket
        // was dropped while the app was in the background - not by us, the page is never paused
        // (see onPause) - and its own monitor answers that with "You are currently offline". The
        // page is nudged to retry, and that one banner is hidden, only while a network really is up.
        if (onlineNow()) {
            try { web.evaluateJavascript("window.__fbcOnline&&window.__fbcOnline()", null) } catch (_: Exception) {}
            try {
                web.postDelayed({
                    try { if (onlineNow()) web.evaluateJavascript("window.__fbcOnline&&window.__fbcOnline()", null) } catch (_: Exception) {}
                }, 1200L)
            } catch (_: Exception) {}
        }
        // Nothing system-level is opened from here any more. His 2026-12-25 instruction: no screen
        // may appear on its own. The battery exemption is the menu's "Keep alive (battery)" entry and
        // only runs when he taps it.
        if (u != null) return
        atResume = snap()
        resumeHost = hostOf(web.url)
        resumeSurf = "att=${if (web.isAttachedToWindow) 1 else 0} vis=${web.visibility} " +
            "layer=${web.layerType} focus=${if (web.hasWindowFocus()) 1 else 0} shown=${if (web.isShown) 1 else 0}"
        // A resumed WebView can come back with a surface nobody asked to redraw. Asking is free when
        // it is already drawing; the pixel check below is what decides whether asking was enough.
        try { web.invalidate() } catch (_: Exception) {}
        // A curtain left over from a document start is a bitmap over the whole page: black if that
        // bitmap was black. Nothing else on this path can hide the page.
        hideCurtain()
        // Back from another app, not a permission dialog flicker: arm the one resume restore.
        val bgAtMs = sp.getLong("bgAt", 0L)
        val awayMs = if (bgAtMs > 0) System.currentTimeMillis() - bgAtMs else 0L
        // Auto refresh, softly: he asked for the feed to update by itself and for the posts to stay
        // («يفضلوا فى الكاش»), and earlier for it not to jump back to the top of the feed. Both hold
        // because the page is never reloaded - clean.js clicks Facebook's own "new posts" control, and
        // only on the feed, only at the top of it, at most once every five minutes. Ten minutes away
        // is the floor: coming back from a quick look at WhatsApp is not a reason to fetch anything.
        if (!loadingNow && Cfg.isFacebook(web.url)) {
            // One refresh a day, and one light one on a long return: one switch, one mechanism.
            val on = sp.getBoolean("auto", true)
            val day = System.currentTimeMillis() / 86400000L
            val daily = on && sp.getLong("autoDay", 0L) != day
            val back = on && awayMs >= 10 * 60 * 1000L
            if (daily || back) {
                if (daily) sp.edit().putLong("autoDay", day).apply()
                autoRefreshN++
                try { web.evaluateJavascript("window.__fbcSoftRefresh&&window.__fbcSoftRefresh()", null) } catch (_: Exception) {}
            }
        }
        if (awayMs in 1500L..(30 * 60 * 1000L)) {
            armResumeRestore()
            probeAlive()
            // Give the window a moment to be drawn before judging it - but not on a cold return. A
            // cold return is a fresh load: at 600 ms the page has usually painted nothing, and an
            // unpainted page is indistinguishable from a dead surface to a pixel test. Judging it then
            // fired both recoveries against a page that was only slow (his 1.8.9 report: back=cold,
            // black=2, fix=1, layer=1).
            if (returnMode != "cold") web.postDelayed({ checkSurface(0) }, 600)
        }
        // Coming back to the app is the moment a lost connection is most likely back. If the error
        // panel is up, try once - no permission needed, and no retry loop: the panel only returns if
        // the page still cannot be reached. The panel is not hidden here: onPageStarted hides it, so a
        // navigation that never starts cannot leave a hidden panel over a page that never came back.
        panelAtResume = if (errPanel?.visibility == View.VISIBLE) 1 else 0
        val nowMs = android.os.SystemClock.elapsedRealtime()
        if (panelAtResume == 1 && !loadingNow && nowMs - lastRetryAt > 5000) {
            lastRetryAt = nowMs
            reloadResumeN++
            atNav = snap()
            web.reload()
        }
    }

    /** True when the system reports a usable network right now. False on any doubt. */
    /**
     * The page-scale levels. 100 is the default and it means the layout is exactly as wide as the
     * screen - which is what he asked for on 2026-12-22 («ظبط العرض»): no factor that makes the
     * page's inner width differ from the screen. The two smaller levels are there for whoever wants
     * a narrower page.
     */
    private val PZ_LEVELS = intArrayOf(100, 95, 90)

    /** The stored page scale, always one of the three levels. */
    private fun pzLevel(): Int {
        val v = sp.getInt("pz", PZ_LEVELS[0])
        return if (PZ_LEVELS.indexOf(v) >= 0) v else PZ_LEVELS[0]
    }

    private fun onlineNow(): Boolean {
        return try {
            val cm = getSystemService(android.content.Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
            val n = cm.activeNetwork ?: return false
            val c = cm.getNetworkCapabilities(n) ?: return false
            c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Throwable) { false }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        trimN++
        trimLevel = level
    }

    override fun onPause() {
        super.onPause()
        atPause = snap()
        resumed = false
        hideCurtain()
        captureCurtain()
        bgN++
        pauseHost = hostOf(web.url)
        Log.event(this, "pause id=" + launchId + " url=" + (web.url ?: "?"))
        // The page is NOT paused here. WebView.onPause() stops this view's JavaScript timers, and
        // Facebook's own connection monitor reads that silence as a dropped connection: come back
        // from WhatsApp and the first thing he saw was the white "Your internet connection was
        // restored" banner over the comments (2026-12-22). Keeping the page running in the
        // background is what he asked for - the page, its socket and its place are all still there
        // on return, so nothing has to be restored and nothing has to reload. Only a real exit
        // pauses the view.
        if (isFinishing) {
            try { web.onPause() } catch (_: Exception) {}
        }
        // How long he was away, so the report says whether the screen was rebuilt or the process died.
        sp.edit().putLong("bgAt", System.currentTimeMillis()).apply()
        CookieManager.getInstance().flush()
    }

    /**
     * Back, anywhere in the app, goes to the main feed. One rule, so there is nothing to guess:
     * on the feed it does nothing (reloading it is the refresh he asked us to stop), a feed a few
     * entries behind is stepped back to, and anything else loads the feed.
     */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (customView != null) { exitFullscreen(); return }
        // «لو القايمة مفتوحة، رجوع يقفلها بس»: a Back press while the menu is open closes the menu and
        // does nothing else - no page back, no leaving the app.
        if (menuDlg?.isShowing == true) { menuDlg?.dismiss(); return }
        // A page that is not Facebook's - an Instagram post he opened from a link - has no feed to go
        // back to. Step back through history as a browser would; loading the feed here would throw the
        // page away, which is exactly what "the post I was reading is gone" described.
        if (!Cfg.isFacebook(web.url)) {
            if (web.canGoBack()) web.goBack() else finish()
            return
        }
        val list = web.copyBackForwardList()
        val paths = (0 until list.size).map {
            try { android.net.Uri.parse(list.getItemAtIndex(it).url ?: "").path ?: "" } catch (e: Exception) { "" }
        }
        val plan = Back.plan(paths, list.currentIndex)
        if (plan.stay) {
            // On the feed: the first press asks, the second one leaves - the way it was before the
            // corner button was ever hidden. A menu that is open has already closed itself on this
            // press (the dialog takes Back), so nothing here has to know about it.
            val now = android.os.SystemClock.uptimeMillis()
            if (Back.armed(lastBack, now)) { lastBack = 0L; finish() }
            else {
                lastBack = now
                Toast.makeText(this, "Press back again to exit the app", Toast.LENGTH_SHORT).show()
            }
            return
        }
        // Wherever this lands, the feed is told where he was: a step back that turns into a reload
        // (the WebView may have dropped the feed document) then still opens on his post instead of
        // the top of the feed.
        armFeedRestore()
        if (plan.steps < 0 && web.canGoBackOrForward(plan.steps)) web.goBackOrForward(plan.steps)
        else { homeN++; atNav = snap(); web.loadUrl(Cfg.HOME) }
    }

    /** Give the page the screen between the two bars, or the whole screen when the shell is off. */
    private fun applyShellRoom() {
        val sh = shell
        val lp = frame.layoutParams as? android.widget.FrameLayout.LayoutParams ?: return
        // While the keyboard is up the tab bar is hidden and the page takes its height: the box he
        // is typing in is then above the keyboard with nothing over it.
        val on = shellOn && sh != null
        sh?.bottomBar?.visibility = if (on && !imeShown) View.VISIBLE else View.GONE
        lp.topMargin = if (on) sh!!.topPx else 0
        lp.bottomMargin = if (on && !imeShown) sh!!.botPx else 0
        frame.layoutParams = lp
    }

    // ---------- the app's own shell ----------

    /**
     * A tab tap. The tab bar is the app's, so a tap can only ever load a Facebook address the app
     * chose ([Shell.tabs]) - or open the app's own menu, which is what «القائمة» is.
     */
    override fun onShellTab(id: String) {
        if (id == Shell.MENU) { showMenu(false); return }
        // Search is not a page: the bar's Search tab opens the app's own search dialog.
        if (id == Shell.SEARCH) { shellTab = id; shell?.setActive(id); onShellSearch(); return }
        val tab = Shell.tabs.firstOrNull { it.id == id } ?: return
        val url = tab.url ?: return
        // A tap on the tab he is already on must not reload the page: that is the forced refresh he
        // asked us to stop, and the feed is the page he is most often on.
        if (Shell.isPageOf(tab, web.url)) { shellTab = id; shell?.setActive(id); return }
        // Coming back to a page we still have behind us walks the history instead of loading it. A
        // loadUrl here is a NEW DOCUMENT: the feed came back at the top with his post gone and the
        // page fit starting over (his 2026-12-26 report: «لما بدخل المحفوظ وارجع» the posts are cut
        // again, and «بيحصل ضياع للمنشور»). goBack keeps the live document, so the post he was on and
        // its scroll position come back with it and nothing is fetched.
        if (backTo(tab)) {
            tabN++
            shellTab = id
            shell?.setActive(id)
            atNav = snap()
            return
        }
        tabN++
        shellTab = id
        shell?.setActive(id)
        atNav = snap()
        // Nothing to walk back to: the page is loaded fresh, so the feed is told where he was.
        if (tab.id == Shell.HOME) armFeedRestore()
        try { web.loadUrl(url) } catch (_: Exception) {}
    }

    /**
     * Walk back to a page already in history instead of loading it again. Bounded to the six entries
     * behind the current one: further back is another session, not the tab he just left.
     */
    private fun backTo(tab: Shell.Tab): Boolean {
        val target = tab.url ?: return false
        return try {
            val l = web.copyBackForwardList() ?: return false
            val cur = l.currentIndex
            var i = cur - 1
            var steps = 0
            while (i >= 0 && steps < 6) {
                val e = l.getItemAtIndex(i)
                if (e != null && Shell.samePage(target, e.url)) {
                    web.goBackOrForward(i - cur)
                    return true
                }
                i--
                steps++
            }
            false
        } catch (_: Exception) { false }
    }

    /** The feed comes back on the post he left, not at the top of it. */
    private fun armFeedRestore() {
        try { armRestore(RESTORE_RETURN_MS) } catch (_: Exception) {}
    }

    /** The X is for /saved: anywhere else there is nothing to close. */
    private fun updateBackChip() {
        val v = backChip ?: return
        val show = try { Shell.activeFor(web.url) == Shell.SAVED } catch (_: Exception) { false }
        v.visibility = if (show) View.VISIBLE else View.GONE
    }

    override fun onShellLogo() = shellGo(Cfg.HOME)

    override fun onShellMessages() = shellGo(Shell.MESSAGES)

    /** One navigation from the shell, with the same "do not reload the page you are on" rule. */
    private fun shellGo(url: String) {
        if (Shell.samePage(url, web.url)) return
        tabN++
        atNav = snap()
        try { web.loadUrl(url) } catch (_: Exception) {}
    }

    /**
     * Search is Facebook's own search, in the same WebView: the box takes the words and the result
     * page is a normal page of the site, so Back, the download sniffer and the page layer all keep
     * working on it. An empty box loads nothing.
     */
    override fun onShellSearch() {
        val box = EditText(this).apply { hint = "Search Facebook"; textSize = 16f; setSingleLine() }
        val pad = (16 * resources.displayMetrics.density).toInt()
        box.setPadding(pad, pad, pad, pad)
        AlertDialog.Builder(this)
            .setTitle("Search")
            .setView(box)
            .setPositiveButton("Search") { _, _ ->
                val q = box.text.toString()
                if (Shell.canSearch(q)) {
                    tabN++
                    atNav = snap()
                    try { web.loadUrl(Shell.searchUrl(q)) } catch (_: Exception) {}
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }
}
