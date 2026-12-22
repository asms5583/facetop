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
        assertEquals(listOf("home", "video", "friends", "notify", "menu"), Shell.tabs.map { it.id })
        assertEquals(5, Shell.tabs.size)
    }

    @Test fun everyTabHasAnArabicLabel() {
        Shell.tabs.forEach { tab ->
            assertTrue("label for " + tab.id, tab.label.isNotBlank())
            assertTrue("label for " + tab.id + " must be Arabic", tab.label.any { it in '\u0600'..'\u06FF' })
        }
    }

    @Test fun onlyTheMenuTabHasNoPage() {
        Shell.tabs.filter { it.id != Shell.MENU }.forEach { assertTrue(it.id, it.url != null) }
        assertNull(Shell.tabs.first { it.id == Shell.MENU }.url)
    }

    @Test fun everyPageTabIsAFacebookAddress() {
        Shell.tabs.mapNotNull { it.url }.forEach { assertTrue(it, Cfg.isFacebook(it)) }
        assertTrue(Cfg.isFacebook(Shell.MESSAGES))
        assertTrue(Cfg.isFacebook(Shell.NOTIFY_URL))
    }

    @Test fun theFeedIsTheHomeTab() {
        assertEquals(Shell.HOME, Shell.activeFor(Cfg.HOME))
        assertEquals(Shell.HOME, Shell.activeFor("https://www.facebook.com"))
        assertEquals(Shell.HOME, Shell.activeFor("https://www.facebook.com/?ref=bookmarks"))
    }

    @Test fun theVideoTabCoversWatchVideosAndReels() {
        assertEquals(Shell.VIDEO, Shell.activeFor("https://www.facebook.com/watch/"))
        assertEquals(Shell.VIDEO, Shell.activeFor("https://www.facebook.com/watch/?ref=tab"))
        assertEquals(Shell.VIDEO, Shell.activeFor("https://www.facebook.com/videos/12345"))
        assertEquals(Shell.VIDEO, Shell.activeFor("https://www.facebook.com/reel/9988"))
        assertEquals(Shell.VIDEO, Shell.activeFor("https://www.facebook.com/reels/"))
    }

    @Test fun theFriendsTabAndTheNotificationsTab() {
        assertEquals(Shell.FRIENDS, Shell.activeFor("https://www.facebook.com/friends/"))
        assertEquals(Shell.FRIENDS, Shell.activeFor("https://www.facebook.com/friends/requests"))
        assertEquals(Shell.NOTIFY, Shell.activeFor("https://www.facebook.com/notifications"))
        assertEquals(Shell.NOTIFY, Shell.activeFor("https://www.facebook.com/notifications/123"))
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
