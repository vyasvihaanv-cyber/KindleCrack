# KindleCrack

Desktop Electron companion that automates every PC/USB step of the [kindlemodding.org](https://kindlemodding.org) workflow.

## What It Automates
1. **Live Official Repo Sync & Jailbreak Wizard**:
   - Syncs available breaks (`jailbreaks.json`), Kindle hardware codes (`kindles.json`), and official guide steps/downloads directly from `KindleModding/kindlemodding.github.io` (with bundled offline snapshots).
   - Auto-detects USB-connected Kindles on Windows (`VID_1949` / Mass Storage & MTP), reads serial number codes (`modelsCatalog.js`) and `system/version.txt` when exposed.
   - Matches your device & firmware against all current `kindlemodding.org` exploits (`Véra`, `WinterBreak`, `WinterBreak2`, `Nosebleed`, `SpringBreak`, `Shadow`, `AdBreak`, `Sanctuary`, `SpiderCat`, plus legacy methods).
2. **Pre-Jailbreak OTA Protection**:
   - Cleans stray `update.bin.tmp.partial`, `update.partial.bin`, and non-hotfix `update*.bin` files.
   - Fills Kindle USB storage leaving ~60 MB free (configurable 20–250 MB) to block automatic Amazon updates, with one-click cleanup afterwards.
3. **Jailbreak Payload Automation**:
   - **WinterBreak / WinterBreak2 / LanguageBreak**: Resolves latest GitHub release, extracts safely on PC, and copies all files (including hidden folders like `.active_content_sandbox`) to the Kindle root.
   - **AdBreak**: Backs up `.assets`, downloads `KindleModding/AdBreak`, recursively replaces every `details.html` with `adbreak.html`, and writes the patched `.assets` back to the Kindle.
   - **Véra / Sanctuary / SpiderCat**: Provides exact on-device browser instructions & checklists.
4. **Post-Jailbreak Setup**:
   - Downloads & copies `Update_hotfix_universal.bin` (`KindleModding/Hotfix`).
   - Resolves & installs **MRPI + KUAL** (auto-selecting `coplate` for `>= 5.9`).
   - Installs **`renameotabin`** (`>= 5.11`) or `update.bin.tmp.partial` (`<= 5.10`) to disable OTAs.
   - Installs **KOReader** (`koreader-kindlehf` for `>= 5.16.3`, `koreader-kindlepw2` for older) and provides quick-copy `;kpm` commands.

## What Still Requires Manual Taps on the Kindle
Physical Kindle UI actions cannot be triggered over USB before jailbreaking (such as toggling Airplane Mode, opening the Kindle Store / Experimental Browser / Special Offers ads, tapping *Update Your Kindle*, or entering `;log mrpi` / `;kpm` in the Kindle search bar). KindleCrack pauses at those exact steps with a tailored checklist.

## Run & Test
```powershell
npm install
npm test
npm start
```
