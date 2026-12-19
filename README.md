# KindleCrack

Cross-platform Electron desktop companion that automates every PC/USB/SSH step of the [kindlemodding.org](https://kindlemodding.org) workflow.

## Key Features (v2.0.0)
- **⚡ Express 1-Click Minimal Setup & Auto-Resume**: One-click Pre-Jailbreak & Prep + automatic Post-Jailbreak Bundle on USB reconnect, leaving only physically unavoidable Kindle taps.
- **Live Official Repo Sync**: Syncs `jailbreaks.json`, `kindles.json`, and live guide steps + screenshots directly from `KindleModding/kindlemodding.github.io`.
- **Cross-Platform USB & 2024+ MTP Support**: Works on Windows (Mass Storage + `VID_1949` PnP + Shell COM MTP), macOS (`diskutil` / `ioreg`), and Linux (`/sys/bus/usb` / `/media`).
- **QR Code & Local Helper Server**: Generates QR codes and hosts a lightweight LAN launcher page for Kindle Experimental Browser exploits.
- **SSH / USBNetwork Auto-Bridge**: Test SSH (`192.168.15.244` or Wi-Fi), run `;log mrpi` / custom commands, and tail Kindle system logs remotely.
- **Media, Fonts & Books**: Custom grayscale PNG screensaver converter, 1-click `.ttf`/`.otf` Font Manager, drag-and-drop book sideloader (+ optional Calibre `ebook-convert`), cover thumbnail & collection repair, and KOReader Configurator + StarDict dictionaries.
- **Safety, Vault & Diagnostics**: Auto-snapshots before risky writes, per-serial `renameotabin` OTA guard, full `.bin` header inspector & unpacker, official firmware upgrade/downgrade safety checker, Recovery & Unbrick wizard (`DO_FACTORY_RESTORE`), multi-Kindle profiles, E-Ink Light Theme, Mini-Mode, and diagnostics `.zip` export.

## Run, Test & Build
```bash
npm install
npm test
npm start
npm run build:win   # or build:mac / build:linux
```
