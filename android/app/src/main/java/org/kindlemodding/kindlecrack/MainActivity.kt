package org.kindlemodding.kindlecrack

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.FolderZip
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Terminal
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.kindlemodding.kindlecrack.core.model.LogLevel
import org.kindlemodding.kindlecrack.ui.MainViewModel
import org.kindlemodding.kindlecrack.ui.components.BadgeTone
import org.kindlemodding.kindlecrack.ui.components.ConfirmDangerDialog
import org.kindlemodding.kindlecrack.ui.components.DeviceStatusBanner
import org.kindlemodding.kindlecrack.ui.components.KcBadge
import org.kindlemodding.kindlecrack.ui.screens.AdvancedScreen
import org.kindlemodding.kindlecrack.ui.screens.ExpressScreen
import org.kindlemodding.kindlecrack.ui.screens.MediaScreen
import org.kindlemodding.kindlecrack.ui.screens.VaultScreen
import org.kindlemodding.kindlecrack.ui.screens.WizardScreen
import org.kindlemodding.kindlecrack.ui.theme.KindleCrackTheme

private data class NavTab(val label: String, val icon: ImageVector)

class MainActivity : ComponentActivity() {
    private val vm: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            KindleCrackRoot(vm = vm, onShareDiagnostics = ::shareDiagnosticsZip, onOpenUrl = ::openExternalUrl)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        vm.refreshConnection()
    }

    private fun shareDiagnosticsZip(uri: Uri) {
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/zip"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(shareIntent, "Share KindleCrack Diagnostics"))
    }

    private fun openExternalUrl(url: String) {
        runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KindleCrackRoot(
    vm: MainViewModel,
    onShareDiagnostics: (Uri) -> Unit,
    onOpenUrl: (String) -> Unit
) {
    val state by vm.uiState.collectAsState()
    var currentTab by rememberSaveable { mutableIntStateOf(0) }
    var showLogSheet by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }

    val safFolderLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) vm.onSafTreeSelected(uri)
    }
    val screensaverLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) vm.installScreensavers(uris)
    }
    val fontsLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) vm.installFonts(uris)
    }
    val booksLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) vm.sideloadBooks(uris)
    }
    val dictLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.installDictionary(uri)
    }
    val quickBinLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.quickVerifyBin(uri)
    }
    val fullBinLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.inspectBinFull(uri)
    }

    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        vm.clearToast()
    }

    LaunchedEffect(state.shareDiagnosticsUri) {
        val uri = state.shareDiagnosticsUri ?: return@LaunchedEffect
        onShareDiagnostics(uri)
        vm.clearShareDiagnosticsUri()
    }

    val navTabs = listOf(
        NavTab("Express", Icons.Filled.Bolt),
        NavTab("Wizard", Icons.Filled.AutoFixHigh),
        NavTab("Media", Icons.Filled.PhotoLibrary),
        NavTab("Vault", Icons.Filled.FolderZip),
        NavTab("Tools", Icons.Filled.Build)
    )

    KindleCrackTheme(einkLight = state.einkTheme) {
        val extras = KindleCrackTheme.extras

        state.confirmDialog?.let { dlg ->
            ConfirmDangerDialog(
                title = dlg.title,
                message = dlg.message,
                confirmLabel = dlg.confirmLabel,
                onConfirm = dlg.onConfirm,
                onDismiss = vm::dismissConfirmDialog
            )
        }

        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.surface
                    ),
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(
                                painter = painterResource(id = R.drawable.ic_kindlecrack_logo),
                                contentDescription = "KindleCrack",
                                modifier = Modifier
                                    .size(30.dp)
                                    .clip(RoundedCornerShape(7.dp))
                            )
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text("KindleCrack", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                Text(
                                    "v${BuildConfig.VERSION_NAME} • kindlemodding.org",
                                    style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.SansSerif),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    },
                    actions = {
                        val update = state.appUpdateInfo
                        if (update?.updateAvailable == true) {
                            KcBadge(
                                text = "v${update.latestVersion}",
                                tone = BadgeTone.GOOD,
                                modifier = Modifier
                                    .clickable { onOpenUrl(update.apkDownloadUrl ?: update.releaseUrl) }
                                    .padding(end = 4.dp)
                            )
                        }
                        IconButton(onClick = { vm.syncOfficialCatalog(quiet = false) }, enabled = !state.syncingCatalog) {
                            Icon(Icons.Filled.Sync, contentDescription = "Sync Breaks")
                        }
                        IconButton(onClick = vm::toggleEinkTheme) {
                            Icon(
                                if (state.einkTheme) Icons.Filled.DarkMode else Icons.Filled.LightMode,
                                contentDescription = "Toggle E-Ink Theme"
                            )
                        }
                        IconButton(onClick = { showLogSheet = true }) {
                            Icon(Icons.Filled.Terminal, contentDescription = "Activity Log")
                        }
                    }
                )
            },
            bottomBar = {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    navTabs.forEachIndexed { idx, tab ->
                        NavigationBarItem(
                            selected = currentTab == idx,
                            onClick = { currentTab = idx },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label, maxLines = 1) }
                        )
                    }
                }
            }
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.background)
                    .padding(innerPadding)
            ) {
                DeviceStatusBanner(
                    detection = state.detection,
                    onPickSafFolder = { safFolderLauncher.launch(null) },
                    onConnectMtp = vm::connectOrRequestUsb,
                    onRefresh = vm::refreshConnection
                )

                val latestLog = state.logs.lastOrNull()
                if (latestLog != null) {
                    Surface(
                        color = extras.logBg,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { showLogSheet = true }
                    ) {
                        val color = when (latestLog.level) {
                            LogLevel.SUCCESS -> extras.logSuccess
                            LogLevel.WARN -> extras.logWarn
                            LogLevel.ERROR -> extras.logError
                            LogLevel.INFO -> extras.logInfo
                        }
                        Text(
                            text = "[${latestLog.ts}] ${latestLog.message}",
                            color = color,
                            style = MaterialTheme.typography.labelSmall,
                            maxLines = 1,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }

                Box(modifier = Modifier.weight(1f)) {
                    when (currentTab) {
                        0 -> ExpressScreen(state = state, vm = vm)
                        1 -> WizardScreen(state = state, vm = vm)
                        2 -> MediaScreen(
                            state = state,
                            vm = vm,
                            onPickScreensavers = { screensaverLauncher.launch(arrayOf("image/*")) },
                            onPickFonts = { fontsLauncher.launch(arrayOf("*/*")) },
                            onPickBooks = { booksLauncher.launch(arrayOf("*/*")) },
                            onPickDictionary = { dictLauncher.launch(arrayOf("*/*")) }
                        )
                        3 -> VaultScreen(
                            state = state,
                            vm = vm,
                            onPickBinForQuickVerify = { quickBinLauncher.launch(arrayOf("*/*")) }
                        )
                        4 -> AdvancedScreen(
                            state = state,
                            vm = vm,
                            onPickBinForFullInspect = { fullBinLauncher.launch(arrayOf("*/*")) }
                        )
                    }
                }
            }
        }

        if (showLogSheet) {
            ModalBottomSheet(onDismissRequest = { showLogSheet = false }) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Activity Log (${state.logs.size})", style = MaterialTheme.typography.titleMedium)
                        TextButton(onClick = vm::clearLogs) { Text("Clear") }
                    }
                    Spacer(Modifier.height(6.dp))
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(320.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(extras.logBg)
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        items(state.logs) { entry ->
                            val color = when (entry.level) {
                                LogLevel.SUCCESS -> extras.logSuccess
                                LogLevel.WARN -> extras.logWarn
                                LogLevel.ERROR -> extras.logError
                                LogLevel.INFO -> extras.logInfo
                            }
                            Text(
                                text = "[${entry.ts}] ${entry.message}",
                                color = color,
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}
