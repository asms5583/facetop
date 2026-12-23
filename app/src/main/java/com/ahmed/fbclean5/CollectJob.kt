package com.ahmed.fbclean5

/**
 * One comment exactly as Facebook showed it. Nothing is inferred, nothing is filtered: the price
 * hunting is Saad's job on his side, and a comment that is not a price is still a comment he may want.
 */
data class RawComment(
    val postUrl: String,
    val author: String,
    val time: String,
    val text: String,
    /** What the link column actually points at: a post, or the page the post was read on. */
    val src: String = "post",
    /** A row that sits inside another row: a reply, not a comment. */
    val reply: Boolean = false
)

/**
 * The batch collector: open a page he gives once, scroll it slowly, open each of the first few posts,
 * read their comments, and hand back one raw CSV.
 *
 * The decisions live here, apart from the screen, because they are the ones that must not drift: how
 * many posts, what a page report means, and what a CSV cell may contain. The rule that outranks the
 * rest is in [onScroll]: a challenge stops the whole run, and nothing retries.
 */
object CollectJob {
    const val MIN_POSTS = 1
    const val MAX_POSTS = 5
    const val DEFAULT_POSTS = 4

    /** Slow scroll on the listing: 60 steps at 1.5 s is a minute and a half, then it stops anyway. */
    const val SCROLL_STEPS = 60

    /**
     * A post with hundreds of comments needs hundreds of steps, so its ceiling is the wall clock rather
     * than a step count: twelve minutes, one click per step, and it stops by itself when the count holds.
     */
    const val POST_SCROLL_STEPS = 900
    const val POST_TIME_MS = 12 * 60_000L
    const val LISTING_TIME_MS = 3 * 60_000L

    /**
     * A short wait, and only for a document with no articles at all - a blank page that is still being
     * built. 3 tries, 700 ms apart: about two seconds, not twelve.
     */
    const val WAIT_STEP_MS = 700L
    const val WAIT_TRIES = 3

    /** How many steps and how long for the page the run is on. */
    fun scrollPlan(kind: String): Pair<Int, Long> =
        if (kind == "post") Pair(POST_SCROLL_STEPS, POST_TIME_MS) else Pair(SCROLL_STEPS, LISTING_TIME_MS)

    /**
     * A post opened from a listing is read on its own, with the same patience and the same clicks, but
     * on a shorter clock: four posts at twelve minutes each would be a run of an hour.
     */
    const val POST_READ_STEPS = 300
    const val POST_READ_TIME_MS = 4 * 60_000L
    fun postReadPlan(): Pair<Int, Long> = Pair(POST_READ_STEPS, POST_READ_TIME_MS)

    /** The post's own comment counter, read from the scroll's closing line (`t537`), 0 when unknown. */
    fun reportedTotal(reason: String?): Int {
        val m = Regex("(?:^|\\s)t(\\d+)").find(reason ?: "") ?: return 0
        return m.groupValues[1].toIntOrNull() ?: 0
    }

    /** The clicks the run spent on "view more comments" (`k57`), 0 when unknown. */
    fun reportedClicks(reason: String?): Int {
        val m = Regex("(?:^|\\s)k(\\d+)").find(reason ?: "") ?: return 0
        return m.groupValues[1].toIntOrNull() ?: 0
    }

    fun clampPosts(n: Int): Int = n.coerceIn(MIN_POSTS, MAX_POSTS)

    /**
     * A URL worth opening. The home feed is not: the run would reload Facebook's home page - the black
     * splash he saw - and collect nothing. `null` means "refuse and tell him to open the page first".
     */
    fun usableUrl(raw: String?): String? {
        val u = (raw ?: "").trim()
        if (u.isEmpty()) return null
        val bare = u.replace("https://", "").replace("http://", "").trimEnd('/').lowercase()
        if (bare == "facebook.com" || bare == "www.facebook.com" || bare == "m.facebook.com" ||
            bare == "web.facebook.com" || bare == "facebook.com/home.php" || bare == "www.facebook.com/home.php" ||
            // A group with no id is the same nothing as the bare home: there is no group to read yet.
            bare == "facebook.com/groups" || bare == "www.facebook.com/groups" ||
            bare == "m.facebook.com/groups" || bare == "web.facebook.com/groups"
        ) return null
        return u
    }

    /**
     * Whether a URL is a post's own permalink. The CSV says what its link column points at, so a row read
     * on a page is never labelled as a post.
     */
    fun isPostUrl(url: String?): Boolean {
        val u = (url ?: "").trim()
        if (u.isEmpty()) return false
        return Regex("(story_fbid|/posts/|/permalink|/photo(?:\\.php|/|$)|/videos?/|/reel/|/watch)", RegexOption.IGNORE_CASE).containsMatchIn(u)
    }

    /**
     * Why the scroll refused to start, or null when it started. A group is the reason this exists: it is
     * not a post and not the feed, and a closed one has to say so instead of "no posts".
     */
    fun startFailure(reply: String?): String? {
        val s = reply ?: ""
        return when {
            s.contains("private") -> "private"
            s.contains("login") -> "login"
            s.contains("feed") -> "home"
            s.contains("nopost") || s.contains("multi") -> "noposts"
            s.contains("nojs") -> "nojs"
            else -> null
        }
    }

    /**
     * «عدد بسيط في أوقات عشوائية» (20 December): the pause between one post and the next is drawn, not
     * fixed - 40 to 90 seconds. A run that opens five posts at the same interval every time is a
     * pattern; one that wanders is not. [roll] is 0..1, so the decision stays testable.
     */
    fun pauseMs(roll: Double): Long = 40_000L + (roll.coerceIn(0.0, 1.0) * 50_000.0).toLong()

    /** What the job does with a state the page reported from its scroll. */
    enum class Next { SCROLL_DONE, STOP_CHALLENGE, STOP_NOSCROLL, STOP_LOGIN, STOP_TIME, STEP, IGNORE }

    fun onScroll(state: String, isListing: Boolean): Next = when {
        state == "challenge" -> Next.STOP_CHALLENGE
        // Nothing moved the page after three tries: the run says so instead of sitting there silent.
        state == "noscroll" -> Next.STOP_NOSCROLL
        state == "login" -> Next.STOP_LOGIN
        // The clock ran out: what was loaded is still read, then the run says how much of how many.
        state == "time" -> Next.STOP_TIME
        // Done on a listing moves on to the posts; done inside a post means that post is ready to read.
        state == "done" || state == "stopped" -> Next.SCROLL_DONE
        state == "step" || state == "start" -> Next.STEP
        else -> Next.IGNORE
    }

    /**
     * A CSV cell. Quotes are doubled, a newline becomes a space (a cell that spans lines is what breaks
     * a spreadsheet import), and everything else is kept exactly as it was written.
     */
    fun csvCell(s: String): String {
        val v = (s ?: "").replace("\"", "\"\"").replace("\r", " ").replace("\n", " ")
        return "\"" + v + "\""
    }

    /** The raw export: one row per comment, post link first, then who said it, when, and what. */
    fun csv(rows: List<RawComment>): String {
        val sb = StringBuilder()
        sb.append("Post link,Commenter,Date,Comment,Source,Kind\n")
        for (r in rows) {
            sb.append(csvCell(r.postUrl)).append(',')
                .append(csvCell(r.author)).append(',')
                .append(csvCell(r.time)).append(',')
                .append(csvCell(r.text)).append(',')
                .append(csvCell(r.src)).append(',')
                .append(csvCell(if (r.reply) "reply" else "comment")).append('\n')
        }
        return sb.toString()
    }

    /** A one-line summary of a run, for the dialog that ends it. */
    fun summary(posts: Int, comments: Int, stopped: String, where: String = "", total: Int = 0): String = when (stopped) {
        "timecap" -> if (total > 0) "Out of time: collected $comments comments of $total."
            else "Out of time: collected $comments comments."
        "done" -> if (posts == 1 && total > 0) "Done: $comments comments of $total on this post."
            else if (posts == 1) "Done: $comments comments on this post."
            else "Done: $posts posts and $comments comments."
        "challenge" -> "Stopped: Facebook asked for a check or warned. $posts posts and $comments comments were read before I stopped."
        "him" -> "Stopped as you asked. $posts posts and $comments comments."
        "noposts" -> if (where.isEmpty()) "No posts to open on this page."
            else "No posts to open in " + where + ". If the group is closed or its posts are under another tab, open the Discussion tab, check they are visible, then try again."
        "openpost" -> "I couldn't read the post links from this page. Open the post itself (tap its timestamp) and then choose Collect post comments."
        "nocomments" -> "No comments on this post."
        "private" -> "This group is closed or private, so its posts are not visible. If you are a member, open it, check the posts show, then try again."
        "consent" -> "Facebook is showing a consent screen (cookies or terms) and the page behind it is empty. Accept it once, then try again."
        "nojs" -> "The page is still loading. Wait a second and try again."
        "timeout" -> "The page took too long, so I stopped. $posts posts and $comments comments."
        "left" -> "The page left Facebook, so I stopped. $posts posts and $comments comments."
        "noscroll" -> "The page does not scroll in this app (tried the window, the container, scrollIntoView and the wheel). " +
            "Send the report and I will fit it to this page."
        "login" -> "The page is a login screen - the app is not signed in. Sign in to Facebook first, then try again."
        "home" -> "You are on the main feed. Open the page or post you want to collect first, then open the menu."
        else -> "Done: $posts posts and $comments comments."
    }
}
