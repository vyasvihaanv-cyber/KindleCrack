package org.kindlemodding.kindlecrack.core.transport

import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.core.model.CopyStats
import org.kindlemodding.kindlecrack.core.model.FillerFileEntry
import org.kindlemodding.kindlecrack.core.model.KindleFsInfo
import org.kindlemodding.kindlecrack.core.model.StorageEntry
import java.io.File

interface KindleStorage {
    val mode: ConnectionMode
    val displayName: String

    suspend fun listRoot(): List<StorageEntry>
    suspend fun listDir(relPath: String): List<StorageEntry>
    suspend fun exists(relPath: String): Boolean
    suspend fun isDirectory(relPath: String): Boolean
    suspend fun readBytes(relPath: String): ByteArray?
    suspend fun writeBytes(relPath: String, data: ByteArray)
    suspend fun writeFile(localFile: File, relPath: String)
    suspend fun createDirectory(relPath: String)
    suspend fun delete(relPath: String): Boolean
    suspend fun getFreeAndTotalBytes(): Pair<Long, Long> // freeBytes to totalBytes

    suspend fun copyDirectoryToKindle(
        localDir: File,
        targetSubdir: String = "",
        onFileCopied: ((String) -> Unit)? = null
    ): CopyStats {
        var filesCopied = 0
        var dirsCreated = 0
        val cleanBase = normalizeRelPath(targetSubdir)
        if (cleanBase.isNotEmpty() && !exists(cleanBase)) {
            createDirectory(cleanBase)
            dirsCreated += 1
        }

        suspend fun walk(currentLocal: File, currentRel: String) {
            val children = currentLocal.listFiles() ?: return
            for (child in children) {
                val childRel = if (currentRel.isEmpty()) child.name else "$currentRel/${child.name}"
                if (child.isDirectory) {
                    if (!exists(childRel)) {
                        createDirectory(childRel)
                        dirsCreated += 1
                    }
                    walk(child, childRel)
                } else if (child.isFile) {
                    writeFile(child, childRel)
                    filesCopied += 1
                    onFileCopied?.invoke(childRel)
                }
            }
        }

        walk(localDir, cleanBase)
        return CopyStats(filesCopied = filesCopied, dirsCreated = dirsCreated)
    }

    suspend fun copyDirectoryFromKindle(relPath: String, localDestDir: File): CopyStats {
        var filesCopied = 0
        var dirsCreated = 0
        val cleanRoot = normalizeRelPath(relPath)

        suspend fun walk(currentRel: String, destDir: File) {
            if (!destDir.exists()) {
                destDir.mkdirs()
                dirsCreated += 1
            }
            val entries = listDir(currentRel)
            for (entry in entries) {
                val childRel = if (currentRel.isEmpty()) entry.name else "$currentRel/${entry.name}"
                val destChild = File(destDir, entry.name)
                if (entry.isDirectory) {
                    walk(childRel, destChild)
                } else {
                    val bytes = readBytes(childRel) ?: continue
                    destChild.parentFile?.mkdirs()
                    destChild.writeBytes(bytes)
                    filesCopied += 1
                }
            }
        }

        walk(cleanRoot, localDestDir)
        return CopyStats(filesCopied = filesCopied, dirsCreated = dirsCreated)
    }

    suspend fun hasKindleMarkers(): Boolean {
        val rootEntries = listRoot()
        val hasDocs = rootEntries.any { it.name == "documents" && it.isDirectory }
        if (!hasDocs) return false
        val markerNames = setOf("system", ".active_content_sandbox", ".assets", "audible")
        return rootEntries.any { it.isDirectory && it.name in markerNames }
    }

    suspend fun inspectFilesystem(): KindleFsInfo = inspectEntries(listRoot())

    suspend fun readVersionFile(): Pair<String?, String?> {
        val bytes = readBytes("system/version.txt") ?: return null to null
        val raw = bytes.toString(Charsets.UTF_8).trim()
        return parseVersionTxt(raw) to raw
    }

    fun close() {}

    companion object {
        private val FILLER_REGEX = Regex("^(kindlecrack|kindlemodder)_filler_\\d+\\.bin$", RegexOption.IGNORE_CASE)
        private val STRAY_UPDATE_REGEX = Regex("^update.*\\.bin(\\.tmp\\.partial)?$", RegexOption.IGNORE_CASE)
        private val VERSION_REGEX = Regex("\\b(5\\.\\d+(?:\\.\\d+){1,4})\\b")

        fun normalizeRelPath(path: String): String {
            return path.replace('\\', '/')
                .split('/')
                .filter { it.isNotBlank() && it != "." && it != ".." }
                .joinToString("/")
        }

        fun splitParentAndName(relPath: String): Pair<String, String> {
            val clean = normalizeRelPath(relPath)
            val idx = clean.lastIndexOf('/')
            return if (idx < 0) "" to clean else clean.substring(0, idx) to clean.substring(idx + 1)
        }

        fun parseVersionTxt(raw: String): String? {
            return VERSION_REGEX.find(raw)?.groupValues?.getOrNull(1)
        }

        fun inspectEntries(entries: List<StorageEntry>): KindleFsInfo {
            var hasAssets = false
            var hasSandbox = false
            var hasExtensions = false
            var hasMrpackages = false
            var hasHotfixBin = false
            var hasKoreader = false
            val strayUpdateFiles = mutableListOf<String>()
            val fillerFiles = mutableListOf<FillerFileEntry>()
            var fillerBytes = 0L

            for (entry in entries) {
                val name = entry.name
                val lower = name.lowercase()
                if (entry.isDirectory) {
                    when (name) {
                        ".assets" -> hasAssets = true
                        ".active_content_sandbox" -> hasSandbox = true
                        "extensions" -> hasExtensions = true
                        "mrpackages" -> hasMrpackages = true
                        "koreader" -> hasKoreader = true
                    }
                }
                if (lower.startsWith("update_hotfix") && lower.endsWith(".bin")) {
                    hasHotfixBin = true
                } else if (
                    lower == "update.bin.tmp.partial" ||
                    lower == "update.partial.bin" ||
                    (STRAY_UPDATE_REGEX.matches(lower) && !lower.startsWith("update_hotfix"))
                ) {
                    strayUpdateFiles.add(name)
                }

                if (!entry.isDirectory && FILLER_REGEX.matches(name)) {
                    fillerFiles.add(FillerFileEntry(name = name, size = entry.size))
                    fillerBytes += entry.size
                }
            }

            return KindleFsInfo(
                hasAssets = hasAssets,
                hasSandbox = hasSandbox,
                hasExtensions = hasExtensions,
                hasMrpackages = hasMrpackages,
                hasHotfixBin = hasHotfixBin,
                hasKoreader = hasKoreader,
                strayUpdateFiles = strayUpdateFiles,
                fillerFiles = fillerFiles,
                fillerBytes = fillerBytes
            )
        }
    }
}

/**
 * Direct filesystem implementation used for JVM unit tests and local directory mode.
 */
class LocalFileKindleStorage(
    val rootDir: File,
    private val requireMarkers: Boolean = false
) : KindleStorage {
    override val mode: ConnectionMode = ConnectionMode.LOCAL_DIR
    override val displayName: String = rootDir.name.ifBlank { rootDir.absolutePath }

    private fun resolveSafe(relPath: String): File {
        val clean = KindleStorage.normalizeRelPath(relPath)
        val rootCanonical = rootDir.canonicalFile
        val target = if (clean.isEmpty()) rootCanonical else File(rootCanonical, clean).canonicalFile
        if (target != rootCanonical && !target.path.startsWith(rootCanonical.path + File.separator)) {
            throw SecurityException("Path escapes Kindle root: $relPath")
        }
        return target
    }

    suspend fun assertSafeKindleRoot() {
        if (!rootDir.exists() || !rootDir.isDirectory) {
            throw IllegalArgumentException("Target Kindle path does not exist: ${rootDir.absolutePath}")
        }
        if (requireMarkers && !hasKindleMarkers()) {
            throw IllegalArgumentException(
                "Target path \"${rootDir.absolutePath}\" does not look like a mounted Kindle root (missing documents/ and system/ or .assets/.active_content_sandbox)."
            )
        }
    }

    override suspend fun listRoot(): List<StorageEntry> = listDir("")

    override suspend fun listDir(relPath: String): List<StorageEntry> {
        val dir = resolveSafe(relPath)
        if (!dir.exists() || !dir.isDirectory) return emptyList()
        return dir.listFiles()?.map {
            StorageEntry(
                name = it.name,
                isDirectory = it.isDirectory,
                size = if (it.isFile) it.length() else 0L
            )
        } ?: emptyList()
    }

    override suspend fun exists(relPath: String): Boolean = resolveSafe(relPath).exists()

    override suspend fun isDirectory(relPath: String): Boolean = resolveSafe(relPath).isDirectory

    override suspend fun readBytes(relPath: String): ByteArray? {
        val f = resolveSafe(relPath)
        return if (f.exists() && f.isFile) f.readBytes() else null
    }

    override suspend fun writeBytes(relPath: String, data: ByteArray) {
        val f = resolveSafe(relPath)
        f.parentFile?.mkdirs()
        f.writeBytes(data)
    }

    override suspend fun writeFile(localFile: File, relPath: String) {
        val f = resolveSafe(relPath)
        f.parentFile?.mkdirs()
        localFile.inputStream().use { input ->
            f.outputStream().use { output ->
                input.copyTo(output, bufferSize = 64 * 1024)
            }
        }
    }

    override suspend fun createDirectory(relPath: String) {
        val f = resolveSafe(relPath)
        if (!f.exists()) f.mkdirs()
    }

    override suspend fun delete(relPath: String): Boolean {
        val f = resolveSafe(relPath)
        if (!f.exists()) return false
        return f.deleteRecursively()
    }

    override suspend fun getFreeAndTotalBytes(): Pair<Long, Long> {
        return rootDir.usableSpace to rootDir.totalSpace
    }
}
