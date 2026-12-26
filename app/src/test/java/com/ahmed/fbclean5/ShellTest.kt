package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The shell's mapping is the only thing that decides where a tab tap goes, so it is tested here
 * rather than on the phone: a wrong address would open the wrong page of Facebook, and a wrong
 * "same page" answer would reload the feed he is reading.
 */
class ShellTest {

    @Test fun fiveTabsInTheOrderHeAskedFor() {
        assertEquals(listOf("home", "search", "messages", "saved", "menu"), Shell.tabs.map { it.id })
        assertEquals(5, Shell.tabs.size)
    }

    // Face Two is the English build (2026-12-22), so the label is checked for being there and being
    // short enough to fit a fifth of the bar - not for being Arabic.
    @Test fun everyTabHasALabel() {
        Shell.tabs.forEach { tab ->
            assertTrue("label for " + tab.id, tab.label.isNotBlank())
            assertTrue("label for " + tab.id + " must fit the bar", tab.label.length <= 14)
        }
        assertEquals(Shell.tabs.size, Shell.tabs.map { it.label }.distinct().size)
    }

    // Menu opens the app's own menu and Search opens its own dialog: neither loads a page.
    @Test fun theMenuAndTheSearchOpenNoPage() {
        Shell.tabs.filter { it.id != Shell.MENU && it.id != Shell.SEARCH }
            .forEach { assertTrue(it.id, it.url != null) }
        assertNull(Shell.tabs.first { it.id == Shell.MENU }.url)
        assertNull(Shell.tabs.first { it.id == Shell.SEARCH }.url)
    }

    @Test fun everyPageTabIsAFacebookAddress() {
        Shell.tabs.mapNotNull { it.url }.forEach { assertTrue(it, Cfg.isFacebook(it)) }
        assertTrue(Cfg.isFacebook(Shell.MESSAGES))
        assertTrue(Cfg.isFacebook(Shell.SAVED_URL))
    }

    @Test fun theFeedIsTheHomeTab() {
        assertEquals(Shell.HOME, Shell.activeFor(Cfg.HOME))
        assertEquals(Shell.HOME, Shell.activeFor("https://www.facebook.com"))
        assertEquals(Shell.HOME, Shell.activeFor("https://www.facebook.com/?ref=bookmarks"))
    }

    // Videos and Friends lost their tabs on 2026-12-22; their pages are unchanged, they just light
    // nothing in the bar.
    @Test fun theRemovedTabsPagesBelongToNoTab() {
        assertEquals("", Shell.activeFor("https://www.facebook.com/watch/"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/watch/?ref=tab"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/videos/12345"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/reel/9988"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/reels/"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/friends/"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/friends/requests"))
    }

    // Saved took the Alerts slot on 2026-12-26. The notifications page still exists; it just belongs
    // to no tab any more, so it must light nothing - the same rule as /watch/.
    @Test fun theSavedAndMessagesTabs() {
        assertEquals(Shell.SAVED, Shell.activeFor("https://www.facebook.com/saved"))
        assertEquals(Shell.SAVED, Shell.activeFor("https://www.facebook.com/saved/"))
        assertEquals(Shell.SAVED, Shell.activeFor("https://www.facebook.com/saved/all/"))
        assertEquals(Shell.MESSAGES_ID, Shell.activeFor("https://www.facebook.com/messages/"))
        assertEquals(Shell.MESSAGES_ID, Shell.activeFor("https://www.facebook.com/messages/t/42"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/notifications"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/notifications/123"))
    }

    @Test fun aPostAProfileOrAGroupBelongsToNoTab() {
        assertEquals("", Shell.activeFor("https://www.facebook.com/groups/12345/posts/678"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/omar.zabdy"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/permalink.php?story_fbid=1"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/search/top/?q=x"))
        assertEquals("", Shell.activeFor(null))
    }

    @Test fun aSimilarWordIsNotTheTab() {
        // "/watchman" is not "/watch", and "/friendship" is not "/friends".
        assertEquals("", Shell.activeFor("https://www.facebook.com/watchman"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/friendship"))
        assertEquals("", Shell.activeFor("https://www.facebook.com/notificationssettings"))
    }

    @Test fun pathOfDropsTheQueryAndTheFragment() {
        assertEquals("/watch/", Shell.pathOf("https://www.facebook.com/watch/?ref=tab#top"))
        assertEquals("", Shell.pathOf("https://www.facebook.com"))
        assertEquals("", Shell.pathOf(null))
    }

    @Test fun theSamePageIgnoresTrackingParameters() {
        assertTrue(Shell.samePage("https://www.facebook.com/watch/", "https://www.facebook.com/watch/?ref=tab"))
        assertFalse(Shell.samePage("https://www.facebook.com/watch/", "https://www.facebook.com/friends/"))
        assertFalse(Shell.samePage("https://www.facebook.com/", "https://m.facebook.com/"))
        assertFalse(Shell.samePage(null, "https://www.facebook.com/"))
    }

    @Test fun aTapOnTheTabHeIsOnDoesNotReload() {
        val home = Shell.tabs.first { it.id == Shell.HOME }
        assertTrue(Shell.isPageOf(home, "https://www.facebook.com/?ref=bookmarks"))
        assertFalse(Shell.isPageOf(home, "https://www.facebook.com/watch/"))
        assertFalse(Shell.isPageOf(Shell.tabs.first { it.id == Shell.MENU }, "https://www.facebook.com/"))
    }

    @Test fun searchGoesToFacebooksOwnSearch() {
        val u = Shell.searchUrl("سيارات")
        assertTrue(u.startsWith("https://www.facebook.com/search/top/?q="))
        assertFalse(u.contains("سيارات"))
        assertTrue(u.length > "https://www.facebook.com/search/top/?q=".length)
    }

    @Test fun searchTrimsAndRefusesAnEmptyBox() {
        assertEquals(Shell.searchUrl("phone"), Shell.searchUrl("  phone  "))
        assertFalse(Shell.canSearch(""))
        assertFalse(Shell.canSearch("   "))
        assertFalse(Shell.canSearch(null))
        assertTrue(Shell.canSearch("facebook"))
    }
}
