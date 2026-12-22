package com.ahmed.fbclean5

import android.app.Activity
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The app's own chrome: a top bar (logo, search, messages, notifications) and the five tabs at the
 * bottom, drawn by the app over the page. Both are translucent and rounded, so the page shows
 * through them while it scrolls underneath.
 *
 * It is deliberately dumb: it draws, it reports taps, and it knows nothing about the WebView. The
 * activity decides what a tap loads (see [Shell] for the addresses), so a bug in here can never
 * navigate somewhere the app did not ask for.
 *
 * Two palettes: the light one matches the page and the official app in its light mode, the dark one
 * is used when the app's night mode is on. Both are built once; only the colours change.
 */
class ShellView(private val a: Activity, private val cb: Callbacks) {

    interface Callbacks {
        fun onShellTab(id: String)
        fun onShellSearch()
        fun onShellMessages()
        fun onShellNotifications()
        fun onShellLogo()
    }

    private val d = a.resources.displayMetrics.density
    private fun dp(v: Float): Int = (v * d).toInt()

    /** The bars' heights on screen, and the same numbers in CSS px (1 CSS px is 1 dp in the WebView). */
    val topPx: Int = dp(56f)
    val botPx: Int = dp(64f)
    val topCss: Int = 56
    val botCss: Int = 64

    val topBar: LinearLayout
    val bottomBar: LinearLayout

    private val tabViews = HashMap<String, LinearLayout>()
    private val tabIcons = HashMap<String, ImageView>()
    private val tabLabels = HashMap<String, TextView>()
    private val topIcons = ArrayList<ImageView>()
    private var dark = false
    private var active = ""

    init {
        topBar = buildTop()
        bottomBar = buildBottom()
        applyPalette()
    }

    // ---------- drawing ----------

    /** A soft glass panel: a translucent gradient, a hairline edge and rounded corners on one side. */
    private fun glass(roundTop: Boolean): GradientDrawable {
        val top = if (dark) 0xEE1C1E22.toInt() else 0xEEFFFFFF.toInt()
        val bottom = if (dark) 0xDC141618.toInt() else 0xDCF2F3F5.toInt()
        val g = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(top, bottom))
        val r = dp(20f).toFloat()
        g.cornerRadii = if (roundTop) floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
        else floatArrayOf(0f, 0f, 0f, 0f, r, r, r, r)
        g.setStroke(dp(1f).coerceAtLeast(1), if (dark) 0x33FFFFFF else 0x22000000)
        return g
    }

    private fun icon(id: Int): ImageView = ImageView(a).apply {
        setImageResource(id)
        scaleType = ImageView.ScaleType.FIT_CENTER
    }

    /** A 24 dp icon inside a 44 dp touch target: the size his finger needs, the size the icon wants. */
    private fun iconButton(id: Int, onClick: () -> Unit): LinearLayout {
        val box = LinearLayout(a).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(dp(44f), dp(44f))
            setOnClickListener { onClick() }
        }
        val iv = icon(id)
        iv.layoutParams = LinearLayout.LayoutParams(dp(24f), dp(24f))
        box.addView(iv)
        topIcons.add(iv)
        return box
    }

    private fun buildTop(): LinearLayout {
        val bar = LinearLayout(a).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12f), 0, dp(8f), 0)
            background = glass(false)
            // A bar that is not clickable lets the page behind it take the touch, so a tap on the
            // empty part of the bar would scroll the feed. It swallows its own taps instead.
            isClickable = true
            setOnClickListener { }
            elevation = dp(8f).toFloat()
        }
        val logo = TextView(a).apply {
            text = "F+T"
            setTextColor(0xFFFF7A1A.toInt())
            textSize = 20f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            gravity = Gravity.CENTER
            isClickable = true
            setPadding(dp(4f), dp(8f), dp(12f), dp(8f))
            setOnClickListener { cb.onShellLogo() }
        }
        bar.addView(logo)
        bar.addView(View(a), LinearLayout.LayoutParams(0, 1, 1f))
        bar.addView(iconButton(R.drawable.ic_shell_search) { cb.onShellSearch() })
        bar.addView(iconButton(R.drawable.ic_shell_chat) { cb.onShellMessages() })
        bar.addView(iconButton(R.drawable.ic_shell_bell) { cb.onShellNotifications() })
        return bar
    }

    private fun buildBottom(): LinearLayout {
        val bar = LinearLayout(a).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = glass(true)
            isClickable = true
            setOnClickListener { }
            elevation = dp(12f).toFloat()
        }
        Shell.tabs.forEach { tab ->
            val cell = LinearLayout(a).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                isClickable = true
                isFocusable = true
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f)
                setOnClickListener { cb.onShellTab(tab.id) }
            }
            val iv = icon(
                when (tab.id) {
                    Shell.HOME -> R.drawable.ic_shell_home
                    Shell.VIDEO -> R.drawable.ic_shell_video
                    Shell.FRIENDS -> R.drawable.ic_shell_friends
                    Shell.NOTIFY -> R.drawable.ic_shell_bell
                    else -> R.drawable.ic_shell_menu
                }
            )
            iv.layoutParams = LinearLayout.LayoutParams(dp(24f), dp(24f))
            val label = TextView(a).apply {
                text = tab.label
                textSize = 10.5f
                gravity = Gravity.CENTER
                setPadding(0, dp(3f), 0, 0)
                maxLines = 1
            }
            cell.addView(iv)
            cell.addView(label)
            tabViews[tab.id] = cell
            tabIcons[tab.id] = iv
            tabLabels[tab.id] = label
            bar.addView(cell)
        }
        return bar
    }

    /** Light or dark glass, and the icon colours that go with it. */
    fun setDark(on: Boolean) {
        if (dark == on && topIcons.isNotEmpty()) return
        dark = on
        applyPalette()
    }

    private fun applyPalette() {
        topBar.background = glass(false)
        bottomBar.background = glass(true)
        val plain = if (dark) Color.WHITE else 0xFF1C1E21.toInt()
        topIcons.forEach { it.setColorFilter(plain) }
        paintTabs()
    }

    private fun paintTabs() {
        val on = if (dark) Color.WHITE else 0xFF1877F2.toInt()
        val off = if (dark) 0xFF8E9094.toInt() else 0xFF65676B.toInt()
        tabViews.forEach { (id, _) ->
            val selected = id == active
            tabIcons[id]?.setColorFilter(if (selected) on else off)
            tabLabels[id]?.apply {
                setTextColor(if (selected) on else off)
                setTypeface(typeface, if (selected) android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL)
            }
        }
    }

    // ---------- state ----------

    /** Which tab is lit. "" lights none: a post, a profile and a group belong to no tab. */
    fun setActive(id: String) {
        if (id == active) return
        active = id
        paintTabs()
    }

    fun setShown(on: Boolean) {
        val v = if (on) View.VISIBLE else View.GONE
        topBar.visibility = v
        bottomBar.visibility = v
    }
}
