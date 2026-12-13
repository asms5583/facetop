package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * His 1.1 report, replayed. The ten candidate durations and the on-screen 13.2 come straight out of
 * `pick[on=13.2 cands=10 durs=...]`; what the report cannot say is how old each stream's last segment
 * was, so the three cases below cover the possibilities.
 */
class PickReportTest {
    private val now = 1_000_000L
    private fun g(seq: Int, dur: Double) = Manifests.Group(emptyList(), seq, "", dur)
    private fun c(seq: Int, dur: Double, lastSeg: Long) = Pick.Cand(seq, dur, lastSeg, g(seq, dur))

    private val durs = listOf(24.5, 18.3, 16.4, 23.8, 19.4, 167.8, 167.8, 13.2, 13.2, 13.2)

    /** What the phone did: three streams at 13.2 s and no segment seen in the last 5 s. */
    @Test
    fun threeReelsOfTheSameLengthAndNoLiveSegmentEndsInNothing() {
        val cands = durs.mapIndexed { i, d -> c(i + 1, d, 0L) }
        val r = Pick.choose(cands, 13.2, now)
        assertEquals("none", r.by)
        assertNull(r.group)
    }

    /** The same ten streams, but each one's last segment is merely old rather than absent. */
    @Test
    fun anOldButRealSegmentDoesNotHelpToday() {
        val cands = durs.mapIndexed { i, d -> c(i + 1, d, now - 40_000L - i) }
        val r = Pick.choose(cands, 13.2, now)
        assertEquals("none", r.by)
        assertNull(r.group)
    }

    /**
     * The same ten streams where the three 13.2 s ones are not equally old: the one that asked for
     * bytes last is the one that was playing, and the other two went quiet earlier. This is the case
     * 1.2 adds, and the case his phone is most likely to be in.
     */
    @Test
    fun theNewestOfThreeEqualDurationsWins() {
        val ages = mapOf(7 to 6L, 8 to 40L, 9 to 95L)
        val cands = durs.mapIndexed { i, d ->
            c(i + 1, d, if (ages.containsKey(i)) now - ages[i]!! * 1000 else 0L)
        }
        val r = Pick.choose(cands, 13.2, now)
        assertEquals("dur+recent", r.by)
        assertEquals(8, r.group!!.seq)
        assertEquals(-1L, r.liveAgeSec)          // nothing was inside the 5 s window
        assertEquals(6L, r.newestAgeSec)
    }

    /** A gap of 2 s is the threshold; 1.5 s is not a decision. */
    @Test
    fun onlyAClearGapDecides() {
        val near = durs.mapIndexed { i, d -> c(i + 1, d, if (i == 7) now - 10_000 else if (i == 8) now - 11_500 else 0L) }
        assertEquals("none", Pick.choose(near, 13.2, now).by)
        val clear = durs.mapIndexed { i, d -> c(i + 1, d, if (i == 7) now - 10_000 else if (i == 8) now - 12_000 else 0L) }
        val r = Pick.choose(clear, 13.2, now)
        assertEquals("dur+recent", r.by)
        assertEquals(8, r.group!!.seq)
    }

    /** A 13.2 s reel that was still buffering when he tapped: the current rule does work. */
    @Test
    fun aReelStillStreamingIsPicked() {
        val cands = durs.mapIndexed { i, d -> c(i + 1, d, if (d == 13.2 && i == 7) now - 900 else 0L) }
        val r = Pick.choose(cands, 13.2, now)
        assertEquals("dur+live", r.by)
        assertEquals(8, r.group!!.seq)
    }
}
