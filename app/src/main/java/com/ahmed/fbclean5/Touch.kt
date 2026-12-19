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

    /** How many second taps were refused. It goes in the report. */
    var swallowed = 0
        private set

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                if (ev.pointerCount == 1 &&
                    DoubleTap.isSecondTap(ev.eventTime, ev.x, ev.y, lastUpAt, lastX, lastY)
                ) {
                    swallowed++
                    return true
                }
            }
            MotionEvent.ACTION_UP -> {
                if (ev.pointerCount == 1) {
                    lastUpAt = ev.eventTime
                    lastX = ev.x
                    lastY = ev.y
                }
            }
        }
        return super.dispatchTouchEvent(ev)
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
