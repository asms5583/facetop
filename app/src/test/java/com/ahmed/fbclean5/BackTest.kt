package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BackTest {
    @Test fun feedOneStepBehindIsReachedByGoingBack() {
        assertEquals(-1, Back.stepsToFeed(listOf("/", "/reel/123"), 1))
    }

    @Test fun reelAfterReelSkipsBothToTheFeed() {
        assertEquals(-3, Back.stepsToFeed(listOf("/", "/reel/1", "/reel/2", "/watch"), 3))
    }

    @Test fun aProfileInBetweenKeepsTheOldBehaviour() {
        assertEquals(0, Back.stepsToFeed(listOf("/", "/ahmed.shaheen", "/reel/1"), 2))
    }

    @Test fun noHistoryMeansLoadHome() {
        assertEquals(0, Back.stepsToFeed(listOf("/reel/1"), 0))
        assertEquals(0, Back.stepsToFeed(emptyList(), 0))
    }

    @Test fun anIndexOutsideTheListIsNotTrusted() {
        assertEquals(0, Back.stepsToFeed(listOf("/", "/reel/1"), 5))
    }

    @Test fun backFromAnyPageLandsOnTheFeedBehindIt() {
        val p = Back.plan(listOf("/", "/ahmed.shaheen", "/groups/123"), 2)
        assertEquals(-2, p.steps); assertFalse(p.load); assertFalse(p.stay)
    }

    @Test fun backOnTheFeedDoesNothingAtAll() {
        val p = Back.plan(listOf("/", "/reel/1"), 0)
        assertTrue(p.stay); assertFalse(p.load); assertEquals(0, p.steps)
    }

    @Test fun backWithNoFeedBehindLoadsTheFeed() {
        val p = Back.plan(listOf("/reel/1", "/reel/2"), 1)
        assertTrue(p.load); assertFalse(p.stay)
        val q = Back.plan(emptyList(), 0)
        assertTrue(q.load)
    }

    @Test fun backDoesNotWalkForever() {
        val p = listOf("/") + List(20) { "/ahmed.shaheen$it" }
        val r = Back.plan(p, 20)
        assertTrue(r.load); assertEquals(0, r.steps)
    }

    @Test fun theSecondPressInsideTheWindowLeaves() {
        assertTrue(Back.armed(1000, 2200))
        assertFalse(Back.armed(1000, 3400))
        assertFalse(Back.armed(0, 500))
        assertFalse(Back.armed(5000, 4000))
    }

    @Test fun onlyVideoPagesAreVideoPages() {
        assertTrue(Back.isVideoPath("/reel/9"))
        assertTrue(Back.isVideoPath("/watch"))
        assertTrue(Back.isVideoPath("/share/r/abc"))
        assertFalse(Back.isVideoPath("/videography"))
        assertFalse(Back.isVideoPath("/"))
    }

    @Test fun aLongChainOfVideosDoesNotWalkForever() {
        val p = listOf("/") + List(12) { "/reel/$it" }
        assertEquals(0, Back.stepsToFeed(p, 12))
    }
}
