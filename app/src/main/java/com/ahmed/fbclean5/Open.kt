package com.ahmed.fbclean5

/**
 * What the shade can offer for a download that has just been saved.
 *
 * He asked for this on 9 December, looking at the finished-download notification: «عاوز اعمل فتح او
 * استعراض للفيديو اللى نزل». The file is already in the gallery through MediaStore and the insert
 * returned its content URI, so opening it means handing that URI to whatever app shows it - not
 * opening FaceTop first.
 */
object Open {
    /** A play action only makes sense for a video: a picture has nothing to play. */
    fun canPlay(mime: String?): Boolean = mime != null && mime.startsWith("video/")

    /** The word on that action. */
    fun playLabel(): String = "تشغيل"

    /** True when there is something to open at all. */
    fun canOpen(uri: String?): Boolean = uri != null && uri.isNotEmpty()
}
