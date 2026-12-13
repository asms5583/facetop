package com.ahmed.fbclean5

/**
 * Where the back button goes from a video page. He wants the main feed, not the app's exit. Loading
 * the home page again rebuilds the whole feed, which is the slow part of "getting back"; when the
 * feed is already one or a few history entries behind, stepping back to it is instant and keeps
 * the page as it was. Only a video page may be skipped over: if something else (a profile, a
 * group) sits in between, the old behaviour stands and the home page is loaded.
 */
object Back {
    private val video = Regex("^/(reel|reels|watch|videos?|share/[rv])(/|$)")

    fun isVideoPath(path: String): Boolean = video.containsMatchIn(path)

    fun isHomePath(path: String): Boolean = path == "" || path == "/"

    /**
     * @param paths the URL path of every history entry, oldest first
     * @param index the current entry
     * @return how many steps to go back (negative), or 0 when the home page should be loaded
     */
    /**
     * Where any back press goes. His rule: back, anywhere in the app, lands on the main feed, and it
     * never walks up through history one screen at a time. Messages, notifications, an opened post,
     * its comments, a profile: all of them go to the feed in one press.
     *  - already on the feed: nothing at all. Loading it again would be exactly the refresh he does
     *    not want, so the page is left alone and the screen only arms the exit.
     *  - the feed is a few entries behind: step back to it. Instant, and the feed keeps the place it
     *    had instead of rebuilding from the network.
     *  - anything else (a long way from the feed, or no feed in the history at all): load it.
     */
    data class Plan(val steps: Int, val load: Boolean, val stay: Boolean)

    /** Two presses on the feed leave the app; the first one only asks. */
    fun armed(lastMs: Long, nowMs: Long, windowMs: Long = 2000): Boolean =
        lastMs > 0 && nowMs >= lastMs && nowMs - lastMs <= windowMs

    fun plan(paths: List<String>, index: Int, maxSteps: Int = 8): Plan {
        if (index < 0 || index >= paths.size) return Plan(0, true, false)
        if (isHomePath(paths[index])) return Plan(0, false, true)
        var i = index - 1
        var n = 0
        while (i >= 0 && n < maxSteps) {
            if (isHomePath(paths[i])) return Plan(i - index, false, false)
            i--
            n++
        }
        return Plan(0, true, false)
    }

    fun stepsToFeed(paths: List<String>, index: Int): Int {
        if (index < 1 || index >= paths.size) return 0
        var i = index - 1
        while (i >= 0 && index - i <= 8) {
            val p = paths[i]
            if (isHomePath(p)) return i - index
            if (!isVideoPath(p)) return 0
            i--
        }
        return 0
    }
}
