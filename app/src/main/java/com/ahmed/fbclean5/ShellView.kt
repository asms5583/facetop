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
    // No header at all: the search moved into the tab bar, so the top bar has nothing left to hold,
    // and every dp it kept was a dp the posts did not get (his instruction, 2026-12-22).
    val topPx: Int = 0
    val botPx: Int = dp(56f)
    val topCss: Int = 0
    val botCss: Int = 56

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

    /**
     * The bar's surface, the official app's way: flat white in the light theme, flat #242526 in the
     * dark one, and a hairline on the edge that faces the page. No gradient, no rounded corner, no
     * glass - 1.14.1 showed that a translucent bar over the page reads as content bleeding into it.
     */
    private fun barBg(): GradientDrawable {
        // Soft grey, not black: the bar sits over the page all day and he asked for eye comfort.
        val bg = if (dark) 0xFF242529.toInt() else 0xFFFFFFFF.toInt()
        val line = if (dark) 0xFF35363B.toInt() else 0xFFE4E6EB.toInt()
        val g = GradientDrawable()
        g.shape = GradientDrawable.RECTANGLE
        g.setColor(bg)
        g.setStroke(dp(1f).coerceAtLeast(1), line)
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
            setPadding(dp(8f), 0, dp(8f), 0)
            background = barBg()
            // A bar that is not clickable lets the page behind it take the touch, so a tap on the
            // empty part of the bar would scroll the feed. It swallows its own taps instead.
            isClickable = true
            setOnClickListener { }
            elevation = 0f
        }
        // Search only. The F2 logo, the messages button and the notifications button are gone: the
        // last two duplicate Facebook's own page and the logo says nothing (his 2026-12-22
        // instruction), and all three were taking the room the posts need. The search keeps the
        // space they leave, at the same edge the logo sat on.
        bar.addView(iconButton(R.drawable.ic_shell_search) { cb.onShellSearch() })
        bar.addView(View(a), LinearLayout.LayoutParams(0, 1, 1f))
        return bar
    }

    private fun buildBottom(): LinearLayout {
        val bar = LinearLayout(a).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = barBg()
            isClickable = true
            setOnClickListener { }
            elevation = 0f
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
                    Shell.SEARCH -> R.drawable.ic_shell_search
                    Shell.MESSAGES_ID -> R.drawable.ic_shell_chat
                    Shell.NOTIFY -> R.drawable.ic_shell_bell
                    else -> R.drawable.ic_shell_menu
                }
            )
            iv.layoutParams = LinearLayout.LayoutParams(dp(24f), dp(24f))
            val label = TextView(a).apply {
                text = tab.label
                // Sized in dp, not sp. His system font scale is large, and an sp label grew with it
                // until the five labels were wider than their own columns and read as sitting
                // between the icons instead of under them (his screenshot, 2026-12-22). A tab label
                // is part of the bar's geometry, so it follows the bar, not the font setting.
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, dp(10f).toFloat())
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                gravity = Gravity.CENTER
                setPadding(0, dp(3f), 0, 0)
                maxLines = 1
                // Exactly the column's width, so the label is centred on the icon above it and can
                // never spill into the next tab.
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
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
        topBar.background = barBg()
        bottomBar.background = barBg()
        // The official top bar's icons are the same grey as the tab icons, not black.
        val plain = if (dark) 0xFFB0B3B8.toInt() else 0xFF65676B.toInt()
        topIcons.forEach { it.setColorFilter(plain) }
        paintTabs()
    }

    private fun paintTabs() {
        // His accent in the dark shell: one muted orange, never the bright one (2026-11-06, 2026-12-03).
        val on = if (dark) 0xFFD98A45.toInt() else 0xFF1877F2.toInt()
        val off = if (dark) 0xFFB0B3B8.toInt() else 0xFF65676B.toInt()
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
