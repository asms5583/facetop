package com.ahmed.fbclean5

import android.net.Uri
import android.util.Base64
import kotlin.math.abs

/** Collects fbcdn .mp4 URLs that the page's player requests, with quality parsed from the efg param. */
object Sniffer {
    data class Item(
        val url: String,
        val height: Int,
        val audio: Boolean,
        val progressive: Boolean,
        val seq: Int,
        val time: Long,
        val lastSeg: Long = 0
    )

    private val items = LinkedHashMap<String, Item>()
    private var counter = 0

    @Synchronized
    fun offer(raw: String) {
        if (!raw.contains("fbcdn") || !raw.contains(".mp4")) return
        val qi = raw.indexOf('?')
        if (qi < 0) return
        val base = raw.substring(0, qi)
        if (!base.endsWith(".mp4")) return

        val params = raw.substring(qi + 1).split('&')
        // A request carrying a byte range is a segment fetch: the player is streaming that file right
        // now. A reel that is only preloaded fetches its first bytes once and then stays quiet, which
        // is what tells the watched video apart from the next one.
        val seg = params.any { it.startsWith("bytestart=") || it.startsWith("byteend=") }
        val kept = params.filter { !it.startsWith("bytestart=") && !it.startsWith("byteend=") }
        val clean = base + "?" + kept.joinToString("&")
        val now = System.currentTimeMillis()
        val old = items[clean]
        if (old != null) {
            if (seg) items[clean] = old.copy(lastSeg = now)
            return
        }

        val efg = params.firstOrNull { it.startsWith("efg=") }?.substring(4) ?: ""
        val tag = decodeTag(efg)
        val audio = tag.contains("audio", true)
        val progressive = tag.contains("progressive", true)
        val h = Regex("(\\d{3,4})p").find(tag)?.groupValues?.get(1)?.toIntOrNull() ?: 0

        items[clean] = Item(clean, h, audio, progressive, ++counter, now, if (seg) now else 0)
        while (items.size > 40) items.remove(items.keys.first())
    }

    private fun decodeTag(efg: String): String = try {
        var s = Uri.decode(efg).replace('+', '-').replace('/', '_')
        while (s.length % 4 != 0) s += "="
        String(Base64.decode(s, Base64.URL_SAFE))
    } catch (e: Exception) {
        ""
    }

    @Synchronized
    fun videos(): List<Item> =
        items.values.filter { !it.audio }.sortedByDescending { it.seq }.take(10)

    /**
     * Every video stream still in memory, newest first. The picker needs all of them: on a reel feed
     * the watched reel is often older than the ten preloads that arrived after it.
     */
    @Synchronized
    fun allVideos(): List<Item> =
        items.values.filter { !it.audio }.sortedByDescending { it.seq }

    /** Audio track captured closest in time to the chosen video. */
    @Synchronized
    fun audioFor(v: Item): Item? =
        items.values.filter { it.audio }.minByOrNull { abs(it.seq - v.seq) }

    @Synchronized fun audioCount() = items.values.count { it.audio }

    @Synchronized
    fun clear() = items.clear()
}
