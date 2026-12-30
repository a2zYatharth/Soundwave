/**
 * Temporary expiring image host uploader (zero API key, free).
 * Gives locally uploaded images a short-lived public URL so URL-capable
 * reverse-image engines open DIRECTLY on search results without re-uploading.
 *
 * Strategy:
 *   1. If running via `node server.js`, POST to local `/api/stage` (NO CORS issues!).
 *      Server tries Litterbox -> tmpfiles.org -> 0x0.st automatically.
 *   2. If deployed statically (no local server), falls back to direct browser upload
 *      (Litterbox -> tmpfiles.org).
 */

const VALID_EXPIRY = new Set(['1h', '12h', '24h', '72h']);

export async function uploadTempImage(file, expiry = '1h', onProgress) {
  const safeExpiry = VALID_EXPIRY.has(expiry) ? expiry : '1h';
  const errors = [];

  // 1. Prefer local server proxy (/api/stage) when available — bypasses browser CORS completely
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      onProgress?.('Auto-staging image via local server (no CORS)...');
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch('/api/stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataUrl,
          name: file.name || 'image.png',
          mimeType: file.type || 'image/png',
          expiry: safeExpiry,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (res.ok && json.ok && json.url) {
          return { url: json.url, provider: json.provider, expiry: json.expiry || safeExpiry };
        }
        if (!res.ok) {
          errors.push(`Local server: ${json.error || `HTTP ${res.status}`}`);
        }
      }
      // If 404/non-JSON, app is running on a static server (python/serve) — silently try direct
    } catch (err) {
      errors.push(`Local server: ${err.message}`);
    }
  }

  // 2. Fallback: direct browser upload to Litterbox
  try {
    onProgress?.('Trying direct upload to Litterbox...');
    const url = await uploadToLitterbox(file, safeExpiry);
    return { url, provider: 'Litterbox', expiry: safeExpiry };
  } catch (err) {
    errors.push(`Litterbox: ${err.message}`);
  }

  // 3. Fallback: direct browser upload to tmpfiles.org
  try {
    onProgress?.('Trying direct upload to tmpfiles.org...');
    const url = await uploadToTmpfiles(file);
    return { url, provider: 'tmpfiles.org', expiry: '1h' };
  } catch (err) {
    errors.push(`tmpfiles.org: ${err.message}`);
  }

  throw new Error(
    `Could not auto-stage image (${errors.join(' · ')}). Run "node server.js" to avoid browser CORS blocks, or load the bundled extension/ helper.`
  );
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadToLitterbox(file, expiry) {
  const form = new FormData();
  form.append('reqtype', 'fileupload');
  form.append('time', expiry);
  form.append('fileToUpload', file, file.name || 'image.png');

  const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = (await res.text()).trim();
  if (!/^https?:\/\//i.test(text)) {
    throw new Error('Unexpected response');
  }
  return text;
}

async function uploadToTmpfiles(file) {
  const form = new FormData();
  form.append('file', file, file.name || 'image.png');

  const res = await fetch('https://tmpfiles.org/api/v1/upload', {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const pageUrl = json?.data?.url;
  if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) {
    throw new Error('No URL returned');
  }
  return pageUrl
    .replace(/^http:\/\//i, 'https://')
    .replace('tmpfiles.org/', 'tmpfiles.org/dl/');
}
