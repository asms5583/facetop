# FaceTop 1.8.7 (vc61) — the black screen was the link shim, not the surface

1.8.6's pixel check answered the question it was built for. His report:

    surf[check=4 black=3 fix=2 layer=1 atResume:att=1 vis=0 layer=0 focus=0 shown=1 now:... layer=2 ...]
    url=l.facebook.com/l.php  live[realvis=visible rs=complete y=0 sh=2002 ih=2002 fbc=1]

The app repainted - a visibility cycle and a layer rebuild, layer back to hardware - and three of four
checks still found the screen empty. A page with content does not stay #18191A through that. So the
page really is drawing nothing, and the compositor theory was wrong.

## What l.facebook.com/l.php is doing there

`sh=2002` and `ih=2002` are the same number: the document has nothing below the viewport.
`readyState=complete`. That is an empty document, not an unpainted one.

The path is `shouldOverrideUrlLoading` in the WebViewClient:

1. He taps a link in a post. It goes to `l.facebook.com/l.php?u=<article>`, a facebook.com host, so
   the app allows it and the WebView loads it.
2. The shim's only job is to redirect. The redirect goes to the article, which is not a Facebook
   host, so `shouldOverrideUrlLoading` fires again: `openExternal()` starts Chrome and returns
   `true`, which cancels the navigation inside the WebView.
3. The WebView is left on the shim's own document. That document has no body to render, so what is
   on screen is the app's own background, `#18191A` - the black screen.
4. Chrome is in front with the article, so he never sees it until he comes back from WhatsApp. That
   is why it read as a resume bug for three builds.

Nothing else touches that URL: `Block.kt` lists only tracking hosts (`pixel.`, `an.`, `analytics.`
facebook.com and ad networks) and `shouldInterceptRequest` only answers hosts on that list.

## The fix: the shim is not a destination

`Shim.kt` recognises it - `l.facebook.com` or `lm.facebook.com` with `/l.php`, the `/flx/warn` page,
or the bare host - and decodes the `u=` destination with a plain query parser (no Android types, so
it is unit-tested).

- `shouldOverrideUrlLoading`: a shim URL is never loaded. Its destination is opened in the external
  browser, exactly as before, and the WebView stays on the page he was reading.
- Safety net: if a shim page is ever committed anyway (a race, or a shim with no `u=` in it),
  `onPageFinished` steps back off it, at most twice, so a history full of shims cannot loop.
- The report gains `shim[open= back=]`: how often a destination was opened instead of the shim, and
  how often the app had to step back off one.

## The pixel check is now three samples

One 24x24 square in the middle could report "empty" for a page that leaves its own centre blank. It
now takes three - 25%, 50% and 75% down the middle of the page - and every one has to be the window's
background before the screen counts as empty. On the shim the reading was never ambiguous
(`sh == ih`, `complete`, three of four checks blank at different moments), but the test should not be
able to say "empty" about a page that draws somewhere.

## Not tested

No device. Nobody has tapped an external link with this build.
