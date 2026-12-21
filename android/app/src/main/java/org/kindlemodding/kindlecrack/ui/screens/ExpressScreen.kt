package org.kindlemodding.kindlecrack.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.ui.KindleCrackUiState
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.BadgeTone
import org.kindlemodding.kindlecrack.ui.components.KcBadge
import org.kindlemodding.kindlecrack.ui.components.KcCard
import org.kindlemodding.kindlecrack.ui.components.KcDropdown
import org.kindlemodding.kindlecrack.ui.components.NumberedChecklist
import org.kindlemodding.kindlecrack.ui.components.ProgressCardRow
import org.kindlemodding.kindlecrack.ui.theme.KindleCrackTheme

@Composable
fun ExpressScreen(
    state: KindleCrackUiState,
    vm: MainViewModel
) {
    val hasDevice = state.detection.mode != ConnectionMode.DISCONNECTED
    val extras = KindleCrackTheme.extras

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            KcCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Filled.Bolt, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text("One-Click Minimal Setup", style = MaterialTheme.typography.titleMedium)
                    }
                    val badgeText = if (state.lastSyncedAt != null) {
                        "Synced (${state.methods.size})"
                    } else {
                        "Bundled (${state.methods.size})"
                    }
                    KcBadge(
                        text = badgeText,
                        tone = if (state.lastSyncedAt != null) BadgeTone.GOOD else BadgeTone.NEUTRAL
                    )
                }

                Text(
                    "Automates every USB-OTG/MTP step in one tap and leaves only the physically unavoidable Kindle taps.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedTextField(
                    value = state.firmwareInput,
                    onValueChange = vm::onFirmwareChanged,
                    label = { Text("Kindle Firmware Version") },
                    placeholder = { Text("e.g. 5.18.1 or 5.19.6") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                OutlinedTextField(
                    value = state.serialInput,
                    onValueChange = vm::onSerialChanged,
                    label = { Text("Serial Number (auto-detected over USB)") },
                    placeholder = { Text("e.g. G001PX...") },
                    supportingText = { Text(state.serialModelHint, color = MaterialTheme.colorScheme.primary) },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                val overrideOptions = listOf("" to "Auto-Match Best Break") + state.methods.map { it.id to it.name }
                KcDropdown(
                    label = "Break Override (optional)",
                    items = overrideOptions,
                    selectedItem = overrideOptions.find { it.first == state.expressOverrideMethodId } ?: overrideOptions.first(),
                    itemLabel = { it.second },
                    onItemSelected = { vm.onExpressOverrideChanged(it.first) }
                )

                SwitchRow("Kindle is registered to Amazon", state.isRegistered, vm::onRegisteredChanged)
                SwitchRow("Lockscreen ads (Special Offers) visible", state.hasAds, vm::onAdsChanged)
                SwitchRow("Include KOReader in Post-Jailbreak", state.includeKoreader, vm::onIncludeKoreaderChanged)
                SwitchRow("Auto-run Post-JB on USB reconnect", state.autoResumePostJb, vm::onAutoResumeChanged)

                ProgressCardRow(state.progress)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = vm::runExpressPre,
                        enabled = !state.busy,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("1-Click Pre-JB", maxLines = 1)
                    }
                    OutlinedButton(
                        onClick = vm::runExpressPost,
                        enabled = hasDevice && !state.busy,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("1-Click Post-JB", maxLines = 1)
                    }
                }
                if (state.canCancelActiveJob) {
                    OutlinedButton(
                        onClick = vm::cancelActiveJob,
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Cancel Active Operation")
                    }
                }
            }
        }

        item {
            KcCard {
                Text("Minimal On-Kindle Actions", style = MaterialTheme.typography.titleMedium)
                Text(
                    state.expressSummary,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (state.expressBrowserUrl != null) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    state.expressBrowserUrl,
                                    color = extras.codeFg,
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                                    modifier = Modifier.weight(1f)
                                )
                                IconButton(onClick = { vm.copyToClipboard(state.expressBrowserUrl) }) {
                                    Icon(Icons.Filled.ContentCopy, contentDescription = "Copy URL")
                                }
                            }
                            if (state.qrBitmap != null) {
                                Box(
                                    modifier = Modifier
                                        .size(160.dp)
                                        .align(Alignment.CenterHorizontally)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(Color.White)
                                        .padding(6.dp)
                                ) {
                                    Image(
                                        bitmap = state.qrBitmap.asImageBitmap(),
                                        contentDescription = "QR Code",
                                        modifier = Modifier.fillMaxSize()
                                    )
                                }
                            }
                        }
                    }
                }

                NumberedChecklist(state.expressMinimalSteps)
            }
        }

        item {
            KcCard {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.QrCode2, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text("Local Wi-Fi / Hotspot Helper Server", style = MaterialTheme.typography.titleMedium)
                }
                Text(
                    "Connect your Kindle to this phone's Wi-Fi hotspot or same Wi-Fi network, then open the short URL below to tap giant exploit links or download staged zips.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Button(
                        onClick = vm::toggleHelperServer,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (state.helperServer.running) "Stop Helper Server" else "Start Helper Server")
                    }
                    if (state.helperServer.running) {
                        OutlinedButton(onClick = { vm.copyToClipboard(state.helperServer.url) }) {
                            Text("Copy URL")
                        }
                    }
                }
                if (state.helperServer.running) {
                    Text(
                        "Serving at: ${state.helperServer.url}",
                        style = MaterialTheme.typography.labelSmall,
                        color = extras.success
                    )
                }
            }
        }
    }
}

@Composable
internal fun SwitchRow(
    label: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
