package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The user agent, as far as it can be checked off a device. `init` is not called here on purpose: it
 * writes shared state, and what is worth pinning is the two pure halves - where the version comes
 * from, and what the finished string must and must not contain.
 */
class CfgTest {
    // A WebView's own string on a current Samsung: the wv token, Version/4.0 and the full version.
    private val webViewDefault =
        "Mozilla/5.0 (Linux; Android 14; SM-A556B Build/UP1A.231005.007; wv) AppleWebKit/537.36 " +
            "(KHTML, like Gecko) Version/4.0 Chrome/143.0.7499.146 Mobile Safari/537.36"

    @Test fun theVersionComesFromTheInstalledWebView() {
        assertEquals("143", Cfg.chromeMajor(webViewDefault))
    }

    @Test fun aReducedWebViewStringStillGivesTheVersion() {
        // Android 17 reduces the default string; the major version is still in it.
        assertEquals(
            "125",
            Cfg.chromeMajor(
                "Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) " +
                    "Version/4.0 Chrome/125.000 Mobile Safari/537.36"
            )
        )
    }

    @Test fun theFullVersionKeepsEveryNumber() {
        assertEquals("143.0.7499.146", Cfg.chromeVersion(webViewDefault))
        assertEquals("125.000", Cfg.chromeVersion("Chrome/125.000 Mobile Safari/537.36"))
        assertEquals("125", Cfg.chromeMajor("Chrome/125.000 Mobile Safari/537.36"))
    }

    @Test fun noChromeTokenMeansNoVersion() {
        assertNull(Cfg.chromeMajor(null))
        assertNull(Cfg.chromeMajor("Mozilla/5.0 (Linux; Android 10)"))
        assertNull(Cfg.chromeMajor("Mozilla/5.0 Chrome/ Safari/537.36"))
    }

    @Test fun theAgentNamesNoWebView() {
        val ua = Cfg.desktopUa("143")
        assertFalse("the wv token is the WebView's own name", ua.contains("wv"))
        assertFalse("Version/4.0 is the WebView's other name", ua.contains("Version/"))
        assertFalse("a Mobile token would send Facebook to m.facebook.com", ua.contains("Mobile"))
        assertTrue(ua.endsWith("Chrome/143.0.0.0 Safari/537.36"))
    }

    @Test fun theFallbackIsAWholeChromeString() {
        val ua = Cfg.desktopUa(Cfg.FALLBACK_MAJOR)
        assertTrue(ua.startsWith("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/"))
        assertTrue(ua.endsWith(".0.0.0 Safari/537.36"))
    }

    @Test fun onlyFacebookPagesGetThePageLayer() {
        assertTrue(Cfg.isFacebook("https://www.facebook.com/"))
        assertTrue(Cfg.isFacebook("https://m.facebook.com/groups/1"))
        assertTrue(Cfg.isFacebook("https://scontent.fcai1-1.fbcdn.net/v/t42/x.mp4"))
        assertTrue(Cfg.isFacebook("https://fb.com/x"))
        assertFalse(Cfg.isFacebook("https://www.instagram.com/p/abc/"))
        assertFalse(Cfg.isFacebook("https://evilfacebook.com/"))
        assertFalse(Cfg.isFacebook("https://facebook.com.evil.example/"))
        assertFalse(Cfg.isFacebook(""))
        assertFalse(Cfg.isFacebook(null))
    }
}
