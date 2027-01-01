/**
 * Client-side Image Intel & Forensics (100% browser, zero API cost)
 * - SHA-256 & SHA-1 cryptographic hashes (Web Crypto API)
 * - Perceptual hashes: dHash (64-bit) & aHash (64-bit)
 * - Color histogram & dominant color palette
 * - Pure-JS JPEG EXIF / GPS parser
 * - ASCII printable strings & CTF pattern hints
 */

export async function analyzeImageFile(file) {
  const arrayBuffer = await file.arrayBuffer();
  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);

  const [sha256, sha1] = await Promise.all([
    digestHex('SHA-256', arrayBuffer),
    digestHex('SHA-1', arrayBuffer),
  ]);

  const visual = computeVisualSignature(img);
  const exif = parseExifFromBuffer(arrayBuffer, file.type);
  const strings = extractInterestingStrings(arrayBuffer);

  return {
    sourceType: 'file',
    name: file.name,
    mimeType: file.type || 'unknown',
    sizeBytes: file.size,
    width: img.naturalWidth,
    height: img.naturalHeight,
    aspectRatio: formatAspectRatio(img.naturalWidth, img.naturalHeight),
    ratioNumeric: img.naturalWidth / Math.max(1, img.naturalHeight),
    dataUrl,
    sha256,
    sha1,
    dHash: visual.dHash,
    aHash: visual.aHash,
    histogram: visual.histogram,
    dominantColors: visual.dominantColors,
    exif,
    strings,
  };
}

export async function computeVisualSignatureFromFile(file) {
  const dataUrl = await readAsDataURL(file);
  const img = await loadImage(dataUrl);
  const visual = computeVisualSignature(img);
  return {
    name: file.name,
    width: img.naturalWidth,
    height: img.naturalHeight,
    sizeBytes: file.size,
    ratioNumeric: img.naturalWidth / Math.max(1, img.naturalHeight),
    dataUrl,
    ...visual,
  };
}

export function computeVisualSignature(img) {
  // 1. dHash (9x8 grayscale -> 64 horizontal gradient bits)
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 9;
  dCanvas.height = 8;
  const dCtx = dCanvas.getContext('2d', { willReadFrequently: true });
  dCtx.drawImage(img, 0, 0, 9, 8);
  const dPixels = dCtx.getImageData(0, 0, 9, 8).data;
  let dBits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i1 = (y * 9 + x) * 4;
      const i2 = (y * 9 + (x + 1)) * 4;
      const g1 = 0.299 * dPixels[i1] + 0.587 * dPixels[i1 + 1] + 0.114 * dPixels[i1 + 2];
      const g2 = 0.299 * dPixels[i2] + 0.587 * dPixels[i2 + 1] + 0.114 * dPixels[i2 + 2];
      dBits += g1 < g2 ? '1' : '0';
    }
  }

  // 2. aHash (8x8 grayscale -> compare to mean luminance)
  const aCanvas = document.createElement('canvas');
  aCanvas.width = 8;
  aCanvas.height = 8;
  const aCtx = aCanvas.getContext('2d', { willReadFrequently: true });
  aCtx.drawImage(img, 0, 0, 8, 8);
  const aPixels = aCtx.getImageData(0, 0, 8, 8).data;
  const grays = [];
  let sum = 0;
  for (let i = 0; i < aPixels.length; i += 4) {
    const g = 0.299 * aPixels[i] + 0.587 * aPixels[i + 1] + 0.114 * aPixels[i + 2];
    grays.push(g);
    sum += g;
  }
  const avg = sum / grays.length;
  const aBits = grays.map((g) => (g >= avg ? '1' : '0')).join('');

  // 3. Quantized RGB histogram (4x4x4 = 64 bins) + dominant colors
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 48;
  hCanvas.height = 48;
  const hCtx = hCanvas.getContext('2d', { willReadFrequently: true });
  hCtx.drawImage(img, 0, 0, 48, 48);
  const hPixels = hCtx.getImageData(0, 0, 48, 48).data;
  const bins = new Float32Array(64);
  const buckets = new Map();
  const totalPixels = 48 * 48;

  for (let i = 0; i < hPixels.length; i += 4) {
    const r = hPixels[i];
    const g = hPixels[i + 1];
    const b = hPixels[i + 2];
    const br = r >> 6;
    const bg = g >> 6;
    const bb = b >> 6;
    bins[(br << 4) | (bg << 2) | bb] += 1;

    // Slightly finer bucket for dominant swatch preview
    const qr = Math.round(r / 32) * 32;
    const qg = Math.round(g / 32) * 32;
    const qb = Math.round(b / 32) * 32;
    const key = `${Math.min(255, qr)},${Math.min(255, qg)},${Math.min(255, qb)}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  for (let i = 0; i < bins.length; i++) bins[i] /= totalPixels;

  const dominantColors = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([rgb, count]) => {
      const [r, g, b] = rgb.split(',').map(Number);
      return {
        hex: `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`,
        pct: Math.round((count / totalPixels) * 100),
      };
    });

  return {
    dHash: bitsToHex(dBits),
    aHash: bitsToHex(aBits),
    histogram: Array.from(bins),
    dominantColors,
  };
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatAspectRatio(w, h) {
  if (!w || !h) return '—';
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  if (rw > 32 || rh > 32) return `${(w / h).toFixed(2)}:1`;
  return `${rw}:${rh}`;
}

async function digestHex(algo, buffer) {
  const hash = await crypto.subtle.digest(algo, buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function bitsToHex(bits) {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) {
    out += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return out;
}

function toHex2(n) {
  return Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
}

/* ---------- Lightweight ASCII Strings / CTF Hints ---------- */

function extractInterestingStrings(buffer) {
  const bytes = new Uint8Array(buffer);
  const limit = Math.min(bytes.length, 450000);
  const found = [];
  let cur = '';
  for (let i = 0; i < limit; i++) {
    const c = bytes[i];
    if (c >= 32 && c <= 126) {
      cur += String.fromCharCode(c);
    } else {
      if (cur.length >= 6) found.push(cur);
      cur = '';
    }
  }
  if (cur.length >= 6) found.push(cur);

  const unique = [...new Set(found)];
  const flagLike = unique.filter((s) =>
    /(flag\{|ctf\{|htb\{|pico|thm\{|https?:\/\/|gps|author|copyright|photoshop|gimp|exif|comment)/i.test(
      s
    )
  );
  const sample = unique.filter((s) => s.length >= 8 && s.length <= 140).slice(0, 35);

  return {
    totalScannedBytes: limit,
    highlights: flagLike.slice(0, 20),
    sample,
  };
}

/* ---------- Minimal Pure-JS JPEG EXIF / GPS Parser ---------- */

const TAG_NAMES = {
  0x010e: 'ImageDescription',
  0x010f: 'Make',
  0x0110: 'Model',
  0x0112: 'Orientation',
  0x0131: 'Software',
  0x0132: 'DateTime',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x8769: 'ExifIFD',
  0x8825: 'GPSIFD',
  0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized',
  0x9286: 'UserComment',
};

function parseExifFromBuffer(buffer) {
  const result = { fields: {}, gps: null, gpsNote: null };
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return result;
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const len = view.getUint16(offset, false);
        const exifHeader = readAscii(view, offset + 2, 6);
        if (exifHeader === 'Exif\0\0') {
          const tiffStart = offset + 8;
          parseTiff(view, tiffStart, result);
          break;
        }
        offset += len;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        const len = view.getUint16(offset, false);
        offset += len;
      }
    }
  } catch {
    // Gracefully return empty EXIF on malformed headers
  }
  return result;
}

function parseTiff(view, tiffStart, result) {
  const endian = view.getUint16(tiffStart, false);
  const le = endian === 0x4949;
  if (!le && endian !== 0x4d4d) return;

  const ifd0Offset = view.getUint32(tiffStart + 4, le);
  const sub = { exif: null, gps: null };

  readIfd(view, tiffStart, tiffStart + ifd0Offset, le, (tag, type, count, valOff) => {
    if (tag === 0x8769) sub.exif = readValue(view, tiffStart, type, count, valOff, le);
    else if (tag === 0x8825) sub.gps = readValue(view, tiffStart, type, count, valOff, le);
    else if (TAG_NAMES[tag]) {
      const val = readValue(view, tiffStart, type, count, valOff, le);
      if (val !== null && val !== '') result.fields[TAG_NAMES[tag]] = String(val);
    }
  });

  if (typeof sub.exif === 'number') {
    readIfd(view, tiffStart, tiffStart + sub.exif, le, (tag, type, count, valOff) => {
      if (TAG_NAMES[tag]) {
        const val = readValue(view, tiffStart, type, count, valOff, le);
        if (val !== null && val !== '') result.fields[TAG_NAMES[tag]] = String(val);
      }
    });
  }

  if (typeof sub.gps === 'number') {
    const gpsRaw = {};
    readIfd(view, tiffStart, tiffStart + sub.gps, le, (tag, type, count, valOff) => {
      if ([1, 2, 3, 4, 5, 6].includes(tag)) {
        gpsRaw[tag] = readValue(view, tiffStart, type, count, valOff, le);
      }
    });
    const lat = dmsToDecimal(gpsRaw[2], gpsRaw[1], 90);
    const lon = dmsToDecimal(gpsRaw[4], gpsRaw[3], 180);
    const isZeroed = lat === 0 && lon === 0;
    if (lat !== null && lon !== null && !isZeroed) {
      result.gps = {
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        mapsUrl: `https://www.google.com/maps?q=${lat.toFixed(6)},${lon.toFixed(6)}`,
        osmUrl: `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=16/${lat.toFixed(6)}/${lon.toFixed(6)}`,
      };
    } else if (Object.keys(gpsRaw).length > 0) {
      result.gpsNote = `GPS tags present in file (${JSON.stringify(gpsRaw)}) but values are zero/invalid.`;
    }
  }
}

function readIfd(view, tiffStart, dirOffset, le, cb) {
  if (dirOffset + 2 > view.byteLength) return;
  const count = view.getUint16(dirOffset, le);
  for (let i = 0; i < count; i++) {
    const entry = dirOffset + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, le);
    const type = view.getUint16(entry + 2, le);
    const num = view.getUint32(entry + 4, le);
    cb(tag, type, num, entry + 8);
  }
}

function readValue(view, tiffStart, type, count, valOff, le) {
  const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type];
  if (!typeSize) return null;
  const totalBytes = typeSize * count;
  const dataOff = totalBytes <= 4 ? valOff : tiffStart + view.getUint32(valOff, le);
  if (dataOff < 0 || dataOff + totalBytes > view.byteLength) return null;

  if (type === 2) {
    return readAscii(view, dataOff, count).replace(/\0+$/, '').trim();
  }
  if (type === 3 && count === 1) return view.getUint16(dataOff, le);
  if (type === 4 && count === 1) return view.getUint32(dataOff, le);
  if (type === 9 && count === 1) return view.getInt32(dataOff, le);
  if (type === 5 || type === 10) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      const n =
        type === 10
          ? view.getInt32(dataOff + i * 8, le)
          : view.getUint32(dataOff + i * 8, le);
      const d =
        type === 10
          ? view.getInt32(dataOff + i * 8 + 4, le)
          : view.getUint32(dataOff + i * 8 + 4, le);
      if (d === 0) {
        // Allow 0/0 specifically for the seconds slot when writing partial DMS
        if (i === 2 && n === 0) {
          arr.push(0);
          continue;
        }
        return null;
      }
      arr.push(n / d);
    }
    return arr;
  }
  if (type === 7 && count <= 128) {
    return readAscii(view, dataOff, count).replace(/[^\x20-\x7E]/g, '').trim();
  }
  return null;
}

function readAscii(view, start, length) {
  let str = '';
  for (let i = 0; i < length && start + i < view.byteLength; i++) {
    str += String.fromCharCode(view.getUint8(start + i));
  }
  return str;
}

function dmsToDecimal(dms, ref, maxAbs = 180) {
  if (typeof dms === 'string') {
    const nums = dms.match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
    if (nums.length === 1) {
      let dec = nums[0];
      if (ref === 'S' || ref === 'W') dec = -Math.abs(dec);
      return Number.isFinite(dec) && Math.abs(dec) <= maxAbs ? dec : null;
    }
    if (nums.length >= 3) {
      dms = nums.slice(0, 3);
    } else {
      return null;
    }
  }
  if (!Array.isArray(dms) || dms.length !== 3) return null;
  if (dms.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  let dec = dms[0] + dms[1] / 60 + dms[2] / 3600;
  if (ref === 'S' || ref === 'W') dec = -dec;
  if (!Number.isFinite(dec) || Math.abs(dec) > maxAbs) return null;
  return dec;
}
