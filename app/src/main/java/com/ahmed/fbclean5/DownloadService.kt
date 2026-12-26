package com.ahmed.fbclean5

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaMuxer
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.MediaStore
import android.widget.Toast
import java.io.File
import java.nio.ByteBuffer

class DownloadService : Service() {
    companion object {
        // One download at a time: a second tap while the first is running would write the same
        // partial file from two threads and corrupt it.
        private val running = java.util.concurrent.atomic.AtomicBoolean(false)

        /**
         * Which muxer wrote the last file, and what the check on it found. The report carries both, so
         * a download that silently produced a bad file shows up as a line and not as a surprise.
         */
        @Volatile var lastMux = "none"
        @Volatile var lastVerify = "none"
        /** How the last save into the gallery ended: ok, or the reason it did not. In the report. */
        @Volatile var lastSaved = "none"

        /** True while a download is in flight, so the screen can refuse a second tap itself. */
        fun isBusy(): Boolean = running.get()
        // The engine's counters, for the report line: this is how a resume shows up on his phone
        // without asking him to pull the network on purpose.
        fun stats(): String = Fetcher.stats()
    }

    private val CH = "downloads"
    private lateinit var nm: NotificationManager

    /** The last notification this service posted, so a refusal can re-post it unchanged. */
    @Volatile private var lastNote: Notification? = null
    /** Newest start id: stopSelf with an older one does not stop the service. */
    @Volatile private var latestStartId = 0
    /** What became of the compression, if he asked for one: goes on the result notification. */
    @Volatile private var tail = ""
    /** The gallery file this download produced, and its type: the result notification opens it. */
    @Volatile private var lastFile: android.net.Uri? = null
    @Volatile private var lastMime: String = ""

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH, "Downloads", NotificationManager.IMPORTANCE_LOW))
        // A second tap while a download is running must not touch that download. 1.1 posted a fresh
        // foreground notification over it and then removed it, so the progress vanished, and it
        // stopped the service with the newest startId, which is the running download's service.
        // So: no stopForeground, no stopSelf. startForeground is still called, because Android
        // requires it after every startForegroundService and kills the app otherwise; it re-posts the
        // running download's own last notification, so what the reader sees does not change.
        latestStartId = startId
        if (!running.compareAndSet(false, true)) {
            startForeground(1, lastNote ?: note("Preparing…", -1), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            toast("A download is running, wait for it to finish")
            return START_NOT_STICKY
        }

        startForeground(1, note("Preparing…", -1), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        prune()
        val kind = intent?.getStringExtra("kind") ?: "video"
        val v = intent?.getStringExtra("v")
        val a = intent?.getStringExtra("a")
        val vc = intent?.getStringExtra("vc") ?: ""
        val cmp = intent?.getBooleanExtra("cmp", false) ?: false
        tail = ""
        // A new download starts with nothing to open: a stale URI from the last one must never be
        // attached to a result that failed.
        lastFile = null
        lastMime = ""
        if (v == null) {
            finish()
            return START_NOT_STICKY
        }

        Thread {
            try {
                if (kind == "image") doImage(v) else doVideo(v, a, vc, cmp)
                val m = if (tail.isEmpty()) "Saved to the gallery" else "Saved to the gallery · $tail"
                toast(m)
                result(m)
            } catch (e: Fetcher.HttpStatus) {
                val m = if (e.code == 403 || e.code == 404 || e.code == 410)
                    "The link expired. Play the video again and tap download again"
                else "Download failed: ${e.message}"
                toast(m); result(m)
            } catch (e: Exception) {
                toast("Download failed: ${e.message}"); result("Download failed: ${e.message}")
            } finally {
                finish()
            }
        }.start()
        return START_NOT_STICKY
    }

    /** End of the one running download: leave foreground, stop with the NEWEST id, let the next tap in. */
    private fun finish() {
        val sid = latestStartId
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf(sid)
        running.set(false)
    }

    private fun note(text: String, pct: Int): Notification {
        val b = Notification.Builder(this, CH)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Face Two")
            .setContentText(text)
            .setOngoing(true)
        if (pct >= 0) b.setProgress(100, pct, false) else b.setProgress(0, 0, true)
        val n = b.build()
        lastNote = n
        return n
    }

    /**
     * The outcome as a notification that stays. A toast lasts a few seconds, and a download that
     * ends while he is in another app or the screen is off used to leave no trace at all.
     */
    private fun result(text: String) {
        try {
            val b = Notification.Builder(this, CH)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("Face Two")
                .setContentText(text)
                .setAutoCancel(true)
            // Open the file straight from the shade, in the app that shows it - the gallery for a
            // picture, the player for a video. No trip through FaceTop first, which is what he asked
            // for. The grant is on the URI itself, so the receiving app can read that one file.
            val u = lastFile
            if (Open.canOpen(u?.toString())) {
                val view = Intent(Intent.ACTION_VIEW)
                    .setDataAndType(u, lastMime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                // On a phone with no viewer at all, tapping opens the app rather than doing nothing.
                val target = if (packageManager.resolveActivity(view, 0) != null) view
                else Intent(this, MainActivity::class.java)
                val pi = PendingIntent.getActivity(this, 1, target,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                b.setContentIntent(pi)
                if (Open.canPlay(lastMime)) {
                    b.addAction(Notification.Action.Builder(
                        android.R.drawable.ic_media_play, Open.playLabel(), pi).build())
                }
            }
            nm.notify(2, b.build())
        } catch (_: Exception) {}
    }

    private fun toast(msg: String) =
        Handler(Looper.getMainLooper()).post { Toast.makeText(applicationContext, msg, Toast.LENGTH_LONG).show() }

    private fun doImage(url: String) {
        val f = part("i", url, ".jpg")
        fetch(url, f, "Downloading the picture", 0, 100)
        save(f, "FB_${System.currentTimeMillis()}.jpg", "image/jpeg", false)
        Fetcher.discard(f)
    }

    private fun doVideo(v: String, a: String?, vc: String, cmp: Boolean) {
        val t = System.currentTimeMillis()
        // Named after the link, not the moment, so a second attempt on the same link continues the
        // file that is already on disk instead of starting from zero.
        val vf = part("v", v, ".mp4")
        try {
            doVideo2(v, a, vc, t, vf, cmp)
        } catch (e: Exception) {
            // Keep the partial bytes (and their .src sidecar): the next attempt resumes from them.
            // Anything abandoned for a day is removed by prune().
            File(cacheDir, "m_$t.mp4").delete()
            throw e
        }
    }

    private fun doVideo2(v: String, a: String?, vc: String, t: Long, vf: File, cmp: Boolean) {
        fetch(v, vf, "Downloading the video", 0, if (a != null) 70 else 100)
        var out = vf
        if (a != null) {
            val af = part("a", a, ".mp4")
            fetch(a, af, "Downloading the audio", 70, 90)
            nm.notify(1, note("Merging audio and video…", 92))
            out = File(cacheDir, "m_$t.mp4")
            try {
                if (isVp9(vf)) remuxVp9(vf, af, out, vc) else mux(vf, af, out)
            } catch (e: Exception) {
                // A merge failure is not a network problem: the two inputs stay for a retry.
                out.delete()
                throw e
            }
        }
        val uri = try {
            save(out, "FB_$t.mp4", "video/mp4", true).also { lastSaved = "ok" }
        } catch (e: Exception) {
            // The last step is the one that decides whether he has a file: say it in the report.
            lastSaved = "err:" + (e.message ?: e.javaClass.simpleName).take(40)
            throw e
        }
        // He asked for this one download to be compressed: do it while the original is still whole
        // and in the gallery, and only replace it when the smaller copy has checked out.
        if (cmp) compress(out, uri, t)
        out.delete()
        // Only now are the downloaded halves of no use.
        Fetcher.discard(vf)
        if (a != null) Fetcher.discard(part("a", a, ".mp4"))
    }

    /** The on-disk partial for a link: same link, same file, whatever the moment. */
    private fun fetch(url: String, dest: File, label: String, from: Int, to: Int) {
        Fetcher.fetch(url, dest, label, from, to, note = { l, p -> nm.notify(1, note(l, p)) })
    }

    private fun part(kind: String, url: String, ext: String): File =
        File(cacheDir, kind + "_" + Integer.toHexString(url.hashCode()) + ext)

    /** Drop partials nobody came back for. A day is far longer than an fbcdn link lives. */
    private fun prune() {
        val cut = System.currentTimeMillis() - 24L * 3600 * 1000
        cacheDir.listFiles()?.forEach { f ->
            val n = f.name
            val ours = n.startsWith("v_") || n.startsWith("a_") || n.startsWith("i_") || n.startsWith("m_") ||
                n.startsWith("c_") || n.endsWith(".src")
            if (ours && f.lastModified() < cut) f.delete()
        }
    }

    private fun isVp9(f: File): Boolean {
        val ex = MediaExtractor()
        try {
            ex.setDataSource(f.path)
            for (i in 0 until ex.trackCount) {
                val m = ex.getTrackFormat(i).getString(android.media.MediaFormat.KEY_MIME) ?: ""
                if (m == "video/x-vnd.on2.vp9") return true
            }
            return false
        } finally { ex.release() }
    }

    private class ExReader(val ex: MediaExtractor) : Mp4Writer.Reader {
        private val buf = ByteBuffer.allocate(8 * 1024 * 1024)
        override fun read(): Mp4Writer.Sample? {
            buf.clear()
            val n = ex.readSampleData(buf, 0)
            if (n < 0) return null
            val d = ByteArray(n)
            buf.position(0); buf.get(d, 0, n)
            val s = Mp4Writer.Sample(d, ex.sampleTime, ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0)
            ex.advance()
            return s
        }
    }

    /** VP9 cannot go through MediaMuxer on this phone: write the MP4 by hand (see Mp4Writer). */
    private fun remuxVp9(video: File, audio: File, out: File, vc: String) {
        val vEx = MediaExtractor().apply { setDataSource(video.path) }
        val aEx = MediaExtractor().apply { setDataSource(audio.path) }
        try {
            val vIdx = track(vEx, "video/")
            val aIdx = track(aEx, "audio/")
            val vf = vEx.getTrackFormat(vIdx)
            val af = aEx.getTrackFormat(aIdx)
            if ((af.getString(android.media.MediaFormat.KEY_MIME) ?: "") != "audio/mp4a-latm") throw Exception("the audio is not AAC")
            vEx.selectTrack(vIdx); aEx.selectTrack(aIdx)
            val rate = af.getInteger(android.media.MediaFormat.KEY_SAMPLE_RATE)
            val ch = af.getInteger(android.media.MediaFormat.KEY_CHANNEL_COUNT)
            val csd = if (af.containsKey("csd-0")) {
                val b = af.getByteBuffer("csd-0")!!.duplicate(); b.position(0)
                ByteArray(b.remaining()).also { b.get(it) }
            } else {
                val idx = intArrayOf(96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000).indexOf(rate)
                if (idx < 0) throw Exception("the audio settings are missing")
                byteArrayOf(((2 shl 3) or (idx shr 1)).toByte(), (((idx and 1) shl 7) or (ch shl 3)).toByte())
            }
            val rot = if (vf.containsKey(android.media.MediaFormat.KEY_ROTATION)) vf.getInteger(android.media.MediaFormat.KEY_ROTATION) else 0
            // The merge is a sample-by-sample copy of both files, and on a 42 MB reel it takes long
            // enough that a notification frozen at one number reads as a stopped download. 92% is the
            // merge's own band, and it fills in as the bytes are written.
            val totalBytes = (video.length() + audio.length()).coerceAtLeast(1L)
            Mp4Writer.write(out, listOf(
                Mp4Writer.Track(true, ExReader(vEx), vf.getInteger(android.media.MediaFormat.KEY_WIDTH),
                    vf.getInteger(android.media.MediaFormat.KEY_HEIGHT), rot, codec = vc),
                Mp4Writer.Track(false, ExReader(aEx), sampleRate = rate, channels = ch, csd = csd)),
                onBytes = { done ->
                    try {
                        val pct = 92 + (done * 6 / totalBytes).toInt().coerceIn(0, 6)
                        nm.notify(1, note("Merging audio and video… $pct%", pct))
                    } catch (_: Exception) {}
                })
        } finally {
            vEx.release(); aEx.release()
        }
        // Read the file back before anyone is told it worked. A muxer that writes a corrupt MP4 is the
        // one failure that must never look like success: it is deleted here, and the download reports
        // the reason instead.
        val chk = MediaExtractor()
        try {
            chk.setDataSource(out.path)
            var v = false; var a = false; var vd = 0L; var ad = 0L; var vm = ""; var am = ""
            for (i in 0 until chk.trackCount) {
                val f = chk.getTrackFormat(i)
                val m = f.getString(android.media.MediaFormat.KEY_MIME) ?: ""
                val d = if (f.containsKey(android.media.MediaFormat.KEY_DURATION))
                    f.getLong(android.media.MediaFormat.KEY_DURATION) / 1000 else 0L
                if (m.startsWith("video/")) { v = true; vd = d; vm = m.substringAfter('/') }
                if (m.startsWith("audio/")) { a = true; ad = d; am = m.substringAfter('/') }
            }
            val size = out.length()
            val ok = v && a && size > 1024 && vd > 0 && ad > 0
            lastVerify = "tracks=${chk.trackCount} v=${vm}:${vd}ms a=${am}:${ad}ms bytes=$size " +
                (if (ok) "ok" else "FAILED")
            if (!ok) {
                try { out.delete() } catch (_: Exception) {}
                throw Exception("the result is not a valid file ($lastVerify)")
            }
        } finally { chk.release() }
    }

    private fun mux(video: File, audio: File, out: File) {
        try {
            muxPlatform(video, audio, out)
            lastMux = "platform"
        } catch (e: Exception) {
            // The platform muxer has no sample entry for some codecs - AV1 is the one that matters,
            // because a reel can be offered only as AV1 and was refused outright for it. media3's
            // Mp4Muxer writes it, and takes the same MediaCodec.BufferInfo the copy loop builds.
            // Anything the platform muxer already handles never reaches this line.
            try { out.delete() } catch (_: Exception) {}
            muxMedia3(video, audio, out)
            lastMux = "media3"
        }
    }

    private fun muxPlatform(video: File, audio: File, out: File) {
        val vEx = MediaExtractor().apply { setDataSource(video.path) }
        val aEx = try {
            MediaExtractor().apply { setDataSource(audio.path) }
        } catch (e: Exception) { vEx.release(); throw e }
        var m: MediaMuxer? = null
        var started = false
        try {
            val vIdx = track(vEx, "video/")
            val aIdx = track(aEx, "audio/")
            vEx.selectTrack(vIdx)
            aEx.selectTrack(aIdx)
            m = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            val vf = vEx.getTrackFormat(vIdx)
            val af = aEx.getTrackFormat(aIdx)
            val vt = try { m.addTrack(vf) } catch (e: Exception) {
                throw Exception("unsupported video: ${vf.getString(android.media.MediaFormat.KEY_MIME)}")
            }
            val at = try { m.addTrack(af) } catch (e: Exception) {
                throw Exception("unsupported audio: ${af.getString(android.media.MediaFormat.KEY_MIME)}")
            }
            m.start()
            started = true
            copy(vEx, m, vt)
            copy(aEx, m, at)
            m.stop()
            started = false
        } finally {
            try { if (started) m?.stop() } catch (_: Exception) {}
            try { m?.release() } catch (_: Exception) {}
            vEx.release()
            aEx.release()
        }
    }

    private fun muxMedia3(video: File, audio: File, out: File) {
        val vEx = MediaExtractor().apply { setDataSource(video.path) }
        val aEx = try {
            MediaExtractor().apply { setDataSource(audio.path) }
        } catch (e: Exception) { vEx.release(); throw e }
        var m: androidx.media3.muxer.Mp4Muxer? = null
        try {
            val vIdx = track(vEx, "video/")
            val aIdx = track(aEx, "audio/")
            vEx.selectTrack(vIdx)
            aEx.selectTrack(aIdx)
            val fos = java.io.FileOutputStream(out)
            m = androidx.media3.muxer.Mp4Muxer.Builder(fos).build()
            val vt = m.addTrack(toFormat(vEx.getTrackFormat(vIdx)))
            val at = m.addTrack(toFormat(aEx.getTrackFormat(aIdx)))
            copyM3(vEx, m, vt)
            copyM3(aEx, m, at)
            m.close()
            m = null
            try { fos.close() } catch (_: Exception) {}
        } finally {
            try { m?.close() } catch (_: Exception) {}
            vEx.release()
            aEx.release()
        }
    }

    /** A MediaExtractor format as media3 wants it, codec-specific data included. */
    private fun toFormat(f: android.media.MediaFormat): androidx.media3.common.Format {
        val b = androidx.media3.common.Format.Builder()
        b.setSampleMimeType(f.getString(android.media.MediaFormat.KEY_MIME) ?: "")
        val csd = ArrayList<ByteArray>()
        var i = 0
        while (true) {
            val bb = try { f.getByteBuffer("csd-$i") } catch (e: Exception) { null } ?: break
            val arr = ByteArray(bb.remaining()); bb.get(arr)
            if (arr.isNotEmpty()) csd.add(arr)
            i++
            if (i > 4) break
        }
        if (csd.isNotEmpty()) b.setInitializationData(csd)
        if (f.containsKey(android.media.MediaFormat.KEY_WIDTH)) b.setWidth(f.getInteger(android.media.MediaFormat.KEY_WIDTH))
        if (f.containsKey(android.media.MediaFormat.KEY_HEIGHT)) b.setHeight(f.getInteger(android.media.MediaFormat.KEY_HEIGHT))
        if (f.containsKey(android.media.MediaFormat.KEY_SAMPLE_RATE)) b.setSampleRate(f.getInteger(android.media.MediaFormat.KEY_SAMPLE_RATE))
        if (f.containsKey(android.media.MediaFormat.KEY_CHANNEL_COUNT)) b.setChannelCount(f.getInteger(android.media.MediaFormat.KEY_CHANNEL_COUNT))
        return b.build()
    }

    private fun copyM3(ex: MediaExtractor, m: androidx.media3.muxer.Mp4Muxer, track: androidx.media3.muxer.Muxer.TrackToken) {
        val buf = ByteBuffer.allocate(8 * 1024 * 1024)
        val info = MediaCodec.BufferInfo()
        while (true) {
            buf.clear()
            val n = ex.readSampleData(buf, 0)
            if (n < 0) break
            val flags = if (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0)
                MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
            info.set(0, n, ex.sampleTime, flags)
            m.writeSampleData(track, buf, info)
            ex.advance()
        }
    }

    private fun track(ex: MediaExtractor, prefix: String): Int {
        for (i in 0 until ex.trackCount) {
            val mime = ex.getTrackFormat(i).getString(android.media.MediaFormat.KEY_MIME) ?: ""
            if (mime.startsWith(prefix)) return i
        }
        throw Exception("no $prefix track in the file")
    }

    private fun copy(ex: MediaExtractor, m: MediaMuxer, track: Int) {
        val buf = ByteBuffer.allocate(8 * 1024 * 1024)
        val info = MediaCodec.BufferInfo()
        while (true) {
            buf.clear()
            val n = ex.readSampleData(buf, 0)
            if (n < 0) break
            val flags = if (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0)
                MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
            info.set(0, n, ex.sampleTime, flags)
            m.writeSampleData(track, buf, info)
            ex.advance()
        }
    }

    /**
     * Compress a saved download and, if the result checks out, put it in place of the original.
     * The original row is only removed after the smaller copy is fully written: a failure at any
     * point leaves him with the file he had.
     */
    private fun compress(f: File, uri: android.net.Uri, t: Long) {
        val orig = f.length()
        val po = try { Transcoder.probe(f) } catch (e: Exception) { Transcoder.Probe(true, false, 0, false) }
        val br = Compress.targetBitrate(orig, po.durUs / 1_000_000.0)
        if (br <= 0) { tail = Compress.failedText("the video length is unknown"); return }
        // Room for the copy beside the original: they both exist until the copy is verified.
        if (cacheDir.usableSpace < orig + 32L * 1024 * 1024) {
            tail = Compress.failedText("not enough free space")
            return
        }
        val cf = File(cacheDir, "c_$t.mp4")
        nm.notify(1, note("Compressing the video… 0%", 0))
        try {
            Transcoder.run(f, cf, br) { p -> nm.notify(1, note("Compressing the video… $p%", p)) }
        } catch (e: Exception) {
            cf.delete()
            tail = Compress.failedText((e.message ?: e.javaClass.simpleName).take(60))
            return
        }
        val pn = try { Transcoder.probe(cf) } catch (e: Exception) { Transcoder.Probe(false, false, 0, false) }
        val now = cf.length()
        val v = Compress.verdict(orig, now, po.durUs, pn.durUs, po.hasAudio, pn.hasVideo, pn.hasAudio, pn.firstFrameOk)
        if (!v.ok) {
            cf.delete()
            tail = if (v.notWorth) Compress.notWorthText(orig, now) else Compress.failedText(v.why)
            return
        }
        try {
            save(cf, "FB_${t}_small.mp4", "video/mp4", true)
        } catch (e: Exception) {
            cf.delete()
            tail = Compress.failedText("could not save the compressed copy")
            return
        }
        try { contentResolver.delete(uri, null, null) } catch (_: Exception) {}
        cf.delete()
        tail = Compress.savedText(orig, now)
    }

    private fun save(f: File, name: String, mime: String, video: Boolean): android.net.Uri {
        val cv = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, if (video) "Movies/FBClean" else "Pictures/FBClean")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val coll = if (video) MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        else MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val uri = contentResolver.insert(coll, cv) ?: throw Exception("MediaStore insert failed")
        try {
            val o = contentResolver.openOutputStream(uri) ?: throw Exception("MediaStore open failed")
            o.use { f.inputStream().use { i -> i.copyTo(it) } }
            cv.clear()
            cv.put(MediaStore.MediaColumns.IS_PENDING, 0)
            contentResolver.update(uri, cv, null, null)
            // The file that is now in the gallery. A compressed copy saved afterwards replaces this
            // one, which is right: the smaller file is the one left behind.
            lastFile = uri
            lastMime = mime
            return uri
        } catch (e: Exception) {
            // A half-written row stays hidden as "pending" and takes space: remove it.
            try { contentResolver.delete(uri, null, null) } catch (_: Exception) {}
            throw e
        }
    }
}
