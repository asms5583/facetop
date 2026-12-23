package com.ahmed.fbclean5

import org.junit.Assert.*
import org.junit.Test

class QualityTest {
    private val audio = Manifests.Rep("audio", "a", 32_000, "")
    private val p360 = Manifests.Rep("360", "v", 120_000, "360p")
    private val p480 = Manifests.Rep("480", "v", 240_000, "480p")
    private val p240 = Manifests.Rep("240", "v", 80_000, "low", height = 240)
    private val rows = listOf(p480, p360, p240)

    @Test fun prefersLowestKnownHeightAndDoesNotRemoveManualChoices() {
        assertEquals(p240, Quality.lowestMatched(rows, audio, 672.3, 672.3))
        assertEquals(listOf(p480, p360, p240), rows)
        assertEquals(p360, Quality.lowestMatched(rows.dropLast(1), audio, 672.3, 672.3))
    }

    @Test fun refusesDefaultWithoutDurationMatchOrPlayableAudio() {
        assertNull(Quality.lowestMatched(rows, audio, 95.7, 672.3))
        assertNull(Quality.lowestMatched(rows, audio, 672.3, 0.0))
        assertNull(Quality.lowestMatched(rows, null, 672.3, 672.3))
    }

    @Test fun unknownResolutionDoesNotWinAndSameHeightPrefersSmallerEstimate() {
        val unknown = Manifests.Rep("unknown", "p", 0, "SD")
        val bigger = p240.copy(bw = 100_000)
        assertEquals(p240, Quality.lowestMatched(listOf(unknown, bigger, p240), audio, 10.0, 10.0))
        assertNull(Quality.lowestMatched(listOf(unknown), audio, 10.0, 10.0))
    }

    @Test fun estimateIncludesSelectedAudioAndIsUnknownIfRateIsMissing() {
        assertEquals(9_412_200L, Quality.estimatedBytes(p240, audio, 672.3))
        assertNull(Quality.estimatedBytes(p240, audio.copy(bw = 0), 672.3))
        assertEquals(100_000L, Quality.estimatedBytes(p240.copy(kind = "p"), audio, 10.0))
    }

    // 2026-12-22: every row of the manifest carried the same rep.height, so "the lowest" pointed at
    // the 540p row at the top of a descending list. The label is what he picks by.
    @Test fun theLowestIsTheSmallestLabelEvenWhenEveryRowReportsOneHeight() {
        val rows = listOf(540, 480, 360, 270, 240, 180, 144).map {
            Manifests.Rep(url = "https://x/$it", bw = it * 2L, codec = "av01", label = "${it}p", kind = "v", height = 300)
        }
        val audio = Manifests.Rep(url = "https://x/a", bw = 64L, codec = "mp4a.40.2", label = "", kind = "a", height = 0)
        val low = Quality.lowestMatched(rows, audio, 60.0, 60.0)
        assertEquals(144, Quality.height(low!!))
    }
}
