package com.ahmed.fbclean5

import kotlin.math.abs

/**
 * Which harvested quality group belongs to the video that is on screen.
 *
 * Kept free of Android types so the rules can be unit tested. The old rule fell back to "the newest
 * stream that was sniffed", and on a reel feed the newest streams are usually the next reels Facebook
 * preloaded, which is how a download could save a different video than the one being watched.
 */
object Pick {
    /** One sniffed stream, with the newest quality group harvested for it. */
    data class Cand(
        val seq: Int,        // sniff order: higher means the page requested it later
        val dur: Double,     // duration carried by the manifest, 0 when the manifest had none
        val lastSeg: Long,   // when a byte-range request for this stream last arrived, 0 = never
        val group: Manifests.Group
    )

    data class Result(
        val group: Manifests.Group?,
        val by: String,
        val liveAgeSec: Long,
        /** Age in seconds of the newest segment any candidate had, -1 when none ever had one. */
        val newestAgeSec: Long = -1L
    )

    /** A stream counts as playing if a segment of it arrived within this window. */
    const val LIVE_MS = 5000L

    /**
     * How much newer a duration match has to be than the next one to count as the watched video.
     * A preloaded neighbour asks for its first bytes once and then goes quiet, so a gap this wide is
     * the difference between "playing" and "prepared", not jitter.
     */
    const val RECENT_MS = 2000L

    fun choose(cands: List<Cand>, onScreen: Double, now: Long, liveMs: Long = LIVE_MS): Result {
        val seen = cands.filter { it.lastSeg > 0 }
        val live = cands.filter { it.lastSeg > 0 && now - it.lastSeg <= liveMs }
        val liveAge = if (live.isEmpty()) -1L else (now - live.maxOf { it.lastSeg }) / 1000
        val newestAge = if (seen.isEmpty()) -1L else (now - seen.maxOf { it.lastSeg }) / 1000

        // A duration only rules a stream out when both sides know it: an unknown duration proves
        // nothing, a contradicting one means this is a different video.
        fun fits(c: Cand) = c.dur <= 0 || onScreen <= 0 || abs(c.dur - onScreen) <= 1.0

        // The stream being fetched right now is the video being watched; a preloaded reel only asks
        // for its first bytes once and then goes quiet.
        val liveOk = live.filter { fits(it) }
        if (liveOk.isNotEmpty()) {
            val best = liveOk.maxByOrNull { it.lastSeg }!!
            return Result(best.group, if (onScreen > 0 && best.dur > 0) "dur+live" else "live", liveAge, newestAge)
        }
        if (onScreen > 0) {
            val durMatch = cands.filter { it.dur > 0 && abs(it.dur - onScreen) <= 1.0 }
            if (durMatch.size == 1) return Result(durMatch[0].group, "dur", liveAge, newestAge)
            // Several streams share the on-screen length. A buffered reel goes quiet within a couple of
            // seconds, so the one that asked for bytes most recently is the one that was playing, and
            // the preloaded neighbours are measurably older. Only a clear gap decides it: three reels
            // of the same length that all went quiet at once stay undecided rather than guessed.
            if (durMatch.size > 1) {
                val ranked = durMatch.sortedByDescending { it.lastSeg }
                val first = ranked[0]
                val second = ranked[1]
                if (first.lastSeg > 0 && (second.lastSeg == 0L || first.lastSeg - second.lastSeg >= RECENT_MS)) {
                    return Result(first.group, "dur+recent", liveAge, newestAge)
                }
            }
        }
        // Nothing is certain. Never guess: the caller tells the user instead of saving a wrong video.
        return Result(null, "none", liveAge, newestAge)
    }
}
