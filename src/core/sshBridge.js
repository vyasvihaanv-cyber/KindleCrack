const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

/**
 * Execute a shell command on a jailbroken Kindle over SSH (Wi-Fi or USBNetwork 192.168.15.244).
 * @param {object} config { host, port, username, password, privateKeyPath }
 * @param {string} command
 * @returns {Promise<{ code: number, stdout: string, stderr: string }>}
 */
function execSshCommand(config, command) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const connectOpts = {
      host: config.host || '192.168.15.244',
      port: Number(config.port) || 22,
      username: config.username || 'root',
      readyTimeout: 10000,
    };
    if (config.privateKeyPath && fs.existsSync(config.privateKeyPath)) {
      connectOpts.privateKey = fs.readFileSync(config.privateKeyPath);
    } else {
      connectOpts.password = config.password ?? '';
    }

    let stdout = '';
    let stderr = '';

    conn
      .on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) {
            conn.end();
            reject(err);
            return;
          }
          stream
            .on('close', (code) => {
              conn.end();
              resolve({ code: code ?? 0, stdout: stdout.trim(), stderr: stderr.trim() });
            })
            .on('data', (data) => {
              stdout += data.toString();
            })
            .stderr.on('data', (data) => {
              stderr += data.toString();
            });
        });
      })
      .on('error', (err) => reject(err))
      .connect(connectOpts);
  });
}

/**
 * Upload a local file to the Kindle over SFTP.
 * @param {object} config
 * @param {string} localPath
 * @param {string} remotePath
 */
function uploadFileSftp(config, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(localPath)) {
      reject(new Error(`Local file does not exist: ${localPath}`));
      return;
    }
    const conn = new Client();
    const connectOpts = {
      host: config.host || '192.168.15.244',
      port: Number(config.port) || 22,
      username: config.username || 'root',
      readyTimeout: 10000,
    };
    if (config.privateKeyPath && fs.existsSync(config.privateKeyPath)) {
      connectOpts.privateKey = fs.readFileSync(config.privateKeyPath);
    } else {
      connectOpts.password = config.password ?? '';
    }

    conn
      .on('ready', () => {
        conn.sftp((err, sftp) => {
          if (err) {
            conn.end();
            reject(err);
            return;
          }
          sftp.fastPut(localPath, remotePath, (putErr) => {
            conn.end();
            if (putErr) reject(putErr);
            else resolve({ uploaded: true, remotePath, fileName: path.basename(localPath) });
          });
        });
      })
      .on('error', (err) => reject(err))
      .connect(connectOpts);
  });
}

/**
 * Probe Kindle SSH connectivity and fetch uname + firmware/uptime info.
 */
async function testSshConnection(config) {
  const res = await execSshCommand(
    config,
    'uname -a; cat /etc/prettyversion.txt 2>/dev/null || cat /mnt/us/system/version.txt 2>/dev/null || true'
  );
  return {
    connected: res.code === 0,
    info: res.stdout || res.stderr || 'Connected',
  };
}

/**
 * Fetch recent Kindle system logs over SSH.
 */
async function fetchRemoteKindleLogs(config, lines = 80) {
  const n = Math.max(10, Math.min(300, Number(lines) || 80));
  return execSshCommand(
    config,
    `tail -n ${n} /var/log/messages 2>/dev/null || dmesg | tail -n ${n}`
  );
}

/**
 * Trigger MRPI or KPM remotely over SSH on a jailbroken Kindle.
 */
async function triggerRemotePackageAction(config, action) {
  const commands = {
    mrpi: '/bin/sh /mnt/us/extensions/MRInstaller/bin/mrinstaller.sh 2>&1 || echo "Trigger ;log mrpi from Kindle search if MRInstaller path differs"',
    kpm_update: 'kpm update 2>&1 || /mnt/us/kpm/kpm update 2>&1',
    kpm_koreader: 'kpm install koreader 2>&1 || /mnt/us/kpm/kpm install koreader 2>&1',
    restart_ui: 'restart framework 2>&1 || killall cvm 2>&1',
  };
  const cmd = commands[action];
  if (!cmd) throw new Error(`Unknown remote action: ${action}`);
  return execSshCommand(config, cmd);
}

module.exports = {
  execSshCommand,
  fetchRemoteKindleLogs,
  testSshConnection,
  triggerRemotePackageAction,
  uploadFileSftp,
};
