package com.ahmed.fbclean5

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The link shim: recognised before it is loaded, and its destination read out of the query. */
class ShimTest {
    @Test fun theShimIsRecognised() {
        assertTrue(Shim.isShim("https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fa&h=AT0"))
        assertTrue(Shim.isShim("https://lm.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F"))
        assertTrue(Shim.isShim("https://l.facebook.com/flx/warn/?u=https%3A%2F%2Fexample.com%2F"))
        assertTrue(Shim.isShim("https://l.facebook.com/"))
    }

    @Test fun aNormalPageIsNotAShim() {
        assertFalse(Shim.isShim("https://www.facebook.com/"))
        assertFalse(Shim.isShim("https://www.facebook.com/groups/123/posts/456"))
        assertFalse(Shim.isShim("https://www.facebook.com/l.php.example/"))
        assertFalse(Shim.isShim("https://example.com/l.php?u=x"))
        assertFalse(Shim.isShim(""))
        assertFalse(Shim.isShim(null))
    }

    @Test fun theDestinationIsDecoded() {
        assertEquals(
            "https://example.com/a?b=1&c=2",
            Shim.target("https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c%3D2&h=AT0")
        )
    }

    @Test fun aShimWithNoUsableDestinationHasNone() {
        assertNull(Shim.target("https://l.facebook.com/l.php?h=AT0"))
        assertNull(Shim.target("https://l.facebook.com/l.php?u=javascript%3Aalert(1)"))
        assertNull(Shim.target("https://l.facebook.com/l.php?u=%E0%A4%A"))
        assertNull(Shim.target("https://www.facebook.com/"))
    }
}
