package com.ahmed.fbclean5

import java.util.Locale

/**
 * The decisions around compressing a finished download, kept apart from the codec so they can be
 * tested. The rule that matters: the original is never removed until the compressed copy has been
 * checked and is clearly smaller.
 */
object Compress {
    /** Audio is copied as it is; this is only used to estimate what part of the file is picture. */
    const val AUDIO_BPS = 128_000L

    /** The compressed copy has to be at most this share of the original, and save at least MIN_SAVED. */
    const val MAX_RATIO = 0.85
    const val MIN_SAVED = 512L * 1024

    /** Lowest picture bitrate worth encoding at. */
    const val FLOOR_BPS = 300_000L

    /** Share of the current picture bitrate the encoder is asked for. */
    const val TARGET_SHARE = 0.55

    /** Picture bitrate to ask the encoder for, from the file's size and length. */
    fun targetBitrate(fileBytes: Long, durationSec: Double): Long {
        if (fileBytes <= 0 || durationSec <= 0.5) return 0L
        val total = fileBytes * 8.0 / durationSec
        val pic = (total - AUDIO_BPS).coerceAtLeast(total * 0.6)
        return (pic * TARGET_SHARE).toLong().coerceAtLeast(FLOOR_BPS)
    }

    /** True when the new file is worth keeping instead of the original. */
    fun worth(orig: Long, now: Long): Boolean =
        orig > 0 && now > 0 && now.toDouble() <= orig * MAX_RATIO && orig - now >= MIN_SAVED

    /**
     * Whether a compressed file may replace the original. Everything here has to hold:
     * the file has a picture and sound (when the original had sound), its length is the original's
     * to within a second, the first frame decodes, and it is worth keeping.
     */
    fun verdict(
        origBytes: Long, newBytes: Long,
        origDurUs: Long, newDurUs: Long,
        origHadAudio: Boolean, newHasVideo: Boolean, newHasAudio: Boolean,
        firstFrameOk: Boolean,
    ): Verdict {
        if (!newHasVideo) return Verdict(false, "الملف المضغوط مفيهوش صورة")
        if (origHadAudio && !newHasAudio) return Verdict(false, "الملف المضغوط مفيهوش صوت")
        if (origDurUs > 0 && Math.abs(newDurUs - origDurUs) > 1_000_000L) return Verdict(false, "طول الملف المضغوط مختلف")
        if (!firstFrameOk) return Verdict(false, "أول لقطة في الملف المضغوط ما اتفتحتش")
        if (!worth(origBytes, newBytes)) return Verdict(false, "الضغط ما استاهلش", notWorth = true)
        return Verdict(true, "")
    }

    data class Verdict(val ok: Boolean, val why: String, val notWorth: Boolean = false)

    fun mb(bytes: Long): String = String.format(Locale.US, "%.1f", bytes / 1048576.0)

    fun savedText(orig: Long, now: Long) =
        "اتضغط: ${mb(orig)} ← ${mb(now)} ميجا (وفّرت ${mb(orig - now)})"

    fun notWorthText(orig: Long, now: Long) =
        "الضغط ما استاهلش (الأصلي ${mb(orig)} ميجا، المضغوط ${mb(now)})، فالنسخة الأصلية اتسابت"

    fun failedText(why: String) = "الضغط ما نفعش ($why)، والنسخة الأصلية سليمة"
}
