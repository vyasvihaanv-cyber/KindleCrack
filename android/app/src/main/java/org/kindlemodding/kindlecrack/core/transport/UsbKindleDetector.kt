package org.kindlemodding.kindlecrack.core.transport

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import androidx.core.content.ContextCompat
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.model.KindleModel

/**
 * Detects Amazon Lab126 Kindles (USB VID 0x1949) over Android USB-OTG,
 * handles Android 14/15-safe USB permission requests, and distinguishes MTP vs Mass Storage.
 */
class UsbKindleDetector(
    private val context: Context,
    private val onUsbStateChanged: () -> Unit,
    private val onPermissionResult: (device: UsbDevice, granted: Boolean) -> Unit
) {
    companion object {
        const val AMAZON_VID = 0x1949 // 6473
        const val ACTION_USB_PERMISSION = "org.kindlemodding.kindlecrack.USB_PERMISSION"
    }

    data class UsbKindleCandidate(
        val device: UsbDevice,
        val hasPermission: Boolean,
        val serial: String?,
        val model: KindleModel?,
        val isMtpInterface: Boolean
    )

    val usbManager: UsbManager = context.getSystemService(Context.USB_SERVICE) as UsbManager
    private var registered = false

    private val systemReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            when (intent.action) {
                UsbManager.ACTION_USB_DEVICE_ATTACHED,
                UsbManager.ACTION_USB_DEVICE_DETACHED -> onUsbStateChanged()
            }
        }
    }

    private val permissionReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            if (intent.action != ACTION_USB_PERMISSION) return
            val device: UsbDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(UsbManager.EXTRA_DEVICE)
            }
            val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
            if (device != null) {
                onPermissionResult(device, granted)
            }
            onUsbStateChanged()
        }
    }

    fun register() {
        if (registered) return
        val sysFilter = IntentFilter().apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        ContextCompat.registerReceiver(
            context,
            systemReceiver,
            sysFilter,
            ContextCompat.RECEIVER_EXPORTED
        )
        ContextCompat.registerReceiver(
            context,
            permissionReceiver,
            IntentFilter(ACTION_USB_PERMISSION),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        registered = true
    }

    fun unregister() {
        if (!registered) return
        runCatching { context.unregisterReceiver(systemReceiver) }
        runCatching { context.unregisterReceiver(permissionReceiver) }
        registered = false
    }

    fun findConnectedKindle(): UsbKindleCandidate? {
        val device = usbManager.deviceList.values.firstOrNull { it.vendorId == AMAZON_VID }
            ?: return null
        val hasPerm = usbManager.hasPermission(device)
        val serial = if (hasPerm) {
            try {
                device.serialNumber?.trim()?.uppercase()?.takeIf { it.isNotBlank() }
            } catch (_: SecurityException) {
                null
            }
        } else {
            null
        }
        val model = serial?.let { ModelsCatalog.identifyModelBySerial(it) }
        val isMtp = isMtpDevice(device)
        return UsbKindleCandidate(
            device = device,
            hasPermission = hasPerm,
            serial = serial,
            model = model,
            isMtpInterface = isMtp
        )
    }

    fun isMtpDevice(device: UsbDevice): Boolean {
        for (i in 0 until device.interfaceCount) {
            val iface = device.getInterface(i)
            // MTP uses Still Image Capture class (6) / subclass 1 / protocol 1 or Vendor-specific
            if (iface.interfaceClass == UsbConstants.USB_CLASS_STILL_IMAGE &&
                iface.interfaceSubclass == 1 &&
                iface.interfaceProtocol == 1
            ) {
                return true
            }
        }
        // Check known MTP Kindle product IDs or absence of pure Mass Storage
        val hasMassStorage = (0 until device.interfaceCount).any {
            device.getInterface(it).interfaceClass == UsbConstants.USB_CLASS_MASS_STORAGE
        }
        if (hasMassStorage) return false
        return device.productName?.contains("Kindle", ignoreCase = true) == true || device.vendorId == AMAZON_VID
    }

    fun requestPermission(device: UsbDevice) {
        val intent = Intent(ACTION_USB_PERMISSION).setPackage(context.packageName)
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pi = PendingIntent.getBroadcast(context, 0, intent, flags)
        usbManager.requestPermission(device, pi)
    }
}
