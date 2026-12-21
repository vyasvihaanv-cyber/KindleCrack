package org.kindlemodding.kindlecrack.core.network

import android.graphics.Bitmap
import android.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import org.kindlemodding.kindlecrack.core.model.HelperServerInfo
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

object LocalHelperServer {
    data class HelperLink(val label: String, val url: String)

    private val DEFAULT_LINKS = listOf(
        HelperLink("Véra Jailbreak (kindlemodding.org/vera)", "https://kindlemodding.org/vera"),
        HelperLink("Nosebleed Jailbreak (kindlemodding.org/nosb)", "https://kindlemodding.org/nosb"),
        HelperLink("Sanctuary Scroll Check (HTTP)", "http://sanctuary.skyvincent.com/scroll"),
        HelperLink("Sanctuary Exploit (HTTP)", "http://sanctuary.skyvincent.com/"),
        HelperLink("WinterBreak2 (penguins184.xyz/wb2)", "https://penguins184.xyz/wb2"),
        HelperLink("SpiderCat (kindlemodding.org/spidercat)", "https://kindlemodding.org/spidercat")
    )

    private val running = AtomicBoolean(false)
    @Volatile private var serverSocket: ServerSocket? = null
    @Volatile private var activePort: Int = 0
    private val pool = Executors.newCachedThreadPool()

    fun escapeHtml(input: String): String {
        return input
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&#39;")
    }

    /**
     * Generate a boolean matrix for QR code rendering (pure JVM, testable without Android Bitmap).
     */
    fun generateQrMatrix(text: String, size: Int = 512): Array<BooleanArray> {
        val content = text.ifBlank { "https://kindlemodding.org" }
        val hints = mapOf(
            EncodeHintType.MARGIN to 1,
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M
        )
        val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, size, size, hints)
        return Array(matrix.height) { y ->
            BooleanArray(matrix.width) { x -> matrix.get(x, y) }
        }
    }

    fun generateQrBitmap(text: String, size: Int = 512): Bitmap {
        val matrix = generateQrMatrix(text, size)
        val h = matrix.size
        val w = if (h > 0) matrix[0].size else size
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(w * h)
        val dark = Color.parseColor("#0F172A")
        val light = Color.WHITE
        for (y in 0 until h) {
            for (x in 0 until w) {
                pixels[y * w + x] = if (matrix[y][x]) dark else light
            }
        }
        bmp.setPixels(pixels, 0, w, 0, 0, w, h)
        return bmp
    }

    /**
     * Discover best LAN or Mobile Hotspot IPv4 address.
     */
    fun getLanIpAddress(): String {
        val preferredPrefixes = listOf("ap", "swlan", "wlan", "eth")
        val candidates = mutableListOf<Pair<String, String>>()
        runCatching {
            val interfaces = NetworkInterface.getNetworkInterfaces() ?: return@runCatching
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        candidates.add(iface.name.lowercase() to (addr.hostAddress ?: continue))
                    }
                }
            }
        }
        for (prefix in preferredPrefixes) {
            candidates.firstOrNull { it.first.startsWith(prefix) }?.let { return it.second }
        }
        return candidates.firstOrNull()?.second ?: "127.0.0.1"
    }

    @Synchronized
    fun start(cacheDir: File?, extraLinks: List<HelperLink> = emptyList(), port: Int = 0): HelperServerInfo {
        stop()
        val ss = ServerSocket(port)
        serverSocket = ss
        activePort = ss.localPort
        running.set(true)

        val links = DEFAULT_LINKS + extraLinks
        pool.submit {
            while (running.get() && !ss.isClosed) {
                try {
                    val socket = ss.accept()
                    pool.submit { handleClient(socket, cacheDir, links) }
                } catch (_: Throwable) {
                    if (!running.get()) break
                }
            }
        }

        val url = "http://${getLanIpAddress()}:$activePort/"
        return HelperServerInfo(running = true, port = activePort, url = url)
    }

    @Synchronized
    fun stop(): HelperServerInfo {
        running.set(false)
        runCatching { serverSocket?.close() }
        serverSocket = null
        activePort = 0
        return HelperServerInfo(running = false)
    }

    fun status(): HelperServerInfo {
        return if (running.get() && activePort > 0) {
            HelperServerInfo(running = true, port = activePort, url = "http://${getLanIpAddress()}:$activePort/")
        } else {
            HelperServerInfo(running = false)
        }
    }

    private fun handleClient(socket: Socket, cacheDir: File?, links: List<HelperLink>) {
        socket.use { s ->
            s.soTimeout = 5000
            val reader = BufferedReader(InputStreamReader(s.getInputStream()))
            val requestLine = reader.readLine() ?: return
            val parts = requestLine.split(' ')
            if (parts.size < 2) return
            val rawPath = parts[1].substringBefore('?')
            val out = s.getOutputStream()

            if (rawPath.startsWith("/files/") && cacheDir != null && cacheDir.exists()) {
                val decoded = runCatching { URLDecoder.decode(rawPath.removePrefix("/files/"), "UTF-8") }.getOrDefault("")
                val requestedName = File(decoded).name
                val canonicalBase = cacheDir.canonicalFile
                val target = File(canonicalBase, requestedName).canonicalFile
                if (requestedName.isNotBlank() &&
                    target.path.startsWith(canonicalBase.path + File.separator) &&
                    target.exists() && target.isFile
                ) {
                    val safeHeaderName = requestedName.replace("\"", "_")
                    val headers = "HTTP/1.1 200 OK\r\n" +
                        "Content-Type: application/octet-stream\r\n" +
                        "Content-Disposition: attachment; filename=\"$safeHeaderName\"\r\n" +
                        "Content-Length: ${target.length()}\r\n" +
                        "Connection: close\r\n\r\n"
                    out.write(headers.toByteArray(Charsets.UTF_8))
                    target.inputStream().use { it.copyTo(out) }
                    out.flush()
                    return
                }
                sendResponse(out, 404, "Not Found", "text/plain; charset=utf-8", "File not found".toByteArray())
                return
            }

            val cachedFiles = if (cacheDir != null && cacheDir.exists()) {
                val extRegex = Regex("\\.(zip|bin|sh|tar\\.gz)$", RegexOption.IGNORE_CASE)
                cacheDir.listFiles()
                    ?.filter { it.isFile && extRegex.containsMatchIn(it.name) }
                    ?.map { it.name }
                    ?.sorted()
                    ?: emptyList()
            } else emptyList()

            val html = buildString {
                appendLine("<!DOCTYPE html>")
                appendLine("<html><head><meta charset=\"utf-8\" />")
                appendLine("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />")
                appendLine("<title>KindleCrack Local Helper</title>")
                appendLine("<style>")
                appendLine("body{font-family:sans-serif;background:#fff;color:#000;padding:20px;max-width:640px;margin:0 auto;}")
                appendLine("h1{border-bottom:2px solid #000;padding-bottom:8px;}")
                appendLine("a.btn{display:block;border:2px solid #000;padding:14px 16px;margin:12px 0;text-decoration:none;color:#000;font-size:18px;font-weight:bold;}")
                appendLine("</style></head><body>")
                appendLine("<h1>KindleCrack Launcher</h1>")
                appendLine("<p>Tap a link below on your Kindle browser:</p>")
                for (l in links) {
                    appendLine("<a class=\"btn\" href=\"${escapeHtml(l.url)}\">${escapeHtml(l.label)}</a>")
                }
                if (cachedFiles.isNotEmpty()) {
                    appendLine("<h2>Local Staged Downloads</h2>")
                    for (f in cachedFiles) {
                        val enc = URLEncoder.encode(f, "UTF-8").replace("+", "%20")
                        appendLine("<a class=\"btn\" href=\"/files/$enc\">${escapeHtml(f)}</a>")
                    }
                }
                appendLine("</body></html>")
            }
            sendResponse(out, 200, "OK", "text/html; charset=utf-8", html.toByteArray(Charsets.UTF_8))
        }
    }

    private fun sendResponse(out: OutputStream, code: Int, reason: String, contentType: String, body: ByteArray) {
        val headers = "HTTP/1.1 $code $reason\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${body.size}\r\n" +
            "Connection: close\r\n\r\n"
        out.write(headers.toByteArray(Charsets.UTF_8))
        out.write(body)
        out.flush()
    }
}
