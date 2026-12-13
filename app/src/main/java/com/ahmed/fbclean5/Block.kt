package com.ahmed.fbclean5

/**
 * Hosts answered with an empty body before the page can load them.
 *
 * Only hosts that carry no page content belong here. Facebook serves the feed and its media from
 * facebook.com and fbcdn, so nothing in this list can empty the page; it removes tracking beacons,
 * analytics and third-party ad calls.
 */
object Block {
    private val hosts = listOf(
        "pixel.facebook.com",
        "an.facebook.com",
        "analytics.facebook.com",
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "googletagmanager.com",
        "google-analytics.com",
        "adservice.google.com",
        "adnxs.com",
        "criteo.com",
        "criteo.net",
        "taboola.com"
    )

    /** True for a listed host or any subdomain of one. Never true for a host Facebook needs. */
    fun isBlocked(host: String?): Boolean {
        if (host == null || host.isEmpty()) return false
        val h = host.lowercase()
        for (b in hosts) if (h == b || h.endsWith(".$b")) return true
        return false
    }
}
