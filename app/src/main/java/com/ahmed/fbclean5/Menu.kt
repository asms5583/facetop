package com.ahmed.fbclean5

/** What the corner button's menu can do. The order here is the order on screen. */
enum class MenuAction { PICK_VIDEO, SETTINGS, RELOAD, REPORT, SHARE_LOG, COLLECT, COLLECT_AUTO, LINK_PROBE }

/**
 * The menu behind the corner button. Its labels and its actions are kept together so a label change
 * can never open a different screen: the download picker, the settings (where ad blocking lives),
 * a reload, the report, the log and the comment collector are the app's six doors, and the index-to-action mapping is unit-tested.
 */
object Menu {
    val labels = arrayOf("تنزيل فيديو", "الإعدادات", "تحديث الصفحة", "نسخ التقرير", "مشاركة السجل", "اجمع تعليقات البوست", "اجمع تعليقات صفحة (سكرول تلقائي)", "تشخيص الجمع")

    fun actionFor(index: Int): MenuAction = when (index) {
        0 -> MenuAction.PICK_VIDEO
        1 -> MenuAction.SETTINGS
        2 -> MenuAction.RELOAD
        3 -> MenuAction.REPORT
        4 -> MenuAction.SHARE_LOG
        5 -> MenuAction.COLLECT
        6 -> MenuAction.COLLECT_AUTO
        7 -> MenuAction.LINK_PROBE
        else -> MenuAction.REPORT
    }
}
