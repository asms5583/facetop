# FaceTop 1.9.1 (vc65)

## AV1 downloads

A reel offered only as AV1 used to end in a refusal. It now downloads.

- `DownloadService.mux` tries the platform `MediaMuxer` first, exactly as before, so H.264, HEVC and VP9
  keep the path they have always used. If the platform muxer refuses a track - which is what it does with
  AV1, having no sample entry for it - the file is deleted and the same two tracks are written by media3's
  `Mp4Muxer`, which does write AV1 (and Opus).
- The picker accepts AV1 and orders renditions AVC/HEVC first, then VP9, then AV1: the software-decoded
  rendition is offered, never preferred.
- The dialog now appears only when there is genuinely nothing to write, and it names the codec it skipped.

## The file is checked before anyone is told it worked

After a merge the file is opened again with `MediaExtractor` and checked: it must have a video track and
an audio track, both with a sane duration, and be more than a kilobyte. If any check fails the file is
deleted and the failure is reported - a corrupt file that looks like success is the one outcome this
build must not produce.

Report: `dl[mux=platform|media3 verify=tracks=2 v=av01:12345ms a=mp4a:12300ms bytes=... ok]`.

## Tested

Ten JavaScript harnesses pass (center-row 33/33, scan ALL PASSED, fit-valve 13/13 among them).
`assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures.

## Not tested

No device: no AV1 reel has been downloaded with this build. The media3 path is written against the real
API (1.4.1: `Mp4Muxer.Builder(FileOutputStream)`, `addTrack(Format)`, `writeSampleData(TrackToken,
ByteBuffer, MediaCodec.BufferInfo)`), and the verification above is what stands between a bad file and
his gallery.
