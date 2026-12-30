 <img width="200" height="200" display: block alt="soundwave" src="https://github.com/user-attachments/assets/85560d83-92bb-4246-9fb1-7a01e1755e85" />

# SoundWave — Free Image OSINT Search

A Google Search–style, **zero-login**, **zero-API-cost** image OSINT workspace built for **CTF players** and **OSINT investigators**.
Already live at https://soundwave-k5tw.onrender.com

<img width="1915" height="912" alt="Screenshot 2026-12-30 221848" src="https://github.com/user-attachments/assets/850684ff-bd12-4f7a-8051-8426c9d774fa" />

## What it does
- **Familiar Google-style UI** — clean home search page, sticky results bar, horizontal filter tabs, and a right-side Image Intel panel. Light & Dark mode included.
- **17 Reverse-Image Engines & Databases** organized with filter tabs:
  - **All** — every supported engine
  - **General** — Google Lens, Bing Visual Search, Yandex Images, TinEye, Baidu Images, Sogou Images, Pinterest Visual Search
  - **Exact & Archives** — TinEye, Wikimedia Commons, Flickr, KarmaDecay / Reddit, Wayback Machine
  - **Specialized** — SauceNAO, IQDB, Ascii2d, trace.moe, Lenso.ai, Copyseeker
- **One-Click Upload → Straight to Results (two free modes)**:
  1. **Auto-Stage Temporary URL** (`js/uploader.js`) — uploads locally selected images once to a free auto-expiring host (Litterbox `1h/12h/24h/72h`, fallback to `tmpfiles.org`) so URL-capable engines (**Google Lens, Bing, Yandex, TinEye, Sogou, SauceNAO, IQDB, trace.moe, KarmaDecay, Wayback**) open straight on search results. Toggleable off for sensitive investigator files.
  2. **SoundWave Helper Companion Extension** (`extension/`) — optional Chrome/Edge/Brave Manifest V3 extension that takes the image you uploaded once on SoundWave and **auto-attaches it directly into each engine's `<input type="file">`**, even on engines with no `?url=` endpoint (**Baidu, Pinterest, Ascii2d, Lenso.ai, Copyseeker**). See [extension/README.md](extension/README.md) to load it in 30 seconds.
- **One-Click Launch** — open all engines in the currently selected filter at once (`Open all in ...`).
- **100% Browser-Side Image Intel** (no server upload, no API bill):
  - File info, dimensions, aspect ratio
  - Pure-JS JPEG EXIF & GPS parser (with direct Google Maps / OpenStreetMap links)
  - SHA-256, SHA-1, dHash (64-bit), aHash (64-bit)
  - Dominant color palette
  - ASCII string / CTF pattern hints scanner
  - Text/OCR pivot search launcher (Google, Yandex, Wikimedia, Archive.org)
- **Exact-Match Verifier & Deduplicator** — cut through thousands of noisy results by dropping candidate screenshots/images or pasting result URLs from any engine. Scores visual exactness locally (dHash + aHash + color histogram + aspect ratio), deduplicates canonical URLs, highlights multi-engine consensus, and exports a JSON report.
- **Zero login, zero backend** — recent history and theme are stored locally in your browser.

## Run locally (Recommended — zero CORS issues)
```powershell
node server.js
```
Then open `http://localhost:8080`.
<img width="1897" height="916" alt="Screenshot 2026-12-30 223000" src="https://github.com/user-attachments/assets/4f98cfe1-d447-4e84-a296-1c9c66ee4460" />
<img width="1896" height="912" alt="Screenshot 2026-12-30 223033" src="https://github.com/user-attachments/assets/e205c71e-7b9a-4413-8814-9ae30c56bf07" />

Why `node server.js` is best: it has **zero npm dependencies** and includes a local `/api/stage` endpoint that uploads your image once server-side (bypassing browser CORS blocks) to a free auto-expiring URL (Litterbox → `tmpfiles.org` → `0x0.st`). That makes **Google Lens, Bing, Yandex, TinEye, Sogou, SauceNAO, IQDB, trace.moe, KarmaDecay, and Wayback** open **straight to search results** without re-uploading.

*(Alternative static-only server: `npx --yes serve .` or `python -m http.server 8080` — works for UI/Intel/Verifier and the `extension/` helper, though browser CORS may block direct temp-host uploads.)*

## Deploy free at scale
Since everything runs client-side with zero API calls, you can host it for free on GitHub Pages, Cloudflare Pages, Netlify, or Vercel with virtually zero running cost even at high traffic.
