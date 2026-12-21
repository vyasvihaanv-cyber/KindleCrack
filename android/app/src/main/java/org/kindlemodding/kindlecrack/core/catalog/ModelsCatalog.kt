package org.kindlemodding.kindlecrack.core.catalog

import kotlinx.serialization.json.Json
import org.kindlemodding.kindlecrack.core.model.KindleModel
import org.kindlemodding.kindlecrack.core.model.RawKindleEntry
import org.kindlemodding.kindlecrack.core.model.SerialInfo

object ModelsCatalog {
    val catalogJson: Json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val MTP_MODELS = setOf("KT6", "PW6", "CS", "KS", "KS2")
    private val NO_ADS_MODELS = setOf("KS", "KS2", "CS")
    private val ARMHF_MODELS = setOf("PW5", "KT5", "KT6", "PW6", "CS", "KS", "KS2")

    @Volatile
    private var activeKindles: List<RawKindleEntry> = emptyList()

    fun loadFromJsonString(jsonText: String) {
        val clean = jsonText.removePrefix("\uFEFF")
        val parsed = catalogJson.decodeFromString<List<RawKindleEntry>>(clean)
        setKindlesCatalog(parsed)
    }

    fun setKindlesCatalog(kindlesList: List<RawKindleEntry>) {
        if (kindlesList.isNotEmpty()) {
            activeKindles = kindlesList
        }
    }

    fun getRawCatalog(): List<RawKindleEntry> = activeKindles

    fun getModelsList(): List<KindleModel> {
        val seen = HashSet<String>()
        val list = ArrayList<KindleModel>()
        for (k in activeKindles) {
            val id = k.generationNickname ?: continue
            if (!seen.add(id)) continue
            list.add(
                KindleModel(
                    id = id,
                    name = k.amazonName ?: id,
                    platform = k.platform,
                    board = k.board,
                    releaseFirmware = k.releaseFirmware,
                    lastFirmware = k.lastFirmware,
                    usesMtp = id in MTP_MODELS,
                    supportsAds = id !in NO_ADS_MODELS,
                    arch = if (id in ARMHF_MODELS) "armhf" else "armel"
                )
            )
        }
        return list
    }

    fun getSerialInfo(serial: String?): SerialInfo? {
        if (serial == null) return null
        val clean = serial.trim().uppercase().replace(Regex("[^A-Z0-9]"), "")
        if (clean.isEmpty()) return null

        if (clean.length == 2 || clean.length == 3) {
            return SerialInfo(
                serialVersion = if (clean.length == 2) 0 else 1,
                deviceCode = clean
            )
        }

        if (clean[0] == 'G') {
            if (clean.length < 6) return null
            return SerialInfo(
                serialVersion = 1,
                deviceCode = clean.substring(3, 6)
            )
        }

        if (clean[0] in '0'..'9' || clean[0] in 'A'..'F') {
            if (clean.length < 4) return null
            return SerialInfo(
                serialVersion = 0,
                deviceCode = clean.substring(2, 4)
            )
        }

        return null
    }

    fun identifyModelBySerial(serial: String?): KindleModel? {
        val info = getSerialInfo(serial) ?: return null
        for (kindle in activeKindles) {
            if (kindle.serialVersion < info.serialVersion) continue
            val codeInfo = kindle.deviceCodes[info.deviceCode] ?: continue
            val id = kindle.generationNickname ?: continue
            return KindleModel(
                id = id,
                name = kindle.amazonName ?: id,
                deviceCode = info.deviceCode,
                kindletoolName = codeInfo.kindletoolName,
                platform = kindle.platform,
                board = kindle.board,
                releaseFirmware = kindle.releaseFirmware,
                lastFirmware = kindle.lastFirmware,
                usesMtp = id in MTP_MODELS,
                supportsAds = id !in NO_ADS_MODELS,
                arch = if (id in ARMHF_MODELS) "armhf" else "armel"
            )
        }
        return null
    }

    fun getModelById(id: String?): KindleModel? {
        if (id.isNullOrBlank()) return null
        val upper = id.trim().uppercase()
        return getModelsList().find { it.id.equals(upper, ignoreCase = true) }
    }
}
