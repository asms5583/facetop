# FaceTop 1.9.3 (vc67)

«صلح». Our code stops touching any video on the feed, the overlay player included.

- `reelHeight()` returns immediately on the home path and restores anything it had already written there.
  It was writing `height: 639px !important` straight onto Facebook's `<video>` element while that
  player was running (`fitwhy=height-fill 639px`, `h=1` in his report) - a change to the box the player
  draws into, which is the likeliest reason his overlay opened and sat paused.
- `capTick()` now runs only on `onReelPath() || onVideoPage()`, so the caption lift no longer rewrites
  styles over the overlay either.
- `fitReels()` has an explicit home-path guard that undoes any fit it finds on a feed video.

The strip already skipped the feed (`bar[feed-skip]`), and nothing in the row pass, the observer or the
strip writes to a video element. The price, accepted: the overlay video keeps Facebook's size instead of
being filled to the screen.
