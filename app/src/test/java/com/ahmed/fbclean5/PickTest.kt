package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PickTest {
    private val now = 1_000_000L
    private fun g(seq: Int, dur: Double) = Manifests.Group(emptyList(), seq, "", dur)
    private fun c(seq: Int, dur: Double, lastSeg: Long) = Pick.Cand(seq, dur, lastSeg, g(seq, dur))

    @Test
    fun prefersTheDurationMatchThatIsStreamingNow() {
        val cands = listOf(
            c(1, 30.0, 0),            // the reel watched before, quiet now
            c(2, 12.0, now - 1000),   // the next reel, preloaded and still fetching
            c(3, 30.0, now - 500)     // streaming now, same duration as the screen
        )
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("dur+live", r.by)
        assertEquals(3, r.group!!.seq)
    }

    @Test
    fun aSingleDurationMatchWinsWithoutAnyStreaming() {
        val cands = listOf(c(1, 30.0, 0), c(2, 12.0, now - 1000))
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("dur", r.by)
        assertEquals(1, r.group!!.seq)
    }

    @Test
    fun twoReelsOfTheSameLengthAreSplitByWhichOneIsStreaming() {
        val cands = listOf(c(1, 15.0, 0), c(2, 15.0, now - 200))
        val r = Pick.choose(cands, 15.0, now)
        assertEquals("dur+live", r.by)
        assertEquals(2, r.group!!.seq)
    }

    @Test
    fun sameLengthAndNothingStreamingRefusesToGuess() {
        val cands = listOf(c(1, 15.0, 0), c(2, 15.0, 0))
        val r = Pick.choose(cands, 15.0, now)
        assertEquals("none", r.by)
        assertNull(r.group)
    }

    @Test
    fun amongEqualDurationsTheNewestSegmentWins() {
        // Two reels of the same length, both quiet now: the one that asked for bytes last is the one
        // that was playing, because a preload goes quiet as soon as its first bytes arrive.
        val cands = listOf(c(1, 15.0, now - 40_000), c(2, 15.0, now - 9_000))
        val r = Pick.choose(cands, 15.0, now)
        assertEquals("dur+recent", r.by)
        assertEquals(2, r.group!!.seq)
    }

    @Test
    fun withoutADurationItUsesWhatIsStreamingNow() {
        val cands = listOf(c(1, 0.0, now - 60000), c(2, 0.0, now - 900))
        val r = Pick.choose(cands, 0.0, now)
        assertEquals("live", r.by)
        assertEquals(2, r.group!!.seq)
    }

    @Test
    fun nothingKnownRefusesToGuess() {
        val cands = listOf(c(1, 0.0, 0), c(2, 0.0, now - 60000))
        val r = Pick.choose(cands, 0.0, now)
        assertEquals("none", r.by)
        assertNull(r.group)
        assertEquals(-1L, r.liveAgeSec)
    }

    @Test
    fun aStaleStreamIsNotLiveButAnUnambiguousDurationStillWins() {
        val cands = listOf(c(1, 30.0, now - 20000), c(2, 12.0, now - 20000))
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("dur", r.by)
        assertEquals(1, r.group!!.seq)
        assertEquals(-1L, r.liveAgeSec)
    }

    @Test
    fun durationWithinOneSecondCounts() {
        val cands = listOf(c(1, 30.4, 0), c(2, 12.0, 0))
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("dur", r.by)
        assertEquals(1, r.group!!.seq)
    }

    @Test
    fun aLiveStreamWithUnknownDurationBeatsAQuietDurationMatch() {
        // The quiet stream happens to share the on-screen length (the previous reel), but the one
        // being fetched right now is the video being watched.
        val cands = listOf(c(1, 30.0, 0), c(2, 0.0, now - 300))
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("live", r.by)
        assertEquals(2, r.group!!.seq)
    }

    @Test
    fun aLiveStreamThatContradictsTheOnScreenDurationLosesToTheDurationMatch() {
        // A preload that is still buffering has a different length than what is on screen.
        val cands = listOf(c(1, 30.0, 0), c(2, 12.0, now - 300))
        val r = Pick.choose(cands, 30.0, now)
        assertEquals("dur", r.by)
        assertEquals(1, r.group!!.seq)
    }
}
