package com.ahmed.fbclean5

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The rule that refuses the second tap of a double tap. Pure, so it is checked here rather than on a
 * phone: a single tap, a drag, a fling and a pinch must all reach the page untouched, and only a
 * second one-finger tap on the same spot inside Chromium's own window is dropped.
 */
class DoubleTapTest {
    private val t0 = 1_000_000L

    @Test fun aSecondTapOnTheSameSpotIsRefused() {
        assertTrue(DoubleTap.isSecondTap(t0 + 120, 200f, 500f, t0, 200f, 500f))
    }

    @Test fun theEdgeOfTheWindowStillCounts() {
        assertTrue(DoubleTap.isSecondTap(t0 + DoubleTap.WINDOW_MS, 200f, 500f, t0, 200f, 500f))
    }

    @Test fun aSlowSecondTapIsTwoTaps() {
        assertFalse(DoubleTap.isSecondTap(t0 + DoubleTap.WINDOW_MS + 1, 200f, 500f, t0, 200f, 500f))
    }

    @Test fun aSecondTapElsewhereIsNotADoubleTap() {
        assertFalse(DoubleTap.isSecondTap(t0 + 120, 320f, 500f, t0, 200f, 500f))
        assertFalse(DoubleTap.isSecondTap(t0 + 120, 200f, 620f, t0, 200f, 500f))
    }

    @Test fun justInsideTheSlopIsStillTheSameSpot() {
        assertTrue(DoubleTap.isSecondTap(t0 + 120, 200f + DoubleTap.SLOP_PX - 1f, 500f, t0, 200f, 500f))
        assertFalse(DoubleTap.isSecondTap(t0 + 120, 200f + DoubleTap.SLOP_PX + 1f, 500f, t0, 200f, 500f))
    }

    @Test fun theFirstTapOfAllIsNeverRefused() {
        assertFalse(DoubleTap.isSecondTap(t0, 200f, 500f, 0L, 0f, 0f))
    }

    @Test fun aClockThatWentBackwardsIsNotADoubleTap() {
        assertFalse(DoubleTap.isSecondTap(t0 - 5, 200f, 500f, t0, 200f, 500f))
    }
}
