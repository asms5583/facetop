package com.ahmed.fbclean5

/**
 * The decisions a resumable download makes, kept apart from the socket code so they can be tested
 * without a network. DownloadService owns the bytes on disk; this owns the arithmetic and the rules
 * about when a partial file may be continued and when an answer means "start again" or "give up".
 */
object Resume {

    /** The Range header for a start offset, or null when the whole file is wanted. */
    fun rangeHeader(from: Long): String? = if (from > 0) "bytes=$from-" else null

    /** Only a 206 lets us append; a 200 means the server ignored the range and sent the whole file. */
    fun appends(code: Int): Boolean = code == 206

    /** True when the partial file on disk belongs to this URL. */
    fun sameSource(metaUrl: String?, url: String): Boolean = metaUrl != null && metaUrl == url

    /** True when a known total from an earlier attempt disagrees with the one the server just gave. */
    fun sizeChanged(metaTotal: Long, total: Long): Boolean = metaTotal > 0 && total > 0 && metaTotal != total

    /** True when what is on disk is the whole file. */
    fun complete(existing: Long, total: Long): Boolean = total > 0 && existing >= total

    /**
     * Statuses worth another attempt on the same URL: the connection dropped, the server is busy, or
     * it is throttling us. Everything else (403, 404, 410) means the signed URL itself is finished and
     * repeating it only wastes the reader's time.
     */
    fun retryable(code: Int): Boolean = code >= 500 || code == 429 || code == 408

    /** Wait before attempt n (0-based): 400 ms, 800, 1600, 3200, capped. */
    fun nextDelayMs(attempt: Int): Long {
        val d = 400L shl attempt.coerceIn(0, 4)
        return if (d > 3200L) 3200L else d
    }

    /** First byte of the slice a 206 carries ("bytes 100-999/1000" gives 100), or -1 when absent. */
    fun startFromContentRange(cr: String?): Long {
        if (cr == null) return -1L
        val t = cr.trim().removePrefix("bytes").trim()
        val dash = t.indexOf('-')
        if (dash < 0) return -1L
        return t.substring(0, dash).trim().toLongOrNull() ?: -1L
    }

    /** Total size out of a Content-Range header like "bytes 100-999/1000", or -1 when it is absent. */
    fun totalFromContentRange(cr: String?): Long {
        if (cr == null) return -1L
        val slash = cr.lastIndexOf('/')
        if (slash < 0) return -1L
        return cr.substring(slash + 1).trim().toLongOrNull() ?: -1L
    }
}
