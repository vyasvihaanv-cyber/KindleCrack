const fs = require('fs');
const path = require('path');
const { assertSafeKindleRoot } = require('./usbOperations');

const RECOVERY_GUIDES = [
  {
    id: 'bootloop_hard_reboot',
    title: 'Frozen Screen or Bootloop (50-Second Hard Reboot)',
    symptoms: 'Kindle is frozen on the tree screen, blank screen, or stuck rebooting.',
    steps: [
      'Hold the physical Power button continuously for 45–50 full seconds (ignore the screen blinking at 10–15 seconds; keep holding until the LED turns off/reboots).',
      'Release the button and wait up to 2 minutes for boot.',
      'If stuck after SpringBreak or Shadow, plug into PC as soon as USB mounts and click "Clean Filler Files" — leftover filler files can cause ~15-minute boots.',
    ],
  },
  {
    id: 'hotfix_blocked_by_ota',
    title: '"Update Your Kindle" Greyed Out or Hotfix Ignored',
    symptoms: 'Copied Update_hotfix_universal.bin to root, but Update Your Kindle fails or disappears.',
    steps: [
      'If you previously enabled renameotabin: open KUAL -> Rename OTA Binaries -> tap "Restore" first (the Kindle reboots).',
      'Delete any stray update*.bin or update.bin.tmp.partial files from the Kindle root, leaving only Update_hotfix_universal.bin.',
      'Ensure at least 250 MB of free space (clean filler files first if needed).',
    ],
  },
  {
    id: 'factory_restore_usb',
    title: 'Force Factory Reset via USB (DO_FACTORY_RESTORE)',
    symptoms: 'Kindle mounts over USB briefly during bootloop and cannot reach Settings.',
    canAutomateTrigger: true,
    steps: [
      'Connect the Kindle over USB while it briefly mounts.',
      'Click "Write DO_FACTORY_RESTORE Trigger" below (creates an empty DO_FACTORY_RESTORE file on the Kindle root).',
      'Safely eject and hold the Power button for 40+ seconds to trigger a clean factory reset.',
    ],
  },
  {
    id: 'mesquito_app_error',
    title: 'Kindle Store / Browser Shows "Application Error" During Exploit',
    symptoms: 'WinterBreak, SpringBreak, or Nosebleed shows Application Error.',
    steps: [
      'For Nosebleed: Application Errors are expected and can be ignored — tap OK and wait.',
      'For WinterBreak / SpringBreak: Unplug and re-plug USB once or twice, verify hidden .active_content_sandbox copied properly, and ensure Wi-Fi connects when prompted.',
    ],
  },
];

/**
 * Create DO_FACTORY_RESTORE trigger file on Kindle root (Mass Storage).
 */
function createFactoryRestoreTrigger(kindleRoot) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const flagPath = path.join(safeRoot, 'DO_FACTORY_RESTORE');
  fs.writeFileSync(flagPath, '');
  return { flagPath, created: true };
}

module.exports = {
  RECOVERY_GUIDES,
  createFactoryRestoreTrigger,
};
