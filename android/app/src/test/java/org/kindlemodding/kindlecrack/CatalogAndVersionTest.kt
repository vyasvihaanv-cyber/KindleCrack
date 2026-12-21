package org.kindlemodding.kindlecrack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.BeforeClass
import org.junit.Test
import org.kindlemodding.kindlecrack.core.catalog.JailbreakCatalog
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.catalog.OfficialSync
import org.kindlemodding.kindlecrack.core.catalog.VersionUtils

class CatalogAndVersionTest {
    companion object {
        @JvmStatic
        @BeforeClass
        fun loadCatalogs() {
            val cl = CatalogAndVersionTest::class.java.classLoader!!
            val kindles = cl.getResourceAsStream("official-kindles.json")!!.bufferedReader().use { it.readText() }
            val jailbreaks = cl.getResourceAsStream("official-jailbreaks.json")!!.bufferedReader().use { it.readText() }
            ModelsCatalog.loadFromJsonString(kindles)
            JailbreakCatalog.loadFromJsonString(jailbreaks)
        }
    }

    @Test
    fun parseAndCompareFirmwareHandle3To5Segments() {
        assertEquals(listOf(5, 18, 5, 0, 1), VersionUtils.parseFirmwareVersion("5.18.5.0.1"))
        assertEquals(-1, VersionUtils.compareFirmware("5.18.1", "5.18.5.0.1"))
        assertEquals(1, VersionUtils.compareFirmware("5.16.2.1.1", "5.16.2.1"))
        assertEquals(0, VersionUtils.compareFirmware("5.18.0", "5.18"))
        assertNull(VersionUtils.compareFirmware("invalid", "5.18.1"))
        assertTrue(VersionUtils.isFirmwareInRange("5.18.5.0.1", "5.18.1", "5.18.5.0.1"))
        assertFalse(VersionUtils.isFirmwareInRange("5.18.6", "5.18.1", "5.18.5.0.1"))
    }

    @Test
    fun identifyModelBySerialResolvesOfficialKindlesJson() {
        assertEquals("1PX", ModelsCatalog.getSerialInfo("G001PX1234567890")?.deviceCode)
        assertEquals("PW5", ModelsCatalog.identifyModelBySerial("G001PX1234567890")?.id)
        assertEquals("KT4", ModelsCatalog.identifyModelBySerial("G090WH1234567890")?.id)
        assertEquals("PW3", ModelsCatalog.identifyModelBySerial("G090G11234567890")?.id)
        assertEquals("KT5", ModelsCatalog.identifyModelBySerial("G002AQ1234567890")?.id)
        assertEquals("KS", ModelsCatalog.identifyModelBySerial("G002271234567890")?.id)
        assertNull(ModelsCatalog.identifyModelBySerial("XX"))
    }

    @Test
    fun findMatchingJailbreaksMatchesOfficialRules() {
        val vera = JailbreakCatalog.findMatchingJailbreaks("PW6", "5.19.6", isRegistered = false, hasAds = false)
        assertEquals("vera", vera.recommended?.id)
        assertTrue(vera.alternatives.any { it.id == "shadow" })

        val wb = JailbreakCatalog.findMatchingJailbreaks("PW5", "5.17.0", isRegistered = true, hasAds = false)
        assertTrue(wb.recommended?.id == "winterbreak" || wb.alternatives.any { it.id == "winterbreak" })

        val pw5Ad = JailbreakCatalog.findMatchingJailbreaks("PW5", "5.18.3", isRegistered = true, hasAds = true)
        assertEquals("spidercat", pw5Ad.recommended?.id)
        assertTrue(pw5Ad.alternatives.any { it.id == "vera" })
        assertTrue(pw5Ad.alternatives.any { it.id == "adbreak" })
        assertTrue(pw5Ad.alternatives.any { it.id == "springbreak" })

        val pw4Ad = JailbreakCatalog.findMatchingJailbreaks("PW4", "5.18.1", isRegistered = true, hasAds = true)
        assertTrue(pw4Ad.recommended?.id == "adbreak" || pw4Ad.alternatives.any { it.id == "adbreak" })

        // Colorsoft cannot use AdBreak even with ads enabled
        val cs = JailbreakCatalog.findMatchingJailbreaks("CS", "5.18.3", isRegistered = true, hasAds = true)
        assertFalse(cs.alternatives.any { it.id == "adbreak" })

        // Unregistered KT4 on 5.15.1 -> WinterBreak2
        val wb2 = JailbreakCatalog.findMatchingJailbreaks("KT4", "5.15.1", isRegistered = false, hasAds = false)
        assertEquals("winterbreak2", wb2.recommended?.id)
    }

    @Test
    fun parseOfficialGuideContentExtractsStepsScreenshotsAndDownloads() {
        val html = """
            <div class="step"><h2>Open Browser</h2><div class="stepContent"><p>Tap browser</p><img src="./browser.png" /><a href="./nosebleed.zip" class="button">Download</a></div></div>
            <div class="step"><h2>Copy files</h2><div class="stepContent"><p>Copy files to Kindle root.</p></div></div>
        """.trimIndent()
        val parsed = OfficialSync.parseOfficialGuideContent(html, "https://kindlemodding.org/jailbreaking/Nosebleed/")
        assertEquals(2, parsed.steps.size)
        assertEquals("https://kindlemodding.org/jailbreaking/Nosebleed/nosebleed.zip", parsed.downloadUrls[0])
        assertEquals(
            "https://raw.githubusercontent.com/KindleModding/kindlemodding.github.io/main/content/jailbreaking/Nosebleed/browser.png",
            parsed.stepMedia[0].images[0]
        )
        assertNotNull(JailbreakCatalog.getMethodById("vera"))
    }
}
