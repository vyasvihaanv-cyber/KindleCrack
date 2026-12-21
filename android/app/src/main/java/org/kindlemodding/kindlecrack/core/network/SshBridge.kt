package org.kindlemodding.kindlecrack.core.network

import com.jcraft.jsch.ChannelExec
import com.jcraft.jsch.ChannelSftp
import com.jcraft.jsch.JSch
import com.jcraft.jsch.Session
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.kindlemodding.kindlecrack.core.model.SshConfig
import org.kindlemodding.kindlecrack.core.model.SshExecResult
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Properties

object SshBridge {
    private fun createSession(config: SshConfig): Session {
        val jsch = JSch()
        if (!config.privateKeyPath.isNullOrBlank() && File(config.privateKeyPath).exists()) {
            jsch.addIdentity(config.privateKeyPath)
        }
        val host = config.host.trim().ifBlank { "192.168.15.244" }
        val user = config.username.trim().ifBlank { "root" }
        val port = if (config.port in 1..65535) config.port else 22

        val session = jsch.getSession(user, host, port)
        if (config.privateKeyPath.isNullOrBlank()) {
            session.setPassword(config.password)
        }
        val props = Properties().apply {
            put("StrictHostKeyChecking", "no")
            // Allow older Kindle USBNetwork Dropbear algorithms alongside modern ones
            put("PreferredAuthentications", "publickey,password,keyboard-interactive")
            put("kex", "curve25519-sha256,ecdh-sha2-nistp256,diffie-hellman-group14-sha256,diffie-hellman-group14-sha1,diffie-hellman-group1-sha1")
            put("server_host_key", "ssh-ed25519,ecdsa-sha2-nistp256,rsa-sha2-512,rsa-sha2-256,ssh-rsa")
        }
        session.setConfig(props)
        session.timeout = 10000
        return session
    }

    suspend fun execSshCommand(config: SshConfig, command: String): SshExecResult =
        withContext(Dispatchers.IO) {
            val session = createSession(config)
            try {
                session.connect(10000)
                val channel = session.openChannel("exec") as ChannelExec
                channel.setCommand(command)
                val outBuf = ByteArrayOutputStream()
                val errBuf = ByteArrayOutputStream()
                channel.outputStream = null
                channel.setErrStream(errBuf)
                val input = channel.inputStream
                channel.connect(10000)

                val tmp = ByteArray(4096)
                while (true) {
                    while (input.available() > 0) {
                        val read = input.read(tmp, 0, tmp.size)
                        if (read < 0) break
                        outBuf.write(tmp, 0, read)
                    }
                    if (channel.isClosed) {
                        if (input.available() > 0) continue
                        break
                    }
                    Thread.sleep(40)
                }
                val code = channel.exitStatus
                channel.disconnect()
                SshExecResult(
                    code = code,
                    stdout = outBuf.toString(Charsets.UTF_8.name()).trim(),
                    stderr = errBuf.toString(Charsets.UTF_8.name()).trim()
                )
            } finally {
                runCatching { session.disconnect() }
            }
        }

    suspend fun uploadFileSftp(config: SshConfig, localFile: File, remotePath: String): Boolean =
        withContext(Dispatchers.IO) {
            require(localFile.exists()) { "Local file does not exist: ${localFile.absolutePath}" }
            val session = createSession(config)
            try {
                session.connect(10000)
                val sftp = session.openChannel("sftp") as ChannelSftp
                sftp.connect(10000)
                localFile.inputStream().use { input ->
                    sftp.put(input, remotePath)
                }
                sftp.disconnect()
                true
            } finally {
                runCatching { session.disconnect() }
            }
        }

    suspend fun testSshConnection(config: SshConfig): Pair<Boolean, String> {
        val res = execSshCommand(
            config,
            "uname -a; cat /etc/prettyversion.txt 2>/dev/null || cat /mnt/us/system/version.txt 2>/dev/null || true"
        )
        return (res.code == 0) to res.stdout.ifBlank { res.stderr }.ifBlank { "Connected" }
    }

    suspend fun fetchRemoteKindleLogs(config: SshConfig, lines: Int = 80): SshExecResult {
        val n = lines.coerceIn(10, 300)
        return execSshCommand(
            config,
            "tail -n $n /var/log/messages 2>/dev/null || dmesg | tail -n $n"
        )
    }

    suspend fun triggerRemotePackageAction(config: SshConfig, action: String): SshExecResult {
        val cmd = when (action) {
            "mrpi" -> "/bin/sh /mnt/us/extensions/MRInstaller/bin/mrinstaller.sh 2>&1 || echo \"Trigger ;log mrpi from Kindle search if MRInstaller path differs\""
            "kpm_update" -> "kpm update 2>&1 || /mnt/us/kpm/kpm update 2>&1"
            "kpm_koreader" -> "kpm install koreader 2>&1 || /mnt/us/kpm/kpm install koreader 2>&1"
            "restart_ui" -> "restart framework 2>&1 || killall cvm 2>&1"
            else -> throw IllegalArgumentException("Unknown remote action: $action")
        }
        return execSshCommand(config, cmd)
    }
}
