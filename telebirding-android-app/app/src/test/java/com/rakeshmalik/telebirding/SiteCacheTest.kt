package com.rakeshmalik.telebirding

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Unit tests for the pure path->MIME mapping used by CachedWebViewClient
 * when serving cached files. getMimeType lives in SiteCache's companion
 * object so it runs on the host JVM without a Context or Android runtime.
 */
class SiteCacheTest {

    @Test
    fun getMimeType_documentTypes() {
        assertEquals("text/html", SiteCache.getMimeType("index.html"))
        assertEquals("text/css", SiteCache.getMimeType("css/common.css"))
        assertEquals("application/javascript", SiteCache.getMimeType("scripts/main.js"))
        assertEquals("application/json", SiteCache.getMimeType("data/bird-sightings.json"))
    }

    @Test
    fun getMimeType_imageTypes() {
        assertEquals("image/jpeg", SiteCache.getMimeType("images/rock-pigeon-1.jpg"))
        assertEquals("image/jpeg", SiteCache.getMimeType("images/rock-pigeon-1.jpeg"))
        assertEquals("image/png", SiteCache.getMimeType("icons/logo.png"))
        assertEquals("image/gif", SiteCache.getMimeType("icons/loading.gif"))
        assertEquals("image/webp", SiteCache.getMimeType("images/photo.webp"))
        assertEquals("image/svg+xml", SiteCache.getMimeType("icons/binoculars.svg"))
    }

    @Test
    fun getMimeType_videoAndFontTypes() {
        assertEquals("video/mp4", SiteCache.getMimeType("videos/story-1.mp4"))
        assertEquals("video/webm", SiteCache.getMimeType("videos/story-1.webm"))
        assertEquals("font/ttf", SiteCache.getMimeType("fonts/Calibri.ttf"))
        assertEquals("font/woff", SiteCache.getMimeType("fonts/icons.woff"))
        assertEquals("font/woff2", SiteCache.getMimeType("fonts/icons.woff2"))
    }

    @Test
    fun getMimeType_unknownOrMissingExtensionFallsBackToOctetStream() {
        assertEquals("application/octet-stream", SiteCache.getMimeType("resources/datafile.bin"))
        assertEquals("application/octet-stream", SiteCache.getMimeType("LICENSE"))
        assertEquals("application/octet-stream", SiteCache.getMimeType(""))
    }

    @Test
    fun getMimeType_matchesOnFileExtensionOnly() {
        // Callers strip query strings before resolving a path, so a query
        // suffix is not part of the contract; paths are matched purely by
        // their ending. A directory named like a file type must not match
        // unless it is the final suffix.
        assertEquals("application/octet-stream", SiteCache.getMimeType("images.jpg/readme"))
        assertEquals("image/jpeg", SiteCache.getMimeType("a/b/c/photo.jpg"))
    }
}
