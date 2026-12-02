// Bundled into www/vendor/capacitor-bridge.js (npm run bridge). Gives the Android app
// native sharing and file saving; on the web it does nothing.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
window.CapBridge = { Capacitor, Share, Filesystem, Directory, Encoding };
