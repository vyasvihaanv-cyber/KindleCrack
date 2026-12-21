package org.kindlemodding.kindlecrack.core.transport

import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbManager
import android.mtp.MtpConstants
import android.mtp.MtpDevice
import android.mtp.MtpObjectInfo
import android.os.ParcelFileDescriptor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.core.model.StorageEntry
import java.io.File

/**
 * Native Android MTP KindleStorage powered by android.mtp.MtpDevice.
 * Supports 2024+ Kindles (PW6, KT6, Colorsoft, Scribe) directly over USB-OTG.
 * All MTP calls are serialized via Mutex because MtpDevice is not thread-safe.
 */
class MtpKindleStorage(
    usbManager: UsbManager,
    val usbDevice: UsbDevice,
    private val cacheDir: File
) : KindleStorage {
    override val mode: ConnectionMode = ConnectionMode.MTP
    override val displayName: String = usbDevice.productName ?: "Kindle (MTP)"

    private val mutex = Mutex()
    private val connection: UsbDeviceConnection = usbManager.openDevice(usbDevice)
        ?: throw IllegalStateException("Could not open USB connection to Kindle. Re-grant USB permission and try again.")
    private val mtpDevice: MtpDevice = MtpDevice(usbDevice)
    private val storageId: Int

    init {
        if (!mtpDevice.open(connection)) {
            connection.close()
            throw IllegalStateException("Failed to initialize MTP session. Wake and UNLOCK your Kindle screen, then retry.")
        }
        val ids = mtpDevice.storageIds
        if (ids == null || ids.isEmpty()) {
            mtpDevice.close()
            connection.close()
            throw IllegalStateException(
                "Kindle MTP Internal Storage is locked or inaccessible. Wake and UNLOCK your Kindle screen (enter passcode if set), then retry."
            )
        }
        storageId = ids[0]
        val rootHandles = mtpDevice.getObjectHandles(storageId, 0, -1)
        if (rootHandles == null || rootHandles.isEmpty()) {
            mtpDevice.close()
            connection.close()
            throw IllegalStateException(
                "Kindle MTP storage appears empty/locked. Unlock your Kindle screen so USB file access is enabled, then retry."
            )
        }
    }

    private fun getChildrenInfoLocked(parentHandle: Int): List<MtpObjectInfo> {
        val handles = mtpDevice.getObjectHandles(storageId, 0, parentHandle) ?: return emptyList()
        return buildList {
            for (h in handles) {
                mtpDevice.getObjectInfo(h)?.let { add(it) }
            }
        }
    }

    private fun findHandleLocked(relPath: String): Pair<Int, MtpObjectInfo?>? {
        val clean = KindleStorage.normalizeRelPath(relPath)
        if (clean.isEmpty()) return -1 to null
        var currentParent = -1
        var currentInfo: MtpObjectInfo? = null
        for (part in clean.split('/')) {
            val child = getChildrenInfoLocked(currentParent).firstOrNull { it.name == part } ?: return null
            currentParent = child.objectHandle
            currentInfo = child
        }
        return currentParent to currentInfo
    }

    private fun ensureDirLocked(relPath: String): Int {
        val clean = KindleStorage.normalizeRelPath(relPath)
        if (clean.isEmpty()) return 0 // MTP parent 0 = root when creating objects
        var currentParentQuery = -1
        var currentParentCreate = 0
        for (part in clean.split('/')) {
            val existing = getChildrenInfoLocked(currentParentQuery).firstOrNull {
                it.name == part && it.format == MtpConstants.FORMAT_ASSOCIATION
            }
            val nextHandle = if (existing != null) {
                existing.objectHandle
            } else {
                val info = MtpObjectInfo.Builder()
                    .setStorageId(storageId)
                    .setParent(currentParentCreate)
                    .setFormat(MtpConstants.FORMAT_ASSOCIATION)
                    .setName(part)
                    .build()
                val created = mtpDevice.sendObjectInfo(info)
                    ?: throw IllegalStateException("Failed to create MTP folder: $part")
                created.objectHandle
            }
            currentParentQuery = nextHandle
            currentParentCreate = nextHandle
        }
        return currentParentCreate
    }

    private fun uploadFileLocked(localFile: File, relPath: String) {
        val (parentRel, name) = KindleStorage.splitParentAndName(relPath)
        require(name.isNotBlank()) { "Target file name is required." }

        val parentQueryHandle = if (parentRel.isEmpty()) -1 else ensureDirLocked(parentRel)
        val parentCreateHandle = if (parentRel.isEmpty()) 0 else parentQueryHandle

        // Replace existing object with the same name
        getChildrenInfoLocked(parentQueryHandle)
            .firstOrNull { it.name == name }
            ?.let { mtpDevice.deleteObject(it.objectHandle) }

        val sizeLong = localFile.length()
        val info = MtpObjectInfo.Builder()
            .setStorageId(storageId)
            .setParent(parentCreateHandle)
            .setFormat(MtpConstants.FORMAT_UNDEFINED)
            .setCompressedSize(sizeLong)
            .setName(name)
            .build()

        val sentInfo = mtpDevice.sendObjectInfo(info)
            ?: throw IllegalStateException("MTP sendObjectInfo failed for \"$relPath\".")

        ParcelFileDescriptor.open(localFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
            val ok = mtpDevice.sendObject(sentInfo.objectHandle, sizeLong, pfd)
            if (!ok) {
                throw IllegalStateException("MTP sendObject failed for \"$relPath\".")
            }
        }
    }

    override suspend fun listRoot(): List<StorageEntry> = listDir("")

    override suspend fun listDir(relPath: String): List<StorageEntry> = withContext(Dispatchers.IO) {
        mutex.withLock {
            val found = findHandleLocked(relPath) ?: return@withLock emptyList()
            val handle = found.first
            getChildrenInfoLocked(handle).map { info ->
                StorageEntry(
                    name = info.name ?: "",
                    isDirectory = info.format == MtpConstants.FORMAT_ASSOCIATION,
                    size = info.compressedSizeLong.coerceAtLeast(0L)
                )
            }
        }
    }

    override suspend fun exists(relPath: String): Boolean = withContext(Dispatchers.IO) {
        mutex.withLock { findHandleLocked(relPath) != null }
    }

    override suspend fun isDirectory(relPath: String): Boolean = withContext(Dispatchers.IO) {
        mutex.withLock {
            val clean = KindleStorage.normalizeRelPath(relPath)
            if (clean.isEmpty()) return@withLock true
            findHandleLocked(clean)?.second?.format == MtpConstants.FORMAT_ASSOCIATION
        }
    }

    override suspend fun readBytes(relPath: String): ByteArray? = withContext(Dispatchers.IO) {
        mutex.withLock {
            val found = findHandleLocked(relPath) ?: return@withLock null
            val info = found.second ?: return@withLock null
            if (info.format == MtpConstants.FORMAT_ASSOCIATION) return@withLock null
            val temp = File.createTempFile("kc_mtp_", ".tmp", cacheDir)
            try {
                if (mtpDevice.importFile(info.objectHandle, temp.absolutePath)) {
                    temp.readBytes()
                } else {
                    mtpDevice.getObject(info.objectHandle, info.compressedSize)
                }
            } finally {
                temp.delete()
            }
        }
    }

    override suspend fun writeBytes(relPath: String, data: ByteArray) = withContext(Dispatchers.IO) {
        val temp = File.createTempFile("kc_mtp_w_", ".tmp", cacheDir)
        try {
            temp.writeBytes(data)
            mutex.withLock { uploadFileLocked(temp, relPath) }
        } finally {
            temp.delete()
        }
    }

    override suspend fun writeFile(localFile: File, relPath: String) = withContext(Dispatchers.IO) {
        mutex.withLock { uploadFileLocked(localFile, relPath) }
    }

    override suspend fun createDirectory(relPath: String): Unit = withContext(Dispatchers.IO) {
        mutex.withLock { ensureDirLocked(relPath) }
    }

    override suspend fun delete(relPath: String): Boolean = withContext(Dispatchers.IO) {
        mutex.withLock {
            val found = findHandleLocked(relPath) ?: return@withLock false
            if (found.first == -1) return@withLock false
            mtpDevice.deleteObject(found.first)
        }
    }

    override suspend fun getFreeAndTotalBytes(): Pair<Long, Long> = withContext(Dispatchers.IO) {
        mutex.withLock {
            val sInfo = mtpDevice.getStorageInfo(storageId) ?: return@withLock (0L to 0L)
            sInfo.freeSpace to sInfo.maxCapacity
        }
    }

    override fun close() {
        runCatching { mtpDevice.close() }
        runCatching { connection.close() }
    }
}
