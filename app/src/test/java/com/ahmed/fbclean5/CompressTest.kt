package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CompressTest {
    private val mb = 1048576L

    private fun v(
        orig: Long = 50 * mb, now: Long = 25 * mb, od: Long = 60_000_000, nd: Long = 60_020_000,
        oa: Boolean = true, nv: Boolean = true, na: Boolean = true, ff: Boolean = true,
    ) = Compress.verdict(orig, now, od, nd, oa, nv, na, ff)

    @Test fun halfTheSizeIsWorthKeeping() { assertTrue(v().ok) }

    @Test fun barelySmallerKeepsTheOriginal() {
        val r = v(now = 47 * mb)
        assertFalse(r.ok); assertTrue(r.notWorth)
    }

    @Test fun biggerKeepsTheOriginal() {
        val r = v(now = 60 * mb)
        assertFalse(r.ok); assertTrue(r.notWorth)
    }

    @Test fun smallSavingInAbsoluteTermsIsNotWorthIt() {
        // A 1 MB file halved saves 512 KB less one byte: below the minimum, so not worth it.
        assertFalse(Compress.worth(1 * mb, mb / 2 + 1))
        assertTrue(Compress.worth(20 * mb, 10 * mb))
    }

    @Test fun exactlyAtTheRatioIsAccepted() {
        assertTrue(Compress.worth(100 * mb, 85 * mb))
        assertFalse(Compress.worth(100 * mb, 86 * mb))
    }

    @Test fun aFileWithoutPictureIsRefused() {
        val r = v(nv = false); assertFalse(r.ok); assertFalse(r.notWorth)
    }

    @Test fun lostSoundIsRefusedButSilentOriginalIsFine() {
        assertFalse(v(na = false).ok)
        assertTrue(v(oa = false, na = false).ok)
    }

    @Test fun aDifferentLengthIsRefused() {
        assertFalse(v(nd = 62_500_000).ok)
        assertTrue(v(nd = 60_900_000).ok)
    }

    @Test fun aFirstFrameThatDoesNotDecodeIsRefused() {
        assertFalse(v(ff = false).ok)
    }

    @Test fun targetBitrateIsAShareOfThePictureRate() {
        // 30 MB over 60 s = about 4.19 Mbps in all; picture about 4.07; target 55% of that.
        val t = Compress.targetBitrate(30 * mb, 60.0)
        assertTrue(t.toString(), t in 2_100_000L..2_300_000L)
    }

    @Test fun targetBitrateHasAFloorAndRefusesNonsense() {
        assertEquals(Compress.FLOOR_BPS, Compress.targetBitrate(300_000, 60.0))
        assertEquals(0L, Compress.targetBitrate(0, 60.0))
        assertEquals(0L, Compress.targetBitrate(1000, 0.0))
    }

    @Test fun textsCarryTheSizes() {
        assertTrue(Compress.savedText(50 * mb, 25 * mb).contains("50.0") && Compress.savedText(50 * mb, 25 * mb).contains("25.0"))
        assertTrue(Compress.notWorthText(50 * mb, 47 * mb).contains("47.0"))
    }
}
