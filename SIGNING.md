# Signing FaceTop

Every FaceTop build must be signed with the same key, or Android refuses to install it over the
copy already on his phone and he has to uninstall, install, and sign in to Facebook again.

## The key in use (from 1.8.1 on, 2026-12-14)

- Certificate SHA-256: `8bbbaf92a5962aea54405310af9fa4faa06303db5ce94f9742a337d53067624e`
- Alias: `androiddebugkey`
- The build reads it from `$FB5_KEYSTORE`, or by default from `~/.fbc5/keys/debug.keystore`
  (`app/build.gradle.kts`). The passwords are the ones the key was generated with; they are not
  written here, and they are not in the repository.
- The key file is **not** in this repository and must never be. Ask for the copy that was handed to
  the assistant when 1.8.7 was frozen, and put it at that path before building.

`app/build.gradle.kts` carries the same SHA-256 in a comment: that comment is the check. A build
signed with anything else is not an update, it is a different app.

## The frozen release

`v1.8.7` (vc61) is the build he kept. The tag points at the commit it was built from; anything after
the tag is not part of it.
