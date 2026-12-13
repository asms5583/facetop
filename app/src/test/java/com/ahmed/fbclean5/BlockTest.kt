package com.ahmed.fbclean5

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BlockTest {
    @Test
    fun blocksTrackersAndTheirSubdomains() {
        assertTrue(Block.isBlocked("pixel.facebook.com"))
        assertTrue(Block.isBlocked("an.facebook.com"))
        assertTrue(Block.isBlocked("analytics.facebook.com"))
        assertTrue(Block.isBlocked("google-analytics.com"))
        assertTrue(Block.isBlocked("www.google-analytics.com"))
        assertTrue(Block.isBlocked("x.doubleclick.net"))
        assertTrue(Block.isBlocked("PIXEL.FACEBOOK.COM"))
    }

    @Test
    fun neverBlocksWhatThePageNeeds() {
        assertFalse(Block.isBlocked("facebook.com"))
        assertFalse(Block.isBlocked("www.facebook.com"))
        assertFalse(Block.isBlocked("m.facebook.com"))
        assertFalse(Block.isBlocked("graph.facebook.com"))
        assertFalse(Block.isBlocked("scontent.xx.fbcdn.net"))
        assertFalse(Block.isBlocked("video.xx.fbcdn.net"))
        assertFalse(Block.isBlocked("fb.com"))
    }

    @Test
    fun looksAtWholeLabelsNotSubstrings() {
        // A host that merely contains a listed name is not that host.
        assertFalse(Block.isBlocked("notdoubleclick.net"))
        assertFalse(Block.isBlocked("doubleclick.net.example.com"))
        assertFalse(Block.isBlocked(null))
        assertFalse(Block.isBlocked(""))
    }
}
