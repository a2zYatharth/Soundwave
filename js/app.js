import {
  CATEGORY_LABELS,
  ENGINES,
  getEnginesByFilter,
  getEngineLaunchUrl,
  isValidHttpUrl,
} from './engines.js';
import { uploadTempImage } from './uploader.js';
import {
  analyzeImageFile,
  computeVisualSignatureFromFile,
  formatBytes,
} from './intel.js';
import { canonicalizeUrl, compareSignatures } from './verifier.js';
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  getStoredTheme,
  setStoredTheme,
} from './storage.js';

const state = {
  view: 'home', // 'home' | 'results'
  activeTab: 'all', // 'all' | 'general' | 'archives' | 'specialized' | 'intel' | 'verifier'
  targetUrl: '',
  targetFile: null,
  intel: null,
  candidates: [], // image & url candidates for verifier
  extensionReady: false,
  stageStatus: 'idle', // 'idle' | 'uploading' | 'ready' | 'error'
  stageInfo: null, // { provider, expiry, error }
};

const AUTO_UPLOAD_ENGINES = new Set([
  'google-lens',
  'bing-visual',
  'yandex-images',
  'tineye',
  'baidu-images',
  'sogou-images',
  'pinterest-visual',
  'saucenao',
  'iqdb',
  'ascii2d',
  'tracemoe',
  'lenso',
  'copyseeker',
]);

const el = {};

function cacheElements() {
  const ids = [
    'app',
    'themeToggleHome',
    'themeToggleResults',
    'logoHomeBtn',
    'homeSearchForm',
    'homeUrlInput',
    'homeUploadBtn',
    'homeSearchBtn',
    'homeUploadActionBtn',
    'homeSpecializedBtn',
    'recentSection',
    'recentChips',
    'clearHistoryBtn',
    'resultsSearchForm',
    'resultsUrlInput',
    'resultsUploadBtn',
    'resultsThumbWrap',
    'resultsThumb',
    'clearTargetBtn',
    'filterBar',
    'countAll',
    'countGeneral',
    'countArchives',
    'countSpecialized',
    'countCandidates',
    'enginesPanel',
    'intelPanel',
    'verifierPanel',
    'resultsStats',
    'filterModeNote',
    'openAllFilterBtn',
    'openAllFilterLabel',
    'copyImageBtn',
    'copyUrlBtn',
    'jumpVerifierBtn',
    'localFileBanner',
    'stageStatusText',
    'stageExpirySelect',
    'stageUploadBtn',
    'autoStageToggle',
    'extStatusPill',
    'engineResultsList',
    'intelContent',
    'candidateDropZone',
    'candidateFileInput',
    'candidateUrlForm',
    'candidateUrlsInput',
    'candidateEngineSelect',
    'exportReportBtn',
    'clearCandidatesBtn',
    'verifierSummary',
    'verifierList',
    'kpEmpty',
    'kpImage',
    'kpUploadBtn',
    'kpTitle',
    'kpSubtitle',
    'kpChips',
    'kpMeta',
    'kpSwatches',
    'kpIntelBtn',
    'kpVerifierBtn',
    'targetFileInput',
    'dragOverlay',
    'toast',
  ];
  for (const id of ids) el[id] = document.getElementById(id);
}

function init() {
  cacheElements();
  applyTheme(getStoredTheme());
  populateFilterCounts();
  populateEngineSelect();
  renderRecentSearches();
  bindEvents();
  detectExtensionBridge();
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}

function detectExtensionBridge() {
  const markReady = () => {
    if (state.extensionReady) return;
    state.extensionReady = true;
    if (el.extStatusPill) el.extStatusPill.hidden = false;
    if (state.view === 'results') renderEngineList();
    showToast('SoundWave Extension connected — full auto-upload active!');
  };

  if (document.documentElement.getAttribute('soundwave-extension-installed') === 'true') {
    markReady();
  }
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type === 'SOUNDWAVE_EXT_READY') markReady();
    if (event.data?.type === 'SOUNDWAVE_INCOMING_SCREENSHOT' && event.data.payload?.dataUrl) {
      handleIncomingScreenshot(event.data.payload);
    }
  });
  window.postMessage({ type: 'SOUNDWAVE_PING' }, '*');
}

async function handleIncomingScreenshot(payload) {
  try {
    const res = await fetch(payload.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], payload.name || `soundwave-capture-${Date.now()}.png`, {
      type: payload.type || 'image/png',
    });
    showToast('Screenshot captured — opening results in SoundWave…');
    await handleTargetFile(file);
  } catch (err) {
    console.error('[SoundWave] Failed to load incoming screenshot:', err);
    showToast('Could not load screenshot from extension');
  }
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  setStoredTheme(theme);
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}

/* ---------- Events ---------- */

function bindEvents() {
  el.themeToggleHome.addEventListener('click', toggleTheme);
  el.themeToggleResults.addEventListener('click', toggleTheme);

  el.logoHomeBtn.addEventListener('click', () => switchView('home'));

  // Home actions
  el.homeSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitUrlSearch(el.homeUrlInput.value, 'all');
  });
  el.homeSearchBtn.addEventListener('click', () => {
    submitUrlSearch(el.homeUrlInput.value, 'all');
  });
  el.homeSpecializedBtn.addEventListener('click', () => {
    submitUrlSearch(el.homeUrlInput.value, 'specialized');
  });
  el.homeUploadBtn.addEventListener('click', () => el.targetFileInput.click());
  el.homeUploadActionBtn.addEventListener('click', () => el.targetFileInput.click());
  el.clearHistoryBtn.addEventListener('click', () => {
    clearRecentSearches();
    renderRecentSearches();
  });

  // Results header actions
  el.resultsSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = el.resultsUrlInput.value.trim();
    if (isValidHttpUrl(val)) {
      state.targetUrl = val;
      el.copyUrlBtn.hidden = false;
      addRecentSearch({ type: 'url', label: shortUrlLabel(val), url: val });
      renderRecentSearches();
      renderAll();
      showToast('Updated image URL — direct links ready');
    } else if (!val && state.targetFile) {
      renderAll();
    } else {
      showToast('Enter a valid http(s) image URL or upload a file');
    }
  });
  el.resultsUploadBtn.addEventListener('click', () => el.targetFileInput.click());
  el.kpUploadBtn.addEventListener('click', () => el.targetFileInput.click());
  el.clearTargetBtn.addEventListener('click', clearTarget);

  // File input for target image
  el.targetFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) await handleTargetFile(file);
    e.target.value = '';
  });

  // Filter tabs
  el.filterBar.querySelectorAll('.filter-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.tab);
    });
  });

  // Toolbar buttons
  el.openAllFilterBtn.addEventListener('click', openAllInCurrentFilter);
  el.stageUploadBtn.addEventListener('click', () => {
    if (state.targetFile) stageCurrentFile();
  });
  el.copyImageBtn.addEventListener('click', copyTargetImageToClipboard);
  el.copyUrlBtn.addEventListener('click', () => {
    if (state.targetUrl) copyText(state.targetUrl, 'Image URL copied');
  });
  el.jumpVerifierBtn.addEventListener('click', () => setActiveTab('verifier'));
  el.kpIntelBtn.addEventListener('click', () => setActiveTab('intel'));
  el.kpVerifierBtn.addEventListener('click', () => setActiveTab('verifier'));

  // Verifier controls
  el.candidateDropZone.addEventListener('click', () => el.candidateFileInput.click());
  el.candidateDropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el.candidateFileInput.click();
    }
  });
  el.candidateFileInput.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    if (files.length) await addCandidateFiles(files);
    e.target.value = '';
  });

  el.candidateDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.candidateDropZone.classList.add('drag-over');
  });
  el.candidateDropZone.addEventListener('dragleave', () => {
    el.candidateDropZone.classList.remove('drag-over');
  });
  el.candidateDropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    el.candidateDropZone.classList.remove('drag-over');
    el.dragOverlay.hidden = true;
    const files = [...(e.dataTransfer?.files || [])].filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length) await addCandidateFiles(files);
  });

  el.candidateUrlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    addCandidateUrls(el.candidateUrlsInput.value, el.candidateEngineSelect.value);
    el.candidateUrlsInput.value = '';
  });

  el.exportReportBtn.addEventListener('click', exportVerifierReport);
  el.clearCandidatesBtn.addEventListener('click', () => {
    state.candidates = [];
    renderVerifier();
    updateCandidateBadge();
    showToast('Cleared verifier candidates');
  });

  // Global drag-and-drop for target image
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth++;
    el.dragOverlay.hidden = false;
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) el.dragOverlay.hidden = true;
  });
  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('drop', async (e) => {
    dragDepth = 0;
    el.dragOverlay.hidden = true;
    const file = [...(e.dataTransfer?.files || [])].find((f) =>
      f.type.startsWith('image/')
    );
    if (!file) return;
    e.preventDefault();
    if (state.view === 'results' && state.activeTab === 'verifier' && state.intel) {
      await addCandidateFiles([file]);
    } else {
      await handleTargetFile(file);
    }
  });

  // Global paste (Ctrl+V) for images
  window.addEventListener('paste', async (e) => {
    const items = [...(e.clipboardData?.items || [])];
    const imageItem = items.find((it) => it.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    if (state.view === 'results' && state.activeTab === 'verifier' && state.intel) {
      await addCandidateFiles([file]);
    } else {
      await handleTargetFile(file);
    }
  });
}

/* ---------- Navigation & State ---------- */

function switchView(view) {
  state.view = view;
  el.app.classList.toggle('view-home', view === 'home');
  el.app.classList.toggle('view-results', view === 'results');
  if (view === 'results') renderAll();
}

function setActiveTab(tab) {
  state.activeTab = tab;
  el.filterBar.querySelectorAll('.filter-tab').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const isEngineTab = ['all', 'general', 'archives', 'specialized'].includes(tab);
  el.enginesPanel.hidden = !isEngineTab;
  el.intelPanel.hidden = tab !== 'intel';
  el.verifierPanel.hidden = tab !== 'verifier';

  if (isEngineTab) renderEngineList();
  if (tab === 'intel') renderIntelPanel();
  if (tab === 'verifier') renderVerifier();
}

function submitUrlSearch(raw, tab = 'all') {
  const val = (raw || '').trim();
  if (val && isValidHttpUrl(val)) {
    state.targetUrl = val;
    el.resultsUrlInput.value = val;
    addRecentSearch({ type: 'url', label: shortUrlLabel(val), url: val });
    renderRecentSearches();
  } else if (val && !isValidHttpUrl(val)) {
    showToast('Tip: paste a full http(s) URL, or upload an image file');
  }
  state.activeTab = tab;
  switchView('results');
  setActiveTab(tab);
}

async function handleTargetFile(file) {
  try {
    showToast('Analyzing image locally...');
    const intel = await analyzeImageFile(file);
    state.targetFile = file;
    state.intel = intel;
    state.stageStatus = 'idle';
    state.stageInfo = null;
    state.targetUrl = isValidHttpUrl(el.resultsUrlInput.value)
      ? el.resultsUrlInput.value.trim()
      : '';
    addRecentSearch({
      type: 'file',
      label: file.name,
      meta: `${intel.width}×${intel.height}`,
    });
    renderRecentSearches();

    // Send image to companion extension if installed
    if (state.extensionReady) {
      window.postMessage(
        {
          type: 'SOUNDWAVE_SET_IMAGE',
          payload: {
            dataUrl: intel.dataUrl,
            name: file.name,
            type: file.type || 'image/png',
          },
        },
        '*'
      );
    }

    // Re-score any existing candidate images against the new target
    for (const c of state.candidates) {
      if (c.kind === 'image') {
        c.comparison = compareSignatures(intel, c.signature);
      }
    }

    switchView('results');
    setActiveTab(
      ['intel', 'verifier'].includes(state.activeTab) ? state.activeTab : 'all'
    );

    if (el.autoStageToggle?.checked && !isValidHttpUrl(state.targetUrl)) {
      await stageCurrentFile();
    } else {
      showToast(`Ready — ${intel.width}×${intel.height} analyzed locally`);
    }
  } catch (err) {
    console.error(err);
    showToast('Could not read that image file');
  }
}

async function stageCurrentFile() {
  if (!state.targetFile) return;
  const expiry = el.stageExpirySelect?.value || '1h';
  state.stageStatus = 'uploading';
  state.stageInfo = null;
  renderStageBanner();

  try {
    const result = await uploadTempImage(state.targetFile, expiry, (msg) => {
      if (el.stageStatusText) el.stageStatusText.textContent = msg;
    });
    state.targetUrl = result.url;
    el.resultsUrlInput.value = result.url;
    state.stageStatus = 'ready';
    state.stageInfo = { provider: result.provider, expiry: result.expiry };
    renderAll();
    showToast('Temporary URL ready — engines now open straight to results!');
  } catch (err) {
    state.stageStatus = 'error';
    state.stageInfo = { error: err.message };
    renderStageBanner();
    showToast('Temp upload blocked — use Extension or paste a public URL');
  }
}

function clearTarget() {
  state.targetFile = null;
  state.targetUrl = '';
  state.intel = null;
  state.stageStatus = 'idle';
  state.stageInfo = null;
  el.resultsUrlInput.value = '';
  el.homeUrlInput.value = '';
  renderAll();
  showToast('Target image cleared');
}

/* ---------- Rendering ---------- */

function populateFilterCounts() {
  el.countAll.textContent = getEnginesByFilter('all').length;
  el.countGeneral.textContent = getEnginesByFilter('general').length;
  el.countArchives.textContent = getEnginesByFilter('archives').length;
  el.countSpecialized.textContent = getEnginesByFilter('specialized').length;
}

function populateEngineSelect() {
  el.candidateEngineSelect.innerHTML = ENGINES.map(
    (e) => `<option value="${escapeHtml(e.name)}">${escapeHtml(e.name)}</option>`
  ).join('');
  el.candidateEngineSelect.insertAdjacentHTML(
    'beforeend',
    '<option value="Manual / Other">Manual / Other</option>'
  );
}

function renderRecentSearches() {
  const list = getRecentSearches();
  if (!list.length) {
    el.recentSection.hidden = true;
    return;
  }
  el.recentSection.hidden = false;
  el.recentChips.innerHTML = list
    .map(
      (item, idx) =>
        `<button type="button" class="recent-chip" data-idx="${idx}" title="${escapeHtml(item.url || item.label)}">
          ${item.type === 'url' ? '🔗' : '🖼️'} ${escapeHtml(item.label)}
        </button>`
    )
    .join('');
  el.recentChips.querySelectorAll('.recent-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = list[Number(btn.dataset.idx)];
      if (!entry) return;
      if (entry.type === 'url' && entry.url) {
        el.homeUrlInput.value = entry.url;
        submitUrlSearch(entry.url, 'all');
      } else {
        el.targetFileInput.click();
      }
    });
  });
}

function renderAll() {
  // Header thumbnail chip
  const hasPreview = Boolean(state.intel?.dataUrl || isValidHttpUrl(state.targetUrl));
  el.resultsThumbWrap.hidden = !hasPreview;
  if (hasPreview) {
    el.resultsThumb.src = state.intel?.dataUrl || state.targetUrl;
  }
  el.copyImageBtn.hidden = !state.targetFile;
  el.copyUrlBtn.hidden = !isValidHttpUrl(state.targetUrl);
  renderStageBanner();

  renderEngineList();
  renderKnowledgePanel();
  if (state.activeTab === 'intel') renderIntelPanel();
  if (state.activeTab === 'verifier') renderVerifier();
}

function renderStageBanner() {
  if (!state.targetFile) {
    el.localFileBanner.hidden = true;
    return;
  }
  el.localFileBanner.hidden = false;
  el.localFileBanner.classList.remove('is-ready', 'is-error');

  if (state.stageStatus === 'uploading') {
    el.stageUploadBtn.disabled = true;
    el.stageUploadBtn.textContent = 'Staging…';
    el.stageStatusText.innerHTML =
      '<strong>Staging image…</strong> Creating a temporary expiring URL so engines open straight to results.';
  } else if (state.stageStatus === 'ready' && isValidHttpUrl(state.targetUrl)) {
    el.localFileBanner.classList.add('is-ready');
    el.stageUploadBtn.disabled = false;
    el.stageUploadBtn.textContent = 'Re-stage';
    const prov = escapeHtml(state.stageInfo?.provider || 'temp host');
    const exp = escapeHtml(state.stageInfo?.expiry || '1h');
    const expNote = exp === 'direct CDN' ? 'direct image CDN' : `auto-expires in ${exp}`;
    el.stageStatusText.innerHTML = `<strong>Direct-to-results ready!</strong> Staged on ${prov} (${expNote}). URL-capable engines will open straight on search results.`;
  } else if (state.stageStatus === 'error') {
    el.localFileBanner.classList.add('is-error');
    el.stageUploadBtn.disabled = false;
    el.stageUploadBtn.textContent = 'Retry Auto-Stage';
    el.stageStatusText.innerHTML = `<strong>Auto-stage blocked:</strong> ${escapeHtml(
      state.stageInfo?.error || 'Could not reach temp host.'
    )}`;
  } else {
    el.stageUploadBtn.disabled = false;
    el.stageUploadBtn.textContent = 'Auto-Stage Now';
    el.stageStatusText.innerHTML = state.extensionReady
      ? '<strong>Extension ready:</strong> Click any engine (or <em>Open all</em>) to auto-upload directly into each tab — or auto-stage a temp URL for direct links.'
      : '<strong>Auto-stage ready:</strong> Click <em>Auto-Stage Now</em> for a temporary expiring URL so engines open straight to results without re-uploading.';
  }
}

function renderEngineList() {
  const filter = ['all', 'general', 'archives', 'specialized'].includes(state.activeTab)
    ? state.activeTab
    : 'all';
  const engines = getEnginesByFilter(filter);
  const hasUrl = isValidHttpUrl(state.targetUrl);
  const directCount = engines.filter((e) => e.supportsDirectUrl).length;

  el.resultsStats.textContent = `Showing ${engines.length} engines in ${CATEGORY_LABELS[filter]} · Zero API cost · No login required`;
  el.filterModeNote.textContent = hasUrl
    ? `${directCount} support direct URL search`
    : state.targetFile
    ? 'Local file ready for paste/upload'
    : 'Tip: paste a URL or upload an image';

  el.openAllFilterLabel.textContent = `Open all in ${CATEGORY_LABELS[filter]} (${engines.length})`;

  el.engineResultsList.innerHTML = engines
    .map((eng) => {
      const launchUrl = getEngineLaunchUrl(eng, state.targetUrl);
      const isDirect = hasUrl && eng.supportsDirectUrl;
      const canExtUpload =
        state.extensionReady && Boolean(state.intel?.dataUrl) && AUTO_UPLOAD_ENGINES.has(eng.id);
      const catLabel = CATEGORY_LABELS[eng.category] || eng.category;
      const catClass =
        eng.category === 'specialized'
          ? 'cat-specialized'
          : eng.category === 'archives'
          ? 'cat-archives'
          : '';

      return `
        <article class="serp-card">
          <div class="serp-site-row">
            <span class="serp-favicon" style="background:${eng.color}">${escapeHtml(eng.badge)}</span>
            <div class="serp-site-meta">
              <span class="serp-site-name">${escapeHtml(eng.name)}</span>
              <span class="serp-cite">${escapeHtml(eng.domain)}</span>
            </div>
          </div>
          <div class="serp-title-row">
            <a class="serp-title" href="${escapeHtml(launchUrl)}" data-engine-id="${escapeHtml(eng.id)}" target="_blank" rel="noopener noreferrer">
              ${escapeHtml(eng.name)} — ${escapeHtml(eng.bestFor)}
            </a>
            <a class="serp-open-btn" href="${escapeHtml(launchUrl)}" data-engine-id="${escapeHtml(eng.id)}" target="_blank" rel="noopener noreferrer">
              ${isDirect ? 'Results ↗' : canExtUpload ? 'Auto-Upload ↗' : 'Open ↗'}
            </a>
          </div>
          <p class="serp-snippet">${escapeHtml(eng.description)}</p>
          <div class="serp-badges">
            <span class="pill-tag ${catClass}">${escapeHtml(catLabel)}</span>
            ${
              isDirect
                ? '<span class="pill-tag direct">Direct to results</span>'
                : canExtUpload
                ? '<span class="pill-tag ext-ready">Auto-upload via Extension</span>'
                : '<span class="pill-tag manual">Needs temp URL or Extension</span>'
            }
          </div>
        </article>
      `;
    })
    .join('');

  // When companion extension is connected and we have a local image without a direct URL,
  // route clicks through the extension so it auto-attaches the file in the opened tab.
  if (state.extensionReady && state.intel?.dataUrl) {
    el.engineResultsList.querySelectorAll('[data-engine-id]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const eng = engines.find((x) => x.id === link.dataset.engineId);
        if (!eng) return;
        const isDirect = isValidHttpUrl(state.targetUrl) && eng.supportsDirectUrl;
        if (!isDirect && AUTO_UPLOAD_ENGINES.has(eng.id)) {
          e.preventDefault();
          openViaExtension([eng]);
        }
      });
    });
  }
}

function renderKnowledgePanel() {
  const hasFile = Boolean(state.intel);
  const hasUrl = isValidHttpUrl(state.targetUrl);

  if (!hasFile && !hasUrl) {
    el.kpEmpty.hidden = false;
    el.kpImage.hidden = true;
    el.kpTitle.textContent = 'SoundWave Workspace';
    el.kpSubtitle.textContent =
      'Browse engines by filter, or load an image to unlock direct URLs, EXIF/GPS, hashes, and exact-match scoring.';
    el.kpChips.innerHTML = '';
    el.kpMeta.innerHTML = '';
    el.kpSwatches.innerHTML = '';
    return;
  }

  el.kpEmpty.hidden = true;
  el.kpImage.hidden = false;
  el.kpImage.src = hasFile ? state.intel.dataUrl : state.targetUrl;

  if (hasFile) {
    const info = state.intel;
    el.kpTitle.textContent = info.name;
    el.kpSubtitle.textContent = `${info.width} × ${info.height} px · ${info.aspectRatio} · ${formatBytes(info.sizeBytes)}`;

    const exifCount = Object.keys(info.exif.fields).length;
    const chips = [];
    chips.push(`<span class="pill-tag">${escapeHtml(info.mimeType.replace('image/', '').toUpperCase())}</span>`);
    if (info.exif.gps) {
      chips.push(
        `<a class="pill-tag direct" href="${escapeHtml(info.exif.gps.mapsUrl)}" target="_blank" rel="noopener noreferrer">GPS found ↗</a>`
      );
    }
    if (exifCount > 0) {
      chips.push(`<span class="pill-tag cat-archives">${exifCount} EXIF tags</span>`);
    }
    if (info.strings.highlights.length > 0) {
      chips.push(
        `<span class="pill-tag cat-specialized">${info.strings.highlights.length} string hints</span>`
      );
    }
    el.kpChips.innerHTML = chips.join('');

    el.kpMeta.innerHTML = `
      <dt>dHash</dt><dd>${escapeHtml(info.dHash)}</dd>
      <dt>aHash</dt><dd>${escapeHtml(info.aHash)}</dd>
      <dt>SHA-256</dt><dd>${escapeHtml(info.sha256.slice(0, 20))}…</dd>
    `;

    el.kpSwatches.innerHTML = info.dominantColors
      .map(
        (c) =>
          `<button type="button" class="swatch" style="background:${c.hex}" title="${c.hex} (${c.pct}%) — click to copy" data-hex="${c.hex}"></button>`
      )
      .join('');
    el.kpSwatches.querySelectorAll('.swatch').forEach((s) => {
      s.addEventListener('click', () => copyText(s.dataset.hex, `Copied ${s.dataset.hex}`));
    });
  } else {
    el.kpTitle.textContent = shortUrlLabel(state.targetUrl);
    el.kpSubtitle.textContent = 'Remote image URL loaded — direct reverse-image links are ready.';
    el.kpChips.innerHTML = '<span class="pill-tag direct">URL Mode</span>';
    el.kpMeta.innerHTML = `<dt>URL</dt><dd>${escapeHtml(state.targetUrl)}</dd>`;
    el.kpSwatches.innerHTML = '';
  }
}

function renderIntelPanel() {
  if (!state.intel) {
    el.intelContent.innerHTML = `
      <div class="intel-card">
        <h3>No local image uploaded yet</h3>
        <p class="serp-snippet">Upload, drop, or paste (<kbd>Ctrl+V</kbd>) an image file to inspect EXIF/GPS metadata, SHA-256/perceptual hashes, dominant colors, and embedded ASCII strings locally.</p>
        <button type="button" class="btn-primary" id="intelUploadTrigger">Upload Image</button>
      </div>
      ${renderPivotSearchCard()}
    `;
    document
      .getElementById('intelUploadTrigger')
      ?.addEventListener('click', () => el.targetFileInput.click());
    bindPivotSearch();
    return;
  }

  const info = state.intel;
  const exifEntries = Object.entries(info.exif.fields);

  const gpsHtml = info.exif.gps
    ? `<dt>Coordinates</dt>
       <dd class="mono">${info.exif.gps.lat}, ${info.exif.gps.lon}
         <a class="copy-inline" href="${escapeHtml(info.exif.gps.mapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
         <a class="copy-inline" href="${escapeHtml(info.exif.gps.osmUrl)}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>
       </dd>`
    : info.exif.gpsNote
    ? `<dt>GPS</dt><dd class="mono">${escapeHtml(info.exif.gpsNote)}</dd>`
    : '<dt>GPS</dt><dd>No GPS coordinates found in EXIF header.</dd>';

  const exifHtml = exifEntries.length
    ? exifEntries
        .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
        .join('')
    : '<dt>EXIF</dt><dd>No standard JPEG EXIF tags detected (may be stripped or PNG/WebP).</dd>';

  const highlightsHtml = info.strings.highlights.length
    ? `<div class="strings-box">${escapeHtml(info.strings.highlights.join('\n'))}</div>`
    : '<p class="serp-snippet">No obvious flag/URL/comment strings matched in header scan.</p>';

  el.intelContent.innerHTML = `
    <div class="intel-card">
      <h3>File &amp; Dimensions</h3>
      <dl class="intel-kv">
        <dt>Filename</dt><dd>${escapeHtml(info.name)}</dd>
        <dt>Type</dt><dd>${escapeHtml(info.mimeType)}</dd>
        <dt>File Size</dt><dd>${formatBytes(info.sizeBytes)} (${info.sizeBytes.toLocaleString()} bytes)</dd>
        <dt>Dimensions</dt><dd>${info.width} × ${info.height} px (${info.aspectRatio})</dd>
      </dl>
    </div>

    <div class="intel-card">
      <h3>EXIF &amp; GPS Metadata</h3>
      <dl class="intel-kv">
        ${gpsHtml}
        ${exifHtml}
      </dl>
    </div>

    <div class="intel-card">
      <h3>Cryptographic &amp; Perceptual Hashes</h3>
      <dl class="intel-kv">
        <dt>SHA-256</dt>
        <dd class="mono">${escapeHtml(info.sha256)} <button type="button" class="copy-inline" data-copy="${escapeHtml(info.sha256)}">Copy</button></dd>
        <dt>SHA-1</dt>
        <dd class="mono">${escapeHtml(info.sha1)} <button type="button" class="copy-inline" data-copy="${escapeHtml(info.sha1)}">Copy</button></dd>
        <dt>dHash (64-bit)</dt>
        <dd class="mono">${escapeHtml(info.dHash)} <button type="button" class="copy-inline" data-copy="${escapeHtml(info.dHash)}">Copy</button></dd>
        <dt>aHash (64-bit)</dt>
        <dd class="mono">${escapeHtml(info.aHash)} <button type="button" class="copy-inline" data-copy="${escapeHtml(info.aHash)}">Copy</button></dd>
      </dl>
    </div>

    <div class="intel-card">
      <h3>RGB &amp; Bit-Plane Splitter (CTF / Stego)</h3>
      <p class="serp-snippet">Extract high-contrast <strong>LSB / bit-plane</strong> frames (black &amp; white, like StegSolve) or full R/G/B channels to reveal hidden text, flags, or QR codes.</p>
      <div class="rgb-actions">
        <label class="inline-label">
          Mode:
          <select id="rgbModeSelect">
            <option value="bit0" selected>LSB (Bit 0) — B&amp;W</option>
            <option value="bit1">Bit 1 — B&amp;W</option>
            <option value="bit2">Bit 2 — B&amp;W</option>
            <option value="bit7">MSB (Bit 7) — B&amp;W</option>
            <option value="gray">Grayscale (Full Channel)</option>
            <option value="color">Color-Tinted (R/G/B)</option>
          </select>
        </label>
        <button type="button" class="btn-secondary btn-sm rgb-btn-r" data-rgb="r">Download R</button>
        <button type="button" class="btn-secondary btn-sm rgb-btn-g" data-rgb="g">Download G</button>
        <button type="button" class="btn-secondary btn-sm rgb-btn-b" data-rgb="b">Download B</button>
        <button type="button" class="btn-primary btn-sm" data-rgb="all">Download All (R, G, B)</button>
      </div>
    </div>

    <div class="intel-card">
      <h3>CTF String &amp; Pattern Hints</h3>
      <p class="serp-snippet">Scanned first ${formatBytes(info.strings.totalScannedBytes)} for flags, URLs, comments, and editor tags.</p>
      ${highlightsHtml}
    </div>

    ${renderPivotSearchCard()}
  `;

  el.intelContent.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.copy, 'Copied hash'));
  });
  el.intelContent.querySelectorAll('[data-rgb]').forEach((btn) => {
    btn.addEventListener('click', () => downloadRgbChannels(btn.dataset.rgb));
  });
  bindPivotSearch();
}

async function downloadRgbChannels(target) {
  if (!state.intel?.dataUrl) {
    return showToast('Upload a local image first');
  }
  const channels = target === 'all' ? ['r', 'g', 'b'] : [target];
  const mode = document.getElementById('rgbModeSelect')?.value || 'bit0';
  const baseName = (state.intel.name || 'image').replace(/\.[^.]+$/, '');
  const bitMatch = mode.match(/^bit(\d)$/);
  const bitIndex = bitMatch ? Number(bitMatch[1]) : null;

  try {
    const img = new Image();
    img.src = state.intel.dataUrl;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
    });

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    srcCtx.drawImage(img, 0, 0);
    const srcData = srcCtx.getImageData(0, 0, w, h).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');

    for (const ch of channels) {
      const chOffset = ch === 'r' ? 0 : ch === 'g' ? 1 : 2;
      const outImg = outCtx.createImageData(w, h);
      const dst = outImg.data;
      for (let i = 0; i < srcData.length; i += 4) {
        const val = srcData[i + chOffset];
        if (bitIndex !== null) {
          const bw = ((val >> bitIndex) & 1) ? 255 : 0;
          dst[i] = bw;
          dst[i + 1] = bw;
          dst[i + 2] = bw;
          dst[i + 3] = 255;
        } else if (mode === 'gray') {
          dst[i] = val;
          dst[i + 1] = val;
          dst[i + 2] = val;
          dst[i + 3] = srcData[i + 3];
        } else {
          dst[i] = ch === 'r' ? val : 0;
          dst[i + 1] = ch === 'g' ? val : 0;
          dst[i + 2] = ch === 'b' ? val : 0;
          dst[i + 3] = srcData[i + 3];
        }
      }
      outCtx.putImageData(outImg, 0, 0);

      const chName = ch === 'r' ? 'red' : ch === 'g' ? 'green' : 'blue';
      const suffix = bitIndex !== null ? `bit${bitIndex}` : mode;
      const blob = await new Promise((res) => outCanvas.toBlob(res, 'image/png'));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}-${chName}-${suffix}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const modeLabel = bitIndex !== null ? `Bit ${bitIndex} (B&W)` : mode === 'gray' ? 'Grayscale' : 'Color-tinted';
    showToast(
      target === 'all'
        ? `Downloaded R, G, B ${modeLabel} PNGs`
        : `Downloaded ${target.toUpperCase()} ${modeLabel} PNG`
    );
  } catch (err) {
    console.error('[SoundWave] RGB/bit-plane split failed:', err);
    showToast('Could not extract channels');
  }
}

function renderPivotSearchCard() {
  return `
    <div class="intel-card">
      <h3>Text / OCR Pivot Search</h3>
      <p class="serp-snippet">Spotted a street sign, shop name, plaque, or serial number in the image? Pivot directly into text search across OSINT sources:</p>
      <div class="pivot-row">
        <input type="text" id="pivotQueryInput" class="pivot-input" placeholder='e.g. "Hotel Aurora" OR "Est. 1924"' />
        <button type="button" class="btn-secondary btn-sm" data-pivot="google">Google</button>
        <button type="button" class="btn-secondary btn-sm" data-pivot="yandex">Yandex</button>
        <button type="button" class="btn-secondary btn-sm" data-pivot="wikimedia">Wikimedia</button>
        <button type="button" class="btn-secondary btn-sm" data-pivot="archive">Archive.org</button>
      </div>
    </div>
  `;
}

function bindPivotSearch() {
  el.intelContent.querySelectorAll('[data-pivot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = document.getElementById('pivotQueryInput')?.value.trim();
      if (!q) return showToast('Enter text from the image first');
      const encoded = encodeURIComponent(q);
      const urls = {
        google: `https://www.google.com/search?q=${encoded}`,
        yandex: `https://yandex.com/search/?text=${encoded}`,
        wikimedia: `https://commons.wikimedia.org/w/index.php?search=${encoded}`,
        archive: `https://archive.org/search?query=${encoded}`,
      };
      window.open(urls[btn.dataset.pivot], '_blank', 'noopener,noreferrer');
    });
  });
}

/* ---------- Exact-Match Verifier ---------- */

async function addCandidateFiles(files) {
  let added = 0;
  for (const file of files) {
    try {
      const sig = await computeVisualSignatureFromFile(file);
      const comparison = state.intel ? compareSignatures(state.intel, sig) : null;
      state.candidates.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        kind: 'image',
        name: file.name,
        signature: sig,
        comparison,
        engines: [el.candidateEngineSelect.value || 'Manual / Other'],
      });
      added++;
    } catch {
      // skip unreadable file
    }
  }
  updateCandidateBadge();
  renderVerifier();
  showToast(`Added ${added} candidate image${added === 1 ? '' : 's'}`);
}

function addCandidateUrls(rawText, engineName) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    showToast('Paste one or more candidate URLs first');
    return;
  }

  let newCount = 0;
  let mergedCount = 0;
  for (const line of lines) {
    if (!isValidHttpUrl(line)) continue;
    const canon = canonicalizeUrl(line);
    const existing = state.candidates.find(
      (c) => c.kind === 'url' && c.canonicalUrl === canon
    );
    if (existing) {
      if (!existing.engines.includes(engineName)) {
        existing.engines.push(engineName);
      }
      mergedCount++;
    } else {
      state.candidates.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        kind: 'url',
        url: line,
        canonicalUrl: canon,
        engines: [engineName],
      });
      newCount++;
    }
  }
  updateCandidateBadge();
  renderVerifier();
  showToast(
    `Added ${newCount} unique URL${newCount === 1 ? '' : 's'}${
      mergedCount ? ` · deduplicated ${mergedCount}` : ''
    }`
  );
}

function updateCandidateBadge() {
  const n = state.candidates.length;
  el.countCandidates.hidden = n === 0;
  el.countCandidates.textContent = String(n);
}

function renderVerifier() {
  const imgCands = state.candidates.filter((c) => c.kind === 'image');
  const urlCands = state.candidates.filter((c) => c.kind === 'url');
  const exactCount = imgCands.filter((c) =>
    ['exact', 'near'].includes(c.comparison?.tier)
  ).length;
  const consensusCount = urlCands.filter((c) => c.engines.length >= 2).length;

  el.verifierSummary.innerHTML = `
    <span class="verifier-stat"><strong>${state.candidates.length}</strong> total unique</span>
    <span class="verifier-stat"><strong>${exactCount}</strong> exact / near-exact</span>
    <span class="verifier-stat"><strong>${consensusCount}</strong> multi-engine hits</span>
  `;

  if (!state.candidates.length) {
    el.verifierList.innerHTML = `
      <div class="intel-card">
        <p class="serp-snippet">No candidates yet. Drop candidate screenshots/images above to compare visual exactness against your target, or paste result URLs from Google/Bing/Yandex/TinEye to deduplicate and highlight cross-engine matches.</p>
      </div>
    `;
    return;
  }

  // Sort: exactness score desc for images, then cross-engine consensus desc for URLs
  const sorted = [...state.candidates].sort((a, b) => {
    const scoreA = a.kind === 'image' ? (a.comparison?.score ?? -1) : a.engines.length * 10;
    const scoreB = b.kind === 'image' ? (b.comparison?.score ?? -1) : b.engines.length * 10;
    return scoreB - scoreA;
  });

  el.verifierList.innerHTML = sorted
    .map((c) => {
      const engineTags = c.engines
        .map((e) => `<span class="pill-tag">${escapeHtml(e)}</span>`)
        .join('');

      if (c.kind === 'image') {
        const cmp = c.comparison;
        const badgeHtml = cmp
          ? `<span class="score-badge score-${cmp.tier}">${cmp.label} · ${cmp.score}%</span>`
          : `<span class="score-badge score-low">Load target image to score</span>`;
        const details = cmp
          ? `${c.signature.width}×${c.signature.height} · dHash dist ${cmp.dDist}/64 · color ${cmp.colorPct}% · ratio ${cmp.ratioPct}%`
          : `${c.signature.width}×${c.signature.height} · dHash ${c.signature.dHash}`;

        return `
          <article class="cand-card ${cmp ? `tier-${cmp.tier}` : ''}">
            <img class="cand-thumb" src="${c.signature.dataUrl}" alt="${escapeHtml(c.name)}" />
            <div class="cand-body">
              <div class="cand-top">
                <span class="cand-title">${escapeHtml(c.name)}</span>
                ${badgeHtml}
              </div>
              <div class="cand-details">${escapeHtml(details)}</div>
              <div class="cand-engines">
                ${engineTags}
                <button type="button" class="copy-inline" data-remove="${c.id}">Remove</button>
              </div>
            </div>
          </article>
        `;
      }

      const consensusBadge =
        c.engines.length >= 2
          ? `<span class="score-badge score-exact">Found by ${c.engines.length} engines</span>`
          : `<span class="score-badge score-near">Unique URL</span>`;

      return `
        <article class="cand-card ${c.engines.length >= 2 ? 'tier-exact' : ''}">
          <div class="cand-body">
            <div class="cand-top">
              <a class="cand-title" href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.canonicalUrl)}</a>
              ${consensusBadge}
            </div>
            <div class="cand-engines">
              ${engineTags}
              <button type="button" class="copy-inline" data-remove="${c.id}">Remove</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  el.verifierList.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.candidates = state.candidates.filter((c) => c.id !== btn.dataset.remove);
      updateCandidateBadge();
      renderVerifier();
    });
  });
}

function exportVerifierReport() {
  const payload = {
    tool: 'SoundWave',
    exportedAt: new Date().toISOString(),
    target: state.intel
      ? {
          name: state.intel.name,
          width: state.intel.width,
          height: state.intel.height,
          sha256: state.intel.sha256,
          dHash: state.intel.dHash,
          aHash: state.intel.aHash,
          gps: state.intel.exif.gps,
        }
      : { url: state.targetUrl || null },
    candidates: state.candidates.map((c) =>
      c.kind === 'image'
        ? {
            kind: 'image',
            name: c.name,
            engines: c.engines,
            score: c.comparison?.score ?? null,
            label: c.comparison?.label ?? null,
            dHash: c.signature.dHash,
            dHashDistance: c.comparison?.dDist ?? null,
          }
        : {
            kind: 'url',
            url: c.canonicalUrl,
            engines: c.engines,
            consensusCount: c.engines.length,
          }
    ),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `soundwave-report-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported JSON report');
}

/* ---------- Utilities ---------- */

function openViaExtension(engines) {
  const hasUrl = isValidHttpUrl(state.targetUrl);
  const items = engines.map((eng) => {
    const isDirect = hasUrl && eng.supportsDirectUrl;
    return {
      engineId: eng.id,
      url: getEngineLaunchUrl(eng, state.targetUrl),
      needsAutoUpload: !isDirect && AUTO_UPLOAD_ENGINES.has(eng.id),
    };
  });

  window.postMessage(
    {
      type: 'SOUNDWAVE_OPEN_TABS',
      requestId: String(Date.now()),
      items,
      image: state.intel?.dataUrl
        ? {
            dataUrl: state.intel.dataUrl,
            name: state.intel.name || 'image.png',
            type: state.intel.mimeType || 'image/png',
          }
        : null,
    },
    '*'
  );
  showToast(`Opening ${engines.length} tab${engines.length === 1 ? '' : 's'} with auto-upload…`);
}

function openAllInCurrentFilter() {
  const filter = ['all', 'general', 'archives', 'specialized'].includes(state.activeTab)
    ? state.activeTab
    : 'all';
  const engines = getEnginesByFilter(filter);

  if (state.extensionReady && state.intel?.dataUrl) {
    openViaExtension(engines);
    return;
  }

  let opened = 0;
  for (const eng of engines) {
    const w = window.open(getEngineLaunchUrl(eng, state.targetUrl), '_blank', 'noopener,noreferrer');
    if (w) opened++;
  }
  if (opened < engines.length) {
    showToast(`Opened ${opened}/${engines.length} tabs — allow pop-ups for this site to open all at once`);
  } else {
    showToast(`Opened ${opened} ${CATEGORY_LABELS[filter]} engines`);
  }
}

async function copyTargetImageToClipboard() {
  if (!state.intel?.dataUrl) return;
  try {
    const img = new Image();
    img.src = state.intel.dataUrl;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const pngBlob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    showToast('Image copied — Ctrl+V directly inside each engine tab!');
  } catch {
    showToast('Clipboard copy blocked — drag or upload the file manually');
  }
}

async function copyText(text, msg = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(msg);
  } catch {
    showToast('Could not copy to clipboard');
  }
}

function shortUrlLabel(url) {
  try {
    const u = new URL(url);
    const file = u.pathname.split('/').filter(Boolean).pop();
    return file ? `${u.hostname}/…/${file}` : u.hostname;
  } catch {
    return url.slice(0, 32);
  }
}

let toastTimer;
function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 3000);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

document.addEventListener('DOMContentLoaded', init);
