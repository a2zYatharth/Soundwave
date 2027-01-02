<p align="center">
  <img width="128" height="128" alt="SoundWave logo" src="https://github.com/user-attachments/assets/85560d83-92bb-4246-9fb1-7a01e1755e85" />
</p>

<h1 align="center">SoundWave</h1>

<p align="center">
  <strong>Zero-API, browser-side Image OSINT workspace for CTF players and investigators.</strong><br />
  17 reverse-image engines, local EXIF/GPS/hash/string extraction, and exact-match visual deduplication—with no accounts or API keys.
</p>

<p align="center">
  <a href="https://soundwave-k5tw.onrender.com"><strong>Live Demo</strong></a> ·
  <a href="#quick-start-local"><strong>Quick Start</strong></a> ·
  <a href="extension/README.md"><strong>Companion Extension</strong></a> ·
  <a href="#privacy--opsec-modes"><strong>OPSEC Model</strong></a>
</p>

<p align="center">
  <img alt="Dependencies" src="https://img.shields.io/badge/dependencies-zero%20npm-brightgreen" />
  <img alt="Reverse Image Engines" src="https://img.shields.io/badge/engines-17%20unique-blue" />
  <img alt="Browser Extension" src="https://img.shields.io/badge/extension-Manifest%20V3-orange" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-lightgrey" />
</p>

<p align="center">
  <img width="100%" alt="SoundWave main workspace showing the Google-style image upload interface and engine filter tabs" src="https://github.com/user-attachments/assets/850684ff-bd12-4f7a-8051-8426c9d774fa" />
</p>

---

## Why SoundWave?

Most reverse-image tools only open external tabs. SoundWave combines **multi-engine fan-out**, **local forensic inspection**, and **result deduplication** in one workspace so you spend less time re-uploading the same file across tabs and sifting through false positives.

| Capability | Typical Reverse-Image Extension | SoundWave |
|---|---|---|
| Multi-engine search (17 engines, incl. Yandex/Baidu/SauceNAO/trace.moe) | Yes | Yes (one-click tab launch by category) |
| Local EXIF, GPS → Maps/OSM, SHA-256/SHA-1, dHash/aHash | No | **Built-in (client-side JS)** |
| CTF ASCII string / pattern hints scanner + OCR pivot | No | **Built-in (client-side JS)** |
| Exact-match visual verifier, URL deduplicator & JSON report export | No | **Built-in** |
| Works without installing an extension | No | **Yes** (extension optional for non-URL engines) |

---

## Core Features

* **17 Unique Reverse-Image Engines** grouped into filterable tabs:
  * **General:** Google Lens, Bing Visual Search, Yandex Images, TinEye, Baidu Images, Sogou Images, Pinterest Visual Search
  * **Exact & Archives:** TinEye *(shared tab)*, Wikimedia Commons, Flickr, KarmaDecay / Reddit, Wayback Machine
  * **Specialized:** SauceNAO, IQDB, Ascii2d, trace.moe, Lenso.ai, Copyseeker
* **One-Click Batch Launch:** Open every engine in the active tab at once (`Open all in ...`).
* **Local Image Intel Panel (never leaves your browser):**
  * File metadata, dimensions, aspect ratio, and dominant color palette
  * Pure-JS JPEG EXIF & GPS parser with direct Google Maps / OpenStreetMap links
  * Cryptographic (`SHA-256`, `SHA-1`) and perceptual (`dHash`, `aHash`, 64-bit) hashes
  * ASCII string / CTF pattern scanner
  * Text/OCR pivot launcher for Google, Yandex, Wikimedia, and Archive.org
* **Exact-Match Verifier & Deduplicator:** Drop candidate screenshots or paste result URLs from any engine. Scores visual similarity locally (`dHash` + `aHash` + color histogram + aspect ratio), collapses canonical duplicate URLs, flags multi-engine consensus, and exports a structured JSON report.
* **Clean UX:** Google-style home page, sticky results bar, Light/Dark mode, and local browser storage for recent history and theme.

---

## Privacy & OPSEC Modes

Image Intel and the Verifier **always run locally in your browser**. For reverse-image search, pick the upload path that matches your sensitivity level:

| Mode | Does the image leave your machine? | Supported Engines | Best For |
|---|---|---|---|
| **Intel & Verifier Only** *(Auto-stage OFF)* | **No** — 100% local | Local EXIF, hashes, strings, Verifier, OCR text pivots | Sensitive case files & private images |
| **Helper Extension** (`extension/`, Manifest V3) | Sent **directly** to the engines you open (no temp host) | All 17, **including** engines without `?url=` (Baidu, Pinterest, Ascii2d, Lenso.ai, Copyseeker) | Best OPSEC + widest coverage (load unpacked in 30s) |
| **Auto-Stage Temp URL** (`js/uploader.js` or `/api/stage`) | **Yes** — uploaded to a public auto-expiring host (Litterbox `1h–72h`, fallback `tmpfiles.org`, plus `0x0.st` via local `/api/stage`) | URL-capable engines (Google Lens, Bing, Yandex, TinEye, Sogou, SauceNAO, IQDB, trace.moe, KarmaDecay, Wayback) | Fast CTF solves & non-sensitive images |

> **OPSEC warning:** Keep Auto-Stage toggled **off** for confidential, victim-identifying, or active-investigation media. Temporary file hosts are public third-party services.

---

## Screenshots

| Local Image Intel & Results Bar | Exact-Match Verifier & Multi-Engine Results |
| :---: | :---: |
| <img alt="SoundWave results view showing extracted image metadata, hashes, and filter tabs" src="https://github.com/user-attachments/assets/4f98cfe1-d447-4e84-a296-1c9c66ee4460" /> | <img alt="SoundWave exact-match verifier scoring candidate images and deduplicating URLs" src="https://github.com/user-attachments/assets/e205c71e-7b9a-4413-8814-9ae30c56bf07" /> |

*(Tip: replace the hero image or add a 25–35s GIF showing upload → Intel panel → `Open all` → Verifier JSON export.)*

---

## Quick Start (Local)

Requires **Node.js** (zero npm dependencies—no `npm install` needed).

```bash
git clone [https://github.com/a2zYatharth/SoundWave.git](https://github.com/a2zYatharth/SoundWave.git)
cd SoundWave
node server.js
```

Open `http://localhost:8080`.

### Why `node server.js`?
It exposes a local `/api/stage` proxy that uploads your image server-side (avoiding browser CORS blocks) to an auto-expiring host (`Litterbox` → `tmpfiles.org` → `0x0.st`), allowing URL-capable engines to open directly on search results without re-uploading.

**Optional Companion Extension (Chrome / Edge / Brave):**  
Load `extension/` unpacked via your browser's Extensions page to auto-attach images straight into each engine's file input—including non-URL engines like Baidu, Pinterest, Ascii2d, Lenso.ai, and Copyseeker. See [`extension/README.md`](extension/README.md).

**Static-only alternative:**
```bash
python3 -m http.server 8080
# or: npx --yes serve .
```
Works for the UI, Image Intel, Verifier, and Companion Extension. Direct browser uploads to temp hosts may hit CORS blocks without `node server.js`.

---

## Self-Hosting / Deployment

* **Full mode (with `/api/stage` CORS bypass):** Deploy `node server.js` on any Node host (e.g., Render, Railway, Fly.io, or your own VPS).
* **Static-only mode:** Host the repository directly on GitHub Pages, Cloudflare Pages, Netlify, or Vercel for zero running cost (users use the Companion Extension or manual/URL-paste workflows).

---

## Contributing & Missing Engines

* **Found a broken engine URL?** Reverse-image endpoints change frequently—open an Issue with the engine name and status.
* **Want another engine or CTF check?** PRs for new databases, better EXIF/PNG/WebP chunk parsing, or Verifier scoring improvements are welcome.

Join the SoundWave Community: https://discord.gg/arMCbR6Nx

## License

Released under the [Apache License 2.0](LICENSE).
