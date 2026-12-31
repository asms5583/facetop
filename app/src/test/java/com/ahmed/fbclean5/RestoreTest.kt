package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The arming rule. The case that matters is the cold one: a page built from nothing finishes long
 * after the arm, and before this rule existed nothing set a deadline for it, so `restoreFires` was
 * asked with 0 and the saved post was dropped. That is the failure these tests pin down.
 */
class RestoreTest {

    @Test
    fun anArmWithoutADeadlineNeverFires() {
        // What the three unarmed paths produced: pending, but no deadline. The post is dropped.
        assertFalse(restoreFires(pending = true, untilMillis = 0L, nowMillis = 1L))
        assertFalse(restoreFires(pending = true, untilMillis = 0L, nowMillis = 5_000L))
    }

    @Test
    fun aColdArmWaitsForAColdLoad() {
        val armedAt = 1_000L
        val until = restoreDeadline(armedAt, RESTORE_COLD_MS)
        assertTrue(restoreFires(pending = true, untilMillis = until, nowMillis = armedAt + 5_000L))
        assertTrue(restoreFires(pending = true, untilMillis = until, nowMillis = armedAt + 29_000L))
        assertFalse(restoreFires(pending = true, untilMillis = until, nowMillis = armedAt + 31_000L))
    }

    @Test
    fun aReturnArmIsShorterThanAColdOne() {
        assertTrue(RESTORE_RETURN_MS < RESTORE_COLD_MS)
        val armedAt = 0L
        val until = restoreDeadline(armedAt, RESTORE_RETURN_MS)
        assertTrue(restoreFires(pending = true, untilMillis = until, nowMillis = 7_000L))
        assertFalse(restoreFires(pending = true, untilMillis = until, nowMillis = 9_000L))
    }

    @Test
    fun anEmptyAnchorIsNotAnArm() {
        // Nothing saved means nothing to restore, whatever the deadline says.
        assertFalse(restoreFires(pending = false, untilMillis = restoreDeadline(0L, RESTORE_COLD_MS), nowMillis = 10L))
    }

    @Test
    fun aKillIsNotARebuild() {
        assertTrue(sameProcess("1a2b.3c", "1a2b.3c"))
        assertFalse(sameProcess("1a2b.3c", "9f8e.7d"))
        // A bundle written by a build that had no process id: unknown, so it is not called a rebuild.
        assertFalse(sameProcess(null, "1a2b.3c"))
        assertFalse(sameProcess("1a2b.3c", ""))
    }

    @Test
    fun theDeadlineIsMeasuredFromTheArm() {
        assertEquals(30_000L, restoreDeadline(0L, RESTORE_COLD_MS))
        assertEquals(1_030_000L, restoreDeadline(1_000_000L, RESTORE_COLD_MS))
    }
}
