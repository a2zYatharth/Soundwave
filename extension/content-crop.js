/**
 * SoundWave Helper — Area Selection Overlay
 * Injected on-demand when user presses Alt+Shift+S.
 * Lets the user drag a box over a specific region of the page,
 * removes the overlay cleanly, then asks background.js to capture & crop it.
 */

(function () {
  const OVERLAY_ID = 'soundwave-crop-overlay';
  const existing = document.getElementById(OVERLAY_ID);
  if (existing) {
    existing.remove();
    return;
  }

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    cursor: 'crosshair',
    userSelect: 'none',
    background: 'rgba(0, 0, 0, 0.35)',
  });

  const hint = document.createElement('div');
  hint.textContent = 'SoundWave: Drag to select area · Esc to cancel';
  Object.assign(hint.style, {
    position: 'fixed',
    top: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(32, 33, 36, 0.92)',
    color: '#fff',
    padding: '8px 16px',
    borderRadius: '999px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '13px',
    fontWeight: '500',
    boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
    pointerEvents: 'none',
  });
  overlay.appendChild(hint);

  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    border: '2px solid #4285f4',
    background: 'transparent',
    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
    display: 'none',
    pointerEvents: 'none',
  });
  overlay.appendChild(box);

  const sizeLabel = document.createElement('div');
  Object.assign(sizeLabel.style, {
    position: 'fixed',
    background: '#1a73e8',
    color: '#fff',
    padding: '2px 7px',
    borderRadius: '4px',
    fontSize: '11px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    display: 'none',
    pointerEvents: 'none',
  });
  overlay.appendChild(sizeLabel);

  let startX = 0;
  let startY = 0;
  let dragging = false;

  function cleanup() {
    window.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    }
  }

  function getRect(x1, y1, x2, y2) {
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);
    return { left, top, width, height };
  }

  overlay.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return cleanup();
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    overlay.style.background = 'transparent';
    box.style.display = 'block';
    box.style.left = `${startX}px`;
    box.style.top = `${startY}px`;
    box.style.width = '0px';
    box.style.height = '0px';
    sizeLabel.style.display = 'block';
  });

  overlay.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const r = getRect(startX, startY, e.clientX, e.clientY);
    box.style.left = `${r.left}px`;
    box.style.top = `${r.top}px`;
    box.style.width = `${r.width}px`;
    box.style.height = `${r.height}px`;
    sizeLabel.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`;
    sizeLabel.style.left = `${Math.min(window.innerWidth - 90, r.left)}px`;
    sizeLabel.style.top = `${Math.max(8, r.top - 22)}px`;
  });

  overlay.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    const r = getRect(startX, startY, e.clientX, e.clientY);
    cleanup();

    if (r.width < 10 || r.height < 10) return;

    // Wait 2 frames so the overlay is completely removed before captureVisibleTab runs
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        chrome.runtime.sendMessage({
          type: 'SOUNDWAVE_CROP_RECT',
          rect: {
            x: r.left,
            y: r.top,
            width: r.width,
            height: r.height,
            devicePixelRatio: window.devicePixelRatio || 1,
          },
        });
      });
    });
  });

  overlay.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cleanup();
  });

  window.addEventListener('keydown', onKeyDown, true);
  document.documentElement.appendChild(overlay);
})();
