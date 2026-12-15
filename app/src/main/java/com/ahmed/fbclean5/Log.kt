package com.ahmed.fbclean5

import android.content.Context
import java.io.File

/**
 * A small log file the app writes itself, so a process that Android kills in the background leaves
 * evidence behind.
 *
 * It exists for one reason: `onRenderProcessGone` cannot fire when the whole process is killed, and a
 * report taken after the app comes back has lost everything the previous process knew. Each line is
 * appended and flushed immediately, so a kill mid-write costs at most the line being written.
 *
 * What it holds: process start (with a launch id), pause and resume with the page URL, whether the
 * return was cold or normal, whether the WebView was rebuilt, and how the cold-URL restore ended.
 * No page content, no identifiers beyond the URL, and it never leaves the phone except when he shares
 * it himself from the menu.
 */
object Log {
    private const val NAME = "face.log"
    private const val MAX_BYTES = 60_000

    fun file(ctx: Context): File = File(ctx.filesDir, NAME)

    /** Append one line and flush. Synchronized: the WebView callbacks arrive on more than one thread. */
    @Synchronized
    fun event(ctx: Context?, line: String) {
        if (ctx == null) return
        try {
            val f = file(ctx)
            if (f.length() > MAX_BYTES) {
                // Keep the second half: the newest lines are the ones that explain the last kill.
                val txt = f.readText()
                f.writeText(txt.substring(txt.length / 2))
            }
            f.appendText(System.currentTimeMillis().toString() + " " + line + "\n")
        } catch (_: Exception) {}
    }

    fun lineCount(ctx: Context): Int = try {
        file(ctx).readLines().size
    } catch (_: Exception) { 0 }
}
