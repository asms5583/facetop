package com.ahmed.fbclean5

import java.net.URLEncoder

/**
 * What the app's own shell means: the five tabs at the bottom, the three buttons in the top bar, and
 * which tab a page belongs to. Nothing here draws anything, so every mapping is a unit test.
 *
 * The shell is the app's, not the page's: a tab tap loads a Facebook address in the same WebView, and
 * the page itself is untouched. That is why a tab can never break the download, the ad hiding, the
 * comment collector or the return to the same post - none of them know the shell exists.
 */
object Shell {
    const val HOME = "home"
    const val SEARCH = "search"
    const val MESSAGES_ID = "messages"
    // Alerts left the bar on 2026-12-26: he asked for Saved in its place, and a tab that opens a
    // page he never reaches from the bar is a tab that only takes room. The notifications page itself
    // is Facebook's and is untouched - it still opens from a notification or a link, and lights no
    // tab when it does.
    const val SAVED = "saved"
    const val MENU = "menu"

    // The two tabs he removed on 2026-12-22. Their pages still work when he reaches them from a post
    // or a link; they simply belong to no tab any more.
    const val VIDEO = "video"
    const val FRIENDS = "friends"

    /** A tab: its id, its label, and the page it opens. [MENU] opens the app's own menu, not a page. */
    data class Tab(val id: String, val label: String, val url: String?)

    /**
     * The tabs, in the order they are laid out. In Arabic the first one sits at the right edge.
     *
     * The addresses are Facebook's own desktop pages, because that is the site this app is built on
     * (see [Cfg.HOME]): /watch/ is the video page, /friends/ the friend list, /notifications the
     * alerts. They are the same destinations the official app's tabs open.
     */
    /** The pages the bar opens. Messages sits in the bar now that the top bar is gone. */
    const val MESSAGES = "https://www.facebook.com/messages/"
    // Facebook's own saved-items page (the address its Menu row "Saved" opens).
    const val SAVED_URL = "https://www.facebook.com/saved/"

    val tabs: List<Tab> = listOf(
        Tab(HOME, "Home", Cfg.HOME),
        // Search is the app's own dialog, not a page: it has no address to load.
        Tab(SEARCH, "Search", null),
        Tab(MESSAGES_ID, "Messages", MESSAGES),
        Tab(SAVED, "Saved", SAVED_URL),
        Tab(MENU, "Menu", null)
    )

    /** The tab a page belongs to, or "" when it belongs to none (a post, a profile, a group). */
    fun activeFor(url: String?): String {
        // No page at all is no tab: an empty address must never light the home tab.
        if (url.isNullOrBlank()) return ""
        val p = pathOf(url)
        if (p == "" || p == "/") return HOME
        // Videos and Friends have no tab since 2026-12-22, so their pages light nothing: the pages
        // themselves are untouched.
        // Notifications lost its tab on 2026-12-26, so its page lights nothing, like /watch/.
        if (p == "/saved" || p.startsWith("/saved/")) return SAVED
        if (p == "/messages" || p.startsWith("/messages/")) return MESSAGES_ID
        return ""
    }

    /** True when [url] is the page [tab] opens: a tap on that tab must not reload the page. */
    fun isPageOf(tab: Tab, url: String?): Boolean = tab.url != null && samePage(tab.url, url)

    /**
     * Two addresses are the same page when they have the same host and the same path. The query and
     * the fragment are ignored: Facebook puts tracking and scroll parameters there, and they change
     * without the page changing.
     */
    fun samePage(a: String?, b: String?): Boolean {
        if (a == null || b == null) return false
        return hostOf(a).equals(hostOf(b), ignoreCase = true) && pathOf(a) == pathOf(b)
    }

    /** The path of an address, "" for the bare host, with no query and no fragment. */
    fun pathOf(url: String?): String {
        if (url == null) return ""
        val u = url.trim()
        val scheme = u.indexOf("://")
        val rest = if (scheme >= 0) u.substring(scheme + 3) else u
        val slash = rest.indexOf('/')
        if (slash < 0) return ""
        val p = rest.substring(slash)
        return p.substringBefore('#').substringBefore('?')
    }

    /** The host of an address, lowercased, without the scheme and without a trailing slash. */
    fun hostOf(url: String?): String {
        if (url == null) return ""
        val u = url.trim()
        val scheme = u.indexOf("://")
        val rest = if (scheme >= 0) u.substring(scheme + 3) else u
        val slash = rest.indexOf('/')
        val host = if (slash < 0) rest else rest.substring(0, slash)
        return host.substringBefore('#').substringBefore('?').lowercase()
    }

    /**
     * Facebook's own search for [q]. A blank query is not a search: the caller keeps the box open
     * instead of loading an empty result page.
     */
    fun searchUrl(q: String): String =
        "https://www.facebook.com/search/top/?q=" + URLEncoder.encode(q.trim(), "UTF-8")

    /** True when there is something to search for. */
    fun canSearch(q: String?): Boolean = !q.isNullOrBlank()
}
