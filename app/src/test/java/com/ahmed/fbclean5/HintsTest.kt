package com.ahmed.fbclean5

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The JavaScript half of the client hints. Only the script is checked here: `metadata()` builds real
 * androidx objects, which a JVM unit test cannot run. What matters is that the script says the same
 * numbers as the user agent and the headers do.
 */
class HintsTest {
    private val js = Hints.js("143", "143.0.7499.146")

    @Test fun theScriptCarriesTheSameNumbersAsTheAgent() {
        assertTrue(js.contains("\"Chromium\", version: \"143\""))
        assertTrue(js.contains("\"Google Chrome\", version: \"143\""))
        assertTrue(js.contains("version: \"143.0.7499.146\""))
        assertTrue(js.contains("platform: \"${Hints.PLATFORM}\""))
        assertTrue(js.contains("architecture: \"${Hints.ARCHITECTURE}\""))
        assertTrue(js.contains("bitness: \"${Hints.BITNESS}\""))
        assertTrue(js.contains("mobile: false"))
    }

    @Test fun theScriptNamesNoWebView() {
        assertFalse(js.contains("Android WebView"))
        assertFalse(js.contains("wv"))
        assertFalse(js.contains("Mobile Safari"))
    }

    @Test fun aRealChromeIsLeftAlone() {
        // The guard is what keeps us from overwriting a userAgentData that is already right.
        assertTrue(js.contains("b.brand === \"Google Chrome\""))
        assertTrue(js.contains("return;"))
    }

    @Test fun theHighEntropyAnswerIsTheSameStory() {
        assertTrue(js.contains("getHighEntropyValues"))
        assertTrue(js.contains("uaFullVersion: \"143.0.7499.146\""))
        assertTrue(js.contains("platformVersion: \"${Hints.PLATFORM_VERSION}\""))
    }
}
