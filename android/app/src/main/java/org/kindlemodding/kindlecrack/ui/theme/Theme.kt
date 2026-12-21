package org.kindlemodding.kindlecrack.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

@Immutable
data class KindleCrackExtras(
    val success: Color,
    val onSuccess: Color,
    val successContainer: Color,
    val warning: Color,
    val onWarning: Color,
    val warningContainer: Color,
    val codeBg: Color,
    val codeFg: Color,
    val border: Color,
    val logBg: Color,
    val logInfo: Color,
    val logSuccess: Color,
    val logWarn: Color,
    val logError: Color
)

private val DarkExtras = KindleCrackExtras(
    success = Color(0xFF4ADE80),
    onSuccess = Color(0xFF052E16),
    successContainer = Color(0xFF143523),
    warning = Color(0xFFFBBF24),
    onWarning = Color(0xFF451A03),
    warningContainer = Color(0xFF3A2A0A),
    codeBg = Color(0xFF0B0E13),
    codeFg = Color(0xFF93C5FD),
    border = Color(0xFF2A3240),
    logBg = Color(0xFF0A0D12),
    logInfo = Color(0xFFCBD5E1),
    logSuccess = Color(0xFF4ADE80),
    logWarn = Color(0xFFFBBF24),
    logError = Color(0xFFF87171)
)

private val EinkExtras = KindleCrackExtras(
    success = Color(0xFF15803D),
    onSuccess = Color(0xFFFFFFFF),
    successContainer = Color(0xFFDCFCE7),
    warning = Color(0xFFB45309),
    onWarning = Color(0xFFFFFFFF),
    warningContainer = Color(0xFFFEF3C7),
    codeBg = Color(0xFFE6E0D3),
    codeFg = Color(0xFF1E3A8A),
    border = Color(0xFFC9C2B2),
    logBg = Color(0xFFECE7DC),
    logInfo = Color(0xFF1C1917),
    logSuccess = Color(0xFF15803D),
    logWarn = Color(0xFFB45309),
    logError = Color(0xFFB91C1C)
)

val LocalKindleCrackExtras = staticCompositionLocalOf { DarkExtras }

private val DarkColors = darkColorScheme(
    primary = Color(0xFF3B82F6),
    onPrimary = Color.White,
    primaryContainer = Color(0xFF172554),
    onPrimaryContainer = Color(0xFFBFDBFE),
    secondary = Color(0xFF8B5CF6),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFF1C222D),
    onSecondaryContainer = Color(0xFFE8ECF2),
    background = Color(0xFF0D1015),
    onBackground = Color(0xFFE8ECF2),
    surface = Color(0xFF151A22),
    onSurface = Color(0xFFE8ECF2),
    surfaceVariant = Color(0xFF1C222D),
    onSurfaceVariant = Color(0xFF9AA5B5),
    outline = Color(0xFF2A3240),
    error = Color(0xFFEF4444),
    onError = Color.White,
    errorContainer = Color(0xFF3F1515),
    onErrorContainer = Color(0xFFFCA5A5)
)

private val EinkColors = lightColorScheme(
    primary = Color(0xFF1D4ED8),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDBEAFE),
    onPrimaryContainer = Color(0xFF1E3A8A),
    secondary = Color(0xFF525049),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFECE7DC),
    onSecondaryContainer = Color(0xFF141413),
    background = Color(0xFFF4F1EA),
    onBackground = Color(0xFF141413),
    surface = Color(0xFFFAF8F4),
    onSurface = Color(0xFF141413),
    surfaceVariant = Color(0xFFECE7DC),
    onSurfaceVariant = Color(0xFF525049),
    outline = Color(0xFFC9C2B2),
    error = Color(0xFFB91C1C),
    onError = Color.White,
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D)
)

private val AppTypography = Typography(
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Bold),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.5.sp, lineHeight = 17.sp),
    labelMedium = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.SemiBold),
    labelSmall = TextStyle(fontSize = 11.sp, fontFamily = FontFamily.Monospace)
)

object KindleCrackTheme {
    val extras: KindleCrackExtras
        @Composable get() = LocalKindleCrackExtras.current
}

@Composable
fun KindleCrackTheme(
    einkLight: Boolean = false,
    content: @Composable () -> Unit
) {
    val colors = if (einkLight) EinkColors else DarkColors
    val extras = if (einkLight) EinkExtras else DarkExtras
    CompositionLocalProvider(LocalKindleCrackExtras provides extras) {
        MaterialTheme(
            colorScheme = colors,
            typography = AppTypography,
            content = content
        )
    }
}
