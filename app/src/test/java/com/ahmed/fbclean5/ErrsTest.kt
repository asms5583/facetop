package com.ahmed.fbclean5

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ErrsTest {
    @Test fun theFourConnectionErrorsShowThePanel() {
        assertTrue(Errs.isConnectionError(Errs.HOST_LOOKUP))
        assertTrue(Errs.isConnectionError(Errs.CONNECT))
        assertTrue(Errs.isConnectionError(Errs.IO))
        assertTrue(Errs.isConnectionError(Errs.TIMEOUT))
    }

    @Test fun aFailedRedirectDoesNot() {
        // ERROR_FAILED (-1) and ERROR_UNKNOWN (-9): Facebook's start redirect fails this way and the
        // page was about to load. The panel must stay away.
        assertFalse(Errs.isConnectionError(-1))
        assertFalse(Errs.isConnectionError(-9))
        assertFalse(Errs.isConnectionError(-3)) // an aborted load
    }
}
