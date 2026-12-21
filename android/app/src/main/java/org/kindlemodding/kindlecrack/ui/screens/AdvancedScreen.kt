package org.kindlemodding.kindlecrack.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.ui.KindleCrackUiState
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.KcCard
import org.kindlemodding.kindlecrack.ui.components.KcDropdown
import org.kindlemodding.kindlecrack.ui.components.MonoOutputBox
import org.kindlemodding.kindlecrack.ui.components.NumberedChecklist
import org.kindlemodding.kindlecrack.ui.components.StatusBox

@Composable
fun AdvancedScreen(
    state: KindleCrackUiState,
    vm: MainViewModel,
    onPickBinForFullInspect: () -> Unit
) {
    val hasDevice = state.detection.mode != ConnectionMode.DISCONNECTED
    var customCmd by rememberSaveable { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            KcCard {
                Text("SSH / USBNetwork Bridge", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Connect over Wi-Fi or USBNetwork (192.168.15.244) to run MRPI, KPM, commands, and tail Kindle logs.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.sshHost,
                        onValueChange = vm::onSshHostChanged,
                        label = { Text("Host / IP") },
                        modifier = Modifier.weight(1.4f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = state.sshUser,
                        onValueChange = vm::onSshUserChanged,
                        label = { Text("User") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                OutlinedTextField(
                    value = state.sshPassword,
                    onValueChange = vm::onSshPasswordChanged,
                    label = { Text("Password (optional)") },
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Button(onClick = vm::testSsh, enabled = !state.busy, modifier = Modifier.weight(1f)) {
                        Text("Test SSH", maxLines = 1)
                    }
                    OutlinedButton(onClick = { vm.runSshAction("mrpi") }, enabled = !state.busy, modifier = Modifier.weight(1f)) {
                        Text("MRPI", maxLines = 1)
                    }
                    OutlinedButton(onClick = vm::fetchSshLogs, enabled = !state.busy, modifier = Modifier.weight(1f)) {
                        Text("Logs", maxLines = 1)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = { vm.runSshAction("kpm_update") }, enabled = !state.busy, modifier = Modifier.weight(1f)) {
                        Text("KPM Update", maxLines = 1)
                    }
                    OutlinedButton(onClick = { vm.runSshAction("kpm_koreader") }, enabled = !state.busy, modifier = Modifier.weight(1f)) {
                        Text("KPM KOReader", maxLines = 1)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = customCmd,
                        onValueChange = { customCmd = it },
                        label = { Text("Custom Command") },
                        placeholder = { Text("uname -a") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    Button(
                        onClick = { vm.execSshCustom(customCmd) },
                        enabled = !state.busy && customCmd.isNotBlank()
                    ) {
                        Text("Run")
                    }
                }
                MonoOutputBox(state.sshOutput)
            }
        }

        item {
            KcCard {
                Text("Full .bin Inspector & Unpacker", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Inspect Kindle OTA header magic, source/target revisions, device hex ID, MD5, and unpack unencrypted gzip payloads.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = onPickBinForFullInspect, modifier = Modifier.weight(1f)) {
                        Text("Inspect .bin")
                    }
                    OutlinedButton(
                        onClick = vm::unpackLastBin,
                        enabled = state.lastInspectedBin != null && !state.busy,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Unpack .bin")
                    }
                }
                MonoOutputBox(state.binInspectText)
            }
        }

        item {
            KcCard {
                Text("Official Firmware Safety Lookup", style = MaterialTheme.typography.titleMedium)
                KcDropdown(
                    label = "Kindle Model",
                    items = state.models,
                    selectedItem = state.models.find { it.id == state.fwLookupModelId } ?: state.models.firstOrNull(),
                    itemLabel = { "${it.id} — ${it.name}" },
                    onItemSelected = { vm.onFwLookupModelChanged(it.id) }
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = state.fwLookupCurrent,
                        onValueChange = vm::onFwLookupCurrentChanged,
                        label = { Text("Current FW") },
                        placeholder = { Text("5.17.1") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = state.fwLookupTarget,
                        onValueChange = vm::onFwLookupTargetChanged,
                        label = { Text("Target FW") },
                        placeholder = { Text("5.19.6") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }
                Button(onClick = vm::evaluateFirmware, modifier = Modifier.fillMaxWidth()) {
                    Text("Check Compatibility")
                }
                val eval = state.fwLookupResult
                if (eval != null) {
                    val isWarn = eval.safetyVerdict.startsWith("WARNING") || eval.safetyVerdict.startsWith("Caution")
                    StatusBox(
                        "${eval.model.id} (${eval.model.platform ?: "?"} / ${eval.model.board ?: "?"}) • Last FW: ${eval.model.lastFirmware ?: "?"}\n" +
                            "Current JB: ${eval.currentRecommended ?: "None"} -> Target JB: ${eval.targetRecommended ?: "None"}\n" +
                            eval.safetyVerdict,
                        isWarning = isWarn
                    )
                }
            }
        }

        item {
            val selectedGuide = state.recoveryGuides.find { it.id == state.selectedRecoveryId } ?: state.recoveryGuides.first()
            KcCard {
                Text("Recovery & Unbrick Wizard", style = MaterialTheme.typography.titleMedium)
                KcDropdown(
                    label = "Recovery Scenario",
                    items = state.recoveryGuides,
                    selectedItem = selectedGuide,
                    itemLabel = { it.title },
                    onItemSelected = { vm.onRecoverySelected(it.id) }
                )
                NumberedChecklist(selectedGuide.steps)
                OutlinedButton(
                    onClick = vm::requestFactoryRestoreTrigger,
                    enabled = hasDevice && !state.busy,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Write DO_FACTORY_RESTORE Trigger")
                }
            }
        }
    }
}
