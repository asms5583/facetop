plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.ahmed.fbclean5"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.ahmed.fbclean5"
        minSdk = 29
        targetSdk = 34
        versionCode = 99
        versionName = "1.14.0"
    }

    // The signing key lives OUTSIDE the project, in private storage on the build machine, so every
    // build is signed with the same key and installs over the previous version without putting the
    // key in the repo. Point FB5_KEYSTORE at it, or leave the default.
    // SHA-256 of the key this line must keep using: 8bbbaf92a5962aea54405310af9fa4faa06303db5ce94f9742a337d53067624e
    // (changed with 1.8.1 on 2026-12-14: the earlier key was not on the build machine, so this build
    // starts a new key and the phone had to uninstall the old FaceTop once. Keep this one.)
    val keyStorePath: String = System.getenv("FB5_KEYSTORE")
        ?: (System.getProperty("user.home") + "/.fbc5/keys/debug.keystore")
    val keyStorePass: String = System.getenv("FB5_KEYSTORE_PASS") ?: "android"
    signingConfigs {
        getByName("debug") {
            storeFile = file(keyStorePath)
            storePassword = keyStorePass
            keyAlias = "androiddebugkey"
            keyPassword = keyStorePass
        }
    }

    buildTypes {
        // Release build of the same app: same package, same signing key (the debug-identity key this
        // app has carried since 1.0), minify off. Only the debuggable flag differs from 1.2.
        release {
            isMinifyEnabled = false
            // -Punsigned builds the same release APK with no signature at all. The phone's key lives
            // outside this repository, so a build for the phone is made here unsigned and signed on
            // the machine that holds the key; a build with no key at all is what makes that possible.
            signingConfig = if (project.hasProperty("unsigned")) null else signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    // The only runtime dependency: client hints. WebSettingsCompat.setUserAgentMetadata lives here,
    // and so does the document-start script that puts the same numbers into navigator.userAgentData.
    implementation("androidx.webkit:webkit:1.18.0")
    // The platform MediaMuxer has no sample entry for AV1, and a reel offered only as AV1 is the case
    // that used to end in a refusal. media3's Mp4Muxer writes AV1, Opus and everything the platform
    // one writes, and takes the same MediaCodec.BufferInfo the copy loop already builds.
    implementation("androidx.media3:media3-muxer:1.4.1")
    testImplementation("junit:junit:4.13.2")
}
