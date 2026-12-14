package com.ahmed.fbclean5

import androidx.webkit.UserAgentMetadata

/**
 * The client hints that go with [Cfg.UA], in the two places a page can read them: the `Sec-CH-UA-*`
 * request headers (through `WebSettingsCompat.setUserAgentMetadata`) and `navigator.userAgentData`
 * in JavaScript.
 *
 * They are filled from the same two numbers the user agent is built from - the major version and the
 * full version of the WebView that is actually installed - so a page cannot get one answer from the
 * user agent, another from the headers and a third from JavaScript. Everything here says the same
 * thing the string says: desktop Chrome on Linux, 64-bit x86, not mobile, not a WebView.
 *
 * Why Linux and not Android: the user agent is the desktop form (`X11; Linux x86_64`), because that
 * is what keeps Facebook on www.facebook.com, the page this app's rules were written for. Claiming
 * "Android" in the hints while the string says Linux would be exactly the kind of contradiction
 * these hints exist to remove.
 */
object Hints {
    const val PLATFORM = "Linux"

    /** Chrome on Linux reports the kernel version here. A fixed, ordinary one: the phone is not Linux. */
    const val PLATFORM_VERSION = "6.5.0"

    const val ARCHITECTURE = "x86"

    /** androidx has no constant for 64: only BITNESS_DEFAULT (0), which sends an empty hint. */
    const val BITNESS = 64

    /** Chrome's own grease brand: a brand no one recognises, present in every real Chrome brand list. */
    const val GREASE_BRAND = "Not_A Brand"
    const val GREASE_VERSION = "99"

    /** The three brands a current Chrome sends, in Chrome's order, with the full versions. */
    fun brands(major: String, full: String): List<UserAgentMetadata.BrandVersion> = listOf(
        brand("Chromium", major, full),
        brand("Google Chrome", major, full),
        brand(GREASE_BRAND, GREASE_VERSION, "$GREASE_VERSION.0.0.0")
    )

    fun metadata(major: String, full: String): UserAgentMetadata =
        UserAgentMetadata.Builder()
            .setBrandVersionList(brands(major, full))
            .setFullVersion(full)
            .setPlatform(PLATFORM)
            .setPlatformVersion(PLATFORM_VERSION)
            .setArchitecture(ARCHITECTURE)
            .setBitness(BITNESS)
            .setModel("")
            .setMobile(false)
            .setWow64(false)
            .setFormFactors(listOf(UserAgentMetadata.FORM_FACTOR_DESKTOP))
            .build()

    /**
     * `navigator.userAgentData`, in the shape a page expects: the low-entropy fields, plus
     * `getHighEntropyValues` answering with the same numbers. Written as a getter on
     * `Navigator.prototype`, where the real one lives.
     *
     * The script leaves a `userAgentData` that already names Google Chrome alone. It replaces one
     * that is missing, or one that names an Android WebView - the two cases where the page would
     * otherwise see a browser different from the user agent.
     */
    fun js(major: String, full: String): String = """
(function () {
  try {
    var d = navigator.userAgentData;
    if (d && d.brands && d.brands.some(function (b) { return b && b.brand === "Google Chrome"; })) return;
    var brands = [
      {brand: "Chromium", version: "$major"},
      {brand: "Google Chrome", version: "$major"},
      {brand: "$GREASE_BRAND", version: "$GREASE_VERSION"}
    ];
    var fulls = [
      {brand: "Chromium", version: "$full"},
      {brand: "Google Chrome", version: "$full"},
      {brand: "$GREASE_BRAND", version: "$GREASE_VERSION.0.0.0"}
    ];
    var low = {brands: brands, mobile: false, platform: "$PLATFORM"};
    var high = {
      brands: brands, fullVersionList: fulls, mobile: false, platform: "$PLATFORM",
      platformVersion: "$PLATFORM_VERSION", architecture: "$ARCHITECTURE",
      bitness: "$BITNESS", model: "", uaFullVersion: "$full", wow64: false
    };
    var data = {
      brands: brands,
      mobile: false,
      platform: "$PLATFORM",
      getHighEntropyValues: function () { return Promise.resolve(high); },
      toJSON: function () { return low; }
    };
    Object.defineProperty(Navigator.prototype, "userAgentData",
      {get: function () { return data; }, configurable: true, enumerable: true});
  } catch (e) {}
})();
""".trimIndent()

    private fun brand(name: String, major: String, full: String): UserAgentMetadata.BrandVersion =
        UserAgentMetadata.BrandVersion.Builder()
            .setBrand(name)
            .setMajorVersion(major)
            .setFullVersion(full)
            .build()
}
