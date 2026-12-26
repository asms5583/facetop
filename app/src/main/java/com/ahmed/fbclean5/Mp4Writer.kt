package com.ahmed.fbclean5

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.io.RandomAccessFile

/**
 * Minimal MP4 writer used when the platform MediaMuxer refuses a codec (VP9 in MP4).
 * Layout: ftyp, mdat (video and audio samples interleaved by time), moov at the end.
 * Pure Kotlin/JVM, no Android classes, so it can be tested on a computer.
 */
object Mp4Writer {
    class Sample(val data: ByteArray, val timeUs: Long, val sync: Boolean)

    interface Reader { fun read(): Sample? }

    class Track(
        val isVideo: Boolean,
        val reader: Reader,
        val width: Int = 0,
        val height: Int = 0,
        val rotation: Int = 0,
        val sampleRate: Int = 0,
        val channels: Int = 0,
        val csd: ByteArray? = null,   // AAC AudioSpecificConfig
        val codec: String = ""        // VP9 codec string, e.g. vp09.00.40.08
    )

    private class Rec(val track: Track) {
        val sizes = ArrayList<Int>()
        val times = ArrayList<Long>()
        val offsets = ArrayList<Long>()
        val syncs = ArrayList<Int>() // 1-based sample numbers
        var cur: Sample? = null
        val ts: Int get() = if (track.isVideo) 90000 else track.sampleRate

        fun advance() {
            while (true) {
                val s = track.reader.read()
                if (s == null) { cur = null; return }
                // AAC priming samples carry negative times: drop them
                if (!track.isVideo && s.timeUs < 0) continue
                cur = s
                return
            }
        }
    }

    fun write(out: File, tracks: List<Track>, onBytes: ((Long) -> Unit)? = null) {
        require(tracks.isNotEmpty())
        val recs = tracks.map { Rec(it) }
        recs.forEach { it.advance() }
        if (recs.any { it.cur == null }) throw Exception("empty file")
        val base = recs.minOf { it.cur!!.timeUs }

        RandomAccessFile(out, "rw").use { f ->
            f.setLength(0)
            f.write(ftyp())
            val mdatStart = f.filePointer
            f.writeInt(0) // size placeholder
            f.write("mdat".toByteArray())
            var pos = f.filePointer
            var lastReport = 0L
            while (true) {
                var pick: Rec? = null
                for (r in recs) {
                    val c = r.cur ?: continue
                    if (pick == null || c.timeUs < pick.cur!!.timeUs) pick = r
                }
                val r = pick ?: break
                val s = r.cur!!
                f.write(s.data)
                r.sizes.add(s.data.size)
                r.times.add(s.timeUs - base)
                r.offsets.add(pos)
                if (s.sync) r.syncs.add(r.sizes.size)
                pos += s.data.size
                // His 2026-12-26 report: the merge sat at one number while 42 MB were copied through
                // this loop, so a working download looked stopped. Every 2 MB is reported.
                if (onBytes != null && pos - lastReport >= 2L * 1024 * 1024) { lastReport = pos; onBytes(pos) }
                r.advance()
            }
            val mdatSize = pos - mdatStart
            if (mdatSize > 0xFFFFFFFFL || pos > 0xFFFFFFFFL) throw Exception("the file is too big")
            val moovBytes = moov(recs)
            f.write(moovBytes)
            f.seek(mdatStart)
            f.writeInt(mdatSize.toInt())
        }
    }

    // ---------- boxes ----------

    private fun box(type: String, body: ByteArray): ByteArray {
        val o = ByteArrayOutputStream()
        val d = DataOutputStream(o)
        d.writeInt(body.size + 8)
        d.write(type.toByteArray())
        d.write(body)
        return o.toByteArray()
    }

    private fun full(type: String, version: Int, flags: Int, body: ByteArray): ByteArray {
        val o = ByteArrayOutputStream()
        val d = DataOutputStream(o)
        d.writeInt((version shl 24) or (flags and 0xFFFFFF))
        d.write(body)
        return box(type, o.toByteArray())
    }

    private fun bytes(block: DataOutputStream.() -> Unit): ByteArray {
        val o = ByteArrayOutputStream()
        DataOutputStream(o).block()
        return o.toByteArray()
    }

    private fun cat(vararg parts: ByteArray): ByteArray {
        val o = ByteArrayOutputStream()
        parts.forEach { o.write(it) }
        return o.toByteArray()
    }

    private fun ftyp() = box("ftyp", bytes {
        write("isom".toByteArray()); writeInt(0x200)
        write("isom".toByteArray()); write("iso2".toByteArray()); write("mp41".toByteArray())
    })

    private fun moov(recs: List<Rec>): ByteArray {
        val movieTs = 1000
        // per-track media timeline in track timescale
        class T(val r: Rec) {
            val tsTimes = r.times.map { Math.round(it * r.ts / 1_000_000.0) }
            val durs: List<Long>
            init {
                val d = ArrayList<Long>()
                for (i in tsTimes.indices) {
                    d.add(if (i + 1 < tsTimes.size) tsTimes[i + 1] - tsTimes[i] else if (i > 0) d[i - 1] else if (r.track.isVideo) 3000 else 1024)
                }
                durs = d
            }
            val mediaDur = durs.sum()
            val startMs = r.times.first() / 1000
            val durMs = Math.round(mediaDur * 1000.0 / r.ts)
        }
        val ts = recs.map { T(it) }
        val movieDur = ts.maxOf { it.startMs + it.durMs }

        val mvhd = full("mvhd", 0, 0, bytes {
            writeInt(0); writeInt(0); writeInt(movieTs); writeInt(movieDur.toInt())
            writeInt(0x00010000); writeShort(0x0100); writeShort(0); writeInt(0); writeInt(0)
            matrix(this, 0)
            for (i in 0 until 6) writeInt(0)
            writeInt(ts.size + 1)
        })

        val traks = ts.mapIndexed { i, t -> trak(i + 1, t.r, t.tsTimes, t.durs, t.mediaDur, t.startMs, t.durMs, movieTs) }
        return box("moov", cat(mvhd, *traks.toTypedArray()))
    }

    private fun matrix(d: DataOutputStream, rot: Int) {
        val one = 0x00010000
        val m = when (((rot % 360) + 360) % 360) {
            90 -> intArrayOf(0, one, 0, -one, 0, 0, 0, 0, 0x40000000)
            180 -> intArrayOf(-one, 0, 0, 0, -one, 0, 0, 0, 0x40000000)
            270 -> intArrayOf(0, -one, 0, one, 0, 0, 0, 0, 0x40000000)
            else -> intArrayOf(one, 0, 0, 0, one, 0, 0, 0, 0x40000000)
        }
        m.forEach { d.writeInt(it) }
    }

    private fun trak(
        id: Int, r: Rec, tsTimes: List<Long>, durs: List<Long>, mediaDur: Long,
        startMs: Long, durMs: Long, movieTs: Int
    ): ByteArray {
        val t = r.track
        val tkhd = full("tkhd", 0, 3, bytes {
            writeInt(0); writeInt(0); writeInt(id); writeInt(0)
            writeInt((startMs + durMs).toInt())
            writeInt(0); writeInt(0)
            writeShort(0); writeShort(0)
            writeShort(if (t.isVideo) 0 else 0x0100); writeShort(0)
            matrix(this, if (t.isVideo) t.rotation else 0)
            if (t.isVideo) { writeInt(t.width shl 16); writeInt(t.height shl 16) } else { writeInt(0); writeInt(0) }
        })
        val elst = full("elst", 0, 0, bytes {
            if (startMs > 0) {
                writeInt(2)
                writeInt(startMs.toInt()); writeInt(-1); writeShort(1); writeShort(0)
                writeInt(durMs.toInt()); writeInt(0); writeShort(1); writeShort(0)
            } else {
                writeInt(1)
                writeInt(durMs.toInt()); writeInt(0); writeShort(1); writeShort(0)
            }
        })
        val edts = box("edts", elst)
        val mdhd = full("mdhd", 0, 0, bytes {
            writeInt(0); writeInt(0); writeInt(r.ts); writeInt(mediaDur.toInt())
            writeShort(0x55C4); writeShort(0)
        })
        val hdlr = full("hdlr", 0, 0, bytes {
            writeInt(0)
            write((if (t.isVideo) "vide" else "soun").toByteArray())
            writeInt(0); writeInt(0); writeInt(0)
            write((if (t.isVideo) "VideoHandler" else "SoundHandler").toByteArray()); writeByte(0)
        })
        val media = if (t.isVideo) full("vmhd", 0, 1, bytes { writeShort(0); writeShort(0); writeShort(0); writeShort(0) })
        else full("smhd", 0, 0, bytes { writeShort(0); writeShort(0) })
        val dinf = box("dinf", full("dref", 0, 0, bytes { writeInt(1); write(full("url ", 0, 1, ByteArray(0))) }))

        val stsd = full("stsd", 0, 0, bytes { writeInt(1); write(if (t.isVideo) vp09(t) else mp4a(t)) })
        // stts: run-length of durations
        val runs = ArrayList<Pair<Int, Long>>()
        for (d in durs) {
            if (runs.isNotEmpty() && runs.last().second == d) runs[runs.size - 1] = Pair(runs.last().first + 1, d)
            else runs.add(Pair(1, d))
        }
        val stts = full("stts", 0, 0, bytes { writeInt(runs.size); runs.forEach { writeInt(it.first); writeInt(it.second.toInt()) } })
        val stsc = full("stsc", 0, 0, bytes { writeInt(1); writeInt(1); writeInt(1); writeInt(1) })
        val stsz = full("stsz", 0, 0, bytes { writeInt(0); writeInt(r.sizes.size); r.sizes.forEach { writeInt(it) } })
        val stco = full("stco", 0, 0, bytes { writeInt(r.offsets.size); r.offsets.forEach { writeInt(it.toInt()) } })
        val stbl = box("stbl", if (t.isVideo) {
            val stss = full("stss", 0, 0, bytes { writeInt(r.syncs.size); r.syncs.forEach { writeInt(it) } })
            cat(stsd, stts, stss, stsc, stsz, stco)
        } else cat(stsd, stts, stsc, stsz, stco))
        val minf = box("minf", cat(media, dinf, stbl))
        val mdia = box("mdia", cat(mdhd, hdlr, minf))
        return box("trak", cat(tkhd, edts, mdia))
    }

    private fun vp09(t: Track): ByteArray {
        // codec string: vp09.PP.LL.BB[.CC.cp.tc.mc.FF]
        val p = t.codec.split('.')
        val profile = p.getOrNull(1)?.toIntOrNull() ?: 0
        val level = p.getOrNull(2)?.toIntOrNull() ?: 40
        val depth = p.getOrNull(3)?.toIntOrNull() ?: 8
        val chroma = p.getOrNull(4)?.toIntOrNull() ?: 1
        val cp = p.getOrNull(5)?.toIntOrNull() ?: 1
        val tc = p.getOrNull(6)?.toIntOrNull() ?: 1
        val mc = p.getOrNull(7)?.toIntOrNull() ?: 1
        val range = p.getOrNull(8)?.toIntOrNull() ?: 0
        val vpcC = full("vpcC", 1, 0, bytes {
            writeByte(profile); writeByte(level)
            writeByte((depth shl 4) or (chroma shl 1) or range)
            writeByte(cp); writeByte(tc); writeByte(mc)
            writeShort(0)
        })
        return box("vp09", bytes {
            for (i in 0 until 6) writeByte(0)
            writeShort(1)
            for (i in 0 until 16) writeByte(0)
            writeShort(t.width); writeShort(t.height)
            writeInt(0x00480000); writeInt(0x00480000)
            writeInt(0); writeShort(1)
            for (i in 0 until 32) writeByte(0)
            writeShort(0x0018); writeShort(0xFFFF)
            write(vpcC)
        })
    }

    private fun desc(tag: Int, body: ByteArray) = bytes {
        writeByte(tag)
        writeByte(0x80 or ((body.size shr 21) and 0x7F)); writeByte(0x80 or ((body.size shr 14) and 0x7F))
        writeByte(0x80 or ((body.size shr 7) and 0x7F)); writeByte(body.size and 0x7F)
        write(body)
    }

    private fun mp4a(t: Track): ByteArray {
        val csd = t.csd ?: throw Exception("no audio settings")
        val dcd = desc(4, bytes {
            writeByte(0x40); writeByte(0x15)
            writeByte(0); writeShort(0)
            writeInt(0); writeInt(0)
            write(desc(5, csd))
        })
        val es = desc(3, bytes { writeShort(0); writeByte(0); write(dcd); write(desc(6, byteArrayOf(2))) })
        val esds = full("esds", 0, 0, es)
        return box("mp4a", bytes {
            for (i in 0 until 6) writeByte(0)
            writeShort(1)
            writeInt(0); writeInt(0)
            writeShort(t.channels); writeShort(16)
            writeShort(0); writeShort(0)
            writeInt(t.sampleRate shl 16)
            write(esds)
        })
    }
}
