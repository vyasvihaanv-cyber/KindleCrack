package org.kindlemodding.kindlecrack.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.ui.KindleCrackUiState
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.BadgeTone
import org.kindlemodding.kindlecrack.ui.components.CodeChipsRow
import org.kindlemodding.kindlecrack.ui.components.KcBadge
import org.kindlemodding.kindlecrack.ui.components.KcCard
import org.kindlemodding.kindlecrack.ui.components.KcDropdown
import org.kindlemodding.kindlecrack.ui.components.NumberedChecklist
import org.kindlemodding.kindlecrack.ui.components.ProgressCardRow
import org.kindlemodding.kindlecrack.ui.components.StatusBox

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WizardScreen(
    state: KindleCrackUiState,
    vm: MainViewModel
) {
    var subTab by rememberSaveable { mutableIntStateOf(0) }
    val tabs = listOf("1. Identify", "2. Prep & OTA", "3. Jailbreak", "4. Post-JB")
    val hasDevice = state.detection.mode != ConnectionMode.DISCONNECTED
    val context = LocalContext.current

    Column(modifier = Modifier.fillMaxSize()) {
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            tabs.forEachIndexed { idx, title ->
                FilterChip(
                    selected = subTab == idx,
                    onClick = { subTab = idx },
                    label = { Text(title, maxLines = 1) }
                )
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (subTab) {
                0 -> {
                    item {
                        KcCard {
                            Text("Device Details (Find My Jailbreak)", style = MaterialTheme.typography.titleMedium)
                            Text(
                                "Confirm exact firmware under Three Dots -> Settings -> Device Options -> Device Info.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            OutlinedTextField(
                                value = state.serialInput,
                                onValueChange = vm::onSerialChanged,
                                label = { Text("Serial Number (or first 6–8 chars)") },
                                supportingText = { Text(state.serialModelHint, color = MaterialTheme.colorScheme.primary) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true
                            )
                            val modelOptions = listOf("" to "Auto-detect from Serial") + state.models.map { it.id to "${it.id} — ${it.name}" }
                            KcDropdown(
                                label = "Kindle Model Override",
                                items = modelOptions,
                                selectedItem = modelOptions.find { it.first == state.selectedModelId } ?: modelOptions.first(),
                                itemLabel = { it.second },
                                onItemSelected = { vm.onModelSelected(it.first) }
                            )
                            OutlinedTextField(
                                value = state.firmwareInput,
                                onValueChange = vm::onFirmwareChanged,
                                label = { Text("Firmware Version") },
                                placeholder = { Text("e.g. 5.18.1 or 5.16.2.1.1") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true
                            )
                            SwitchRow("Kindle is registered to Amazon", state.isRegistered, vm::onRegisteredChanged)
                            SwitchRow("Lockscreen ads (Special Offers) visible", state.hasAds, vm::onAdsChanged)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = vm::runMatchWizard, modifier = Modifier.weight(1f)) {
                                    Text("Find Matching JB")
                                }
                                OutlinedButton(onClick = { subTab = 1 }) {
                                    Text("Next ->")
                                }
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("Recommended Jailbreak", style = MaterialTheme.typography.titleMedium)
                            val match = state.matchResult
                            if (match == null) {
                                Text(
                                    "Enter your firmware version (and serial) to match the official kindlemodding.org exploit.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            } else if (match.recommended == null) {
                                StatusBox(
                                    match.warnings.joinToString("\n").ifBlank { "No matching exploit found." },
                                    isWarning = true
                                )
                            } else {
                                val m = match.recommended
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    KcBadge("Recommended: ${m.name}", BadgeTone.GOOD)
                                    KcBadge(
                                        when {
                                            m.desktopOnlyHelper -> "PC Helper Required"
                                            m.automationType == "on-device-browser" -> "On-Device Browser"
                                            else -> "USB-OTG Automated"
                                        },
                                        BadgeTone.ACCENT
                                    )
                                    if (m.requiresAds) KcBadge("Requires Ads", BadgeTone.WARN)
                                    if (m.usesModernStack) KcBadge("Modern Stack (KPM)", BadgeTone.GOOD)
                                }
                                Text(m.summary, style = MaterialTheme.typography.bodySmall)
                                if (match.alternatives.isNotEmpty()) {
                                    Text(
                                        "Alternatives: ${match.alternatives.joinToString(", ") { it.name }}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (match.warnings.isNotEmpty()) {
                                    StatusBox(match.warnings.joinToString("\n"), isWarning = true)
                                }
                            }
                        }
                    }
                }

                1 -> {
                    item {
                        KcCard {
                            Text("1. Clean Stray Amazon Update Files", style = MaterialTheme.typography.titleMedium)
                            Text(
                                "Removes leftover update.bin.tmp.partial, update.partial.bin, or unapplied OTA .bin files.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            StatusBox(state.strayStatus)
                            Button(
                                onClick = vm::cleanStrayUpdates,
                                enabled = hasDevice && !state.busy,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Clean Stray Update Files")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("2. Fill Storage to Block OTAs", style = MaterialTheme.typography.titleMedium)
                            Text(
                                "Leaving 50–90 MB free prevents automatic firmware updates while online.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Text(
                                "Leave free: ${state.reserveMb.toInt()} MB",
                                style = MaterialTheme.typography.labelMedium
                            )
                            Slider(
                                value = state.reserveMb,
                                onValueChange = vm::onReserveMbChanged,
                                valueRange = 20f..250f
                            )
                            ProgressCardRow(state.progress)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = vm::fillStorage,
                                    enabled = hasDevice && !state.busy,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Fill Storage")
                                }
                                OutlinedButton(
                                    onClick = vm::cleanFillers,
                                    enabled = hasDevice && !state.busy,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Remove Fillers")
                                }
                            }
                            if (state.canCancelActiveJob) {
                                OutlinedButton(
                                    onClick = vm::cancelActiveJob,
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Cancel Fill")
                                }
                            }
                            OutlinedButton(onClick = { subTab = 2 }, modifier = Modifier.fillMaxWidth()) {
                                Text("Continue to Jailbreak ->")
                            }
                        }
                    }
                }

                2 -> {
                    val selectedMethod = state.methods.find { it.id == state.selectedMethodId }
                    item {
                        KcCard {
                            KcDropdown(
                                label = "Selected Jailbreak Method",
                                items = state.methods,
                                selectedItem = selectedMethod,
                                itemLabel = { it.name },
                                onItemSelected = { vm.onMethodSelected(it.id) }
                            )
                            if (selectedMethod != null) {
                                Text(selectedMethod.summary, style = MaterialTheme.typography.bodySmall)
                                if (selectedMethod.desktopOnlyHelper) {
                                    StatusBox(
                                        "${selectedMethod.name} ships a desktop executable helper and must be executed using KindleCrack Desktop on Windows/macOS/Linux.",
                                        isWarning = true
                                    )
                                }
                                val canRunUsb = hasDevice && !state.busy && !selectedMethod.desktopOnlyHelper &&
                                    (selectedMethod.automationType == "usb-payload" || selectedMethod.automationType == "usb-adbreak")
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = vm::runSelectedJailbreak,
                                        enabled = canRunUsb,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            when {
                                                selectedMethod.automationType == "usb-adbreak" -> "Run AdBreak"
                                                selectedMethod.automationType == "usb-payload" -> "Copy Payload"
                                                selectedMethod.desktopOnlyHelper -> "PC Helper Only"
                                                else -> "On-Device Exploit"
                                            }
                                        )
                                    }
                                    OutlinedButton(onClick = {
                                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(selectedMethod.guideUrl))
                                        context.startActivity(intent)
                                    }) {
                                        Text("Guide")
                                    }
                                }
                            }
                        }
                    }
                    if (selectedMethod != null) {
                        item {
                            KcCard {
                                Text("On-Device Steps & Screenshots", style = MaterialTheme.typography.titleMedium)
                                NumberedChecklist(selectedMethod.manualSteps) { idx ->
                                    val imgUrl = selectedMethod.stepMedia.getOrNull(idx)?.images?.firstOrNull()
                                    if (!imgUrl.isNullOrBlank()) {
                                        AsyncImage(
                                            model = imgUrl,
                                            contentDescription = "${selectedMethod.name} step ${idx + 1}",
                                            contentScale = ContentScale.FillWidth,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .heightIn(max = 220.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                        )
                                    }
                                }
                                Button(onClick = { subTab = 3 }, modifier = Modifier.fillMaxWidth()) {
                                    Text("Jailbreak Succeeded -> Post-JB")
                                }
                            }
                        }
                    }
                }

                3 -> {
                    item {
                        KcCard {
                            Text("1. Clean Filler Files", style = MaterialTheme.typography.titleMedium)
                            Text("Free storage before copying Hotfix, KUAL, or KOReader.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            OutlinedButton(onClick = vm::cleanFillers, enabled = hasDevice && !state.busy, modifier = Modifier.fillMaxWidth()) {
                                Text("Clean Filler Files")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("2. Universal Hotfix (Legacy)", style = MaterialTheme.typography.titleMedium)
                            Text("Downloads Update_hotfix_universal.bin from KindleModding/Hotfix. Auto-snapshots before write.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(onClick = vm::installHotfix, enabled = hasDevice && !state.busy, modifier = Modifier.fillMaxWidth()) {
                                Text("Install Universal Hotfix")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("3. KUAL + MRPI (Legacy)", style = MaterialTheme.typography.titleMedium)
                            Text("Installs MRPI & KUAL Booklet (auto-selects coplate >= 5.9, khf >= 5.16.3).", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(onClick = vm::installKualMrpi, enabled = hasDevice && !state.busy, modifier = Modifier.fillMaxWidth()) {
                                Text("Install KUAL & MRPI")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("4. Disable OTA Updates", style = MaterialTheme.typography.titleMedium)
                            Text("Installs renameotabin (>= 5.11) or update.bin.tmp.partial (<= 5.10).", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(onClick = vm::installOtaBlocker, enabled = hasDevice && !state.busy, modifier = Modifier.fillMaxWidth()) {
                                Text("Install OTA Blocker")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("5. Install KOReader (USB-OTG / MTP)", style = MaterialTheme.typography.titleMedium)
                            Text("Auto-selects kindlehf (>= 5.16.3) or kindlepw2 (< 5.16.3).", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Button(onClick = vm::installKoreader, enabled = hasDevice && !state.busy, modifier = Modifier.fillMaxWidth()) {
                                Text("Install KOReader")
                            }
                        }
                    }
                    item {
                        KcCard {
                            Text("6. Modern KPM Commands", style = MaterialTheme.typography.titleMedium)
                            Text("Tap any chip to copy into clipboard for your Kindle search bar:", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            CodeChipsRow(
                                commands = listOf(
                                    ";kpm update",
                                    ";kpm install koreader",
                                    ";kpm install jobman",
                                    ";kpm launch koreader",
                                    ";log mrpi"
                                ),
                                onCopy = vm::copyToClipboard
                            )
                        }
                    }
                }
            }
        }
    }
}
