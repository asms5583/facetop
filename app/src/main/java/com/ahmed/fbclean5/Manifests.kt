package com.ahmed.fbclean5

import org.json.JSONArray

/** Quality lists (DASH manifests / progressive urls) harvested from Facebook's own responses. */
object Manifests {
    data class Rep(val url: String, val kind: String, val bw: Long, val label: String, val codec: String = "", val height: Int = 0)
    data class Group(val reps: List<Rep>, val seq: Int, val id: String = "", val dur: Double = 0.0)

    private val groups = ArrayList<Group>()
    private var seq = 0

    fun pathOf(u: String): String = u.substringAfter("://").substringAfter('/').substringBefore('?')

    @Synchronized
    fun add(json: String) {
        val arr = JSONArray(json)
        for (i in 0 until arr.length()) {
            val g = arr.getJSONObject(i)
            val rs = g.getJSONArray("reps")
            val list = ArrayList<Rep>()
            for (j in 0 until rs.length()) {
                val r = rs.getJSONObject(j)
                list.add(Rep(r.getString("u"), r.getString("k"), r.optLong("b", 0), r.optString("l", ""), r.optString("c", ""), r.optInt("h", 0)))
            }
            if (list.isNotEmpty()) {
                groups.add(Group(list, ++seq, g.optString("id", ""), g.optDouble("d", 0.0)))
            }
        }
        while (groups.size > 60) groups.removeAt(0)
    }

    @Synchronized fun count() = groups.size

    /** Counts per codec family over everything harvested, e.g. "v:avc1x3,vp09x4 a:mp4ax2". Numbers only. */
    @Synchronized
    fun codecSummary(): String {
        fun fam(c: String) = if (c.isEmpty()) "?" else c.substringBefore('.').substringBefore(',')
        val all = groups.flatMap { it.reps }
        fun part(k: String) = all.filter { it.kind == k }.groupingBy { fam(it.codec) }.eachCount()
            .entries.joinToString(",") { "${it.key}x${it.value}" }
        return "v:${part("v")} a:${part("a")} p:${part("p")}"
    }

    fun videoOk(c: String): Boolean {
        val f = c.lowercase()
        return f.isEmpty() || f.startsWith("avc1") || f.startsWith("avc3") || f.startsWith("hvc1") ||
            f.startsWith("hev1") || f.startsWith("mp4v")
    }

    fun isVp9(c: String): Boolean = c.lowercase().let { it.startsWith("vp09") || it.startsWith("vp9") }

    fun audioOk(c: String): Boolean {
        val f = c.lowercase()
        return f.isEmpty() || f.startsWith("mp4a")
    }

    /** Every group that contains the stream at this path, oldest first. */
    @Synchronized
    fun groupsFor(path: String): List<Group> = groups.filter { g -> g.reps.any { pathOf(it.url) == path } }

    /** The newest group that contains the stream the player is actually fetching. */
    @Synchronized
    fun findFor(path: String): Group? =
        groups.lastOrNull { g -> g.reps.any { pathOf(it.url) == path } }
}
