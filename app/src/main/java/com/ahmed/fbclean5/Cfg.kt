package com.ahmed.fbclean5

object Cfg {
    /** Used only when the WebView's own string carries no "Chrome/" at all. */
    const val FALLBACK_MAJOR = "124"

    // www.facebook.com, not m.: the page clean.js knows (the row under a post, the reels, the ad
    // units) is the desktop one, and that is what a user agent without "Mobile" gets.
    const val HOME = "https://www.facebook.com/"

    /**
     * The hosts this app is for. Everything the page layer does - clean.js, harvest, the position
     * restore, the download sniffer - was written against Facebook's markup, and none of it means
     * anything on another site: the same words ("Follow", "Suggested for you", /reel/ links) and the
     * same shapes exist on Instagram, where hiding them removes the post being read.
     */
    val HOSTS = listOf("facebook.com", "fb.com", "fbcdn.net", "fbsbx.com")

    /** True for a Facebook page (or a Facebook host), false for anything else and for a bad URL. */
    fun isFacebook(url: String?): Boolean {
        if (url == null || url.isEmpty()) return false
        val h = try { java.net.URI(url).host?.lowercase() } catch (e: Exception) { null } ?: return false
        return HOSTS.any { h == it || h.endsWith(".$it") }
    }

    /**
     * The user agent the app presents, to the page and to the downloader.
     *
     * Facebook will not log a WebView in ("for your account security, logging into Facebook from an
     * embedded browser is disabled"). A WebView names itself in its user agent three ways: the
     * "; wv" token, the "Version/4.0" token, and - when the default string is kept - the "Android
     * WebView" brand in its User-Agent Client Hints. This string carries none of them.
     *
     * Its shape is the desktop Chrome form on purpose: it is what Chrome itself sends on Android
     * with "Request desktop site" on, so Facebook keeps serving the desktop page this app is built
     * around instead of switching to m.facebook.com, where none of our rules were written.
     *
     * The number is not typed in here. It is read from the WebView that is actually installed (its
     * default user agent carries the Chromium version), so a WebView update cannot leave the app
     * claiming to be a browser this device is not - which is its own way of being caught.
     */
    @Volatile var UA: String = desktopUa(FALLBACK_MAJOR)

    /** The major version in [UA], and the full version the WebView reports about itself. */
    @Volatile var MAJOR: String = FALLBACK_MAJOR
    @Volatile var FULL_VERSION: String = "$FALLBACK_MAJOR.0.0.0"

    /** Called once, before the first page loads, with WebSettings.getDefaultUserAgent(context). */
    fun init(webViewDefaultUa: String?) {
        val full = chromeVersion(webViewDefaultUa)
        MAJOR = full?.substringBefore('.') ?: FALLBACK_MAJOR
        FULL_VERSION = full ?: "$FALLBACK_MAJOR.0.0.0"
        UA = desktopUa(MAJOR)
    }

    /** "… Version/4.0 Chrome/143.0.7499.146 Mobile Safari/537.36" -> "143"; null if there is none. */
    fun chromeMajor(defaultUa: String?): String? = chromeVersion(defaultUa)?.substringBefore('.')

    /** The same string's whole Chrome version: "143.0.7499.146". */
    fun chromeVersion(defaultUa: String?): String? {
        if (defaultUa == null) return null
        val at = defaultUa.indexOf("Chrome/")
        if (at < 0) return null
        var i = at + "Chrome/".length
        val start = i
        while (i < defaultUa.length && (defaultUa[i].isDigit() || defaultUa[i] == '.')) i++
        var v = defaultUa.substring(start, i).trimEnd('.')
        if (v.isEmpty()) return null
        return v
    }

    /** The reduced desktop Chrome form: minor, build and patch are 0.0.0 since Chrome 107. */
    fun desktopUa(major: String): String =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$major.0.0.0 Safari/537.36"
}
