package org.kindlemodding.kindlecrack.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.ui.KindleCrackUiState
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.KcCard
import org.kindlemodding.kindlecrack.ui.components.KcDropdown

@Composable
fun MediaScreen(
    state: KindleCrackUiState,
    vm: MainViewModel,
    onPickScreensavers: () -> Unit,
    onPickFonts: () -> Unit,
    onPickBooks: () -> Unit,
    onPickDictionary: () -> Unit
) {
    val hasDevice = state.detection.mode != ConnectionMode.DISCONNECTED

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            KcCard {
                Text("Custom Screensaver Converter", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Converts images to ${state.screensaverResolutionHint}.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Button(
                    onClick = onPickScreensavers,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Choose Image(s) & Convert")
                }
            }
        }

        item {
            KcCard {
                Text("1-Click Font Manager", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Installs .ttf/.otf fonts to Kindle fonts/ (creates USE_ALT_FONTS) & koreader/fonts/.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Button(
                    onClick = onPickFonts,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Choose & Install Font(s)")
                }
            }
        }

        item {
            KcCard {
                Text("Book Sideloader", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Sideload EPUB, PDF, CBZ, CBR, MOBI, AZW3, KFX, or TXT files directly into Kindle documents/.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Button(
                    onClick = onPickBooks,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Choose Book File(s)")
                }
            }
        }

        item {
            KcCard {
                Text("Cover & Collection Repair", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Removes zero-byte/corrupt thumbnails in system/thumbnails and cleanly prunes stale KOReader collection.lua blocks.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedButton(
                    onClick = vm::repairCovers,
                    enabled = hasDevice && !state.busy,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Repair Covers & Collections")
                }
            }
        }

        item {
            KcCard {
                Text("KOReader Configurator & Dictionaries", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Apply curated settings.reader.lua presets or install StarDict dictionaries into koreader/data/dict/.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                KcDropdown(
                    label = "KOReader Preset",
                    items = state.koreaderPresets,
                    selectedItem = state.koreaderPresets.find { it.id == state.selectedKoreaderPresetId },
                    itemLabel = { it.name },
                    onItemSelected = { vm.onKoreaderPresetSelected(it.id) }
                )
                OutlinedTextField(
                    value = state.kosyncUrl,
                    onValueChange = vm::onKosyncUrlChanged,
                    label = { Text("Optional Custom Kosync Server URL") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = vm::applyKoreaderPreset,
                        enabled = hasDevice && !state.busy,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Apply Preset")
                    }
                    OutlinedButton(
                        onClick = onPickDictionary,
                        enabled = hasDevice && !state.busy,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Install Dict")
                    }
                }
            }
        }
    }
}
