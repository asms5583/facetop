package com.ahmed.fbclean5

import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Re-encodes the picture of a finished MP4 at a lower bitrate and copies the sound untouched.
 * HEVC when the phone has an encoder for it, H.264 otherwise; either goes into MP4 with MediaMuxer.
 * Frames travel through ByteBuffers (no GL), so the size stays the same and only the bitrate drops.
 *
 * It needs a real MediaCodec, so it is not exercised by the unit tests; what decides whether its
 * result is used lives in [Compress] and is tested. Anything that goes wrong here throws [Fail] and
 * the caller keeps the original file.
 */
object Transcoder {
    class Fail(msg: String) : Exception(msg)

    private const val STALL_MS = 25_000L

    fun run(src: File, dst: File, bitrate: Long, progress: (Int) -> Unit) {
        val vEx = MediaExtractor()
        val aEx = MediaExtractor()
        var dec: MediaCodec? = null
        var enc: MediaCodec? = null
        var mux: MediaMuxer? = null
        var muxStarted = false
        try {
            vEx.setDataSource(src.path)
            aEx.setDataSource(src.path)
            var vi = -1
            var ai = -1
            for (i in 0 until vEx.trackCount) {
                val m = vEx.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: ""
                if (vi < 0 && m.startsWith("video/")) vi = i
                if (ai < 0 && m == "audio/mp4a-latm") ai = i
            }
            if (vi < 0) throw Fail("no picture")
            val vf = vEx.getTrackFormat(vi)
            val af = if (ai >= 0) aEx.getTrackFormat(ai) else null
            vEx.selectTrack(vi)
            if (ai >= 0) aEx.selectTrack(ai)
            val w0 = vf.getInteger(MediaFormat.KEY_WIDTH)
            val h0 = vf.getInteger(MediaFormat.KEY_HEIGHT)
            val w = w0 and 1.inv()
            val h = h0 and 1.inv()
            val fps = if (vf.containsKey(MediaFormat.KEY_FRAME_RATE)) vf.getInteger(MediaFormat.KEY_FRAME_RATE).coerceIn(10, 60) else 30
            val rot = if (vf.containsKey(MediaFormat.KEY_ROTATION)) vf.getInteger(MediaFormat.KEY_ROTATION) else 0
            val durUs = if (vf.containsKey(MediaFormat.KEY_DURATION)) vf.getLong(MediaFormat.KEY_DURATION) else 0L

            val mime = pickEncoder(w, h, fps, bitrate)
            val ef = MediaFormat.createVideoFormat(mime, w, h).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
                setInteger(MediaFormat.KEY_BIT_RATE, bitrate.coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
                setInteger(MediaFormat.KEY_FRAME_RATE, fps)
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            }
            enc = MediaCodec.createEncoderByType(mime)
            enc.configure(ef, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            enc.start()
            dec = MediaCodec.createDecoderByType(vf.getString(MediaFormat.KEY_MIME)!!)
            dec.configure(vf, null, null, 0)
            dec.start()

            mux = MediaMuxer(dst.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            mux.setOrientationHint(rot)
            var vTrack = -1
            var aTrack = -1
            val info = MediaCodec.BufferInfo()
            var inDone = false
            var encDone = false
            var lastMove = System.currentTimeMillis()
            var lastPct = -1

            // Take whatever the encoder has ready. Returns true when it produced something.
            fun drain(): Boolean {
                var moved = false
                while (true) {
                    val o = enc.dequeueOutputBuffer(info, 0)
                    if (o == MediaCodec.INFO_TRY_AGAIN_LATER) break
                    if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        if (muxStarted) throw Fail("the encoder changed the format")
                        vTrack = mux.addTrack(enc.outputFormat)
                        if (af != null) aTrack = mux.addTrack(af)
                        mux.start(); muxStarted = true
                        moved = true
                        continue
                    }
                    if (o < 0) continue
                    val buf = enc.getOutputBuffer(o)!!
                    if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                    if (info.size > 0) {
                        if (!muxStarted) throw Fail("the encoder started without a format")
                        buf.position(info.offset); buf.limit(info.offset + info.size)
                        mux.writeSampleData(vTrack, buf, info)
                        if (durUs > 0) {
                            val p = (info.presentationTimeUs * 90 / durUs).toInt().coerceIn(0, 90)
                            if (p != lastPct) { lastPct = p; progress(p) }
                        }
                    }
                    enc.releaseOutputBuffer(o, false)
                    moved = true
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) { encDone = true; break }
                }
                return moved
            }

            while (!encDone) {
                var moved = false
                if (!inDone) {
                    val i = dec.dequeueInputBuffer(5000)
                    if (i >= 0) {
                        val b = dec.getInputBuffer(i)!!
                        val n = vEx.readSampleData(b, 0)
                        if (n < 0) { dec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true }
                        else { dec.queueInputBuffer(i, 0, n, vEx.sampleTime, 0); vEx.advance() }
                        moved = true
                    }
                }
                val d = dec.dequeueOutputBuffer(info, 5000)
                if (d >= 0) {
                    val eos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
                    val pts = info.presentationTimeUs
                    // A free encoder input buffer is needed; keep draining the encoder while waiting.
                    var e = -1
                    while (e < 0) {
                        e = enc.dequeueInputBuffer(5000)
                        if (e < 0) {
                            drain()
                            if (System.currentTimeMillis() - lastMove > STALL_MS) throw Fail("the encoder stalled")
                        }
                    }
                    if (info.size > 0 && !eos || (info.size > 0 && eos)) {
                        val si = dec.getOutputImage(d) ?: throw Fail("the decoded picture is not available")
                        val di = enc.getInputImage(e) ?: throw Fail("the encoder input is not available")
                        try { copyImage(si, di, w, h) } finally { si.close() }
                        enc.queueInputBuffer(e, 0, w * h * 3 / 2, pts, if (eos) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
                    } else {
                        enc.queueInputBuffer(e, 0, 0, pts, if (eos) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
                    }
                    dec.releaseOutputBuffer(d, false)
                    moved = true
                }
                if (drain()) moved = true
                if (moved) lastMove = System.currentTimeMillis()
                else if (System.currentTimeMillis() - lastMove > STALL_MS) throw Fail("the encoder stalled")
            }

            // The sound is copied sample for sample.
            if (af != null) {
                val buf = ByteBuffer.allocate(1024 * 1024)
                val bi = MediaCodec.BufferInfo()
                while (true) {
                    buf.clear()
                    val n = aEx.readSampleData(buf, 0)
                    if (n < 0) break
                    bi.set(0, n, aEx.sampleTime, MediaCodec.BUFFER_FLAG_KEY_FRAME)
                    mux.writeSampleData(aTrack, buf, bi)
                    aEx.advance()
                }
            }
            progress(95)
            mux.stop(); muxStarted = false
        } catch (e: Fail) {
            throw e
        } catch (e: Exception) {
            throw Fail(e.javaClass.simpleName + (e.message?.let { ": $it" } ?: ""))
        } finally {
            try { if (muxStarted) mux?.stop() } catch (_: Exception) {}
            try { mux?.release() } catch (_: Exception) {}
            try { dec?.stop() } catch (_: Exception) {}
            try { dec?.release() } catch (_: Exception) {}
            try { enc?.stop() } catch (_: Exception) {}
            try { enc?.release() } catch (_: Exception) {}
            vEx.release(); aEx.release()
        }
    }

    private fun pickEncoder(w: Int, h: Int, fps: Int, bitrate: Long): String {
        val list = MediaCodecList(MediaCodecList.REGULAR_CODECS)
        for (m in arrayOf("video/hevc", "video/avc")) {
            val f = MediaFormat.createVideoFormat(m, w, h).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
                setInteger(MediaFormat.KEY_BIT_RATE, bitrate.coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
                setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            }
            if (list.findEncoderForFormat(f) != null) return m
        }
        throw Fail("no suitable encoder")
    }

    /** Copy the picture plane by plane, honouring each side's strides and the source's crop. */
    private fun copyImage(src: Image, dst: Image, w: Int, h: Int) {
        val crop = src.cropRect
        for (p in 0 until 3) {
            val sp = src.planes[p]
            val dp = dst.planes[p]
            val pw = if (p == 0) w else w / 2
            val ph = if (p == 0) h else h / 2
            val cx = if (p == 0) crop.left else crop.left / 2
            val cy = if (p == 0) crop.top else crop.top / 2
            val sb = sp.buffer
            val db = dp.buffer
            val row = ByteArray(pw)
            for (r in 0 until ph) {
                val sOff = (cy + r) * sp.rowStride + cx * sp.pixelStride
                val dOff = r * dp.rowStride
                if (sp.pixelStride == 1 && dp.pixelStride == 1) {
                    sb.position(sOff); sb.get(row, 0, pw)
                    db.position(dOff); db.put(row, 0, pw)
                } else {
                    for (c in 0 until pw) db.put(dOff + c * dp.pixelStride, sb.get(sOff + c * sp.pixelStride))
                }
            }
        }
    }

    /** What the checks need to know about a file, read the way a player would. */
    class Probe(val hasVideo: Boolean, val hasAudio: Boolean, val durUs: Long, val firstFrameOk: Boolean)

    fun probe(f: File): Probe {
        val ex = MediaExtractor()
        var v = false
        var a = false
        var dur = 0L
        try {
            ex.setDataSource(f.path)
            for (i in 0 until ex.trackCount) {
                val fm = ex.getTrackFormat(i)
                val m = fm.getString(MediaFormat.KEY_MIME) ?: ""
                if (m.startsWith("video/")) v = true
                if (m.startsWith("audio/")) a = true
                if (fm.containsKey(MediaFormat.KEY_DURATION)) dur = maxOf(dur, fm.getLong(MediaFormat.KEY_DURATION))
            }
        } finally { ex.release() }
        var ok = false
        val r = MediaMetadataRetriever()
        try {
            r.setDataSource(f.path)
            val bm = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            ok = bm != null
            bm?.recycle()
        } catch (_: Exception) {
        } finally { try { r.release() } catch (_: Exception) {} }
        return Probe(v, a, dur, ok)
    }
}
