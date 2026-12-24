package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Test

class MenuTest {
    @Test fun theMenuKeepsItsDoorsInOrder() {
        assertEquals(9, Menu.labels.size)
        assertEquals(MenuAction.PICK_VIDEO, Menu.actionFor(0))
        assertEquals(MenuAction.SETTINGS, Menu.actionFor(1))
        assertEquals(MenuAction.RELOAD, Menu.actionFor(2))
        assertEquals(MenuAction.REPORT, Menu.actionFor(3))
        assertEquals(MenuAction.SHARE_LOG, Menu.actionFor(4))
        assertEquals(MenuAction.COLLECT, Menu.actionFor(5))
        assertEquals(MenuAction.COLLECT_AUTO, Menu.actionFor(6))
        assertEquals(MenuAction.LINK_PROBE, Menu.actionFor(7))
        assertEquals(MenuAction.KEEPALIVE, Menu.actionFor(8))
    }

    @Test fun anIndexPastTheEndStillReports() {
        assertEquals(MenuAction.REPORT, Menu.actionFor(10))
    }
}
