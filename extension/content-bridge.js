/**
 * SoundWave Helper — Bridge script running on SoundWave pages.
 * Announces extension presence and forwards open/auto-upload requests to background.js.
 */

const EXT_FLAG = 'soundwave-extension-installed';

function announce(pullShot = false) {
  document.documentElement?.setAttribute(EXT_FLAG, 'true');
  window.postMessage({ type: 'SOUNDWAVE_EXT_READY', version: '1.0.0' }, '*');
  if (pullShot) pullPendingScreenshot();
}

function pullPendingScreenshot() {
  try {
    chrome.runtime.sendMessage({ type: 'SOUNDWAVE_GET_PENDING_SCREENSHOT' }, (res) => {
      if (res?.ok && res.payload?.dataUrl) {
        window.postMessage(
          { type: 'SOUNDWAVE_INCOMING_SCREENSHOT', payload: res.payload },
          '*'
        );
      }
    });
  } catch {
    // ignore if extension context invalidated
  }
}

announce(false);
document.addEventListener('DOMContentLoaded', () => announce(false));

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'SOUNDWAVE_PUSH_SCREENSHOT' && msg.payload?.dataUrl) {
    window.postMessage(
      { type: 'SOUNDWAVE_INCOMING_SCREENSHOT', payload: msg.payload },
      '*'
    );
  }
});

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'SOUNDWAVE_PING') {
    announce(true);
    return;
  }

  if (msg.type === 'SOUNDWAVE_SET_IMAGE' || msg.type === 'SOUNDWAVE_OPEN_TABS') {
    chrome.runtime.sendMessage(msg, (response) => {
      window.postMessage(
        {
          type: 'SOUNDWAVE_EXT_ACK',
          requestId: msg.requestId || null,
          response: response || { ok: false },
        },
        '*'
      );
    });
  }
});
