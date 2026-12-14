# FaceTop 1.8.6 (vc60) — the surface, not the page

His 1.8.5 reports settle where the black screen is: the page answers, is visible, is at the top and
has clean.js in it (`realvis=visible rs=complete/interactive y=0 fbc=1 dead=0 reload=0`). So the page
is fine and nothing was drawn. This build goes after the drawing path.

## The mechanism I am betting on

The WebView is hardware accelerated (`android:hardwareAccelerated` is not set, so it is the default),
it sits directly in a `FrameLayout` (`frame`) inside a plain `LinearLayout` - no pager, no scroll
container, nothing that can drop a layer - and the window's background is `#18191A` (`AppTheme`
`windowBackground`, and `frame` is painted the same). `onPause()` calls `web.onPause()`, the renderer
is kept alive at `RENDERER_PRIORITY_IMPORTANT`, and the same WebView and document come back.

That is the shape of a compositor that did not re-attach the WebView's layer when the window came
back: the DOM is live (the page answers), the view is visible, and the only thing on screen is the
window's own dark background - which is exactly the colour the report and the screenshots show. The
page being at `y=0` and still `interactive` in one report fits too: it is a page whose frames are not
reaching the screen.

I am not claiming that as proven. It is the one mechanism left that fits every number he sent, and
the fix below is self-verifying: it only runs when the pixels say nothing was drawn, and the report
says whether it ran.

## What the build does

`checkSurface()`, armed 600 ms after a real return (away 1.5 s to 30 min):

1. Copies a 24x24 square from the middle of the WebView out of the window with `PixelCopy` - the same
   call the curtain already uses - and compares every pixel with `#18191A`. All of them that colour
   means the page drew nothing there.
2. If so, round 0: a visibility cycle - `INVISIBLE`, one frame (48 ms), `VISIBLE` + `invalidate()` +
   `postInvalidateOnAnimation()`. That is the cheapest way to make the window's compositor take the
   WebView's layer again. It costs one frame of the dark background, which is what he was looking at
   already, so nothing is lost.
3. If it is still blank 800 ms later, round 1: a layer-type cycle - `LAYER_TYPE_SOFTWARE`, 120 ms,
   `LAYER_TYPE_HARDWARE` + `invalidate()`. Rebuilding the layer forces a full repaint. It is the
   heavier hammer: the software pass draws the whole page on the CPU once, so on a busy feed it costs
   a visible moment. That is why it is the second step and not the first.

Both rounds only run when the pixel check says the screen is empty, so an ordinary return from
another app is untouched - no flicker, no reload.

Also on resume: a leftover curtain is removed (a full-page bitmap over the page is black if the
bitmap was black), and `invalidate()` is asked for immediately, as in 1.8.5.

## The report now proves the surface, not the page

    surf[check= black= fix= layer= atResume:att= vis= layer= focus= shown= now:att= vis= layer= focus= shown= winVis=]

- `check` how many pixel checks ran, `black` how many found an empty screen, `fix` how many visibility
  cycles ran, `layer` how many layer rebuilds ran.
- `atResume:` the WebView's attached/visibility/layer-type/window-focus/shown state at the moment of
  resume; `now:` the same at the moment the report was copied; `winVis` the decor view's visibility.

If the next report shows `black` going up and `fix`/`layer` with it, and the screen still stays
black, then the surface is being redrawn and something above it is covering it - which would point at
the decor view or the window, not the WebView, and the `now:` fields are there to show that.

## Not tested

No device. Nobody has left for WhatsApp and come back with this build.
