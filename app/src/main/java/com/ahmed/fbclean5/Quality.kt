package com.ahmed.fbclean5

import kotlin.math.abs
import kotlin.math.roundToLong

/** Quality preference within the already selected video's duration-matched manifest. */
object Quality {
    private val qualityLabel = Regex("^(\\d{2,4})p$", RegexOption.IGNORE_CASE)

    fun height(rep: Manifests.Rep): Int =
        rep.height.takeIf { it > 0 }
            ?: qualityLabel.matchEntire(rep.label.trim())?.groupValues?.get(1)?.toIntOrNull()
            ?: 0

    fun lowestMatched(rows: List<Manifests.Rep>, audio: Manifests.Rep?, duration: Double, onScreen: Double): Manifests.Rep? {
        if (!duration.isFinite() || !onScreen.isFinite() || duration <= 0 || onScreen <= 0 || abs(duration - onScreen) > 1.0) return null
        return rows.asSequence()
            .filter { (it.kind == "p" || (it.kind == "v" && audio != null)) && height(it) > 0 }
            .minWithOrNull(compareBy({ height(it) }, { estimatedBytes(it, audio, duration) ?: Long.MAX_VALUE }))
    }

    /** Manifest bitrate estimate before optional compression; no extra network request. */
    fun estimatedBytes(rep: Manifests.Rep, audio: Manifests.Rep?, duration: Double): Long? {
        if (!duration.isFinite() || duration <= 0 || rep.bw <= 0) return null
        val audioBps = when (rep.kind) {
            "v" -> audio?.bw?.takeIf { it > 0 } ?: return null
            "p" -> 0L
            else -> return null
        }
        val bytes = duration * (rep.bw.toDouble() + audioBps) / 8
        return bytes.takeIf { it.isFinite() && it >= 1 && it < Long.MAX_VALUE.toDouble() }?.roundToLong()
    }
}
