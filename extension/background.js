/**
 * SoundWave Helper — Background Service Worker (Manifest V3)
 * Stores the active image temporarily in chrome.storage.session and maps
 * opened engine tabs so content-engine.js can auto-attach the image.
 */

const PENDING_TABS_KEY = 'soundwave_pending_tabs';
const ACTIVE_IMAGE_KEY = 'soundwave_active_image';
const PENDING_SCREENSHOT_KEY = 'soundwave_pending_screenshot';
const SOUNDWAVE_DEFAULT_URL = 'https://soundwave-k5tw.onrender.com/';

let frozenCapture = null;

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'capture-to-soundwave') return;
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab?.id) return;

    // Capture IMMEDIATELY inside onCommand while activeTab permission is guaranteed active
    const fullDataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, {
      format: 'png',
    });
    frozenCapture = {
      tabId: activeTab.id,
      windowId: activeTab.windowId,
      url: activeTab.url || '',
      dataUrl: fullDataUrl,
      capturedAt: Date.now(),
    };

    // Inject the drag-to-select area overlay into the active tab
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ['content-crop.js'],
    });
  } catch (err) {
    console.error('[SoundWave] Could not start capture:', err);
  }
});

async function captureAndSendCrop(tab, rect) {
  let fullDataUrl =
    frozenCapture && frozenCapture.tabId === tab.id ? frozenCapture.dataUrl : null;
  frozenCapture = null;

  if (!fullDataUrl) {
    fullDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: 'png',
    });
  }

  const croppedDataUrl = await cropDataUrl(fullDataUrl, rect);
  const payload = {
    dataUrl: croppedDataUrl,
    name: `soundwave-capture-${Date.now()}.png`,
    type: 'image/png',
    sourceUrl: tab.url || '',
    capturedAt: Date.now(),
  };

  await chrome.storage.session.set({
    [ACTIVE_IMAGE_KEY]: payload,
    [PENDING_SCREENSHOT_KEY]: payload,
  });

  const existingTabs = await chrome.tabs.query({
    url: [
      'https://soundwave-k5tw.onrender.com/*',
      'http://localhost:8080/*',
      'http://127.0.0.1:8080/*',
      'http://localhost/*',
      'http://127.0.0.1/*',
    ],
  });

  if (existingTabs.length > 0) {
    const targetTab = existingTabs[0];
    await chrome.tabs.update(targetTab.id, { active: true });
    await chrome.windows.update(targetTab.windowId, { focused: true });
    try {
      await chrome.tabs.sendMessage(targetTab.id, {
        type: 'SOUNDWAVE_PUSH_SCREENSHOT',
        payload,
      });
      await chrome.storage.session.remove(PENDING_SCREENSHOT_KEY);
    } catch {
      // Tab may still be loading; content-bridge will pull from session storage
    }
  } else {
    await chrome.tabs.create({ url: SOUNDWAVE_DEFAULT_URL, active: true });
  }
}

async function cropDataUrl(dataUrl, rect) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);

  const dpr = rect.devicePixelRatio || 1;
  const sx = Math.max(0, Math.round(rect.x * dpr));
  const sy = Math.max(0, Math.round(rect.y * dpr));
  const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(rect.width * dpr)));
  const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(rect.height * dpr)));

  const canvas = new OffscreenCanvas(sw, sh);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
  bitmap.close();

  const outBlob = await canvas.convertToBlob({ type: 'image/png' });
  const arr = new Uint8Array(await outBlob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return `data:image/png;base64,${btoa(bin)}`;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'SOUNDWAVE_SET_IMAGE') {
    chrome.storage.session
      .set({ [ACTIVE_IMAGE_KEY]: msg.payload })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg?.type === 'SOUNDWAVE_OPEN_TABS') {
    handleOpenTabs(msg.items || [], msg.image)
      .then((count) => sendResponse({ ok: true, count }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg?.type === 'SOUNDWAVE_CROP_RECT' && sender.tab && msg.rect) {
    captureAndSendCrop(sender.tab, msg.rect)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => {
        console.error('[SoundWave] Crop failed:', err);
        sendResponse({ ok: false, error: err.message });
      });
    return true;
  }

  if (msg?.type === 'SOUNDWAVE_GET_PENDING_IMAGE') {
    const tabId = sender.tab?.id;
    getPendingImageForTab(tabId)
      .then((payload) => sendResponse({ ok: true, payload }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg?.type === 'SOUNDWAVE_GET_PENDING_SCREENSHOT') {
    chrome.storage.session
      .get(PENDING_SCREENSHOT_KEY)
      .then(async (store) => {
        const payload = store[PENDING_SCREENSHOT_KEY] || null;
        if (payload) await chrome.storage.session.remove(PENDING_SCREENSHOT_KEY);
        sendResponse({ ok: true, payload });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});

async function handleOpenTabs(items, imagePayload) {
  if (imagePayload) {
    await chrome.storage.session.set({ [ACTIVE_IMAGE_KEY]: imagePayload });
  }
  const store = await chrome.storage.session.get(PENDING_TABS_KEY);
  const pending = store[PENDING_TABS_KEY] || {};
  let count = 0;

  for (const item of items) {
    if (!item?.url) continue;
    const tab = await chrome.tabs.create({ url: item.url, active: count === 0 });
    if (tab?.id && item.needsAutoUpload) {
      pending[String(tab.id)] = {
        engineId: item.engineId,
        createdAt: Date.now(),
      };
    }
    count++;
  }

  await chrome.storage.session.set({ [PENDING_TABS_KEY]: pending });
  return count;
}

async function getPendingImageForTab(tabId) {
  if (!tabId) return null;
  const store = await chrome.storage.session.get([PENDING_TABS_KEY, ACTIVE_IMAGE_KEY]);
  const pending = store[PENDING_TABS_KEY] || {};
  const meta = pending[String(tabId)];
  if (!meta) return null;

  // Expire pending instruction after 90 seconds so future unrelated visits stay clean
  if (Date.now() - meta.createdAt > 90_000) {
    delete pending[String(tabId)];
    await chrome.storage.session.set({ [PENDING_TABS_KEY]: pending });
    return null;
  }

  delete pending[String(tabId)];
  await chrome.storage.session.set({ [PENDING_TABS_KEY]: pending });

  return {
    engineId: meta.engineId,
    image: store[ACTIVE_IMAGE_KEY] || null,
  };
}
