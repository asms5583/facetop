package com.ahmed.fbclean5

/**
 * Where a rebuilt WebView goes after its renderer process was lost.
 *
 * The page that was showing, when it is a Facebook page - but if the renderer was lost within the
 * last [RENDERER_RETRY_WINDOW_MS] the page itself may be what killed it, so the home page opens
 * instead of reloading the same thing into the same death. Before 1.8 every loss reloaded the same
 * URL, which turns a page that kills its renderer into a loop he has to watch.
 */
const val RENDERER_RETRY_WINDOW_MS = 60_000L

/** The host of a URL, without the scheme, port or user info. Empty when there is none. */
fun hostOf(url: String?): String {
    if (url.isNullOrEmpty()) return ""
    val rest = if (url.contains("://")) url.substringAfter("://") else url
    val auth = if (rest.contains('/')) rest.substringBefore('/') else rest
    val h = if (auth.contains('@')) auth.substringAfter('@') else auth
    return if (h.contains(':')) h.substringBefore(':') else h
}

fun isFacebookUrl(url: String?): Boolean {
    val h = hostOf(url)
    if (h.isEmpty()) return false
    return FACEBOOK_HOSTS.any { h == it || h.endsWith(".$it") }
}

private val FACEBOOK_HOSTS = listOf("facebook.com", "fb.com", "fbcdn.net", "fbsbx.com")

/** [pageUrl] when it may be reloaded, else [home]. [lastLossAtMillis] null when this is the first. */
fun rendererRecoveryUrl(
    pageUrl: String?,
    home: String,
    lastLossAtMillis: Long?,
    nowMillis: Long,
): String {
    val tooSoon = lastLossAtMillis != null && nowMillis - lastLossAtMillis <= RENDERER_RETRY_WINDOW_MS
    return if (!tooSoon && isFacebookUrl(pageUrl)) pageUrl!! else home
}
