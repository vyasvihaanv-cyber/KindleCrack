package org.kindlemodding.kindlecrack.ui.screens

import android.content.Intent
import android.net.Uri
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.ui.KindleCrackUiState
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.KcCard
import org.kindlemodding.kindlecrack.ui.components.KcDropdown
import org.kindlemodding.kindlecrack.ui.components.StatusBox

@Composable
fun VaultScreen(
    state: KindleCrackUiState,
    vm: MainViewModel,
    onPickBinForQuickVerify: () -> Unit
) {
    val hasDevice = state.detection.mode != ConnectionMode.DISCONNECTED
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            val selectedHb = state.homebrewCatalog.find { it.id == state.selectedHomebrewId }
            KcCard {
                Text("Curated Homebrew Store", style = MaterialTheme.typography.titleMedium)
                KcDropdown(
                    label = "Homebrew Item / KOPlugin",
                    items = state.homebrewCatalog,
                    selectedItem = selectedHb,
                    itemLabel = { "[${it.category}] ${it.name}" },
                    onItemSelected = { vm.onHomebrewSelected(it.id) }
                )
                if (selectedHb != null) {
                    Text(
                        selectedHb.description,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Button(
                    onClick = vm::installSelectedHomebrew,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Install Selected Homebrew")
                }
            }
        }

        item {
            KcCard {
                Text("Backup, Auto-Snapshots & Rollback", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Manual backups plus automatic snapshots before AdBreak, Hotfix, or Restore.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Button(
                    onClick = vm::createBackup,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Backup Kindle Now")
                }
                if (state.backups.isNotEmpty()) {
                    KcDropdown(
                        label = "Select Backup / Snapshot",
                        items = state.backups,
                        selectedItem = state.backups.find { it.path == state.selectedBackupPath } ?: state.backups.first(),
                        itemLabel = { (if (it.isAutoSnapshot) "[Snapshot] " else "[Backup] ") + it.name },
                        onItemSelected = { vm.onBackupSelected(it.path) }
                    )
                } else {
                    StatusBox("No backups or snapshots saved yet.")
                }
                OutlinedButton(
                    onClick = vm::requestRestoreBackup,
                    enabled = hasDevice && !state.busy && state.selectedBackupPath.isNotBlank(),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Restore Selected Backup")
                }
            }
        }

        item {
            KcCard {
                Text("OTA Guard & Quick .bin Check", style = MaterialTheme.typography.titleMedium)
                SwitchRow("renameotabin active (warn before Hotfix)", state.otaRenamedActive, vm::onOtaRenamedChanged)
                OutlinedButton(
                    onClick = onPickBinForQuickVerify,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Quick Verify .bin File")
                }
                StatusBox(
                    state.quickBinVerifyText,
                    isWarning = state.quickBinVerifyText.contains("WARNING", ignoreCase = true)
                )
            }
        }

        item {
            KcCard {
                Text("Custom Scriptlet Builder", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Creates an LF-formatted .sh scriptlet inside Kindle documents/ with FBInk headers.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = state.scriptletName,
                    onValueChange = vm::onScriptletNameChanged,
                    label = { Text("Scriptlet Name") },
                    placeholder = { Text("e.g. Clear Cache") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                OutlinedTextField(
                    value = state.scriptletBody,
                    onValueChange = vm::onScriptletBodyChanged,
                    label = { Text("Shell Script Body") },
                    placeholder = { Text("echo 'Hello Kindle!'") },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3
                )
                SwitchRow("Show stdout on screen via FBInk", state.scriptletUseFbink, vm::onScriptletFbinkChanged)
                Button(
                    onClick = vm::deployCustomScriptlet,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Deploy Scriptlet to Kindle")
                }
            }
        }

        item {
            KcCard {
                Text("Multi-Kindle Profiles", style = MaterialTheme.typography.titleMedium)
                if (state.profiles.isNotEmpty()) {
                    KcDropdown(
                        label = "Saved Profile",
                        items = state.profiles,
                        selectedItem = state.profiles.find { it.serial == state.selectedProfileSerial } ?: state.profiles.first(),
                        itemLabel = { "${it.nickname} (${it.modelId ?: "?"} • FW ${it.firmware ?: "?"})" },
                        onItemSelected = { vm.onProfileSelected(it.serial) }
                    )
                } else {
                    StatusBox("No saved profiles yet.")
                }
                OutlinedTextField(
                    value = state.profileNickname,
                    onValueChange = vm::onProfileNicknameChanged,
                    label = { Text("Nickname") },
                    placeholder = { Text("e.g. Living Room PW5") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                OutlinedTextField(
                    value = state.profileNotes,
                    onValueChange = vm::onProfileNotesChanged,
                    label = { Text("Notes") },
                    placeholder = { Text("e.g. AdBreak + KOReader") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = vm::saveCurrentProfile, modifier = Modifier.weight(1f)) {
                        Text("Save")
                    }
                    OutlinedButton(
                        onClick = vm::loadSelectedProfile,
                        enabled = state.selectedProfileSerial.isNotBlank(),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Load")
                    }
                    OutlinedButton(
                        onClick = vm::requestDeleteSelectedProfile,
                        enabled = state.selectedProfileSerial.isNotBlank(),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Delete")
                    }
                }
            }
        }

        item {
            KcCard {
                Text("Diagnostics & App Updates", style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = vm::exportDiagnostics, modifier = Modifier.weight(1f)) {
                        Text("Export Logs .zip")
                    }
                    OutlinedButton(onClick = { vm.checkAppUpdate(quiet = false) }, modifier = Modifier.weight(1f)) {
                        Text("Check Updates")
                    }
                }
                StatusBox(state.appUpdateStatus)
                val info = state.appUpdateInfo
                if (info?.updateAvailable == true) {
                    Button(
                        onClick = {
                            val target = info.apkDownloadUrl ?: info.releaseUrl
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)))
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Download Update v${info.latestVersion}")
                    }
                }
            }
        }
    }
}
