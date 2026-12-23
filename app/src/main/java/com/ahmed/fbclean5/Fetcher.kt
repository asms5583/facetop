package com.ahmed.fbclean5

import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * The download engine: one file at a time, continuing whatever is already on disk. It holds no
 * Android types on purpose, so the whole thing can be run against a real HTTP server in the unit
 * tests instead of only being read.
 *
 * The reason a download breaks on a phone is a dropped connection, not a bad link, so an attempt that
 * fails part-way keeps its bytes and the next attempt asks for the rest with a Range header. A 200
 * answer (the server ignored the range) or a file whose size changed means starting over; a 4xx means
 * the signed link itself is finished and repeating it only wastes the reader's time.
 */
object Fetcher {

    /**
     * For the report line. 1.1 could only say how many attempts were repeated, so a download that
     * never started and one that finished cleanly both read 0/0/0. Starts, finishes and failures are
     * counted here so the next report can tell those apart.
     */
    @Volatile var started = 0
    @Volatile var done = 0
    @Volatile var failed = 0
    /** How often a download continued from bytes already on disk, and how much was not fetched twice. */
    @Volatile var resumes = 0
    @Volatile var retries = 0
    @Volatile var resumedKB = 0L

    fun stats(): String = "$started/$done/$failed/$resumes/$retries/${resumedKB}KB"

    /**
     * Six attempts, about 9 s of waiting in all. Four attempts (6 s) was shorter than a phone takes
     * to move from Wi-Fi to mobile data, so a download that would have carried on failed instead.
     */
    const val MAX_ATTEMPTS = 6

    /** Room kept free besides the file itself: the merge writes a second copy before the gallery copy. */
    const val SPARE_BYTES = 32L * 1024 * 1024

    class HttpStatus(val code: Int) : Exception("HTTP $code")

    /** The link, or a redirect it led to, is not something to fetch. Never retried. */
    class Refused(msg: String) : Exception(msg)

    /** The bytes on disk belong to a different file: drop them and start again. */
    class RestartNeeded : Exception()

    /** True for the hosts a Facebook video or picture is actually served from. */
    fun isCdn(host: String): Boolean = host == "fbcdn.net" || host.endsWith(".fbcdn.net")

    fun fetch(
        url: String,
        dest: File,
        label: String,
        from: Int,
        to: Int,
        note: (String, Int) -> Unit,
        allow: (String) -> Boolean = ::isCdn,
    ) {
        started++
        try {
            fetchFile(url, dest, label, from, to, note, allow)
            done++
        } catch (e: Exception) {
            failed++
            throw e
        }
    }

    private fun fetchFile(
        url: String,
        dest: File,
        label: String,
        from: Int,
        to: Int,
        note: (String, Int) -> Unit,
        allow: (String) -> Boolean,
    ) {
        val h = URL(url).host
        if (!allow(h)) throw Exception("blocked address")
        val meta = File(dest.path + ".src")
        val metaUrl = if (meta.exists()) meta.readText().lineSequence().firstOrNull() else null
        if (dest.exists() && !Resume.sameSource(metaUrl, url)) {
            dest.delete(); meta.delete()
        }
        if (!meta.exists()) meta.writeText(url + "\n" + -1L)

        // A finished download is kept (with its size) until the caller discards it, so a merge that
        // failed afterwards does not cost the whole download again, and an expired link does not
        // matter for a file that is already complete.
        val knownTotal = meta.readText().lineSequence().elementAtOrNull(1)?.toLongOrNull() ?: -1L
        if (dest.exists() && Resume.complete(dest.length(), knownTotal)) return

        var last: Exception? = null
        for (attempt in 0..MAX_ATTEMPTS - 1) {
            val metaTotal = if (meta.exists()) {
                meta.readText().lineSequence().elementAtOrNull(1)?.toLongOrNull() ?: -1L
            } else -1L
            try {
                onePass(url, dest, meta, metaTotal, label, from, to, note, allow)
                // Keep the sidecar when the size is known: it is what proves the file complete.
                val kept = meta.readText().lineSequence().elementAtOrNull(1)?.toLongOrNull() ?: -1L
                if (kept <= 0) meta.delete()
                return
            } catch (e: Refused) {
                throw e
            } catch (e: RestartNeeded) {
                last = e
            } catch (e: HttpStatus) {
                if (!Resume.retryable(e.code)) throw e
                last = e
            } catch (e: Exception) {
                last = e
            }
            if (attempt < MAX_ATTEMPTS - 1) {
                retries++
                try { Thread.sleep(Resume.nextDelayMs(attempt)) } catch (_: InterruptedException) {}
            }
        }
        throw last ?: Exception("download failed")
    }

    /**
     * Opens the link and follows redirects by hand. HttpURLConnection follows them by itself, which
     * meant the Facebook-host check covered only the first URL: a redirect could carry the request to
     * any host. Every hop is checked against the same rule as the first link.
     */
    private fun open(url: String, have: Long, allow: (String) -> Boolean): HttpURLConnection {
        var cur = URL(url)
        for (hop in 0..4) {
            val c = cur.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.setRequestProperty("User-Agent", Cfg.UA)
            // Raw bytes only: a gzip-decoded body would make Content-Length and the Range offsets
            // disagree with what lands on disk.
            c.setRequestProperty("Accept-Encoding", "identity")
            c.connectTimeout = 15000
            c.readTimeout = 30000
            if (have > 0) c.setRequestProperty("Range", Resume.rangeHeader(have)!!)
            val code = try { c.responseCode } catch (e: Exception) { c.disconnect(); throw e }
            if (code !in intArrayOf(301, 302, 303, 307, 308)) return c
            val loc = c.getHeaderField("Location")
            c.disconnect()
            if (loc == null) throw Refused("redirect without a location")
            cur = URL(cur, loc)
            if (!allow(cur.host)) throw Refused("blocked address")
        }
        throw Refused("too many redirects")
    }

    /** Remove a link's file and its sidecar, once nothing needs them any more. */
    fun discard(dest: File) {
        dest.delete()
        File(dest.path + ".src").delete()
    }

    private fun onePass(
        url: String,
        dest: File,
        meta: File,
        metaTotal: Long,
        label: String,
        from: Int,
        to: Int,
        note: (String, Int) -> Unit,
        allow: (String) -> Boolean,
    ) {
        var have = if (dest.exists()) dest.length() else 0L
        var total: Long
        var append = false
        val c = open(url, have, allow)
        try {
            val code = c.responseCode
            if (code == 416 && have > 0) {
                // Nothing left to ask for. That is only the whole file when the size agrees with what
                // the earlier attempt recorded; otherwise the bytes on disk are something else.
                if (Resume.complete(have, metaTotal)) return
                dest.delete(); meta.writeText(url + "\n" + -1L)
                throw RestartNeeded()
            }
            if (code !in 200..299) throw HttpStatus(code)
            if (have > 0 && Resume.appends(code)) {
                val cr = c.getHeaderField("Content-Range")
                total = Resume.totalFromContentRange(cr)
                // A 206 is appendable only when it starts exactly where the file on disk ends and
                // names the full size; anything else would put bytes in the wrong place.
                if (Resume.startFromContentRange(cr) != have || total <= 0) {
                    dest.delete(); meta.writeText(url + "\n" + -1L)
                    throw RestartNeeded()
                }
                if (Resume.sizeChanged(metaTotal, total)) {
                    // Same link, different file: appending would splice two videos together.
                    dest.delete(); meta.writeText(url + "\n" + -1L)
                    throw RestartNeeded()
                }
                append = true
                resumes++
                resumedKB += have / 1024
            } else {
                if (have > 0) { dest.delete(); have = 0 }
                total = c.contentLengthLong
            }
            // Refuse before writing a byte when the phone cannot hold the file. A full disk used to
            // show up as a half-written file and a vague "No space left" at the very end.
            val need = (if (total > 0) total - (if (append) have else 0L) else 0L) + SPARE_BYTES
            val free = dest.absoluteFile.parentFile?.usableSpace ?: Long.MAX_VALUE
            if (free < need) throw Refused("not enough space: needs ${need / 1048576} MB free")
            // Remember the size as soon as the server states it. It used to be written only after a
            // pass finished, which is when the sidecar is deleted, so a resume never had a size to
            // compare and the changed-file check could not fire.
            if (total > 0) meta.writeText(url + "\n" + total)
            var done = have
            c.inputStream.use { i ->
                FileOutputStream(dest, append).use { o ->
                    val buf = ByteArray(64 * 1024)
                    var lastNote = 0L
                    while (true) {
                        val n = i.read(buf)
                        if (n < 0) break
                        o.write(buf, 0, n)
                        done += n
                        val now = System.currentTimeMillis()
                        if (now - lastNote > 500) {
                            lastNote = now
                            val p = if (total > 0) from + ((to - from) * done / total).toInt() else -1
                            note(if (append) "$label (resumed)" else label, p)
                        }
                    }
                }
            }
            // A short read is a dropped connection, not a finished file: keep the bytes and retry.
            if (total > 0 && dest.length() < total) throw Exception("${total - dest.length()} bytes short")
            meta.writeText(url + "\n" + total)
        } finally {
            c.disconnect()
        }
    }
}
