# FaceTop 1.8.9 (vc63)

Everything here comes from two reports and two screenshots of 1.8.8 on his phone.

## The like / comment / share row

His row has no words at all: an outline thumbs-up with «1.4K», a speech bubble with «1K», a share arrow
with «178», and the reaction chips at the far right. The row walker only knew how to find the three by
their label, so it reported `w=missing` and did nothing.

- It now matches a label (aria-label **or** the element's own text, whole word, more variants including
  "Remove Like") over 600 candidates instead of the first 80 - a post with a photo carousel carries more
  labelled images than that before the row is reached.
- When there is no label it matches the **shape**: three consecutive siblings, each holding an icon and
  nothing but a count, in Facebook's order like, comment, share. The count is the anchor; the chips carry
  none, so they cannot be taken for one of the three. Two count cells are not enough - it refuses and
  says why rather than centring half a row.
- The centring itself is unchanged: one automatic margin at each end of the group, no `flex` written on
  the cells, so no button changes width and no gap changes. The chips and the «إرسال رسالة» pill keep
  their own width and stay right.
- Report: `row[f= s= x= w= r=label|shape n=1.4K/1K/178]`, and `lbl=[…]` when it fails.

## Sponsored posts

The label is matched with the Arabic marks stripped: «مُموَّل», «مموّل» and «ممول» all hit now, as whole
words, so «التمويل» does not. Report: `ads[m=<hidden by the sponsored rule> s=<scans>]`.

## The landscape fit

On his reel the fit computed a 420 px player on a 360 px screen and threw it away: the rail beside the
player measured 0 when the zoom was computed, so the picture was grown as if the rail were not there, and
the valve's refit was blocked by its own 1.6 s wait, which then undid the fit and marked the video bad for
the rest of the page - the picture stayed at 144x81.

- A zero sibling total with two or more children is now treated as "not measured yet": the fit waits a
  tick instead of applying.
- The refit takes the width that does not scale from the siblings themselves, not from a subtraction from
  the box edge, and the first refit runs immediately.
- An undone landscape fit clears the one-shot lock, and a refusal never happens while a refit is possible.
- Report: `applied k=1.93 sib=72` / `refit k=1.96 tw=420`.

## The strip

Only inside a picture that can actually hold it. A picture too small for either the upright or the
sideways strip now gets no strip at all - no floating over black space, no shrinking the buttons. Report:
`bar[inside|hidden-small|hidden-none]`.

## The menu button

Anchored to what is actually under it. The page reports the height of the bar docked at the bottom of the
screen; the button sits above it (never less than 120 dp, which is what he approved on the feed), and in
the corner 8 dp off the bottom when there is no such bar, as on a reel page. Report:
`menu[inset=<dp>dp src=composer|corner]`.

## The resume restore

A resume that cannot find the post no longer scrolls to the top first: the fallback scrolls to the saved
offset, and the jump to 0 in between was a lurch he did not ask for. Only a fresh load goes to the top.

## The download

- The picker now takes **every** manifest group for the video, not only the newest one. A reel published
  as both AV1 and H.264 was refused because the group it happened to read was AV1.
- The refusal names the codec it actually skipped instead of the hardcoded «مثلاً VP9» - his phone
  decodes VP9; what it cannot do is play AV1 in hardware, and what this app cannot do is write an AV1
  track into an MP4.
- Report: `dlwhy[codec=av01 skipped=8 audio=none groups=3]`.

## Tested

Ten JavaScript harnesses, all pass: bar-zoom 46/46, center-row 31/31, fit-oscillation 19/19, fit-valve
13/13 (new: an overflowing player is refitted, not undone), reel-height-tick 17/17, reel-size 13/13,
restore 34/34, scan ALL PASSED (new: the three Arabic spellings, and a negative), video-path-caption
24/24, visibility 14/14.

## Not tested

No device. Nobody has seen the new row, the strip on a small picture, the menu button in either state, or
a download with the merged groups.
