package org.kindlemodding.kindlecrack.core.catalog

/**
 * Utilities for parsing and comparing Amazon Kindle firmware version strings
 * (which can have 2 to 6 numeric components, e.g. "5.16.2.1.1" or "5.18.5.0.1").
 */
object VersionUtils {
    private val DIGITS_REGEX = Regex("^\\d+$")

    fun parseFirmwareVersion(versionStr: String?): List<Int>? {
        if (versionStr == null) return null
        val cleaned = versionStr.trim().removePrefix("v").removePrefix("V")
        if (cleaned.isEmpty()) return null
        val parts = cleaned.split('.')
        if (parts.size < 2 || parts.size > 6) return null
        val nums = ArrayList<Int>(parts.size)
        for (part in parts) {
            if (!DIGITS_REGEX.matches(part)) return null
            nums.add(part.toIntOrNull() ?: return null)
        }
        return nums
    }

    /**
     * Compare two Kindle firmware version strings.
     * Returns -1 if a < b, 0 if equal, 1 if a > b, or null if either is invalid.
     */
    fun compareFirmware(a: String?, b: String?): Int? {
        val pa = parseFirmwareVersion(a) ?: return null
        val pb = parseFirmwareVersion(b) ?: return null
        val len = maxOf(pa.size, pb.size)
        for (i in 0 until len) {
            val va = if (i < pa.size) pa[i] else 0
            val vb = if (i < pb.size) pb[i] else 0
            if (va < vb) return -1
            if (va > vb) return 1
        }
        return 0
    }

    fun isFirmwareInRange(version: String?, minVersion: String?, maxVersion: String?): Boolean {
        if (parseFirmwareVersion(version) == null) return false
        if (!minVersion.isNullOrBlank()) {
            val cmpMin = compareFirmware(version, minVersion) ?: return false
            if (cmpMin < 0) return false
        }
        if (!maxVersion.isNullOrBlank()) {
            val cmpMax = compareFirmware(version, maxVersion) ?: return false
            if (cmpMax > 0) return false
        }
        return true
    }
}
