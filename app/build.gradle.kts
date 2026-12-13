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
        versionCode = 53
        versionName = "1.8"
    }

    // The signing key lives OUTSIDE the project, in private storage on the build machine, so every
    // build is signed with the same key and installs over the previous version without putting the
    // key in the repo. Point FB5_KEYSTORE at it, or leave the default.
    // SHA-256 of the key this line must keep using: d944bbd95caa2f9f7e7c3c6d1eb8b7daaa5e75aa2f6b1d43a2b4fd760853cfc6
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
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
