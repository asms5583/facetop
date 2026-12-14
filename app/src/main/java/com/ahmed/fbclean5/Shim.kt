package com.ahmed.fbclean5

/**
 * Facebook's outbound link shim: `l.facebook.com/l.php?u=<encoded target>&h=…`, and the warning page
 * at `/flx/warn/`. It is not a page, it is a redirect, and when the app handed that redirect to the
 * external browser the WebView was left on the shim's own document - a document with nothing in it.
 * What he saw then was the app's dark background: the black screen, with the article open in Chrome
 * behind it.
 *
 * So the shim is caught before it is loaded, its target is opened instead, and the page he was
 * reading stays where it was.
 */
object Shim {
    /** The paths that are a redirect rather than a page. */
    private val PATHS = arrayOf("/l.php", "/flx/warn", "/flx/warn/")

    fun isShim(url: String?): Boolean {
        if (url == null || url.isEmpty()) return false
        val h = hostOf(url)
        if (h.isEmpty() || !Cfg.isFacebookHost(h)) return false
        val path = url.substringAfter(h).substringBefore('?').substringBefore('#')
        if (PATHS.any { path == it || path == "$it/" }) return true
        // A bare l.facebook.com / lm.facebook.com is the shim with nothing to say: no page there.
        return (h == "l.facebook.com" || h == "lm.facebook.com") && (path.isEmpty() || path == "/")
    }

    /** The destination the shim carries, or null when it carries none (or something unusable). */
    fun target(url: String?): String? {
        if (url == null || !isShim(url)) return null
        val q = url.substringAfter('?', "")
        if (q.isEmpty()) return null
        for (part in q.split('&')) {
            if (!part.startsWith("u=")) continue
            val raw = part.substring(2)
            val decoded = try { java.net.URLDecoder.decode(raw, "UTF-8") } catch (e: Exception) { return null }
            return decoded.takeIf { it.startsWith("http://") || it.startsWith("https://") }
        }
        return null
    }
}
