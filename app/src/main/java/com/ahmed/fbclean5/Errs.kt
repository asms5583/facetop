package com.ahmed.fbclean5

/**
 * Which page errors are worth the error panel. Only the four that mean Facebook cannot be reached:
 * a name that does not resolve, a refused connection, an I/O failure, a timeout. Any other
 * main-frame error leaves the page alone - Facebook's own redirect after start sometimes fails as
 * net::ERR_FAILED, and a panel over a page that was about to load is worse than no panel.
 *
 * The numbers are WebViewClient's own constants, written out because a JVM unit test cannot read
 * them from the stubbed android jar.
 */
object Errs {
    const val HOST_LOOKUP = -2
    const val CONNECT = -6
    const val IO = -7
    const val TIMEOUT = -8

    private val CONNECTION = setOf(HOST_LOOKUP, CONNECT, IO, TIMEOUT)

    fun isConnectionError(code: Int): Boolean = code in CONNECTION
}
