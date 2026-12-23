package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CollectJobTest {
    @Test fun theRunIsCappedBetweenOneAndFivePosts() {
        assertEquals(1, CollectJob.clampPosts(0))
        assertEquals(1, CollectJob.clampPosts(-3))
        assertEquals(3, CollectJob.clampPosts(3))
        assertEquals(5, CollectJob.clampPosts(9))
        assertEquals(4, CollectJob.DEFAULT_POSTS)
    }

    @Test fun thePauseBetweenPostsIsDrawnBetweenFortyAndNinetySeconds() {
        assertEquals(40_000L, CollectJob.pauseMs(0.0))
        assertEquals(90_000L, CollectJob.pauseMs(1.0))
        assertEquals(65_000L, CollectJob.pauseMs(0.5))
        // Out-of-range rolls are clamped, never trusted.
        assertEquals(40_000L, CollectJob.pauseMs(-4.0))
        assertEquals(90_000L, CollectJob.pauseMs(9.0))
    }

    @Test fun aChallengeStopsTheRunWhateverElseIsTrue() {
        assertEquals(CollectJob.Next.STOP_CHALLENGE, CollectJob.onScroll("challenge", true))
        assertEquals(CollectJob.Next.STOP_CHALLENGE, CollectJob.onScroll("challenge", false))
    }

    @Test fun aBareHomeUrlIsNotWorthOpening() {
        assertEquals(null, CollectJob.usableUrl(""))
        assertEquals(null, CollectJob.usableUrl(null))
        assertEquals(null, CollectJob.usableUrl("https://www.facebook.com/"))
        assertEquals(null, CollectJob.usableUrl("facebook.com"))
        assertEquals(null, CollectJob.usableUrl("https://www.facebook.com/home.php"))
        // A real page is kept exactly as given.
        assertEquals("https://www.facebook.com/someone/posts/123",
            CollectJob.usableUrl("https://www.facebook.com/someone/posts/123"))
        assertEquals("https://www.facebook.com/groups/5",
            CollectJob.usableUrl("https://www.facebook.com/groups/5"))
    }

    @Test fun aLoginWallStopsTheRun() {
        assertEquals(CollectJob.Next.STOP_LOGIN, CollectJob.onScroll("login", true))
    }

    @Test fun aPageThatWillNotScrollStopsTheRun() {
        assertEquals(CollectJob.Next.STOP_NOSCROLL, CollectJob.onScroll("noscroll", true))
        assertEquals(CollectJob.Next.STOP_NOSCROLL, CollectJob.onScroll("noscroll", false))
    }

    @Test fun aFinishedScrollOnTheListingMovesOn() {
        assertEquals(CollectJob.Next.SCROLL_DONE, CollectJob.onScroll("done", true))
        assertEquals(CollectJob.Next.SCROLL_DONE, CollectJob.onScroll("stopped", true))
    }

    @Test fun aFinishedScrollInsideAPostMeansThatPostIsReadyToRead() {
        assertEquals(CollectJob.Next.SCROLL_DONE, CollectJob.onScroll("done", false))
        assertEquals(CollectJob.Next.SCROLL_DONE, CollectJob.onScroll("stopped", false))
    }

    @Test fun aPostReadFromAListingHasAShorterPlanThanAStandalonePost() {
        val read = CollectJob.postReadPlan()
        val solo = CollectJob.scrollPlan("post")
        assertTrue(read.first < solo.first)
        assertTrue(read.second < solo.second)
        assertTrue(read.first > CollectJob.SCROLL_STEPS)
    }

    @Test fun stepsAreJustProgress() {
        assertEquals(CollectJob.Next.STEP, CollectJob.onScroll("step", true))
        assertEquals(CollectJob.Next.STEP, CollectJob.onScroll("start", true))
        assertEquals(CollectJob.Next.IGNORE, CollectJob.onScroll("something-else", true))
    }

    @Test fun aCellKeepsItsTextAndLosesItsLineBreaks() {
        assertEquals("\"سعر 120 جنيه\"", CollectJob.csvCell("سعر 120 جنيه"))
        assertEquals("\"a,b\"", CollectJob.csvCell("a,b"))
        assertEquals("\"he said \"\"ok\"\"\"", CollectJob.csvCell("he said \"ok\""))
        assertEquals("\"line one line two\"", CollectJob.csvCell("line one\nline two"))
    }

    @Test fun theExportIsRawAndHeaded() {
        val csv = CollectJob.csv(listOf(
            RawComment("https://facebook.com/posts/1", "أحمد", "2 س", "سعر 120"),
            RawComment("https://facebook.com/posts/1", "", "", "متاح؟")
        ))
        val lines = csv.trim().split("\n")
        assertTrue(lines[0].contains("Post link"))
        assertTrue(lines[0].contains("Commenter"))
        assertEquals(3, lines.size)
        assertTrue(lines[1].startsWith("\"https://facebook.com/posts/1\""))
        // The last column now says what the link points at; the text is still the row's own.
        assertTrue(lines[1].contains("\"سعر 120\""))
        assertTrue(lines[1].contains("\"post\""))
        assertTrue(lines[1].endsWith("\"comment\""))
        // An author the page did not show stays empty, not invented.
        assertTrue(lines[2].contains("\"\",\"\",\"متاح؟\""))
    }

    // ---- a group is not a post (20 December) ----

    @Test fun aGroupLinkIsAPageWorthReading() {
        assertNotNull(CollectJob.usableUrl("https://www.facebook.com/groups/123456"))
        assertNotNull(CollectJob.usableUrl("https://www.facebook.com/groups/123456/posts/789"))
    }

    @Test fun aGroupWithNoIdIsRefusedLikeTheBareHome() {
        assertNull(CollectJob.usableUrl("https://www.facebook.com/groups/"))
        assertNull(CollectJob.usableUrl("facebook.com/groups"))
    }

    @Test fun aClosedGroupSaysSoInsteadOfNoPosts() {
        assertEquals("private", CollectJob.startFailure("\"private\""))
        assertEquals("private", CollectJob.startFailure("private"))
    }

    @Test fun everyRefusalHasItsOwnWord() {
        assertEquals("login", CollectJob.startFailure("\"login\""))
        assertEquals("home", CollectJob.startFailure("\"feed\""))
        assertEquals("noposts", CollectJob.startFailure("\"nopost\""))
        assertEquals("noposts", CollectJob.startFailure("\"multi\""))
        assertEquals("nojs", CollectJob.startFailure("nojs"))
        assertNull(CollectJob.startFailure("\"go\""))
        assertNull(CollectJob.startFailure(null))
    }

    @Test fun theClosedGroupMessageIsNotTheNoPostsMessage() {
        val priv = CollectJob.summary(0, 0, "private")
        val none = CollectJob.summary(0, 0, "noposts")
        assertTrue(priv.contains("closed"))
        assertTrue(none.contains("No posts"))
        assertFalse(priv == none)
    }

    @Test fun theSummaryNamesTheGroup() {
        val s = CollectJob.summary(0, 0, "noposts", "جروب: CopyLine")
        assertTrue(s.contains("CopyLine"))
    }

    @Test fun aPostWithNoCommentsSaysSoInsteadOfNoPosts() {
        val s = CollectJob.summary(1, 0, "nocomments")
        assertTrue(s.contains("No comments"))
        assertFalse(s.contains("posts to open"))
    }

    @Test fun thePostCounterIsReadFromTheScrollLine() {
        assertEquals(537, CollectJob.reportedTotal("nomore window h+120 k54 t537"))
        assertEquals(537, CollectJob.reportedTotal("cap h+9 k0 t537"))
        assertEquals(0, CollectJob.reportedTotal("nomore window h+0 k3 t0"))
        assertEquals(0, CollectJob.reportedTotal(null))
    }

    @Test fun theClicksAreReadFromTheScrollLine() {
        assertEquals(54, CollectJob.reportedClicks("nomore window h+120 k54 t537"))
        assertEquals(0, CollectJob.reportedClicks("nomore window h+0 k0 t0"))
    }

    @Test fun aPostGetsALongerPlanThanAPage() {
        val post = CollectJob.scrollPlan("post")
        val page = CollectJob.scrollPlan("listing")
        assertTrue(post.first > page.first)
        assertTrue(post.second > page.second)
    }

    @Test fun theTimeCapSaysHowMuchOfHowMany() {
        assertTrue(CollectJob.summary(1, 420, "timecap", "", 537).contains("420"))
        assertTrue(CollectJob.summary(1, 420, "timecap", "", 537).contains("537"))
        assertTrue(CollectJob.summary(1, 420, "timecap").contains("420"))
        assertTrue(CollectJob.summary(1, 420, "done", "", 537).contains("537"))
    }

    @Test fun aClockStopIsItsOwnState() {
        assertEquals(CollectJob.Next.STOP_TIME, CollectJob.onScroll("time", false))
        assertEquals(CollectJob.Next.STOP_TIME, CollectJob.onScroll("time", true))
    }

    @Test fun aConsentWallHasItsOwnMessage() {
        val s = CollectJob.summary(0, 0, "consent")
        assertTrue(s.contains("consent"))
        assertFalse(s.contains("No posts"))
    }

    @Test fun theWaitHasACeiling() {
        assertTrue(CollectJob.WAIT_TRIES > 0)
        assertTrue(CollectJob.WAIT_STEP_MS > 0)
        // The wait is for a blank document only, and short: about two seconds, never the twelve it was.
        assertTrue(CollectJob.WAIT_TRIES * CollectJob.WAIT_STEP_MS <= 3_000L)
    }

    @Test fun theCsvSaysWhatTheLinkColumnPointsAt() {
        val csv = CollectJob.csv(listOf(
            RawComment("https://facebook.com/page", "أحمد", "2 س", "سعر 120", "page")
        ))
        val lines = csv.trim().split("\n")
        assertTrue(lines[0].contains("Source"))
        assertTrue(lines[1].contains("\"page\""))
        assertTrue(lines[1].endsWith("\"comment\""))
    }

    @Test fun aPostUrlIsNotAPageUrl() {
        assertTrue(CollectJob.isPostUrl("https://www.facebook.com/permalink.php?story_fbid=1&id=2"))
        assertTrue(CollectJob.isPostUrl("https://www.facebook.com/albansaqr/posts/12345"))
        assertTrue(CollectJob.isPostUrl("https://www.facebook.com/reel/999"))
        assertTrue(CollectJob.isPostUrl("https://www.facebook.com/watch/?v=42"))
        assertFalse(CollectJob.isPostUrl("https://www.facebook.com/albansaqr"))
        assertFalse(CollectJob.isPostUrl(""))
    }

    @Test fun aReplyIsNotACommentInTheCsv() {
        val csv = CollectJob.csv(listOf(
            RawComment("https://facebook.com/p/1", "أحمد", "2 س", "سعر 120", "post", false),
            RawComment("https://facebook.com/p/1", "سامي", "1 س", "متاح", "post", true)
        ))
        val lines = csv.trim().split("\n")
        assertTrue(lines[0].contains("Kind"))
        assertTrue(lines[1].endsWith("\"comment\""))
        assertTrue(lines[2].endsWith("\"reply\""))
    }

    @Test
    fun `no permalinks tells him to open the post`() {
        assertTrue(CollectJob.summary(0, 0, "openpost").contains("Open the post"))
    }
}
