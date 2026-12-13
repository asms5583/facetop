package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Test

class MenuTest {
    @Test fun theMenuKeepsItsFourDoorsInOrder() {
        assertEquals(4, Menu.labels.size)
        assertEquals(MenuAction.PICK_VIDEO, Menu.actionFor(0))
        assertEquals(MenuAction.SETTINGS, Menu.actionFor(1))
        assertEquals(MenuAction.RELOAD, Menu.actionFor(2))
        assertEquals(MenuAction.REPORT, Menu.actionFor(3))
    }

    @Test fun anIndexPastTheEndStillReports() {
        assertEquals(MenuAction.REPORT, Menu.actionFor(9))
    }
}
