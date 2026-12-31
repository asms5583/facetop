package com.ahmed.fbclean5

/**
 * The rule behind an armed restore: when it may fire, and when an arm has gone stale.
 *
 * The bug this file exists for: the saved post was armed in four places, and only one of them also
 * set the deadline that `onPageFinished` checks. The other three - a cold start, a rebuilt screen, the
 * dead-page probe and a lost renderer - left the deadline at 0, so every document that finished after
 * them dropped the anchor instead of restoring it. Back and Home kept his place; every other way the
 * page came back did not.
 *
 * The deadline itself is what keeps an arm honest: an anchor armed for a return that never reloaded
 * must not jump the reader to an old post on some later page load. So an arm is three things at once -
 * the anchor, the pending flag and the deadline - and [restoreFires] is the only test that reads them.
 */

/** A page that is already there: a step back to the feed that may turn into a reload. */
const val RESTORE_RETURN_MS = 8_000L

/**
 * A page that has to be built from nothing - a cold start, a screen Android rebuilt, a page the probe
 * reloaded, a new renderer. A cold Facebook load on mobile data can take far longer than a warm one,
 * and falling back while his page is still coming is exactly the lost place this exists to stop.
 */
const val RESTORE_COLD_MS = 30_000L

/** When an arm made now stops waiting for a document. */
fun restoreDeadline(nowMillis: Long, deadlineMillis: Long): Long = nowMillis + deadlineMillis

/**
 * Whether a document that just finished may use the armed anchor. `untilMillis` of 0 is the state
 * that used to be reported as an arm and never fired: nothing was armed, so nothing is restored.
 */
fun restoreFires(pending: Boolean, untilMillis: Long, nowMillis: Long): Boolean =
    pending && untilMillis > 0L && nowMillis <= untilMillis

/**
 * True when a restored bundle came from this same process. A bundle that comes back after Android
 * killed the process carries the id of the process that died, so a kill is told apart from a rebuilt
 * screen instead of both being reported as an activity rebuild.
 */
fun sameProcess(savedId: String?, currentId: String): Boolean =
    savedId != null && savedId == currentId
