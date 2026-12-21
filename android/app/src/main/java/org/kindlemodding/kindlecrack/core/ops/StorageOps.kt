package org.kindlemodding.kindlecrack.core.ops

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import org.kindlemodding.kindlecrack.core.model.FillerFileEntry
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import java.io.File
import kotlin.coroutines.coroutineContext

object StorageOps {
    const val FILLER_PREFIX = "kindlecrack_filler_"
    const val FILLER_EXT = ".bin"

    data class FillResult(
        val writtenBytes: Long,
        val filesCreated: List<FillerFileEntry>,
        val remainingFreeBytes: Long,
        val message: String
    )

    data class CleanFillersResult(
        val removed: List<String>,
        val freedBytes: Long
    )

    suspend fun cleanStrayUpdates(storage: KindleStorage): List<String> {
        val info = storage.inspectFilesystem()
        val removed = mutableListOf<String>()
        for (name in info.strayUpdateFiles) {
            if (storage.delete(name)) {
                removed.add(name)
            }
        }
        return removed
    }

    suspend fun cleanFillers(storage: KindleStorage): CleanFillersResult {
        val info = storage.inspectFilesystem()
        val removed = mutableListOf<String>()
        var freed = 0L
        for (f in info.fillerFiles) {
            if (storage.delete(f.name)) {
                removed.add(f.name)
                freed += f.size
            }
        }
        return CleanFillersResult(removed = removed, freedBytes = freed)
    }

    suspend fun createLegacyOtaBlocker(storage: KindleStorage): Pair<Boolean, String> {
        if (storage.exists("update.bin.tmp.partial")) {
            return false to "update.bin.tmp.partial already exists."
        }
        storage.createDirectory("update.bin.tmp.partial")
        return true to "Created update.bin.tmp.partial directory blocker."
    }

    suspend fun fillKindleStorage(
        storage: KindleStorage,
        reserveMb: Int,
        workDir: File,
        maxFileMb: Int = 512,
        onProgress: ((percent: Int, currentFile: String, writtenBytes: Long, totalBytes: Long) -> Unit)? = null
    ): FillResult = withContext(Dispatchers.IO) {
        val clampedReserveMb = reserveMb.coerceIn(20, 250)
        val reserveBytes = clampedReserveMb.toLong() * 1024L * 1024L
        val (freeBytes, _) = storage.getFreeAndTotalBytes()

        if (freeBytes <= 0L) {
            throw IllegalStateException(
                "Could not read free space on this Kindle transport. Ensure the Kindle screen is unlocked or use Mass Storage mode."
            )
        }

        val totalToWrite = (freeBytes - reserveBytes).coerceAtLeast(0L)
        if (totalToWrite <= 0L) {
            val freeMb = freeBytes / (1024L * 1024L)
            return@withContext FillResult(
                writtenBytes = 0L,
                filesCreated = emptyList(),
                remainingFreeBytes = freeBytes,
                message = "Free space is already $freeMb MB (<= $clampedReserveMb MB target)."
            )
        }

        val stageDir = File(workDir, "staging/filler").apply { mkdirs() }
        val maxChunkFileBytes = maxFileMb.toLong() * 1024L * 1024L
        val block = ByteArray(4 * 1024 * 1024)
        val existingNames = storage.listRoot().map { it.name }.toSet()

        var idx = 0
        while ("$FILLER_PREFIX$idx$FILLER_EXT" in existingNames) idx += 1

        var remaining = totalToWrite
        var writtenTotal = 0L
        val created = mutableListOf<FillerFileEntry>()
        var currentTempFile: File? = null

        try {
            while (remaining > 0L) {
                coroutineContext.ensureActive()
                val fileName = "$FILLER_PREFIX$idx$FILLER_EXT"
                val targetSize = minOf(remaining, maxChunkFileBytes)
                val localFile = File(stageDir, fileName)
                currentTempFile = localFile

                localFile.outputStream().use { out ->
                    var fileWritten = 0L
                    while (fileWritten < targetSize) {
                        coroutineContext.ensureActive()
                        val slice = minOf(block.size.toLong(), targetSize - fileWritten).toInt()
                        out.write(block, 0, slice)
                        fileWritten += slice
                    }
                    out.flush()
                }

                storage.writeFile(localFile, fileName)
                localFile.delete()
                currentTempFile = null

                created.add(FillerFileEntry(name = fileName, size = targetSize))
                writtenTotal += targetSize
                remaining -= targetSize
                idx += 1

                val pct = ((writtenTotal * 100L) / totalToWrite).toInt().coerceIn(0, 100)
                onProgress?.invoke(pct, fileName, writtenTotal, totalToWrite)
            }
        } catch (err: Throwable) {
            currentTempFile?.delete()
            throw err
        }

        val (afterFree, _) = storage.getFreeAndTotalBytes()
        val afterMb = afterFree / (1024L * 1024L)
        FillResult(
            writtenBytes = writtenTotal,
            filesCreated = created,
            remainingFreeBytes = afterFree,
            message = "Created ${created.size} filler file(s); free space remaining: $afterMb MB."
        )
    }
}
