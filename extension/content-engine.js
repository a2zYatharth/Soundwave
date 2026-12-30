/**
 * SoundWave Helper — Engine Auto-Upload Script
 * Runs ONLY when a tab was explicitly opened from SoundWave with a pending image.
 * Converts the stored Data URL back into a File, attaches it to the engine's
 * <input type="file"> via DataTransfer, and dispatches input/change events.
 */

(async function () {
  let pending;
  try {
    const res = await chrome.runtime.sendMessage({ type: 'SOUNDWAVE_GET_PENDING_IMAGE' });
    pending = res?.payload;
  } catch {
    return;
  }
  if (!pending?.image?.dataUrl) return;

  const { engineId, image } = pending;
  const file = dataUrlToFile(image.dataUrl, image.name || 'soundwave-image.png', image.type);
  showBadge('SoundWave: Attaching image…');

  // Engine-specific upload trigger hints (reveals hidden file input when needed)
  const TRIGGER_SELECTORS = {
    'google-lens': ['[aria-label*="Search by image" i]', 'div[role="button"][aria-label*="image" i]'],
    'bing-visual': ['#sb_sbi', '[aria-label*="visual search" i]', '[title*="Search using an image" i]'],
    'yandex-images': ['.input__cbir-button', '[aria-label*="Search by image" i]', 'button[aria-label*="image" i]'],
    'baidu-images': ['.soutu-btn', '.upload-pic'],
    'sogou-images': ['.camera-ico', '[class*="upload"]'],
    'pinterest-visual': ['[data-test-id="visual-search-button"]', 'button[aria-label*="image" i]'],
  };

  // Try immediately, then click upload trigger if needed, and poll briefly for dynamic SPAs
  let attached = attachToFileInput(file);
  if (!attached) {
    tryClickTrigger(TRIGGER_SELECTORS[engineId] || []);
    attached = await waitAndAttach(file, 9000);
  }

  if (attached) {
    showBadge('SoundWave: Image attached!', '#188038');
    trySubmitFallback(attached);
  } else {
    showBadge('SoundWave: Drop or Ctrl+V image here', '#b06000', 6000);
  }
})();

function attachToFileInput(file) {
  const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
  if (!inputs.length) return null;

  // Prefer image-accepting inputs
  const target =
    inputs.find((i) => (i.getAttribute('accept') || '').includes('image')) || inputs[0];

  try {
    const dt = new DataTransfer();
    dt.items.add(file);
    target.files = dt.files;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    return target;
  } catch {
    return null;
  }
}

function tryClickTrigger(selectors) {
  for (const sel of selectors) {
    const btn = document.querySelector(sel);
    if (btn) {
      btn.click();
      return true;
    }
  }
  return false;
}

function waitAndAttach(file, timeoutMs) {
  return new Promise((resolve) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const hit = attachToFileInput(file);
      if (hit) {
        clearInterval(timer);
        resolve(hit);
        return;
      }
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        resolve(null);
      }
    }, 350);
  });
}

function trySubmitFallback(inputEl) {
  // For classic form-based engines (e.g. SauceNAO, IQDB, Ascii2d), submit after short delay
  const form = inputEl.closest('form');
  if (!form) return;
  const host = location.hostname;
  if (
    host.includes('saucenao.com') ||
    host.includes('iqdb.org') ||
    host.includes('ascii2d.net')
  ) {
    setTimeout(() => {
      try {
        form.requestSubmit ? form.requestSubmit() : form.submit();
      } catch {
        // leave ready for manual click if site intercepts
      }
    }, 400);
  }
}

function dataUrlToFile(dataUrl, filename, fallbackType) {
  const [header, b64] = dataUrl.split(',');
  const mime = (header.match(/data:(.*?);/) || [])[1] || fallbackType || 'image/png';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

function showBadge(text, bg = '#1a73e8', hideAfterMs = 3500) {
  const existing = document.getElementById('soundwave-helper-badge');
  if (existing) existing.remove();
  const div = document.createElement('div');
  div.id = 'soundwave-helper-badge';
  div.textContent = text;
  Object.assign(div.style, {
    position: 'fixed',
    bottom: '18px',
    right: '18px',
    zIndex: '2147483647',
    background: bg,
    color: '#fff',
    padding: '9px 14px',
    borderRadius: '999px',
    fontSize: '13px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontWeight: '500',
    boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
    pointerEvents: 'none',
  });
  document.documentElement.appendChild(div);
  setTimeout(() => div.remove(), hideAfterMs);
}
