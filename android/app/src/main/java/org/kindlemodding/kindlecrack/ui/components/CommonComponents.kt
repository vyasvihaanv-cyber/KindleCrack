package org.kindlemodding.kindlecrack.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.core.model.DetectedKindle
import org.kindlemodding.kindlecrack.core.model.ProgressState
import org.kindlemodding.kindlecrack.ui.theme.KindleCrackTheme

@Composable
fun KcCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, KindleCrackTheme.extras.border)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = content
        )
    }
}

enum class BadgeTone { NEUTRAL, GOOD, WARN, ERROR, ACCENT }

@Composable
fun KcBadge(
    text: String,
    tone: BadgeTone = BadgeTone.NEUTRAL,
    modifier: Modifier = Modifier
) {
    val extras = KindleCrackTheme.extras
    val (bg, fg, border) = when (tone) {
        BadgeTone.GOOD -> Triple(extras.successContainer, extras.success, extras.success.copy(alpha = 0.6f))
        BadgeTone.WARN -> Triple(extras.warningContainer, extras.warning, extras.warning.copy(alpha = 0.6f))
        BadgeTone.ERROR -> Triple(MaterialTheme.colorScheme.errorContainer, MaterialTheme.colorScheme.error, MaterialTheme.colorScheme.error.copy(alpha = 0.6f))
        BadgeTone.ACCENT -> Triple(MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer, MaterialTheme.colorScheme.primary.copy(alpha = 0.6f))
        BadgeTone.NEUTRAL -> Triple(MaterialTheme.colorScheme.surfaceVariant, MaterialTheme.colorScheme.onSurfaceVariant, extras.border)
    }
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(50),
        color = bg,
        border = BorderStroke(1.dp, border)
    ) {
        Text(
            text = text,
            color = fg,
            style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.SemiBold),
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun DeviceStatusBanner(
    detection: DetectedKindle,
    onPickSafFolder: () -> Unit,
    onConnectMtp: () -> Unit,
    onRefresh: () -> Unit
) {
    val extras = KindleCrackTheme.extras
    val dotColor = when (detection.mode) {
        ConnectionMode.MASS_STORAGE_SAF, ConnectionMode.LOCAL_DIR -> extras.success
        ConnectionMode.MTP -> extras.warning
        ConnectionMode.DISCONNECTED -> if (detection.hasUsbDevice) extras.warning else MaterialTheme.colorScheme.error
    }
    val statusText = when {
        detection.mode == ConnectionMode.MASS_STORAGE_SAF -> "Connected (USB-OTG / SAF)"
        detection.mode == ConnectionMode.MTP -> "Connected (MTP)"
        detection.mode == ConnectionMode.LOCAL_DIR -> "Connected (${detection.displayName})"
        detection.hasUsbDevice && !detection.hasUsbPermission -> "Kindle Detected — Tap to Grant USB"
        detection.hasUsbDevice -> "Kindle USB Detected"
        else -> "No Kindle Connected"
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp),
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, extras.border)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(9.dp)
                            .clip(CircleShape)
                            .background(dotColor)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(statusText, style = MaterialTheme.typography.labelMedium)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (detection.hasUsbDevice) {
                        Text(
                            text = if (detection.isMtpInterface) "MTP" else "USB",
                            color = MaterialTheme.colorScheme.primary,
                            style = MaterialTheme.typography.labelMedium,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { onConnectMtp() }
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                    Text(
                        text = "Folder",
                        color = MaterialTheme.colorScheme.primary,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onPickSafFolder() }
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                    Text(
                        text = "Refresh",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onRefresh() }
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }

            val meta = buildString {
                if (detection.model != null) {
                    append("${detection.model.id} — ${detection.model.name}")
                } else if (detection.displayName.isNotBlank()) {
                    append(detection.displayName)
                } else {
                    append("Connect via USB-OTG cable, pick Kindle folder, or use Wi-Fi/SSH.")
                }
                if (!detection.serial.isNullOrBlank()) append(" • S/N: ${detection.serial}")
                if (!detection.firmware.isNullOrBlank()) append(" • FW ${detection.firmware}")
            }
            Text(
                text = meta,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            if (detection.totalBytes > 0L) {
                val used = (detection.totalBytes - detection.freeBytes).coerceAtLeast(0L)
                val pct = (used.toFloat() / detection.totalBytes.toFloat()).coerceIn(0f, 1f)
                val freeGb = String.format("%.2f", detection.freeBytes / (1024.0 * 1024.0 * 1024.0))
                val totalGb = String.format("%.2f", detection.totalBytes / (1024.0 * 1024.0 * 1024.0))
                val fillerMb = (detection.fsInfo?.fillerBytes ?: 0L) / (1024L * 1024L)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    LinearProgressIndicator(
                        progress = { pct },
                        modifier = Modifier
                            .weight(1f)
                            .height(6.dp)
                            .clip(RoundedCornerShape(50))
                    )
                    Text(
                        text = "$freeGb / $totalGb GB free" + if (fillerMb > 0) " (${fillerMb}MB filler)" else "",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
fun ProgressCardRow(progress: ProgressState, modifier: Modifier = Modifier) {
    if (!progress.visible) return
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        LinearProgressIndicator(
            progress = { (progress.percent / 100f).coerceIn(0f, 1f) },
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(50))
        )
        Text(
            text = if (progress.done) "100% Complete" else "${progress.percent}% ${progress.label}",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
fun StatusBox(
    text: String,
    isWarning: Boolean = false,
    isError: Boolean = false,
    modifier: Modifier = Modifier
) {
    val extras = KindleCrackTheme.extras
    val bg = when {
        isError -> MaterialTheme.colorScheme.errorContainer
        isWarning -> extras.warningContainer
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    val fg = when {
        isError -> MaterialTheme.colorScheme.onErrorContainer
        isWarning -> extras.warning
        else -> MaterialTheme.colorScheme.onSurface
    }
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(8.dp),
        color = bg,
        border = BorderStroke(1.dp, if (isError) MaterialTheme.colorScheme.error else if (isWarning) extras.warning else extras.border)
    ) {
        Text(
            text = text,
            color = fg,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.padding(10.dp)
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CodeChipsRow(
    commands: List<String>,
    onCopy: (String) -> Unit
) {
    val extras = KindleCrackTheme.extras
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        for (cmd in commands) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(extras.codeBg)
                    .border(1.dp, extras.border, RoundedCornerShape(8.dp))
                    .clickable { onCopy(cmd) }
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = cmd,
                    color = extras.codeFg,
                    style = MaterialTheme.typography.labelSmall
                )
                Icon(
                    imageVector = Icons.Filled.ContentCopy,
                    contentDescription = "Copy $cmd",
                    tint = extras.codeFg,
                    modifier = Modifier.size(13.dp)
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> KcDropdown(
    label: String,
    items: List<T>,
    selectedItem: T?,
    itemLabel: (T) -> String,
    onItemSelected: (T) -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(
        expanded = expanded,
        onExpandedChange = { expanded = !expanded },
        modifier = modifier.fillMaxWidth()
    ) {
        OutlinedTextField(
            value = selectedItem?.let(itemLabel) ?: "",
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier
                .menuAnchor()
                .fillMaxWidth(),
            singleLine = true
        )
        ExposedDropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            items.forEach { item ->
                DropdownMenuItem(
                    text = { Text(itemLabel(item)) },
                    onClick = {
                        onItemSelected(item)
                        expanded = false
                    }
                )
            }
        }
    }
}

@Composable
fun ConfirmDangerDialog(
    title: String,
    message: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(message) },
        confirmButton = {
            OutlinedButton(
                onClick = onConfirm,
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = MaterialTheme.colorScheme.errorContainer,
                    contentColor = MaterialTheme.colorScheme.error
                ),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.error)
            ) {
                Text(confirmLabel)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun NumberedChecklist(
    steps: List<String>,
    extraContent: (@Composable (index: Int) -> Unit)? = null
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        steps.forEachIndexed { idx, step ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Top
            ) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(22.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "${idx + 1}",
                            style = MaterialTheme.typography.labelSmall.copy(
                                fontFamily = FontFamily.SansSerif,
                                fontWeight = FontWeight.Bold
                            ),
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(text = step, style = MaterialTheme.typography.bodySmall)
                    extraContent?.invoke(idx)
                }
            }
        }
    }
}

@Composable
fun MonoOutputBox(text: String, modifier: Modifier = Modifier) {
    val extras = KindleCrackTheme.extras
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(8.dp),
        color = extras.codeBg,
        border = BorderStroke(1.dp, extras.border)
    ) {
        Text(
            text = text,
            color = extras.logInfo,
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(10.dp)
        )
    }
}
