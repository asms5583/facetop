package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RecoveryTest {
    private val home = "https://m.facebook.com/"

    @Test fun firstLossReloadsThePage() {
        assertEquals("https://m.facebook.com/watch?v=1", rendererRecoveryUrl("https://m.facebook.com/watch?v=1", home, null, 10_000))
    }

    @Test fun secondLossInsideTheWindowGoesHome() {
        assertEquals(home, rendererRecoveryUrl("https://m.facebook.com/watch?v=1", home, 10_000, 10_000 + 59_000))
    }

    @Test fun secondLossAfterTheWindowReloadsAgain() {
        assertEquals("https://m.facebook.com/watch?v=1",
            rendererRecoveryUrl("https://m.facebook.com/watch?v=1", home, 10_000, 10_000 + 61_000))
    }

    @Test fun aNonFacebookUrlAlwaysGoesHome() {
        assertEquals(home, rendererRecoveryUrl("https://example.com/x", home, null, 1))
        assertEquals(home, rendererRecoveryUrl(null, home, null, 1))
    }

    @Test fun hostsAreReadFromUrls() {
        assertTrue(isFacebookUrl("https://www.facebook.com/reel/1"))
        assertTrue(isFacebookUrl("https://scontent.fbcdn.net/v/x.mp4"))
        assertFalse(isFacebookUrl("https://notfacebook.com/x"))
        assertFalse(isFacebookUrl("https://facebook.com.evil.test/x"))
        assertEquals("www.facebook.com", hostOf("https://user@www.facebook.com:443/x"))
    }
}
