package com.ahmed.fbclean5

import android.content.Context
import android.view.MotionEvent
import android.webkit.WebView

/**
 * Double-tap zoom, refused before the WebView sees it.
 *
 * «الزوم الغلط ... زوم الدوسة على المنشور/الصورة يتقفل، والصفحة متزومش لما يدوس على محتوى»
 * (19 December). The CSS in clean.js already asks for this with `touch-action: manipulation`, and it
 * is not enough: Chromium's double-tap zoom is also a WebView feature, and it is decided on the second
 * finger-down, before any page style is consulted. So the second tap is dropped here, at the door.
 *
 * What it does not touch: single taps, drags, flings, and pinches - a pinch is two fingers, and only a
 * one-finger down that lands within [DoubleTap.WINDOW_MS] and [DoubleTap.SLOP_PX] of the previous
 * one-finger up is refused. Pinch stays, because he asked for it.
 */
class FbWebView(context: Context) : WebView(context) {
    private var lastUpAt = 0L
    private var lastX = 0f
    private var lastY = 0f

    /**
     * True when the last tap provably landed on the page's own background or on a video - never on a
     * field, a button or a link. The second tap of a double tap is refused only then, so a field keeps
     * every tap it gets and a double tap on a video no longer opens Facebook's side video page.
     *
     * The comment box is why: the first tap focused it and the second tap (the one that puts the
     * caret where he wants to type, or taps Send) was swallowed at the door, so the page never saw
     * it - his report showed tap[swallow=4] with the taps in the middle of the page (2026-12-22).
     * A field must always get its taps; a page that zooms on a double tap is the lesser problem.
     */
    private var lastTapWasBackground = false

    /** When the last tap provably landed on a video (elapsedRealtime), or 0. */
    @Volatile
    var lastVideoTapAt = 0L
        private set

    /** When the last tap landed on anything that was not a video (elapsedRealtime), or 0. */
    @Volatile
    var lastOtherTapAt = 0L
        private set

    /** True when the last tap was on a video and it was no longer ago than [ms]. */
    fun touchedVideoWithin(ms: Long): Boolean =
        lastVideoTapAt > 0L && android.os.SystemClock.elapsedRealtime() - lastVideoTapAt <= ms

    /**
     * True while the newest tap that landed on anything was a video tap, and it is not older than
     * [WINDOW_MS]. Every tap on a video renews this, the fifth as much as the first, however far
     * apart they are; one tap anywhere else ends it, so a post's own link still opens the post.
     * A window that only followed the first tap is what let later taps through (his instruction,
     * 2026-12-22). Five seconds because Facebook often navigates a beat after the finger lifts.
     */
    fun videoTapGuardActive(): Boolean {
        val v = lastVideoTapAt
        if (v <= 0L || v < lastOtherTapAt) return false
        return android.os.SystemClock.elapsedRealtime() - v <= WINDOW_MS
    }

    companion object {
        /** How long a video tap keeps guarding the navigation that follows it. */
        const val WINDOW_MS = 5000L
    }

    /**
     * Play the video that is on screen, by asking the element itself. Faceboost's notes say why a
     * synthetic click cannot be used for this: Facebook's player checks event.isTrusted and ignores
     * events it did not see a finger produce, while video.play() does work.
     */
    fun playVisibleVideo() {
        try {
            evaluateJavascript(
                "(function(){try{if(window.__fbcPlayKeep){window.__fbcPlayKeep();return;}" +
                    "var vs=document.querySelectorAll('video'),b=null,ba=0;" +
                    "for(var i=0;i<vs.length;i++){var r=vs[i].getBoundingClientRect();" +
                    "var a=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0))*" +
                    "Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0));" +
                    "if(a>ba){ba=a;b=vs[i];}}" +
                    "if(b){try{b.muted=false;}catch(x){}var p=b.play();if(p&&p.catch)p.catch(function(){});}" +
                    "}catch(x){}})()", null
            )
        } catch (_: Throwable) {}
    }

    /** How many second taps were refused. It goes in the report. */
    var swallowed = 0
        private set

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                if (ev.pointerCount == 1 &&
                    DoubleTap.isSecondTap(ev.eventTime, ev.x, ev.y, lastUpAt, lastX, lastY)
                ) {
                    if (lastTapWasBackground) {
                        swallowed++
                        return true
                    }
                }
            }
            MotionEvent.ACTION_UP -> {
                if (ev.pointerCount == 1) {
                    lastUpAt = ev.eventTime
                    lastX = ev.x
                    lastY = ev.y
                    noteTapTarget(ev.x, ev.y)
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    /**
     * Ask the page what is under this point, and remember the answer for the next tap. Anything the
     * script cannot answer counts as "not background", so a field is never refused on a guess.
     */
    private fun noteTapTarget(x: Float, y: Float) {
        val d = context.resources.displayMetrics.density
        val scale = try { getScale() } catch (_: Throwable) { 1f }
        val k = d * (if (scale > 0f) scale else 1f)
        val cx = (x / k).toInt()
        val cy = (y / k).toInt()
        lastTapWasBackground = false
        try {
            evaluateJavascript(
                // No video anywhere on the page: nothing here is ours to judge, so every tap is
                // left alone (his 1.2.2 report: taps on the settings rows were being swallowed).
                "(function(){try{if(!document.querySelector('video'))return 'e';" +
                "var e=document.elementFromPoint($cx,$cy);if(!e)return 'x';" +
                    "var t=(e.tagName||'').toUpperCase();" +
                    "if(t=='INPUT'||t=='TEXTAREA'||t=='SELECT'||e.isContentEditable)return 'e';" +
                    // A video is not a field: the second tap of a double tap on one is refused too,
                    // because that double tap is what opened Facebook's side video page (his
                    // instruction, 2026-12-22). A single tap still reaches the video untouched.
                    // Only on the main feed: elsewhere a tap on a video keeps the behaviour it has.
                    // The video is not always the element under the finger: Facebook wraps it in a
                    // div[role=presentation] labelled "Video player" and the tap lands on that (his
                    // 1.1.4 report). Both count as the video.
                    // The finger's own position decides, not the element on top of it: every
                    // tap that lands inside a video's rectangle is a video tap, whichever overlay
                    // Facebook has stacked over the player by then. Without this the first tap
                    // counted and the later ones did not, which is how a second tap reached the
                    // side page (his instruction, 2026-12-22: every tap, not just the first).
                    "var vs=document.querySelectorAll('video'),onVid=false;" +
                    "for(var i=0;i<vs.length;i++){var rr=vs[i].getBoundingClientRect();" +
                    "if(rr.width<40||rr.height<40)continue;" +
                    "if($cx>=rr.left-8&&$cx<=rr.right+8&&$cy>=rr.top-8&&$cy<=rr.bottom+8){onVid=true;break;}}" +
                    "if(!onVid){var vv=(e.closest&&e.closest('video'))||null;" +
                    "if(!vv&&e.closest){var pr=e.closest('[role=presentation]');if(pr&&pr.querySelector('video'))vv=pr.querySelector('video');}" +
                    "onVid=!!vv;}" +
                    "if(onVid)return 'v';" +
                    "if(e.closest&&e.closest('a,button,[role=button],[role=textbox],[role=link],[contenteditable=true],input,textarea'))return 'c';" +
                    "return 'x';}catch(x){return 'e';}})()"
            ) { r ->
                // Only a tap on a video can make the next tap ours to refuse. A tap on the page's
                // own background is left alone: the zoom it used to guard against is off in the
                // WebView's own settings, and swallowing those taps broke ordinary rows (his 1.2.2
                // report: eight swallowed taps on the settings page, none of them on a video).
                lastTapWasBackground = r != null && r.contains("v")
                if (r != null && r.contains("v")) {
                    lastVideoTapAt = android.os.SystemClock.elapsedRealtime()
                } else {
                    // A tap anywhere else is a different intention: it ends the video guard at
                    // once, so tapping a post's own link still opens that post.
                    lastOtherTapAt = android.os.SystemClock.elapsedRealtime()
                }
            }
        } catch (_: Throwable) {
            lastTapWasBackground = false
        }
    }
}

/** The rule itself, kept pure so it can be tested without a screen. */
object DoubleTap {
    /** A second tap arrives this soon after the first one's up. Chromium's own window is 300 ms. */
    const val WINDOW_MS = 280L

    /** And this close to it. A double tap is two taps on the same thing, not two taps on the page. */
    const val SLOP_PX = 40f

    fun isSecondTap(
        downAt: Long, x: Float, y: Float,
        lastUpAt: Long, lastX: Float, lastY: Float,
        windowMs: Long = WINDOW_MS, slopPx: Float = SLOP_PX
    ): Boolean {
        if (lastUpAt <= 0L) return false
        val dt = downAt - lastUpAt
        if (dt < 0L || dt > windowMs) return false
        val dx = x - lastX
        val dy = y - lastY
        return dx * dx + dy * dy <= slopPx * slopPx
    }
}
