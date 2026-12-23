package com.ahmed.fbclean5

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.File
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import java.util.concurrent.atomic.AtomicInteger

/**
 * The download engine against a real socket: real Range headers, a connection that really dies
 * half-way, real files on disk. This is the part a reader's bytes depend on, so it is run rather than
 * only read.
 */
class FetcherTest {

    private val body = ByteArray(300_000) { (it % 251).toByte() }
    private lateinit var server: TestServer
    private lateinit var dir: File

    @Before
    fun setUp() {
        dir = File(System.getProperty("java.io.tmpdir"), "fetcher-test-" + System.nanoTime())
        dir.mkdirs()
        Fetcher.resumes = 0; Fetcher.retries = 0; Fetcher.resumedKB = 0
        server = TestServer()
    }

    @After
    fun tearDown() {
        server.stop()
        dir.deleteRecursively()
    }

    private fun url() = "http://127.0.0.1:" + server.port + "/f"
    private fun target() = File(dir, "v.mp4")

    private fun run(dest: File = target()): File {
        Fetcher.fetch(url(), dest, "تنزيل", 0, 100, { _, _ -> }, allow = { true })
        return dest
    }

    /** The smallest HTTP server that can be told, per request, exactly what to send. */
    private inner class TestServer {
        private val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        val requests = AtomicInteger(0)
        val ranges: MutableList<String?> = Collections.synchronizedList(mutableListOf())
        var respond: (n: Int, range: String?, out: OutputStream) -> Unit = { _, _, _ -> }
        val port get() = socket.localPort

        private val acceptor = Thread {
            while (!socket.isClosed) {
                val s = try { socket.accept() } catch (e: Exception) { break }
                Thread {
                    try {
                        val input = s.getInputStream().bufferedReader()
                        input.readLine()
                        var range: String? = null
                        while (true) {
                            val line = input.readLine() ?: break
                            if (line.isEmpty()) break
                            if (line.lowercase().startsWith("range:")) range = line.substringAfter(":").trim()
                        }
                        val n = requests.incrementAndGet()
                        ranges.add(range)
                        respond(n, range, s.getOutputStream())
                        s.getOutputStream().flush()
                    } catch (e: Exception) {
                        // a response cut short on purpose lands here on the server side too
                    } finally {
                        runCatching { s.close() }
                    }
                }.apply { isDaemon = true }.start()
            }
        }.apply { isDaemon = true; start() }

        fun stop() { runCatching { socket.close() } }
    }

    private fun startAt(range: String?): Int =
        range?.removePrefix("bytes=")?.removeSuffix("-")?.toIntOrNull() ?: 0

    private fun OutputStream.sendFull(from: Int, status: String, total: Long = body.size.toLong()) {
        val len = body.size - from
        val head = if (from > 0) {
            "HTTP/1.1 $status\r\nContent-Length: $len\r\nContent-Range: bytes $from-${from + len - 1}/$total\r\nConnection: close\r\n\r\n"
        } else {
            "HTTP/1.1 $status\r\nContent-Length: $len\r\nConnection: close\r\n\r\n"
        }
        write(head.toByteArray())
        write(body, from, len)
        flush()
    }

    private fun OutputStream.sendStatus(code: Int) {
        write("HTTP/1.1 $code X\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
        flush()
    }

    @Test
    fun downloadsTheWholeFile() {
        server.respond = { _, range, out -> out.sendFull(startAt(range), if (range == null) "200 OK" else "206 Partial") }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(1, server.requests.get())
        assertEquals(0, Fetcher.resumes)
    }

    @Test
    fun aDroppedConnectionResumesInsteadOfStartingOver() {
        server.respond = { n, range, out ->
            if (n == 1) {
                // Promise the whole file, deliver half, then let the socket die.
                out.write("HTTP/1.1 200 OK\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray())
                out.write(body, 0, 120_000)
                out.flush()
            } else {
                out.sendFull(startAt(range), "206 Partial")
            }
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(2, server.requests.get())
        assertEquals(1, Fetcher.resumes)
        assertEquals("the second request must ask for the rest", "bytes=120000-", server.ranges[1])
    }

    @Test
    fun aServerThatIgnoresTheRangeDoesNotDuplicateBytes() {
        server.respond = { n, range, out ->
            if (n == 1) {
                out.write("HTTP/1.1 200 OK\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray())
                out.write(body, 0, 100_000)
                out.flush()
            } else {
                out.sendFull(0, "200 OK")      // the whole file again, range ignored
            }
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(2, server.requests.get())
        assertEquals(0, Fetcher.resumes)
    }

    @Test
    fun aFinishedLinkIsNotRetried() {
        server.respond = { _, _, out -> out.sendStatus(404) }
        try {
            run()
            fail("a 404 must not be swallowed")
        } catch (e: Fetcher.HttpStatus) {
            assertEquals(404, e.code)
        }
        assertEquals("a 404 must be asked once, not four times", 1, server.requests.get())
    }

    @Test
    fun aServerFaultIsRetried() {
        server.respond = { n, range, out ->
            if (n <= 2) out.sendStatus(503) else out.sendFull(startAt(range), "200 OK")
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(3, server.requests.get())
        assertEquals(2, Fetcher.retries)
    }

    @Test
    fun aPartialThatDoesNotBelongIsThrownAwayNotSpliced() {
        val dest = target()
        dest.writeBytes(ByteArray(100_000) { 7 })
        File(dest.path + ".src").writeText(url() + "\n" + body.size.toLong())
        // The server refuses the range, so what is on disk cannot be continued.
        server.respond = { _, range, out ->
            if (range != null) out.sendStatus(416) else out.sendFull(0, "200 OK")
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertTrue(server.requests.get() >= 2)
    }

    @Test
    fun aCompletePartialIsAcceptedWithoutAskingAgain() {
        val dest = target()
        dest.writeBytes(body)
        File(dest.path + ".src").writeText(url() + "\n" + body.size.toLong())
        server.respond = { _, range, out ->
            if (range != null) out.sendStatus(416) else out.sendFull(0, "200 OK")
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        // 1.4: the sidecar already proves the file complete, so the server is not asked at all.
        assertEquals(0, server.requests.get())
    }

    private val other = ByteArray(250_000) { ((it * 7) % 253).toByte() }

    private fun OutputStream.drop(total: Int, sent: Int, src: ByteArray) {
        write("HTTP/1.1 200 OK\r\nContent-Length: $total\r\nConnection: close\r\n\r\n".toByteArray())
        write(src, 0, sent)
        flush()
    }

    private fun OutputStream.partial(src: ByteArray, from: Int, rangeHeader: String?) {
        val len = src.size - from
        val cr = if (rangeHeader != null) "Content-Range: $rangeHeader\r\n" else ""
        write("HTTP/1.1 206 Partial\r\nContent-Length: $len\r\n${cr}Connection: close\r\n\r\n".toByteArray())
        write(src, from, len)
        flush()
    }

    /** The 1.1 guard never fired: the size was only recorded after a pass finished. */
    @Test
    fun aFileThatChangedSizeBetweenAttemptsIsNotSpliced() {
        server.respond = { n, range, out ->
            when {
                n == 1 -> out.drop(body.size, 120_000, body)
                range != null -> out.partial(other, 120_000, "bytes 120000-249999/250000")
                else -> out.sendFull0(other)
            }
        }
        val f = run()
        assertArrayEquals(other, f.readBytes())
    }

    /** A 206 that does not start where the file on disk ends must not be appended. */
    @Test
    fun aSliceFromAnotherOffsetIsNotAppended() {
        server.respond = { n, range, out ->
            when {
                n == 1 -> out.drop(body.size, 120_000, body)
                range != null -> out.partial(body, 0, "bytes 0-299999/300000")
                else -> out.sendFull0(body)
            }
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
    }

    @Test
    fun aSliceWithoutContentRangeIsNotAppended() {
        server.respond = { n, range, out ->
            when {
                n == 1 -> out.drop(body.size, 120_000, body)
                range != null -> out.partial(body, 120_000, null)
                else -> out.sendFull0(body)
            }
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
    }

    private fun OutputStream.sendFull0(src: ByteArray) {
        write("HTTP/1.1 200 OK\r\nContent-Length: ${src.size}\r\nConnection: close\r\n\r\n".toByteArray())
        write(src); flush()
    }

    @Test
    fun anotherHostIsRefusedBeforeAnyConnection() {
        try {
            Fetcher.fetch("https://example.com/x.mp4", target(), "x", 0, 100, { _, _ -> })
            fail("a non-cdn host must be refused")
        } catch (e: Exception) {
            assertTrue(e.message!!.contains("blocked"))
        }
    }

    private fun OutputStream.redirect(to: String) {
        write("HTTP/1.1 302 Found\r\nLocation: $to\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
        flush()
    }

    @Test
    fun aRedirectToAnotherHostIsRefusedNotFollowed() {
        // Same server, other host name: "localhost" is not the allowed 127.0.0.1.
        server.respond = { n, range, out ->
            if (n == 1) out.redirect("http://localhost:" + server.port + "/g")
            else out.sendFull(startAt(range), "200 OK")
        }
        try {
            Fetcher.fetch(url(), target(), "x", 0, 100, { _, _ -> }, allow = { it == "127.0.0.1" })
            fail("a redirect off the allowed host must not be followed")
        } catch (e: Exception) {
            assertTrue(e.message!!, e.message!!.contains("blocked"))
        }
        assertEquals("the second host must never be contacted", 1, server.requests.get())
    }

    @Test
    fun aRedirectWithinTheAllowedHostIsFollowed() {
        server.respond = { n, range, out ->
            if (n == 1) out.redirect("/g") else out.sendFull(startAt(range), if (range == null) "200 OK" else "206 Partial")
        }
        Fetcher.fetch(url(), target(), "x", 0, 100, { _, _ -> }, allow = { it == "127.0.0.1" })
        assertArrayEquals(body, target().readBytes())
        assertEquals(2, server.requests.get())
    }

    @Test
    fun aRedirectLoopGivesUp() {
        server.respond = { _, _, out -> out.redirect("/f") }
        try {
            Fetcher.fetch(url(), target(), "x", 0, 100, { _, _ -> }, allow = { true })
            fail("a loop must end")
        } catch (e: Exception) {
            assertTrue(e.message!!, e.message!!.contains("redirects"))
        }
    }

    @Test
    fun aFinishedDownloadIsReusedWhenTheLinkHasExpired() {
        server.respond = { _, range, out -> out.sendFull(startAt(range), if (range == null) "200 OK" else "206 Partial") }
        run()
        assertEquals(1, server.requests.get())
        // The signed link has now expired. The bytes on disk are complete, so no request is made.
        server.respond = { _, _, out -> out.sendStatus(403) }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(1, server.requests.get())
    }

    @Test
    fun discardRemovesTheFileAndItsSidecar() {
        server.respond = { _, range, out -> out.sendFull(startAt(range), if (range == null) "200 OK" else "206 Partial") }
        val f = run()
        assertTrue(File(f.path + ".src").exists())
        Fetcher.discard(f)
        assertTrue(!f.exists() && !File(f.path + ".src").exists())
        // And a fresh fetch of the same link starts from nothing.
        run()
        assertEquals(2, server.requests.get())
    }

    @Test
    fun aLinkDropThatLastsFiveAttemptsStillFinishes() {
        // 1.4 gave up after four attempts, which is shorter than a Wi-Fi to mobile-data switch.
        server.respond = { n, range, out ->
            if (n <= 4) out.sendStatus(503) else out.sendFull(startAt(range), "200 OK")
        }
        val f = run()
        assertArrayEquals(body, f.readBytes())
        assertEquals(5, server.requests.get())
    }

    @Test
    fun aFileLargerThanTheFreeSpaceIsRefusedBeforeAnyByteIsWritten() {
        server.respond = { _, _, out ->
            out.write("HTTP/1.1 200 OK\r\nContent-Length: 4000000000000000\r\nConnection: close\r\n\r\n".toByteArray())
            out.flush()
        }
        try {
            run()
            fail("must refuse")
        } catch (e: Fetcher.Refused) {
            assertTrue(e.message!!, e.message!!.contains("space"))
        }
        assertEquals("a refusal is not retried", 1, server.requests.get())
        assertTrue(!target().exists() || target().length() == 0L)
    }
}
