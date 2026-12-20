package com.ahmed.fbclean5

/**
 * One comment exactly as Facebook showed it. Nothing is inferred, nothing is filtered: the price
 * hunting is Saad's job on his side, and a comment that is not a price is still a comment he may want.
 */
data class RawComment(val postUrl: String, val author: String, val time: String, val text: String)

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
    enum class Next { SCROLL_DONE, STOP_CHALLENGE, STOP_NOSCROLL, STOP_LOGIN, STEP, IGNORE }

    fun onScroll(state: String, isListing: Boolean): Next = when {
        state == "challenge" -> Next.STOP_CHALLENGE
        // Nothing moved the page after three tries: the run says so instead of sitting there silent.
        state == "noscroll" -> Next.STOP_NOSCROLL
        state == "login" -> Next.STOP_LOGIN
        (state == "done" || state == "stopped") && isListing -> Next.SCROLL_DONE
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
        sb.append('\uFEFF')
        sb.append("لينك البوست,صاحب التعليق,التاريخ,التعليق\n")
        for (r in rows) {
            sb.append(csvCell(r.postUrl)).append(',')
                .append(csvCell(r.author)).append(',')
                .append(csvCell(r.time)).append(',')
                .append(csvCell(r.text)).append('\n')
        }
        return sb.toString()
    }

    /** A one-line summary of a run, for the dialog that ends it. */
    fun summary(posts: Int, comments: Int, stopped: String, where: String = ""): String = when (stopped) {
        "challenge" -> "وقفت: فيسبوك طالب تحقق أو حذّر. اتبعت $posts بوست و $comments تعليق قبل ما أقف."
        "him" -> "وقفت زي ما طلبت. $posts بوست و $comments تعليق."
        "noposts" -> if (where.isEmpty()) "ملقتش بوستات أفتحها على الصفحة دي."
            else "ملقتش بوستات أفتحها في " + where + ". لو الجروب مقفول أو بوستاته في قسم تاني، افتح تبويب النقاش وشوفها ظاهرة، وبعدين جرّب تاني."
        "nocomments" -> "مفيش تعليقات على البوست ده."
        "private" -> "الجروب ده مقفول أو خاص، فمش شايف بوستاته. لو انت عضو فيه، افتحه وشوف البوستات ظاهرة، وبعدين جرّب تاني."
        "nojs" -> "الصفحة لسه بتحمّل. استنى ثانية وجرّب تاني."
        "timeout" -> "الصفحة خدت وقت طويل، فوقفت. $posts بوست و $comments تعليق."
        "left" -> "الصفحة خرجت من فيسبوك، فوقفت. $posts بوست و $comments تعليق."
        "noscroll" -> "الصفحة مش بتتسكرول في التطبيق ده (جربت النافذة والحاوية والـscrollIntoView والعجلة). " +
            "ابعت التقرير وأنا أظبطه على شكلها."
        "login" -> "الصفحة طالعة شاشة دخول - التطبيق مش مسجل دخول فيها. سجّل دخولك في فيسبوك الأول وبعدين جرّب."
        "home" -> "انت على الفيد الرئيسي. افتح الصفحة أو البوست اللي عايز تجمعه الأول، وبعدين افتح القائمة."
        else -> "خلصت: $posts بوست و $comments تعليق."
    }
}
