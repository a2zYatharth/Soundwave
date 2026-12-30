# SoundWave Helper — Companion Browser Extension

Enables **true upload-once → auto-upload everywhere** for SoundWave, including engines that don't have a `?url=` search endpoint (**Baidu, Pinterest, Ascii2d, Lenso.ai, Copyseeker**).

## Install (30 seconds — Chrome, Edge, or Brave)
1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this `extension/` folder.
5. Refresh SoundWave — you'll see the **Extension Connected** badge!

## Shortcut Screenshot → Auto-Open in SoundWave
- Press **`Alt+Shift+S`** on any browser tab to open a **drag-to-select area box** (press **`Esc`** or right-click to cancel).
- Release to capture & crop just that exact region — SoundWave automatically opens (or focuses your existing SoundWave tab), analyzes EXIF/hashes locally, and auto-stages it so engines open straight to results.
- You can change the shortcut anytime at `chrome://extensions/shortcuts` (or `edge://extensions/shortcuts`).

## How it works
- When you upload an image on SoundWave and click any engine (or **Open all in [Filter]**), the extension stores your image temporarily in `chrome.storage.session` (cleared when you close the browser).
- When each engine tab opens, it injects the image directly into that site's `<input type="file">` and triggers the upload automatically.
- No passwords, no cookies, no third-party servers, and no CAPTCHA bypassing.
