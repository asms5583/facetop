# Signing FaceTop and Face Two

Every build must be signed with the same key, or Android refuses to install it over the copy already on
his phone and he has to uninstall, install, and sign in to Facebook again.

The two apps are separate applications with separate packages and separate keys: nothing signed for one
can install over the other, in either direction.

## FaceTop

- Certificate SHA-256: `8bbbaf92a5962aea54405310af9fa4faa06303db5ce94f9742a337d53067624e`
- Alias: `androiddebugkey`
- On `main`, `app/build.gradle.kts` reads it from `$FB5_KEYSTORE`, or by default from
  `~/.fbc5/keys/debug.keystore`. The passwords are the ones the key was generated with; they are not
  written here, and they are not in the repository.
- The key file is **not** in this repository and must never be. Ask for the copy that was handed to
  the assistant when 1.8.7 was frozen, and put it at that path before building.

`app/build.gradle.kts` on `main` carries the same SHA-256 in a comment: that comment is the check. A
build signed with anything else is not an update, it is a different app.

### The frozen release

`v1.8.7` (vc61) is the build he kept. The tag points at the commit it was built from; anything after
the tag is not part of it.

## Face Two (this branch)

- Package `com.ahmed.facetwo`, alias `face2`. The certificate is Face Two's own (`CN=Face Two`), not
  FaceTop's: a Face Two build can never be signed with FaceTop's key, and FaceTop can never install
  over Face Two.
- `app/build.gradle.kts` on this branch reads it from `$FACE2_KEYSTORE`, or by default from
  `~/.face2/keys/face2.keystore`; the password comes from `$FACE2_KEYSTORE_PASS`. `-Punsigned`
  produces the same release APK with no signature, for signing on the machine that holds the key.
- Neither the key file nor its password is in this repository, and neither must ever be. Face Two's
  key is held with the build machine, separately from FaceTop's.
- `CHANGES-FACE-TWO.md` records the certificate Face Two started with (1.14.0, vc1). A build for the
  phone has to match the certificate already on it; `apksigner verify --print-certs <apk>` prints the
  one a build carries.
