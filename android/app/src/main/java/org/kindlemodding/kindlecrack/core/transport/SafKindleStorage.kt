package org.kindlemodding.kindlecrack.core.transport

import android.content.Context
import android.net.Uri
import android.system.Os
import androidx.documentfile.provider.DocumentFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.core.model.StorageEntry
import java.io.File

/**
 * KindleStorage implementation over Android Storage Access Framework (SAF)
 * for USB-OTG Mass Storage Kindles and manually chosen Kindle folders.
 */
class SafKindleStorage(
    private val context: Context,
    val treeUri: Uri
) : KindleStorage {
    override val mode: ConnectionMode = ConnectionMode.MASS_STORAGE_SAF

    private val rootDoc: DocumentFile = DocumentFile.fromTreeUri(context, treeUri)
        ?: throw IllegalArgumentException("Unable to open selected folder URI: $treeUri")

    override val displayName: String
        get() = rootDoc.name ?: "Kindle (USB-OTG)"

    private fun findChild(parent: DocumentFile, name: String): DocumentFile? {
        return parent.listFiles().firstOrNull { it.name == name }
    }

    private fun resolveDoc(relPath: String): DocumentFile? {
        val clean = KindleStorage.normalizeRelPath(relPath)
        if (clean.isEmpty()) return rootDoc
        var current: DocumentFile = rootDoc
        for (part in clean.split('/')) {
            current = findChild(current, part) ?: return null
        }
        return current
    }

    private fun resolveOrCreateDir(relPath: String): DocumentFile {
        val clean = KindleStorage.normalizeRelPath(relPath)
        if (clean.isEmpty()) return rootDoc
        var current: DocumentFile = rootDoc
        for (part in clean.split('/')) {
            val existing = findChild(current, part)
            current = if (existing != null && existing.isDirectory) {
                existing
            } else {
                existing?.delete()
                current.createDirectory(part)
                    ?: throw IllegalStateException("Failed to create folder \"$part\" on Kindle storage.")
            }
        }
        return current
    }

    private fun mimeForFileName(fileName: String): String {
        val lower = fileName.lowercase()
        return when {
            lower.endsWith(".sh") || lower.endsWith(".lua") || lower.endsWith(".txt") -> "text/plain"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            else -> "application/octet-stream"
        }
    }

    /**
     * SAF providers may auto-append extensions (e.g. .txt) or suffixes like " (1)".
     * Always remove existing child first and rename if the created name differs.
     */
    private fun createExactDocument(parent: DocumentFile, exactName: String): DocumentFile {
        findChild(parent, exactName)?.delete()
        val mime = mimeForFileName(exactName)
        val created = parent.createFile(mime, exactName)
            ?: throw IllegalStateException("Failed to create file \"$exactName\" on Kindle storage.")
        if (created.name != exactName) {
            runCatching { created.renameTo(exactName) }
        }
        return created
    }

    override suspend fun listRoot(): List<StorageEntry> = listDir("")

    override suspend fun listDir(relPath: String): List<StorageEntry> = withContext(Dispatchers.IO) {
        val doc = resolveDoc(relPath) ?: return@withContext emptyList()
        if (!doc.isDirectory) return@withContext emptyList()
        doc.listFiles().mapNotNull { child ->
            val name = child.name ?: return@mapNotNull null
            StorageEntry(
                name = name,
                isDirectory = child.isDirectory,
                size = if (child.isFile) child.length() else 0L
            )
        }
    }

    override suspend fun exists(relPath: String): Boolean = withContext(Dispatchers.IO) {
        resolveDoc(relPath) != null
    }

    override suspend fun isDirectory(relPath: String): Boolean = withContext(Dispatchers.IO) {
        resolveDoc(relPath)?.isDirectory == true
    }

    override suspend fun readBytes(relPath: String): ByteArray? = withContext(Dispatchers.IO) {
        val doc = resolveDoc(relPath) ?: return@withContext null
        if (!doc.isFile) return@withContext null
        context.contentResolver.openInputStream(doc.uri)?.use { it.readBytes() }
    }

    override suspend fun writeBytes(relPath: String, data: ByteArray) = withContext(Dispatchers.IO) {
        val (parentRel, name) = KindleStorage.splitParentAndName(relPath)
        require(name.isNotBlank()) { "Target file name is required." }
        val parent = resolveOrCreateDir(parentRel)
        val doc = createExactDocument(parent, name)
        context.contentResolver.openOutputStream(doc.uri, "wt")?.use { out ->
            out.write(data)
            out.flush()
        } ?: throw IllegalStateException("Failed to open output stream for \"$relPath\".")
    }

    override suspend fun writeFile(localFile: File, relPath: String) = withContext(Dispatchers.IO) {
        val (parentRel, name) = KindleStorage.splitParentAndName(relPath)
        require(name.isNotBlank()) { "Target file name is required." }
        val parent = resolveOrCreateDir(parentRel)
        val doc = createExactDocument(parent, name)
        localFile.inputStream().use { input ->
            context.contentResolver.openOutputStream(doc.uri, "wt")?.use { output ->
                input.copyTo(output, bufferSize = 64 * 1024)
                output.flush()
            } ?: throw IllegalStateException("Failed to open output stream for \"$relPath\".")
        }
    }

    override suspend fun createDirectory(relPath: String): Unit = withContext(Dispatchers.IO) {
        resolveOrCreateDir(relPath)
    }

    override suspend fun delete(relPath: String): Boolean = withContext(Dispatchers.IO) {
        val doc = resolveDoc(relPath) ?: return@withContext false
        doc.delete()
    }

    override suspend fun getFreeAndTotalBytes(): Pair<Long, Long> = withContext(Dispatchers.IO) {
        runCatching {
            context.contentResolver.openFileDescriptor(rootDoc.uri, "r")?.use { pfd ->
                val stat = Os.fstatvfs(pfd.fileDescriptor)
                val free = stat.f_bavail * stat.f_frsize
                val total = stat.f_blocks * stat.f_frsize
                free to total
            } ?: (0L to 0L)
        }.getOrDefault(0L to 0L)
    }
}
