package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The rules a resumed download follows. These are the parts that decide whether a reader's bytes are
 * kept or thrown away, so they are tested apart from the socket code that uses them.
 */
class ResumeTest {

    @Test
    fun noRangeHeaderForAFreshStart() {
        assertNull(Resume.rangeHeader(0))
    }

    @Test
    fun rangeHeaderAsksForTheRest() {
        assertEquals("bytes=1234-", Resume.rangeHeader(1234))
    }

    @Test
    fun only206LetsUsAppend() {
        assertTrue(Resume.appends(206))
        assertFalse(Resume.appends(200))
        assertFalse(Resume.appends(416))
        assertFalse(Resume.appends(403))
    }

    @Test
    fun partialBelongsToItsOwnLink() {
        assertTrue(Resume.sameSource("https://x/v.mp4", "https://x/v.mp4"))
        assertFalse(Resume.sameSource("https://x/v.mp4", "https://x/w.mp4"))
        assertFalse(Resume.sameSource(null, "https://x/v.mp4"))
    }

    @Test
    fun aDifferentSizeMeansTheFileChanged() {
        assertTrue(Resume.sizeChanged(1000, 1200))
        assertFalse(Resume.sizeChanged(1000, 1000))
        assertFalse(Resume.sizeChanged(-1, 1000))
        assertFalse(Resume.sizeChanged(1000, -1))
    }

    @Test
    fun completeOnlyWhenTheWholeFileIsOnDisk() {
        assertTrue(Resume.complete(1000, 1000))
        assertTrue(Resume.complete(1001, 1000))
        assertFalse(Resume.complete(999, 1000))
        assertFalse(Resume.complete(0, -1))
    }

    @Test
    fun serverFaultsAndThrottlingAreWorthRetrying() {
        assertTrue(Resume.retryable(500))
        assertTrue(Resume.retryable(503))
        assertTrue(Resume.retryable(429))
        assertTrue(Resume.retryable(408))
    }

    @Test
    fun aFinishedLinkIsNotRetried() {
        assertFalse(Resume.retryable(403))
        assertFalse(Resume.retryable(404))
        assertFalse(Resume.retryable(410))
        assertFalse(Resume.retryable(200))
    }

    @Test
    fun backoffGrowsAndStops() {
        assertEquals(400L, Resume.nextDelayMs(0))
        assertEquals(800L, Resume.nextDelayMs(1))
        assertEquals(1600L, Resume.nextDelayMs(2))
        assertEquals(3200L, Resume.nextDelayMs(3))
        assertEquals(3200L, Resume.nextDelayMs(9))
    }

    @Test
    fun totalComesFromContentRange() {
        assertEquals(1000L, Resume.totalFromContentRange("bytes 100-999/1000"))
        assertEquals(-1L, Resume.totalFromContentRange("bytes 100-999/*"))
        assertEquals(-1L, Resume.totalFromContentRange(null))
        assertEquals(-1L, Resume.totalFromContentRange("bytes 100-999"))
    }

    @Test
    fun startComesFromContentRange() {
        assertEquals(100L, Resume.startFromContentRange("bytes 100-999/1000"))
        assertEquals(0L, Resume.startFromContentRange("bytes 0-9/10"))
        assertEquals(-1L, Resume.startFromContentRange(null))
        assertEquals(-1L, Resume.startFromContentRange("bytes */1000"))
    }
}
