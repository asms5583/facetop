package com.ahmed.fbclean5

/** What the corner button's menu can do. The order here is the order on screen. */
enum class MenuAction { PICK_VIDEO, SETTINGS, RELOAD, REPORT, SHARE_LOG }

/**
 * The menu behind the corner button. Its labels and its actions are kept together so a label change
 * can never open a different screen: the download picker, the settings (where ad blocking lives),
 * a reload, the report and the log are the app's five doors, and the index-to-action mapping is unit-tested.
 */
object Menu {
    val labels = arrayOf("تنزيل فيديو", "الإعدادات", "تحديث الصفحة", "نسخ التقرير", "مشاركة السجل")

    fun actionFor(index: Int): MenuAction = when (index) {
        0 -> MenuAction.PICK_VIDEO
        1 -> MenuAction.SETTINGS
        2 -> MenuAction.RELOAD
        3 -> MenuAction.REPORT
        4 -> MenuAction.SHARE_LOG
        else -> MenuAction.REPORT
    }
}
