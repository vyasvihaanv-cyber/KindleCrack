package org.kindlemodding.kindlecrack

import kotlinx.coroutines.test.runTest
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.BeforeClass
import org.junit.Test
import org.kindlemodding.kindlecrack.core.catalog.JailbreakCatalog
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.model.LogEntry
import org.kindlemodding.kindlecrack.core.model.LogLevel
import org.kindlemodding.kindlecrack.core.network.LocalHelperServer
import org.kindlemodding.kindlecrack.core.ops.AdBreakHelper
import org.kindlemodding.kindlecrack.core.ops.BinInspector
import org.kindlemodding.kindlecrack.core.ops.HomebrewExtras
import org.kindlemodding.kindlecrack.core.ops.MediaAndBooks
import org.kindlemodding.kindlecrack.core.ops.RecoveryCatalog
import org.kindlemodding.kindlecrack.core.ops.StorageOps
import org.kindlemodding.kindlecrack.core.transport.LocalFileKindleStorage
import org.kindlemodding.kindlecrack.core.vault.DeviceVault
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.util.zip.ZipFile

class CoreOperationsTest {
    companion object {
        @JvmStatic
        @BeforeClass
        fun loadCatalogs() {
            val cl = CoreOperationsTest::class.java.classLoader!!
            ModelsCatalog.loadFromJsonString(
                cl.getResourceAsStream("official-kindles.json")!!.bufferedReader().use { it.readText() }
            )
            JailbreakCatalog.loadFromJsonString(
                cl.getResourceAsStream("official-jailbreaks.json")!!.bufferedReader().use { it.readText() }
            )
        }
    }

    private fun makeTempKindle(): File {
        val dir = Files.createTempDirectory("kc-android-test-").toFile()
        File(dir, "documents").mkdirs()
        File(dir, "system").mkdirs()
        return dir
    }

    @Test
    fun storageOpsCleanStrayUpdatesFillersAndLegacyBlocker() = runTest {
        val kindle = makeTempKindle()
        try {
            File(kindle, "update.bin.tmp.partial").writeText("partial")
            File(kindle, "update_kindle_pw5.bin").writeText("ota")
            File(kindle, "Update_hotfix_universal.bin").writeText("hotfix")
            File(kindle, "kindlecrack_filler_0.bin").writeBytes(ByteArray(1024))

            val storage = LocalFileKindleStorage(kindle, requireMarkers = true)
            assertTrue(storage.hasKindleMarkers())

            val removedStray = StorageOps.cleanStrayUpdates(storage)
            assertEquals(2, removedStray.size)
            assertTrue(File(kindle, "Update_hotfix_universal.bin").exists())

            val cleaned = StorageOps.cleanFillers(storage)
            assertEquals(listOf("kindlecrack_filler_0.bin"), cleaned.removed)
            assertEquals(1024L, cleaned.freedBytes)

            val (created, _) = StorageOps.createLegacyOtaBlocker(storage)
            assertTrue(created)
            assertTrue(File(kindle, "update.bin.tmp.partial").isDirectory)
        } finally {
            kindle.deleteRecursively()
        }
    }

    @Test
    fun adBreakReplacesAllDetailsHtmlRecursively() {
        val tmp = Files.createTempDirectory("kc-adbreak-").toFile()
        try {
            val assets = File(tmp, ".assets").apply { mkdirs() }
            val d1 = File(assets, "ad1/details.html").apply { parentFile?.mkdirs(); writeText("old1") }
            val d2 = File(assets, "ad2/sub/details.html").apply { parentFile?.mkdirs(); writeText("old2") }
            val payload = File(tmp, "adbreak.html").apply { writeText("<html>adbreak</html>") }

            val count = AdBreakHelper.replaceAdDetailsHtml(assets, payload)
            assertEquals(2, count)
            assertEquals("<html>adbreak</html>", d1.readText())
            assertEquals("<html>adbreak</html>", d2.readText())
        } finally {
            tmp.deleteRecursively()
        }
    }

    @Test
    fun collectionLuaPruningRemovesWholeEntryBlocksSafely() {
        val lua = """
            return {
                ["Favorites"] = {
                    {
                        ["file"] = "/mnt/us/documents/KeepMe.epub",
                        ["order"] = 1,
                    },
                    {
                        ["file"] = "/mnt/us/documents/Deleted.epub",
                        ["order"] = 2,
                    },
                },
            }
        """.trimIndent()

        val (updated, scanned, pruned) = MediaAndBooks.pruneCollectionLua(lua) { rel ->
            rel == "documents/KeepMe.epub"
        }
        assertEquals(2, scanned)
        assertEquals(1, pruned)
        assertTrue(updated.contains("KeepMe.epub"))
        assertFalse(updated.contains("Deleted.epub"))
        assertFalse(updated.contains("[\"order\"] = 2"))
        // Balanced braces check
        assertEquals(updated.count { it == '{' }, updated.count { it == '}' })
    }

    @Test
    fun mediaAndBooksInstallsFontsBooksAndRepairsThumbs() = runTest {
        val kindle = makeTempKindle()
        val tmp = Files.createTempDirectory("kc-media-").toFile()
        try {
            val storage = LocalFileKindleStorage(kindle)
            assertEquals(1236 to 1648, MediaAndBooks.getScreenResolutionForModel("PW5"))

            val savedSs = MediaAndBooks.installScreensaverPng(storage, "Wall Paper.jpg", byteArrayOf(1, 2, 3))
            assertEquals("Wall_Paper.png", savedSs)
            assertTrue(File(kindle, "linkss/screensavers/Wall_Paper.png").exists())

            val fontFile = File(tmp, "Bookerly.ttf").apply { writeText("ttfdata") }
            MediaAndBooks.installCustomFonts(storage, listOf("Bookerly.ttf" to fontFile))
            assertTrue(File(kindle, "USE_ALT_FONTS").exists())
            assertTrue(File(kindle, "fonts/Bookerly.ttf").exists())

            val bookFile = File(tmp, "Novel.epub").apply { writeText("epubdata") }
            MediaAndBooks.sideloadBooks(storage, listOf("Novel.epub" to bookFile))
            assertTrue(File(kindle, "documents/Novel.epub").exists())

            File(kindle, "system/thumbnails").mkdirs()
            File(kindle, "system/thumbnails/broken.jpg").writeBytes(ByteArray(0))
            File(kindle, "system/thumbnails/valid.jpg").writeBytes(ByteArray(200) { 1 })
            val repair = MediaAndBooks.repairBookCoversAndCollections(storage)
            assertEquals(listOf("broken.jpg"), repair.removedCorruptThumbs)
            assertTrue(File(kindle, "system/thumbnails/valid.jpg").exists())
        } finally {
            kindle.deleteRecursively()
            tmp.deleteRecursively()
        }
    }

    @Test
    fun koreaderPresetUpdatesLuaCleanly() = runTest {
        val kindle = makeTempKindle()
        try {
            val storage = LocalFileKindleStorage(kindle)
            HomebrewExtras.applyKoreaderPreset(storage, "dark_night", "https://sync.example.com")
            val lua = File(kindle, "koreader/settings.reader.lua").readText()
            assertTrue(lua.contains("[\"night_mode\"] = true"))
            assertTrue(lua.contains("[\"kosync_custom_server\"] = \"https://sync.example.com\""))
            assertTrue(lua.contains("[\"kosync_enabled\"] = true"))
        } finally {
            kindle.deleteRecursively()
        }
    }

    @Test
    fun binInspectorParsesHeaderUnpacksEmbeddedGzipAndEvaluatesFirmware() = runTest {
        val tmp = Files.createTempDirectory("kc-bin-").toFile()
        try {
            val gzOut = ByteArrayOutputStream()
            TarArchiveOutputStream(GzipCompressorOutputStream(gzOut)).use { tos ->
                val data = "hello-kindle".toByteArray()
                val entry = TarArchiveEntry("payload.txt").apply { size = data.size.toLong() }
                tos.putArchiveEntry(entry)
                tos.write(data)
                tos.closeArchiveEntry()
            }
            val header = ByteArray(64)
            "FD04".toByteArray(Charsets.US_ASCII).copyInto(header, 0)
            val bb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN)
            bb.putInt(4, 100)
            bb.putInt(8, 200)
            bb.putShort(12, 0x55)
            "d41d8cd98f00b204e9800998ecf8427e".toByteArray(Charsets.US_ASCII).copyInto(header, 16)

            val binFile = File(tmp, "test_ota.bin").apply {
                writeBytes(header + gzOut.toByteArray())
            }

            val info = BinInspector.inspectUpdateBinFull(binFile)
            assertEquals("FD04", info.magic)
            assertEquals(100L, info.sourceRevision)
            assertEquals(200L, info.targetRevision)
            assertEquals("0x55", info.deviceIdHex)
            assertEquals("d41d8cd98f00b204e9800998ecf8427e", info.md5Sum)
            assertTrue(info.hasEmbeddedGzip)
            assertEquals(64, info.gzipOffset)

            val outDir = File(tmp, "out")
            val (method, files) = BinInspector.unpackUpdateBin(binFile, outDir)
            assertEquals("embedded-gzip", method)
            assertEquals(listOf("payload.txt"), files)
            assertEquals("hello-kindle", File(outDir, "payload.txt").readText())

            val fwEval = BinInspector.evaluateFirmwareTransition("PW5", "5.17.1", "5.18.3")
            assertEquals("PW5", fwEval.model.id)
            assertNotNull(fwEval.targetRecommended)
        } finally {
            tmp.deleteRecursively()
        }
    }

    @Test
    fun deviceVaultSnapshotsProfilesDiagnosticsAndFactoryTriggerWork() = runTest {
        val kindle = makeTempKindle()
        val tmp = Files.createTempDirectory("kc-vault-").toFile()
        try {
            val storage = LocalFileKindleStorage(kindle)
            File(kindle, "extensions/kual").mkdirs()
            File(kindle, "extensions/kual/a.txt").writeText("1")

            DeviceVault.autoSnapshotBeforeRiskyWrite(storage, tmp, "G001PX1", "s1", maxKeep = 2)
            Thread.sleep(20)
            DeviceVault.autoSnapshotBeforeRiskyWrite(storage, tmp, "G001PX1", "s2", maxKeep = 2)
            Thread.sleep(20)
            DeviceVault.autoSnapshotBeforeRiskyWrite(storage, tmp, "G001PX1", "s3", maxKeep = 2)
            assertTrue(DeviceVault.listBackups(File(tmp, "auto-snapshots")).size <= 2)

            val profilesFile = File(tmp, "profiles.json")
            DeviceVault.saveProfile(profilesFile, "G001PX1234", "My PW5", "PW5", "5.18.1", "test")
            assertEquals(1, DeviceVault.listProfiles(profilesFile).size)
            DeviceVault.deleteProfile(profilesFile, "G001PX1234")
            assertEquals(0, DeviceVault.listProfiles(profilesFile).size)

            val diagZip = File(tmp, "diag.zip")
            DeviceVault.exportDiagnosticsBundle(
                destZip = diagZip,
                appVersion = "2.0.0",
                detection = null,
                deviceState = DeviceVault.getDeviceState(File(tmp, "state.json"), "G001PX").second,
                lastSyncedAt = null,
                logs = listOf(LogEntry("12:00:00", LogLevel.INFO, "Hello"))
            )
            ZipFile(diagZip).use { zf ->
                assertNotNull(zf.getEntry("diagnostics.json"))
                assertNotNull(zf.getEntry("activity-log.txt"))
            }

            RecoveryCatalog.createFactoryRestoreTrigger(storage)
            assertTrue(File(kindle, "DO_FACTORY_RESTORE").exists())
        } finally {
            kindle.deleteRecursively()
            tmp.deleteRecursively()
        }
    }

    @Test
    fun localHelperServerAndQrMatrixWorkAndEscapeHtml() {
        val qr = LocalHelperServer.generateQrMatrix("https://kindlemodding.org/vera", 128)
        assertTrue(qr.isNotEmpty() && qr[0].isNotEmpty())

        val cache = Files.createTempDirectory("kc-srv-").toFile()
        try {
            File(cache, "bad<script>.zip").writeText("zip")
            val info = LocalHelperServer.start(
                cacheDir = cache,
                extraLinks = listOf(LocalHelperServer.HelperLink("<b>Test</b>", "https://example.com"))
            )
            assertTrue(info.running)
            val conn = URL("http://127.0.0.1:${info.port}/").openConnection() as HttpURLConnection
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            assertEquals(200, conn.responseCode)
            assertTrue(body.contains("KindleCrack Launcher"))
            assertTrue(body.contains("&lt;b&gt;Test&lt;/b&gt;"))
            assertFalse(body.contains("<script>"))
        } finally {
            LocalHelperServer.stop()
            cache.deleteRecursively()
        }
    }
}
