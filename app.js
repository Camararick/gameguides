(() => {
  'use strict';

  const CATALOG_URL = './games/index.json';
  const CUSTOM_GAMES_KEY = 'speedrun_tracker_custom_games_v1';
  const LAST_GAME_KEY = 'speedrun_tracker_last_game_v1';
  const VALID_ACCENTS = new Set(['emerald', 'rose', 'amber', 'sky']);

  let catalog = { defaultGame: null, games: [] };
  let customGames = loadCustomGames();
  const gameCache = new Map();
  let currentGame = null;
  let state = null;
  let rafId = null;
  let audioCtx = null;
  let pendingConfirmAction = null;

  // ---------- DOM REFERENCES ----------
  const el = {
    gameSelect: document.getElementById('gameSelect'),
    customGameBadge: document.getElementById('customGameBadge'),
    importJsonInput: document.getElementById('importJsonInput'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    removeCustomGameBtn: document.getElementById('removeCustomGameBtn'),
    loadErrorBanner: document.getElementById('loadErrorBanner'),
    gameTitle: document.getElementById('gameTitle'),
    gameBadge: document.getElementById('gameBadge'),
    gameSubtitle: document.getElementById('gameSubtitle'),
    modeTimerBtn: document.getElementById('modeTimerBtn'),
    modeManualBtn: document.getElementById('modeManualBtn'),
    presetGroup: document.getElementById('presetGroup'),
    timerStatusBadge: document.getElementById('timerStatusBadge'),
    soundToggle: document.getElementById('soundToggle'),
    mainTimerDisplay: document.getElementById('mainTimerDisplay'),
    currentSplitTimer: document.getElementById('currentSplitTimer'),
    currentSplitName: document.getElementById('currentSplitName'),
    liveDeltaDisplay: document.getElementById('liveDeltaDisplay'),
    summaryGrid: document.getElementById('summaryGrid'),
    paceDisplay: document.getElementById('paceDisplay'),
    targetTotalLabel: document.getElementById('targetTotalLabel'),
    benchmarkCard: document.getElementById('benchmarkCard'),
    benchmarkTitle: document.getElementById('benchmarkTitle'),
    benchmarkStatus: document.getElementById('benchmarkStatus'),
    benchmarkSub: document.getElementById('benchmarkSub'),
    pbDisplay: document.getElementById('pbDisplay'),
    pbSub: document.getElementById('pbSub'),
    progressLabel: document.getElementById('progressLabel'),
    progressPct: document.getElementById('progressPct'),
    progressBar: document.getElementById('progressBar'),
    timerControlsRow: document.getElementById('timerControlsRow'),
    startPauseBtn: document.getElementById('startPauseBtn'),
    startPauseText: document.getElementById('startPauseText'),
    playIcon: document.getElementById('playIcon'),
    splitBtn: document.getElementById('splitBtn'),
    undoBtn: document.getElementById('undoBtn'),
    syncIgtBtn: document.getElementById('syncIgtBtn'),
    resetRunBtn: document.getElementById('resetRunBtn'),
    manualModeHint: document.getElementById('manualModeHint'),
    activeSplitIndicator: document.getElementById('activeSplitIndicator'),
    splitsTableBody: document.getElementById('splitsTableBody'),
    savePbBtn: document.getElementById('savePbBtn'),
    copySummaryBtn: document.getElementById('copySummaryBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    clearRunBtn: document.getElementById('clearRunBtn'),
    runNotesInput: document.getElementById('runNotesInput'),
    tipsHeaderLabel: document.getElementById('tipsHeaderLabel'),
    toggleAllTipsBtn: document.getElementById('toggleAllTipsBtn'),
    tipsContainer: document.getElementById('tipsContainer'),
    bossesSection: document.getElementById('bossesSection'),
    bossesSummaryLabel: document.getElementById('bossesSummaryLabel'),
    bossesContainer: document.getElementById('bossesContainer'),
    rulesCard: document.getElementById('rulesCard'),
    combosCard: document.getElementById('combosCard'),
    sourcesFooter: document.getElementById('sourcesFooter'),
    syncModal: document.getElementById('syncModal'),
    syncIgtHelp: document.getElementById('syncIgtHelp'),
    syncIgtInput: document.getElementById('syncIgtInput'),
    cancelSyncBtn: document.getElementById('cancelSyncBtn'),
    confirmSyncBtn: document.getElementById('confirmSyncBtn'),
    confirmModal: document.getElementById('confirmModal'),
    confirmModalTitle: document.getElementById('confirmModalTitle'),
    confirmModalBody: document.getElementById('confirmModalBody'),
    cancelConfirmBtn: document.getElementById('cancelConfirmBtn'),
    acceptConfirmBtn: document.getElementById('acceptConfirmBtn'),
    toastContainer: document.getElementById('toastContainer'),
  };

  // ---------- SECURITY & HELPERS ----------
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl), window.location.href);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
      return '#';
    } catch {
      return '#';
    }
  }

  function getSegmentCount() {
    return currentGame ? currentGame.segments.length : 0;
  }

  function getPresetById(presetId) {
    if (!currentGame || !currentGame.presets.length) return null;
    return currentGame.presets.find(p => p.id === presetId) || currentGame.presets[0];
  }

  function isCustomGame(gameId) {
    return Object.prototype.hasOwnProperty.call(customGames, gameId);
  }

  // ---------- VALIDATION ----------
  function validateGameConfig(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { valid: false, error: 'O JSON precisa ser um objeto.' };
    }
    if (typeof data.id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(data.id.trim())) {
      return { valid: false, error: 'Campo "id" inválido (use letras, números, "-" ou "_").' };
    }
    if (typeof data.title !== 'string' || !data.title.trim()) {
      return { valid: false, error: 'Campo "title" obrigatório.' };
    }
    if (!Array.isArray(data.segments) || data.segments.length === 0) {
      return { valid: false, error: 'Campo "segments" deve ser um array não vazio.' };
    }
    const segLen = data.segments.length;
    for (let i = 0; i < segLen; i++) {
      const seg = data.segments[i];
      if (!seg || typeof seg !== 'object') {
        return { valid: false, error: `Trecho #${i + 1} inválido.` };
      }
      if (typeof seg.name !== 'string' || !seg.name.trim()) {
        return { valid: false, error: `Trecho #${i + 1} precisa de "name".` };
      }
      if (typeof seg.tipId !== 'string' || !seg.tipId.trim()) {
        return { valid: false, error: `Trecho #${i + 1} precisa de "tipId".` };
      }
    }

    if (!Array.isArray(data.presets) || data.presets.length === 0) {
      return { valid: false, error: 'Campo "presets" deve ser um array não vazio.' };
    }
    for (let i = 0; i < data.presets.length; i++) {
      const preset = data.presets[i];
      if (!preset || typeof preset.id !== 'string' || !preset.id.trim() || typeof preset.label !== 'string' || !preset.label.trim()) {
        return { valid: false, error: `Preset #${i + 1} precisa de "id" e "label".` };
      }
      if (!Array.isArray(preset.minutes) || preset.minutes.length !== segLen) {
        return { valid: false, error: `Preset "${preset.label}" precisa ter exatamente ${segLen} valores em "minutes".` };
      }
      if (preset.minutes.some(m => typeof m !== 'number' || !Number.isFinite(m) || m < 0)) {
        return { valid: false, error: `Preset "${preset.label}" contém minutos inválidos.` };
      }
    }

    if (data.benchmark != null) {
      const b = data.benchmark;
      if (typeof b !== 'object' || typeof b.segmentIndex !== 'number' || !Number.isInteger(b.segmentIndex) || b.segmentIndex < 0 || b.segmentIndex >= segLen) {
        return { valid: false, error: `Campo "benchmark.segmentIndex" deve ser um inteiro entre 0 e ${segLen - 1}.` };
      }
      if (typeof b.maxMinutes !== 'number' || !Number.isFinite(b.maxMinutes) || b.maxMinutes <= 0) {
        return { valid: false, error: 'Campo "benchmark.maxMinutes" deve ser um número maior que 0.' };
      }
    }

    if (data.tips != null) {
      if (!Array.isArray(data.tips)) {
        return { valid: false, error: 'Campo "tips" deve ser um array.' };
      }
      for (const tip of data.tips) {
        if (!tip || typeof tip.id !== 'string' || typeof tip.title !== 'string' || !Array.isArray(tip.items)) {
          return { valid: false, error: 'Cada item em "tips" precisa de "id", "title" e "items" (array).' };
        }
      }
    }

    if (data.bosses != null && !Array.isArray(data.bosses)) {
      return { valid: false, error: 'Campo "bosses" deve ser um array.' };
    }

    if (data.rules != null && (typeof data.rules !== 'object' || !Array.isArray(data.rules.items))) {
      return { valid: false, error: 'Campo "rules" precisa ser um objeto com "items" (array).' };
    }

    if (data.combos != null && (typeof data.combos !== 'object' || !Array.isArray(data.combos.items))) {
      return { valid: false, error: 'Campo "combos" precisa ser um objeto com "items" (array).' };
    }

    if (data.sources != null && !Array.isArray(data.sources)) {
      return { valid: false, error: 'Campo "sources" deve ser um array.' };
    }

    return { valid: true };
  }

  // ---------- STORAGE ----------
  function loadCustomGames() {
    try {
      const raw = localStorage.getItem(CUSTOM_GAMES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveCustomGames() {
    try {
      localStorage.setItem(CUSTOM_GAMES_KEY, JSON.stringify(customGames));
    } catch {
      showToast('Não foi possível salvar o jogo customizado no navegador.', 'error');
    }
  }

  function getStorageKey(game) {
    return game.storageKey || `speedrun_tracker_state_${game.id}`;
  }

  function defaultState(game) {
    const n = game.segments.length;
    const firstPreset = game.presets[0];
    return {
      mode: 'timer',
      preset: firstPreset.id,
      targetsMs: firstPreset.minutes.map(m => Math.round(m * 60 * 1000)),
      splitDurationsMs: Array(n).fill(null),
      currentIndex: 0,
      selectedTipSegment: 0,
      running: false,
      accumulatedElapsedMs: 0,
      lastStartTimestamp: null,
      soundEnabled: true,
      pbMs: null,
      notes: '',
      checkedTips: {},
      expandAllTips: false,
      combos: {},
    };
  }

  function loadState(game) {
    const base = defaultState(game);
    const n = game.segments.length;
    try {
      const raw = localStorage.getItem(getStorageKey(game));
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      const validPreset = game.presets.some(p => p.id === parsed.preset) ? parsed.preset : base.preset;
      const merged = {
        ...base,
        ...parsed,
        preset: validPreset,
        mode: parsed.mode === 'manual' ? 'manual' : 'timer',
        targetsMs:
          Array.isArray(parsed.targetsMs) && parsed.targetsMs.length === n
            ? parsed.targetsMs.map((v, i) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : base.targetsMs[i]))
            : base.targetsMs,
        splitDurationsMs:
          Array.isArray(parsed.splitDurationsMs) && parsed.splitDurationsMs.length === n
            ? parsed.splitDurationsMs.map(v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null))
            : base.splitDurationsMs,
        currentIndex: Number.isInteger(parsed.currentIndex) ? Math.min(Math.max(0, parsed.currentIndex), n) : 0,
        selectedTipSegment: Number.isInteger(parsed.selectedTipSegment)
          ? Math.min(Math.max(0, parsed.selectedTipSegment), Math.max(0, n - 1))
          : 0,
        running: Boolean(parsed.running),
        accumulatedElapsedMs:
          typeof parsed.accumulatedElapsedMs === 'number' && Number.isFinite(parsed.accumulatedElapsedMs) && parsed.accumulatedElapsedMs >= 0
            ? parsed.accumulatedElapsedMs
            : 0,
        lastStartTimestamp:
          typeof parsed.lastStartTimestamp === 'number' && Number.isFinite(parsed.lastStartTimestamp)
            ? parsed.lastStartTimestamp
            : null,
        soundEnabled: parsed.soundEnabled !== false,
        pbMs: typeof parsed.pbMs === 'number' && Number.isFinite(parsed.pbMs) && parsed.pbMs >= 0 ? parsed.pbMs : null,
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        checkedTips: parsed.checkedTips && typeof parsed.checkedTips === 'object' && !Array.isArray(parsed.checkedTips) ? parsed.checkedTips : {},
        expandAllTips: Boolean(parsed.expandAllTips),
        combos: parsed.combos && typeof parsed.combos === 'object' && !Array.isArray(parsed.combos) ? { ...parsed.combos } : {},
      };
      if (merged.running && merged.lastStartTimestamp === null) {
        merged.running = false;
      }
      return merged;
    } catch {
      return base;
    }
  }

  function saveState() {
    if (!currentGame || !state) return;
    try {
      localStorage.setItem(getStorageKey(currentGame), JSON.stringify(state));
    } catch {
      // Ignore quota errors silently during high-frequency updates
    }
  }

  // ---------- TIME HELPERS ----------
  function getTotalElapsedMs() {
    if (!state) return 0;
    if (state.mode === 'manual') {
      return state.splitDurationsMs.reduce((sum, v) => sum + (v || 0), 0);
    }
    if (state.running && state.lastStartTimestamp !== null) {
      return Math.max(0, state.accumulatedElapsedMs + (Date.now() - state.lastStartTimestamp));
    }
    return Math.max(0, state.accumulatedElapsedMs);
  }

  function getCompletedSumMs(upToExclusive) {
    let sum = 0;
    for (let i = 0; i < upToExclusive; i++) {
      sum += state.splitDurationsMs[i] || 0;
    }
    return sum;
  }

  function getCumulativeTargetMs(inclusiveIdx) {
    let sum = 0;
    for (let i = 0; i <= inclusiveIdx; i++) {
      sum += state.targetsMs[i] || 0;
    }
    return sum;
  }

  function getTotalTargetMs() {
    const n = getSegmentCount();
    return n > 0 ? getCumulativeTargetMs(n - 1) : 0;
  }

  function formatTimeHMS(ms, showTenths = false) {
    const clamped = Math.max(0, Math.floor(ms));
    const totalSeconds = Math.floor(clamped / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const d = Math.floor((clamped % 1000) / 100);
    const base = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return showTenths ? `${base}.${d}` : base;
  }

  function formatTimeShort(ms, showTenths = false) {
    if (ms == null) return '--';
    const clamped = Math.max(0, Math.floor(ms));
    const totalSeconds = Math.floor(clamped / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const d = Math.floor((clamped % 1000) / 100);
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return showTenths ? `${base}.${d}` : base;
  }

  function formatDelta(ms) {
    if (ms === null || Number.isNaN(ms)) return '--';
    const sign = ms <= 0 ? '-' : '+';
    const abs = Math.abs(Math.round(ms / 1000));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    if (h > 0) return `${sign}${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${sign}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function parseTimeInput(str) {
    if (!str || !str.trim()) return null;
    const clean = str.trim().replace(',', '.');
    if (/^\d+(\.\d+)?$/.test(clean)) {
      return Math.round(parseFloat(clean) * 60 * 1000);
    }
    const parts = clean.split(':').map(p => p.trim());
    if (parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return NaN;
    if (parts.length === 2) {
      const [m, s] = parts.map(Number);
      return Math.round((m * 60 + s) * 1000);
    }
    if (parts.length === 3) {
      const [h, m, s] = parts.map(Number);
      return Math.round((h * 3600 + m * 60 + s) * 1000);
    }
    return NaN;
  }

  // ---------- WEB AUDIO & TOASTS ----------
  function playSplitBeep(freq = 780, duration = 0.08) {
    if (!state || !state.soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio failures when autoplay is blocked
    }
  }

  function showToast(msg, type = 'info') {
    const item = document.createElement('div');
    item.className = `toast-item${type === 'success' ? ' is-success' : type === 'error' ? ' is-error' : ''}`;
    item.textContent = msg;
    el.toastContainer.appendChild(item);
    setTimeout(() => item.remove(), 2800);
  }

  function showLoadError(htmlContent) {
    el.loadErrorBanner.innerHTML = htmlContent;
    el.loadErrorBanner.classList.remove('hidden');
  }

  function hideLoadError() {
    el.loadErrorBanner.classList.add('hidden');
    el.loadErrorBanner.innerHTML = '';
  }

  // ---------- CATALOG & GAME LOADING ----------
  function getAllGameEntries() {
    const entries = [...(catalog.games || [])];
    const builtinIds = new Set(entries.map(g => g.id));
    Object.values(customGames).forEach(game => {
      if (!game || !game.id) return;
      if (builtinIds.has(game.id)) {
        const idx = entries.findIndex(e => e.id === game.id);
        if (idx >= 0) {
          entries[idx] = {
            id: game.id,
            title: game.title,
            subtitle: game.subtitle || '',
            accent: game.accent || 'emerald',
            custom: true,
          };
        }
      } else {
        entries.push({
          id: game.id,
          title: game.title,
          subtitle: game.subtitle || '',
          accent: game.accent || 'emerald',
          custom: true,
        });
      }
    });
    return entries;
  }

  function renderGameSelector() {
    const entries = getAllGameEntries();
    if (!entries.length) {
      el.gameSelect.innerHTML = '<option value="">Nenhum jogo disponível</option>';
      return;
    }
    el.gameSelect.innerHTML = entries
      .map(entry => {
        const suffix = isCustomGame(entry.id) ? ' (Custom)' : '';
        return `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.title + suffix)}</option>`;
      })
      .join('');
    if (currentGame) {
      el.gameSelect.value = currentGame.id;
    }
  }

  async function fetchGameById(gameId) {
    if (isCustomGame(gameId)) {
      return customGames[gameId];
    }
    if (gameCache.has(gameId)) {
      return gameCache.get(gameId);
    }
    const entry = catalog.games.find(g => g.id === gameId);
    if (!entry || !entry.file) {
      throw new Error(`Jogo "${gameId}" não encontrado no catálogo.`);
    }
    const relPath = entry.file.startsWith('./') ? entry.file : `./${entry.file}`;
    const res = await fetch(relPath, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`Falha ao carregar ${relPath} (HTTP ${res.status}).`);
    }
    const data = await res.json();
    const check = validateGameConfig(data);
    if (!check.valid) {
      throw new Error(`Arquivo ${relPath} inválido: ${check.error}`);
    }
    gameCache.set(gameId, data);
    return data;
  }

  function freezeCurrentTimerIfRunning() {
    if (!currentGame || !state) return;
    if (state.running) {
      state.accumulatedElapsedMs = getTotalElapsedMs();
      state.lastStartTimestamp = null;
      state.running = false;
      saveState();
    }
  }

  function updateUrlParam(gameId) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('game', gameId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors in restricted contexts
    }
  }

  async function switchGame(gameId, { announce = false } = {}) {
    if (!gameId) return;
    freezeCurrentTimerIfRunning();

    let nextGame;
    try {
      nextGame = await fetchGameById(gameId);
    } catch (err) {
      showToast(err.message || 'Erro ao carregar jogo.', 'error');
      return;
    }

    hideLoadError();
    currentGame = nextGame;
    state = loadState(currentGame);

    const accent = VALID_ACCENTS.has(currentGame.accent) ? currentGame.accent : 'emerald';
    document.body.dataset.accent = accent;
    document.title = `${currentGame.title} — Speedrun Tracker`;

    try {
      localStorage.setItem(LAST_GAME_KEY, currentGame.id);
    } catch {
      // Ignore storage errors
    }
    updateUrlParam(currentGame.id);
    renderGameSelector();
    renderAll();

    if (announce) {
      showToast(`Jogo carregado: ${currentGame.title}`, 'info');
    }
  }

  async function initCatalogAndGame() {
    try {
      const res = await fetch(CATALOG_URL, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ao carregar ${CATALOG_URL}.`);
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.games)) {
        throw new Error('Formato inválido em games/index.json.');
      }
      catalog = data;
    } catch (err) {
      const isFileProto = window.location.protocol === 'file:';
      const detail = isFileProto
        ? 'Você abriu o arquivo via <code>file://</code>. Por segurança, o navegador bloqueia <code>fetch()</code> de arquivos JSON locais. Publique no GitHub Pages ou inicie um servidor local (ex.: <code>python3 -m http.server 8765</code>).'
        : `Não foi possível carregar <code>games/index.json</code> (${escapeHtml(err.message)}).`;
      showLoadError(`<strong>Erro ao carregar catálogo de jogos:</strong> ${detail} Você ainda pode testar um arquivo usando <strong>Importar JSON / .LSS</strong>.`);

      const customIds = Object.keys(customGames);
      if (customIds.length > 0) {
        renderGameSelector();
        await switchGame(customIds[0]);
      } else {
        renderGameSelector();
      }
      return;
    }

    const entries = getAllGameEntries();
    if (!entries.length) {
      showLoadError('<strong>Nenhum jogo encontrado</strong> em <code>games/index.json</code>.');
      return;
    }

    const availableIds = new Set(entries.map(g => g.id));
    const urlGame = new URLSearchParams(window.location.search).get('game');
    let savedGame = null;
    try {
      savedGame = localStorage.getItem(LAST_GAME_KEY);
    } catch {
      savedGame = null;
    }

    const initialId =
      (urlGame && availableIds.has(urlGame) && urlGame) ||
      (savedGame && availableIds.has(savedGame) && savedGame) ||
      (catalog.defaultGame && availableIds.has(catalog.defaultGame) && catalog.defaultGame) ||
      entries[0].id;

    renderGameSelector();
    await switchGame(initialId);
  }

  // ---------- IMPORT / EXPORT JSON & LIVESPLIT (.LSS) ----------
  function getDirectXmlChild(parent, tagName) {
    if (!parent || !parent.children) return null;
    for (let i = 0; i < parent.children.length; i++) {
      if (parent.children[i].localName === tagName) {
        return parent.children[i];
      }
    }
    return null;
  }

  function getDirectXmlChildren(parent, tagName) {
    const out = [];
    if (!parent || !parent.children) return out;
    for (let i = 0; i < parent.children.length; i++) {
      if (parent.children[i].localName === tagName) {
        out.push(parent.children[i]);
      }
    }
    return out;
  }

  function getDirectXmlText(parent, tagName) {
    const node = getDirectXmlChild(parent, tagName);
    return node ? (node.textContent || '').trim() : '';
  }

  function parseLssTimeSpanMs(str, { allowNegative = false } = {}) {
    if (!str || typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(-)?(?:(\d+)\.)?(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/);
    if (!match) return null;
    const isNeg = Boolean(match[1]);
    const days = match[2] ? Number(match[2]) : 0;
    const hours = Number(match[3]);
    const minutes = Number(match[4]);
    const seconds = Number(match[5]);
    const fracMs = match[6] ? Math.round(parseFloat(`0.${match[6]}`) * 1000) : 0;
    const totalMs = (days * 86400 + hours * 3600 + minutes * 60 + seconds) * 1000 + fracMs;
    if (!Number.isFinite(totalMs)) return null;
    const signed = isNeg ? -totalMs : totalMs;
    if (!allowNegative && signed < 0) return null;
    return signed;
  }

  function formatPresetDurationLabel(totalMs) {
    const totalSec = Math.max(0, Math.round(totalMs / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}h${String(m).padStart(2, '0')}m`;
    if (m > 0) return s > 0 ? `${m}m${String(s).padStart(2, '0')}s` : `${m}m`;
    return `${s}s`;
  }

  function slugifyLssId(gameName, categoryName, fileName) {
    const baseName =
      [gameName, categoryName].filter(Boolean).join(' ').trim() ||
      String(fileName || '').replace(/\.(lss|xml)$/i, '').trim() ||
      'imported';
    const slug = baseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/g, '');
    return `lss-${slug || 'imported'}`;
  }

  function cumulativeMsToDurationsMs(cumList) {
    let lastCum = 0;
    return cumList.map(cum => {
      if (cum == null || !Number.isFinite(cum)) return 0;
      const dur = Math.max(0, cum - lastCum);
      if (cum >= lastCum) {
        lastCum = cum;
      }
      return dur;
    });
  }

  function msArrayToMinutes(msList) {
    return msList.map(ms => Number((Math.max(0, ms || 0) / 60000).toFixed(6)));
  }

  function durationArraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) > 1) return false;
    }
    return true;
  }

  function parseLssToGameConfig(xmlText, fileName = 'splits.lss') {
    const cleaned = String(xmlText || '').replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      throw new Error('O arquivo .lss está vazio.');
    }

    const doc = new DOMParser().parseFromString(cleaned, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      throw new Error('Arquivo XML/.lss inválido (erro de sintaxe).');
    }

    const root = doc.documentElement;
    if (!root || root.localName !== 'Run') {
      throw new Error('Arquivo não reconhecido como um split do LiveSplit (tag raiz <Run> ausente).');
    }

    const rawGameName = getDirectXmlText(root, 'GameName');
    const fallbackName = String(fileName || 'LiveSplit Import').replace(/\.(lss|xml)$/i, '').trim() || 'LiveSplit Import';
    const gameName = rawGameName || fallbackName;
    const categoryName = getDirectXmlText(root, 'CategoryName');
    const attemptCountRaw = getDirectXmlText(root, 'AttemptCount');
    const attemptCount = /^\d+$/.test(attemptCountRaw) ? Number(attemptCountRaw) : 0;
    const offsetRaw = getDirectXmlText(root, 'Offset');
    const offsetMs = parseLssTimeSpanMs(offsetRaw, { allowNegative: true });

    const segmentsNode = getDirectXmlChild(root, 'Segments');
    const segmentNodes = getDirectXmlChildren(segmentsNode, 'Segment');
    if (!segmentNodes.length) {
      throw new Error('O arquivo .lss não contém nenhum trecho em <Segments>.');
    }

    // Parse raw names, subsplit groups, BestSegmentTime, and SplitTimes per comparison
    const parsedMeta = segmentNodes.map((segNode, idx) => {
      const rawName = getDirectXmlText(segNode, 'Name') || `Split ${idx + 1}`;
      let displayName = rawName;
      let isSub = false;
      let groupName = '';

      if (rawName.startsWith('-')) {
        isSub = true;
        displayName = rawName.slice(1).trim() || rawName;
      } else {
        const grpMatch = rawName.match(/^\{([^}]+)\}(.*)$/);
        if (grpMatch) {
          groupName = grpMatch[1].trim();
          displayName = grpMatch[2].trim() || rawName;
        }
      }

      const bestNode = getDirectXmlChild(segNode, 'BestSegmentTime');
      const bestRealMs = parseLssTimeSpanMs(getDirectXmlText(bestNode, 'RealTime'));
      const bestGameMs = parseLssTimeSpanMs(getDirectXmlText(bestNode, 'GameTime'));

      const splitTimesNode = getDirectXmlChild(segNode, 'SplitTimes');
      const compMap = {};
      getDirectXmlChildren(splitTimesNode, 'SplitTime').forEach(stNode => {
        const compName = (stNode.getAttribute('name') || '').trim();
        if (!compName) return;
        compMap[compName] = {
          realMs: parseLssTimeSpanMs(getDirectXmlText(stNode, 'RealTime')),
          gameMs: parseLssTimeSpanMs(getDirectXmlText(stNode, 'GameTime')),
        };
      });

      return { displayName, isSub, groupName, bestRealMs, bestGameMs, compMap };
    });

    // Propagate LiveSplit subsplit {Group} names backwards to preceding "-" segments
    for (let i = 0; i < parsedMeta.length; i++) {
      if (parsedMeta[i].groupName) {
        const grp = parsedMeta[i].groupName;
        for (let j = i - 1; j >= 0; j--) {
          if (parsedMeta[j].isSub && !parsedMeta[j].groupName) {
            parsedMeta[j].groupName = grp;
          } else {
            break;
          }
        }
      }
    }

    // Collect comparison names in order ("Personal Best" first)
    const compNamesSet = new Set();
    parsedMeta.forEach(m => {
      Object.keys(m.compMap).forEach(name => compNamesSet.add(name));
    });
    const compNames = Array.from(compNamesSet).sort((a, b) => {
      if (a === 'Personal Best') return -1;
      if (b === 'Personal Best') return 1;
      return a.localeCompare(b);
    });

    const getComparisonSeries = (name, field) => {
      const cumList = parsedMeta.map(m => (m.compMap[name] ? m.compMap[name][field] : null));
      const hasAny = cumList.some(v => v != null && v > 0);
      if (!hasAny) return null;
      const durationsMs = cumulativeMsToDurationsMs(cumList);
      const totalMs = durationsMs.reduce((sum, v) => sum + v, 0);
      return totalMs > 0 ? { cumList, durationsMs, totalMs } : null;
    };

    const presets = [];
    const usedPresetIds = new Set();
    const makeUniquePresetId = rawId => {
      const clean = String(rawId || 'preset')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'preset';
      let id = clean;
      let counter = 2;
      while (usedPresetIds.has(id)) {
        id = `${clean}_${counter++}`;
      }
      usedPresetIds.add(id);
      return id;
    };

    let initialPbMs = null;
    if (compNamesSet.has('Personal Best')) {
      const pbReal = getComparisonSeries('Personal Best', 'realMs');
      const pbGame = getComparisonSeries('Personal Best', 'gameMs');

      if (pbReal) {
        presets.push({
          id: makeUniquePresetId('pb_rta'),
          label: `PB (RTA • ${formatPresetDurationLabel(pbReal.totalMs)})`,
          minutes: msArrayToMinutes(pbReal.durationsMs),
        });
      }
      if (pbGame && (!pbReal || !durationArraysEqual(pbReal.durationsMs, pbGame.durationsMs))) {
        presets.push({
          id: makeUniquePresetId('pb_igt'),
          label: `PB (IGT • ${formatPresetDurationLabel(pbGame.totalMs)})`,
          minutes: msArrayToMinutes(pbGame.durationsMs),
        });
      }

      const lastMeta = parsedMeta[parsedMeta.length - 1];
      const lastPb = lastMeta && lastMeta.compMap['Personal Best'];
      if (lastPb) {
        const candidatePb = lastPb.realMs != null && lastPb.realMs > 0 ? lastPb.realMs : lastPb.gameMs;
        if (candidatePb != null && candidatePb > 0) {
          initialPbMs = candidatePb;
        }
      }
    }

    // Best Segments (Sum of Best) — already per-segment durations in LiveSplit
    const bestRealList = parsedMeta.map(m => (m.bestRealMs != null && m.bestRealMs > 0 ? m.bestRealMs : 0));
    const bestGameList = parsedMeta.map(m => (m.bestGameMs != null && m.bestGameMs > 0 ? m.bestGameMs : 0));
    const hasBestReal = bestRealList.some(v => v > 0);
    const hasBestGame = bestGameList.some(v => v > 0);
    const bestDurations = hasBestReal ? bestRealList : hasBestGame ? bestGameList : null;
    if (bestDurations) {
      const bestTotal = bestDurations.reduce((sum, v) => sum + v, 0);
      presets.push({
        id: makeUniquePresetId('best_segments'),
        label: `Best Segments (${formatPresetDurationLabel(bestTotal)})`,
        minutes: msArrayToMinutes(bestDurations),
      });
    }

    // Up to 2 extra named comparisons (total presets capped at 4)
    for (const compName of compNames) {
      if (presets.length >= 4) break;
      if (compName === 'Personal Best') continue;
      const series = getComparisonSeries(compName, 'realMs') || getComparisonSeries(compName, 'gameMs');
      if (!series) continue;
      presets.push({
        id: makeUniquePresetId(`cmp_${compName}`),
        label: `${compName} (${formatPresetDurationLabel(series.totalMs)})`,
        minutes: msArrayToMinutes(series.durationsMs),
      });
    }

    // Fallback for blank .lss templates
    if (!presets.length) {
      presets.push({
        id: 'lss_default',
        label: 'Metas (.lss)',
        minutes: Array(parsedMeta.length).fill(0),
      });
    }

    const segments = parsedMeta.map((m, idx) => {
      const noteParts = [];
      if (m.groupName) noteParts.push(m.groupName);
      const bestMs = m.bestRealMs != null && m.bestRealMs > 0 ? m.bestRealMs : m.bestGameMs;
      if (bestMs != null && bestMs > 0) {
        noteParts.push(`Best: ${formatTimeShort(bestMs, false)}`);
      }
      return {
        id: idx + 1,
        name: m.displayName,
        note: noteParts.join(' • '),
        tipId: `split_${idx + 1}`,
        badge: null,
      };
    });

    const ruleItems = [
      { label: 'Origem:', text: `Importado do LiveSplit (${fileName}).` },
    ];
    if (categoryName) {
      ruleItems.push({ label: 'Categoria:', text: categoryName });
    }
    if (attemptCount > 0) {
      ruleItems.push({ label: 'Tentativas registradas:', text: String(attemptCount) });
    }
    if (offsetMs != null && offsetMs !== 0) {
      const sign = offsetMs < 0 ? '-' : '+';
      ruleItems.push({ label: 'Offset do LiveSplit:', text: `${sign}${formatTimeHMS(Math.abs(offsetMs), false)}` });
    }
    ruleItems.push({
      label: 'Dicas e chefes:',
      text: 'Arquivos .lss não incluem notas de rota, chefes ou benchmark. Use "Exportar JSON" se quiser adicionar esses campos depois.',
    });

    const gameConfig = {
      id: slugifyLssId(gameName, categoryName, fileName),
      title: gameName,
      shortTitle: categoryName ? `${gameName} (${categoryName})` : gameName,
      badge: 'LiveSplit .LSS',
      subtitle: `${categoryName || 'Categoria padrão'} • Importado de .lss`,
      accent: 'sky',
      notesPlaceholder: 'Anote observações para a próxima tentativa...',
      syncIgtLocation: 'Cronômetro / IGT do jogo',
      syncIgtPlaceholder: 'Ex.: 00:15:30',
      presets,
      benchmark: null,
      segments,
      tips: [],
      bosses: [],
      rules: {
        title: 'Informações do Arquivo .LSS',
        items: ruleItems,
      },
      combos: null,
      sources: [],
    };

    return { gameConfig, initialPbMs };
  }

  async function handleImportFile(file) {
    if (!file) return;
    let rawText;
    try {
      if (typeof file.text === 'function') {
        rawText = await file.text();
      } else {
        rawText = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'));
          reader.readAsText(file, 'utf-8');
        });
      }
    } catch (err) {
      showToast(err.message || 'Erro ao ler o arquivo.', 'error');
      return;
    }

    const cleaned = rawText.replace(/^\uFEFF/, '');
    const lowerName = String(file.name || '').toLowerCase();
    const isLss = lowerName.endsWith('.lss') || lowerName.endsWith('.xml') || cleaned.trimStart().startsWith('<');

    let parsed;
    let initialPbMs = null;

    if (isLss) {
      try {
        const result = parseLssToGameConfig(cleaned, file.name);
        parsed = result.gameConfig;
        initialPbMs = result.initialPbMs;
      } catch (err) {
        showToast(err.message || 'Falha ao importar arquivo .lss.', 'error');
        return;
      }
    } else {
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        showToast('Arquivo JSON inválido (erro de sintaxe).', 'error');
        return;
      }
    }

    const check = validateGameConfig(parsed);
    if (!check.valid) {
      showToast(`${isLss ? '.LSS' : 'JSON'} rejeitado: ${check.error}`, 'error');
      return;
    }

    parsed.id = parsed.id.trim();
    customGames[parsed.id] = parsed;
    gameCache.delete(parsed.id);
    saveCustomGames();
    renderGameSelector();
    await switchGame(parsed.id);

    if (isLss && initialPbMs != null && initialPbMs > 0 && state && state.pbMs == null) {
      state.pbMs = initialPbMs;
      saveState();
      renderAll();
    }

    if (isLss) {
      showToast(
        `.LSS importado: "${parsed.title}" (${parsed.segments.length} trechos, ${parsed.presets.length} preset${parsed.presets.length === 1 ? '' : 's'}).`,
        'success'
      );
    } else {
      showToast(`Jogo "${parsed.title}" importado com sucesso!`, 'success');
    }
  }

  function exportCurrentGameJson() {
    if (!currentGame) {
      showToast('Nenhum jogo carregado para exportar.', 'error');
      return;
    }
    const json = JSON.stringify(currentGame, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentGame.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`JSON exportado: ${currentGame.id}.json`, 'success');
  }

  function removeCurrentCustomGame() {
    if (!currentGame || !isCustomGame(currentGame.id)) return;
    const removedId = currentGame.id;
    const removedTitle = currentGame.title;
    delete customGames[removedId];
    saveCustomGames();
    gameCache.delete(removedId);

    const remainingEntries = getAllGameEntries();
    if (!remainingEntries.length) {
      currentGame = null;
      state = null;
      renderGameSelector();
      showToast(`Jogo customizado "${removedTitle}" removido.`, 'info');
      return;
    }

    const fallbackId =
      (catalog.defaultGame && remainingEntries.some(e => e.id === catalog.defaultGame) && catalog.defaultGame) ||
      remainingEntries[0].id;
    renderGameSelector();
    switchGame(fallbackId).then(() => {
      showToast(`Jogo customizado "${removedTitle}" removido.`, 'info');
    });
  }

  // ---------- TIMER ACTIONS ----------
  function toggleStartPause() {
    if (!currentGame || !state || state.mode !== 'timer') return;
    const n = getSegmentCount();
    if (state.currentIndex >= n) {
      showToast('Run concluída! Resete para iniciar outra.', 'info');
      return;
    }
    if (state.running) {
      state.accumulatedElapsedMs = getTotalElapsedMs();
      state.lastStartTimestamp = null;
      state.running = false;
      playSplitBeep(420, 0.06);
    } else {
      state.lastStartTimestamp = Date.now();
      state.running = true;
      playSplitBeep(660, 0.06);
    }
    saveState();
    renderAll();
  }

  function doSplit() {
    if (!currentGame || !state || state.mode !== 'timer') return;
    const n = getSegmentCount();
    if (state.currentIndex >= n) return;
    const totalMs = getTotalElapsedMs();
    if (totalMs === 0 && !state.running) {
      toggleStartPause();
      return;
    }
    const prevCompleted = getCompletedSumMs(state.currentIndex);
    const splitDur = Math.max(0, totalMs - prevCompleted);
    state.splitDurationsMs[state.currentIndex] = splitDur;
    state.currentIndex++;
    state.selectedTipSegment = Math.min(state.currentIndex, Math.max(0, n - 1));
    if (state.currentIndex >= n) {
      state.accumulatedElapsedMs = totalMs;
      state.lastStartTimestamp = null;
      state.running = false;
      playSplitBeep(980, 0.16);
      showToast('Run finalizada! GG!', 'success');
    } else {
      playSplitBeep(820, 0.08);
    }
    saveState();
    renderAll();
  }

  function undoSplit() {
    if (!currentGame || !state || state.mode !== 'timer') return;
    if (state.currentIndex <= 0) return;
    state.currentIndex--;
    state.splitDurationsMs[state.currentIndex] = null;
    state.selectedTipSegment = state.currentIndex;
    playSplitBeep(500, 0.06);
    saveState();
    renderAll();
  }

  function resetRun() {
    if (!currentGame || !state) return;
    const n = getSegmentCount();
    state.running = false;
    state.accumulatedElapsedMs = 0;
    state.lastStartTimestamp = null;
    state.splitDurationsMs = Array(n).fill(null);
    state.currentIndex = 0;
    state.selectedTipSegment = 0;
    saveState();
    renderAll();
    showToast('Run zerada.', 'info');
  }

  // ---------- MODALS ----------
  function openConfirm(title, body, onAccept) {
    el.confirmModalTitle.textContent = title;
    el.confirmModalBody.textContent = body;
    pendingConfirmAction = onAccept;
    el.confirmModal.classList.remove('hidden');
  }

  function closeConfirm() {
    pendingConfirmAction = null;
    el.confirmModal.classList.add('hidden');
  }

  function openSyncModal() {
    if (!currentGame || !state) return;
    const loc = currentGame.syncIgtLocation || 'Cronômetro do jogo';
    el.syncIgtHelp.innerHTML = `Informe o tempo exato exibido no jogo (<strong>${escapeHtml(loc)}</strong>) no formato <code>HH:MM:SS</code> ou <code>MM:SS</code>.`;
    el.syncIgtInput.placeholder = currentGame.syncIgtPlaceholder || 'Ex.: 00:26:15';
    el.syncIgtInput.value = formatTimeHMS(getTotalElapsedMs(), false);
    el.syncModal.classList.remove('hidden');
    setTimeout(() => el.syncIgtInput.select(), 20);
  }

  function closeSyncModal() {
    el.syncModal.classList.add('hidden');
  }

  function applySyncIgt() {
    if (!currentGame || !state) return;
    const parsed = parseTimeInput(el.syncIgtInput.value);
    if (parsed === null || Number.isNaN(parsed) || parsed < 0) {
      showToast('Formato inválido. Use HH:MM:SS ou MM:SS.', 'error');
      return;
    }
    state.accumulatedElapsedMs = parsed;
    if (state.running) {
      state.lastStartTimestamp = Date.now();
    }
    saveState();
    closeSyncModal();
    renderTimerDisplay();
    showToast(`IGT sincronizado para ${formatTimeHMS(parsed, false)}.`, 'success');
  }

  // ---------- RENDERING ----------
  function renderTimerDisplay() {
    if (!currentGame || !state) return;
    const n = getSegmentCount();
    const totalMs = getTotalElapsedMs();
    const formatted = formatTimeHMS(totalMs, true);
    const [hms, tenths] = formatted.split('.');
    el.mainTimerDisplay.innerHTML = `${hms}<span class="tenths">.${tenths}</span>`;

    const lastIdx = Math.max(0, n - 1);
    const idx = Math.min(state.currentIndex, lastIdx);
    const prevSum = getCompletedSumMs(idx);
    const curSplitMs = state.currentIndex < n ? Math.max(0, totalMs - prevSum) : state.splitDurationsMs[lastIdx] || 0;
    el.currentSplitTimer.textContent = formatTimeShort(curSplitMs, true);
    el.currentSplitName.textContent =
      state.currentIndex < n && currentGame.segments[idx]
        ? `• ${currentGame.segments[idx].id ?? idx + 1}. ${currentGame.segments[idx].name}`
        : '• Run Concluída';

    let deltaMs = null;
    if (state.mode === 'manual') {
      let lastFilled = -1;
      for (let i = n - 1; i >= 0; i--) {
        if (state.splitDurationsMs[i] != null) {
          lastFilled = i;
          break;
        }
      }
      if (lastFilled >= 0) {
        deltaMs = getCompletedSumMs(lastFilled + 1) - getCumulativeTargetMs(lastFilled);
      }
    } else if (state.currentIndex >= n && n > 0) {
      deltaMs = totalMs - getTotalTargetMs();
    } else if (totalMs > 0 && n > 0) {
      const targetSoFar = getCumulativeTargetMs(state.currentIndex);
      if (totalMs > targetSoFar) {
        deltaMs = totalMs - targetSoFar;
      } else if (state.currentIndex > 0) {
        deltaMs = getCompletedSumMs(state.currentIndex) - getCumulativeTargetMs(state.currentIndex - 1);
      } else {
        deltaMs = totalMs - targetSoFar;
      }
    }

    if (deltaMs === null) {
      el.liveDeltaDisplay.textContent = '--';
      el.liveDeltaDisplay.className = 'delta-neutral';
    } else {
      el.liveDeltaDisplay.textContent = formatDelta(deltaMs);
      el.liveDeltaDisplay.className = deltaMs <= 0 ? 'delta-ahead' : 'delta-behind';
    }

    const totalTarget = getTotalTargetMs();
    const projected = deltaMs !== null ? Math.max(0, totalTarget + deltaMs) : totalTarget;
    el.paceDisplay.textContent = formatTimeHMS(projected, false);
    el.paceDisplay.className =
      deltaMs === null ? 'summary-value' : deltaMs <= 0 ? 'summary-value is-emerald' : 'summary-value is-rose';
    el.targetTotalLabel.textContent = `Meta total: ${formatTimeHMS(totalTarget, false)}`;
  }

  function renderHeaderAndControls() {
    if (!currentGame || !state) return;
    const n = getSegmentCount();
    const isTimer = state.mode === 'timer';
    const custom = isCustomGame(currentGame.id);

    el.customGameBadge.classList.toggle('hidden', !custom);
    el.removeCustomGameBtn.classList.toggle('hidden', !custom);

    el.gameTitle.textContent = currentGame.title;
    el.gameBadge.textContent = currentGame.badge || 'LiveSplit HUD';
    el.gameSubtitle.textContent = currentGame.subtitle || '';

    el.modeTimerBtn.classList.toggle('is-active', isTimer);
    el.modeTimerBtn.setAttribute('aria-selected', String(isTimer));
    el.modeManualBtn.classList.toggle('is-active', !isTimer);
    el.modeManualBtn.setAttribute('aria-selected', String(!isTimer));

    // Presets
    el.presetGroup.innerHTML = currentGame.presets
      .map(
        preset => `
          <button type="button" data-preset-id="${escapeHtml(preset.id)}" class="seg-btn preset-btn${
            state.preset === preset.id ? ' is-active' : ''
          }">${escapeHtml(preset.label)}</button>`
      )
      .join('');

    el.presetGroup.querySelectorAll('button[data-preset-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosen = getPresetById(btn.dataset.presetId);
        if (!chosen) return;
        state.preset = chosen.id;
        state.targetsMs = chosen.minutes.map(m => Math.round(m * 60 * 1000));
        saveState();
        renderAll();
        showToast(`Meta ajustada: ${chosen.label}`, 'info');
      });
    });

    el.timerControlsRow.classList.toggle('hidden', !isTimer);
    el.manualModeHint.classList.toggle('hidden', isTimer);
    el.soundToggle.checked = state.soundEnabled;

    // Status badge
    let dotClass = 'status-dot';
    let statusText = 'Pronto';
    if (!isTimer) {
      dotClass += ' is-manual';
      statusText = 'Soma Manual';
    } else if (state.currentIndex >= n) {
      dotClass += ' is-done';
      statusText = 'Concluída';
    } else if (state.running) {
      dotClass += ' is-running';
      statusText = 'Em andamento';
    } else if (state.accumulatedElapsedMs > 0) {
      dotClass += ' is-paused';
      statusText = 'Pausado';
    }
    el.timerStatusBadge.innerHTML = `<span class="${dotClass}"></span>${statusText}`;

    // Start / Pause button
    if (state.running) {
      el.startPauseText.textContent = 'Pausar';
      el.startPauseBtn.className = 'btn btn-primary-ctrl btn-pause';
      el.playIcon.innerHTML = '<path d="M6 5h4v14H6zm8 0h4v14h-4z"></path>';
    } else {
      el.startPauseText.textContent = state.accumulatedElapsedMs > 0 ? 'Continuar' : 'Iniciar';
      el.startPauseBtn.className = 'btn btn-primary-ctrl btn-start';
      el.playIcon.innerHTML = '<path d="M8 5v14l11-7z"></path>';
    }

    // PB Card
    if (state.pbMs != null) {
      el.pbDisplay.textContent = formatTimeHMS(state.pbMs, false);
      el.pbSub.textContent = 'Salvo localmente';
    } else {
      el.pbDisplay.textContent = '--:--:--';
      el.pbSub.textContent = 'Nenhuma run salva';
    }

    // Benchmark Card (optional per game)
    const bench = currentGame.benchmark;
    if (bench && bench.segmentIndex >= 0 && bench.segmentIndex < n) {
      el.benchmarkCard.classList.remove('hidden');
      el.summaryGrid.classList.remove('summary-grid-2');
      el.benchmarkTitle.textContent = bench.title || 'Benchmark';

      const bIdx = bench.segmentIndex;
      const benchDone = state.splitDurationsMs[bIdx] != null;
      if (benchDone) {
        const cumMs = getCompletedSumMs(bIdx + 1);
        const inWindow = cumMs <= bench.maxMinutes * 60 * 1000;
        el.benchmarkStatus.textContent = formatTimeHMS(cumMs, false);
        el.benchmarkStatus.className = `summary-value summary-value-sm ${inWindow ? 'is-emerald' : 'is-rose'}`;
        el.benchmarkSub.textContent = inWindow
          ? bench.okSub || `Dentro da meta (≤ ${bench.maxMinutes} min)`
          : bench.lateSub || `Acima de ${bench.maxMinutes} min — atenção!`;
      } else {
        el.benchmarkStatus.textContent = bench.pendingText || `Até ${bench.maxMinutes} min`;
        el.benchmarkStatus.className = 'summary-value summary-value-sm is-amber';
        el.benchmarkSub.textContent = bench.pendingSub || `Pendente (Trecho ${bIdx + 1})`;
      }
    } else {
      el.benchmarkCard.classList.add('hidden');
      el.summaryGrid.classList.add('summary-grid-2');
    }

    // Progress
    const completedCount =
      state.mode === 'manual' ? state.splitDurationsMs.filter(v => v != null).length : Math.min(n, state.currentIndex);
    const pct = n > 0 ? Math.round((completedCount / n) * 100) : 0;
    el.progressLabel.textContent = `Progresso: ${completedCount} / ${n} trechos concluídos`;
    el.progressPct.textContent = `${pct}%`;
    el.progressBar.style.width = `${pct}%`;

    const activeSeg = currentGame.segments[state.currentIndex];
    el.activeSplitIndicator.textContent = activeSeg
      ? `Ativo: #${activeSeg.id ?? state.currentIndex + 1} ${activeSeg.name}`
      : 'Run Concluída';

    el.runNotesInput.placeholder = currentGame.notesPlaceholder || 'Anote observações para a próxima tentativa...';
    if (document.activeElement !== el.runNotesInput) {
      el.runNotesInput.value = state.notes || '';
    }
  }

  function renderSplitsTable() {
    if (!currentGame || !state) return;
    let runningCumReal = 0;
    let runningCumTarget = 0;

    const rowsHtml = currentGame.segments
      .map((seg, i) => {
        const segNumber = seg.id ?? i + 1;
        const targetMs = state.targetsMs[i] || 0;
        runningCumTarget += targetMs;
        const realMs = state.splitDurationsMs[i];
        const isCompleted = realMs != null;
        if (isCompleted) runningCumReal += realMs;
        const isActive = state.mode === 'timer' && state.currentIndex === i;
        const isSelected = state.selectedTipSegment === i;
        const deltaMs = isCompleted ? runningCumReal - runningCumTarget : null;

        const rowClasses = [];
        if (isActive) rowClasses.push('is-active');
        else if (isSelected) rowClasses.push('is-selected');
        else if (isCompleted) rowClasses.push('is-completed');

        const statusIcon = isCompleted
          ? '<span class="status-circle is-done">✓</span>'
          : isActive
          ? `<span class="status-circle is-active">${escapeHtml(segNumber)}</span>`
          : `<span class="status-num-plain">${escapeHtml(segNumber)}</span>`;

        let badgeHtml = '';
        if (seg.badge && seg.badge.text) {
          const styleClass =
            seg.badge.style === 'amber'
              ? 'seg-badge-amber'
              : seg.badge.style === 'emerald'
              ? 'seg-badge-emerald'
              : 'seg-badge-rose';
          badgeHtml = `<span class="seg-badge ${styleClass}">${escapeHtml(seg.badge.text)}</span>`;
        }

        const realCell =
          state.mode === 'manual'
            ? `<input type="text" data-real-idx="${i}" value="${isCompleted ? escapeHtml(formatTimeShort(realMs, false)) : ''}" placeholder="MM:SS" class="inline-time-input real-input" />`
            : `<span class="${isCompleted ? 'cell-strong' : 'cell-faint'}">${isCompleted ? formatTimeShort(realMs, false) : '--:--'}</span>`;

        const deltaClass = deltaMs == null ? 'cell-faint' : deltaMs <= 0 ? 'delta-ahead' : 'delta-behind';

        return `
          <tr data-row-idx="${i}" class="${rowClasses.join(' ')}">
            <td class="cell-idx">${statusIcon}</td>
            <td>
              <div class="seg-name-wrap">
                <span>${escapeHtml(seg.name)}</span>
                ${badgeHtml}
              </div>
              <div class="seg-note">${escapeHtml(seg.note || '')}</div>
            </td>
            <td class="cell-num">
              <input type="text" data-target-idx="${i}" value="${escapeHtml(formatTimeShort(targetMs, false))}" class="inline-time-input target-input" />
            </td>
            <td class="cell-num cell-muted">${formatTimeShort(runningCumTarget, false)}</td>
            <td class="cell-num">${realCell}</td>
            <td class="cell-num ${isCompleted ? 'cell-light' : 'cell-faint'}">${isCompleted ? formatTimeShort(runningCumReal, false) : '--:--'}</td>
            <td class="cell-delta ${deltaClass}">${formatDelta(deltaMs)}</td>
          </tr>
        `;
      })
      .join('');

    el.splitsTableBody.innerHTML = rowsHtml;

    el.splitsTableBody.querySelectorAll('tr[data-row-idx]').forEach(tr => {
      tr.addEventListener('click', e => {
        if (e.target.tagName === 'INPUT') return;
        state.selectedTipSegment = Number(tr.dataset.rowIdx);
        saveState();
        renderSplitsTable();
        renderTips();
      });
    });

    el.splitsTableBody.querySelectorAll('.target-input').forEach(inp => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.targetIdx);
        const parsed = parseTimeInput(inp.value);
        if (parsed === null || Number.isNaN(parsed) || parsed < 0) {
          showToast('Meta inválida. Use MM:SS ou HH:MM:SS.', 'error');
          inp.value = formatTimeShort(state.targetsMs[idx], false);
          return;
        }
        state.targetsMs[idx] = parsed;
        saveState();
        renderAll();
      });
    });

    el.splitsTableBody.querySelectorAll('.real-input').forEach(inp => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.dataset.realIdx);
        if (!inp.value.trim()) {
          state.splitDurationsMs[idx] = null;
        } else {
          const parsed = parseTimeInput(inp.value);
          if (parsed === null || Number.isNaN(parsed) || parsed < 0) {
            showToast('Tempo inválido. Use MM:SS ou HH:MM:SS.', 'error');
            inp.value = state.splitDurationsMs[idx] != null ? formatTimeShort(state.splitDurationsMs[idx], false) : '';
            return;
          }
          state.splitDurationsMs[idx] = parsed;
        }
        saveState();
        renderAll();
      });
    });
  }

  function renderTips() {
    if (!currentGame || !state) return;
    const n = getSegmentCount();
    const tips = Array.isArray(currentGame.tips) ? currentGame.tips : [];
    const activeTipId = currentGame.segments[state.selectedTipSegment]?.tipId || tips[0]?.id;

    el.tipsHeaderLabel.textContent = `Rota por Trecho (${n} partes)`;
    el.toggleAllTipsBtn.textContent = state.expandAllTips ? 'Focar trecho atual' : 'Expandir todas';

    if (!tips.length) {
      el.tipsContainer.innerHTML = '<div class="tip-card"><p class="boss-text">Nenhuma dica cadastrada para este jogo. Clique em "Exportar JSON" para adicionar notas de rota, chefes ou regras.</p></div>';
      return;
    }

    el.tipsContainer.innerHTML = tips
      .map(tip => {
        const isHighlighted = tip.id === activeTipId;
        const isOpen = state.expandAllTips || isHighlighted;
        const itemsHtml = isOpen
          ? `<ul class="tip-items">
              ${tip.items
                .map((text, idx) => {
                  const key = `${tip.id}_${idx}`;
                  const checked = !!state.checkedTips[key];
                  return `
                    <li>
                      <label class="tip-check-label${checked ? ' is-checked' : ''}">
                        <input type="checkbox" data-tip-key="${escapeHtml(key)}" ${checked ? 'checked' : ''} />
                        <span>${escapeHtml(text)}</span>
                      </label>
                    </li>`;
                })
                .join('')}
            </ul>`
          : '';

        return `
          <div class="tip-card${isHighlighted ? ' is-highlighted' : ''}" data-tip-id="${escapeHtml(tip.id)}">
            <div class="tip-card-head">
              <h3 class="tip-card-title">${escapeHtml(tip.title)}</h3>
              ${isHighlighted ? '<span class="tip-current-badge">ATUAL</span>' : ''}
            </div>
            ${itemsHtml}
          </div>`;
      })
      .join('');

    el.tipsContainer.querySelectorAll('.tip-card-head').forEach(head => {
      head.addEventListener('click', () => {
        const tipId = head.parentElement.dataset.tipId;
        const segIdx = currentGame.segments.findIndex(s => s.tipId === tipId);
        if (segIdx >= 0) {
          state.selectedTipSegment = segIdx;
          saveState();
          renderSplitsTable();
          renderTips();
        }
      });
    });

    el.tipsContainer.querySelectorAll('input[data-tip-key]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.checkedTips[cb.dataset.tipKey] = cb.checked;
        saveState();
        renderTips();
      });
    });
  }

  function renderBosses() {
    if (!currentGame) return;
    const bosses = Array.isArray(currentGame.bosses) ? currentGame.bosses : [];
    if (!bosses.length) {
      el.bossesSection.classList.add('hidden');
      el.bossesContainer.innerHTML = '';
      return;
    }
    el.bossesSection.classList.remove('hidden');
    el.bossesSummaryLabel.textContent =
      currentGame.bossesSectionTitle || `Chefes — Ordem Cronológica (${bosses.length} encontros)`;

    el.bossesContainer.innerHTML = bosses
      .map(boss => {
        const bodyParts = Array.isArray(boss.details) && boss.details.length
          ? boss.details.map(line => `<p class="boss-text">${escapeHtml(line)}</p>`).join('')
          : `<p class="boss-text">${escapeHtml(boss.summary || '')}</p>`;

        return `
          <div class="boss-card${boss.highlight ? ' is-highlight' : ''}">
            <div class="boss-head">
              <h4 class="boss-name">${escapeHtml(boss.name || '')}</h4>
              ${boss.tag ? `<span class="boss-tag">${escapeHtml(boss.tag)}</span>` : ''}
            </div>
            ${bodyParts}
          </div>`;
      })
      .join('');
  }

  function renderRulesAndCombos() {
    if (!currentGame || !state) return;

    const rules = currentGame.rules;
    if (rules && Array.isArray(rules.items) && rules.items.length) {
      el.rulesCard.classList.remove('hidden');
      el.rulesCard.innerHTML = `
        <h3 class="info-box-title">${escapeHtml(rules.title || 'Regras da Run')}</h3>
        <ul class="rules-list">
          ${rules.items
            .map(
              item => `
                <li>
                  ${item.label ? `<strong>${escapeHtml(item.label)}</strong> ` : ''}${escapeHtml(item.text || '')}
                </li>`
            )
            .join('')}
        </ul>`;
    } else {
      el.rulesCard.classList.add('hidden');
      el.rulesCard.innerHTML = '';
    }

    const combos = currentGame.combos;
    if (combos && Array.isArray(combos.items) && combos.items.length) {
      el.combosCard.classList.remove('hidden');
      el.combosCard.innerHTML = `
        <h3 class="info-box-title">${escapeHtml(combos.title || 'Combos & Desafios')}</h3>
        <div class="combos-list">
          ${combos.items
            .map(item => {
              const checked = item.required ? true : !!state.combos[item.id];
              return `
                <label class="combo-item${item.required ? ' is-required' : ''}">
                  <div>
                    <div class="combo-title">
                      ${escapeHtml(item.title || '')}
                      ${item.tag ? `<span class="combo-req-tag">${escapeHtml(item.tag)}</span>` : ''}
                    </div>
                    <div class="combo-desc">${escapeHtml(item.description || '')}</div>
                  </div>
                  <input type="checkbox" data-combo-id="${escapeHtml(item.id)}" ${checked ? 'checked' : ''} ${item.required ? 'disabled' : ''} />
                </label>`;
            })
            .join('')}
        </div>
        ${combos.note ? `<p class="combo-note">${escapeHtml(combos.note)}</p>` : ''}`;

      el.combosCard.querySelectorAll('input[data-combo-id]:not(:disabled)').forEach(cb => {
        cb.addEventListener('change', () => {
          state.combos[cb.dataset.comboId] = cb.checked;
          saveState();
        });
      });
    } else {
      el.combosCard.classList.add('hidden');
      el.combosCard.innerHTML = '';
    }
  }

  function renderSourcesFooter() {
    if (!currentGame) return;
    const sources = Array.isArray(currentGame.sources) ? currentGame.sources : [];
    if (!sources.length) {
      el.sourcesFooter.innerHTML = 'Speedrun Tracker multi-jogo — dados salvos localmente no navegador.';
      return;
    }
    const linksHtml = sources
      .map(
        src =>
          `<a href="${escapeHtml(sanitizeUrl(src.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label || src.url)}</a>`
      )
      .join(' • ');
    el.sourcesFooter.innerHTML = `Fontes da rota: ${linksHtml}`;
  }

  function renderAll() {
    if (!currentGame || !state) return;
    renderHeaderAndControls();
    renderSplitsTable();
    renderTips();
    renderBosses();
    renderRulesAndCombos();
    renderSourcesFooter();
    renderTimerDisplay();
  }

  // ---------- SUMMARY & CSV ----------
  function buildSummaryText() {
    const preset = getPresetById(state.preset);
    const lines = [
      `${currentGame.shortTitle || currentGame.title} — Resumo da Run`,
      `Preset: ${preset ? preset.label : state.preset} | Modo: ${state.mode === 'timer' ? 'Cronômetro' : 'Soma Manual'}`,
      '----------------------------------------',
    ];
    let cumReal = 0;
    let cumTarget = 0;
    currentGame.segments.forEach((seg, i) => {
      const segNum = seg.id ?? i + 1;
      const t = state.targetsMs[i] || 0;
      cumTarget += t;
      const r = state.splitDurationsMs[i];
      if (r != null) {
        cumReal += r;
        lines.push(`${segNum}. ${seg.name}: ${formatTimeShort(r, false)} (Acum: ${formatTimeShort(cumReal, false)} | ${formatDelta(cumReal - cumTarget)})`);
      } else {
        lines.push(`${segNum}. ${seg.name}: -- (Meta: ${formatTimeShort(t, false)})`);
      }
    });
    lines.push('----------------------------------------');
    lines.push(`Total: ${formatTimeHMS(getTotalElapsedMs(), false)} | Meta Total: ${formatTimeHMS(getTotalTargetMs(), false)}`);
    if (state.notes && state.notes.trim()) {
      lines.push(`Notas: ${state.notes.trim()}`);
    }
    return lines.join('\n');
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        showToast('Resumo copiado para a área de transferência!', 'success');
        return;
      } catch {
        // Fallback below
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Resumo copiado para a área de transferência!', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
    ta.remove();
  }

  function exportCsv() {
    if (!currentGame || !state) return;
    const header = ['#', 'Trecho', 'Meta', 'Meta Acumulada', 'Tempo Real', 'Acumulado Real', 'Delta'];
    let cumReal = 0;
    let cumTarget = 0;
    const rows = currentGame.segments.map((seg, i) => {
      const segNum = seg.id ?? i + 1;
      const t = state.targetsMs[i] || 0;
      cumTarget += t;
      const r = state.splitDurationsMs[i];
      if (r != null) cumReal += r;
      const delta = r != null ? formatDelta(cumReal - cumTarget) : '';
      const escapedName = `"${String(seg.name).replace(/"/g, '""')}"`;
      return [
        segNum,
        escapedName,
        formatTimeShort(t, false),
        formatTimeShort(cumTarget, false),
        r != null ? formatTimeShort(r, false) : '',
        r != null ? formatTimeShort(cumReal, false) : '',
        delta,
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentGame.id}_speedrun_splits.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV exportado!', 'success');
  }

  // ---------- ANIMATION LOOP ----------
  function tick() {
    if (currentGame && state && state.running && state.mode === 'timer') {
      renderTimerDisplay();
    }
    rafId = requestAnimationFrame(tick);
  }

  // ---------- EVENT LISTENERS ----------
  el.gameSelect.addEventListener('change', () => {
    const selectedId = el.gameSelect.value;
    if (selectedId && (!currentGame || selectedId !== currentGame.id)) {
      switchGame(selectedId, { announce: true });
    }
  });

  el.importJsonBtn.addEventListener('click', () => {
    el.importJsonInput.value = '';
    el.importJsonInput.click();
  });

  el.importJsonInput.addEventListener('change', () => {
    const file = el.importJsonInput.files && el.importJsonInput.files[0];
    if (file) handleImportFile(file);
  });

  el.exportJsonBtn.addEventListener('click', exportCurrentGameJson);

  el.removeCustomGameBtn.addEventListener('click', () => {
    if (!currentGame || !isCustomGame(currentGame.id)) return;
    openConfirm(
      'Remover Jogo Customizado?',
      `Remover "${currentGame.title}" da lista local? Seu PB e notas permanecem salvos caso reimporte depois.`,
      removeCurrentCustomGame
    );
  });

  el.modeTimerBtn.addEventListener('click', () => {
    if (!state) return;
    state.mode = 'timer';
    saveState();
    renderAll();
  });

  el.modeManualBtn.addEventListener('click', () => {
    if (!state) return;
    if (state.running) toggleStartPause();
    state.mode = 'manual';
    saveState();
    renderAll();
  });

  el.soundToggle.addEventListener('change', () => {
    if (!state) return;
    state.soundEnabled = el.soundToggle.checked;
    saveState();
  });

  el.startPauseBtn.addEventListener('click', toggleStartPause);
  el.splitBtn.addEventListener('click', doSplit);
  el.undoBtn.addEventListener('click', undoSplit);
  el.syncIgtBtn.addEventListener('click', openSyncModal);
  el.resetRunBtn.addEventListener('click', () =>
    openConfirm('Resetar Run?', 'Zerar o cronômetro e os tempos dos trechos desta run?', resetRun)
  );
  el.clearRunBtn.addEventListener('click', () =>
    openConfirm('Zerar Run?', 'Limpar todos os tempos preenchidos nesta run?', resetRun)
  );

  el.cancelSyncBtn.addEventListener('click', closeSyncModal);
  el.confirmSyncBtn.addEventListener('click', applySyncIgt);
  el.syncIgtInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') applySyncIgt();
    if (e.key === 'Escape') closeSyncModal();
  });

  el.cancelConfirmBtn.addEventListener('click', closeConfirm);
  el.acceptConfirmBtn.addEventListener('click', () => {
    const fn = pendingConfirmAction;
    closeConfirm();
    if (fn) fn();
  });

  el.savePbBtn.addEventListener('click', () => {
    if (!state) return;
    const total = getTotalElapsedMs();
    if (total <= 0) {
      showToast('Inicie ou preencha uma run antes de salvar como PB.', 'error');
      return;
    }
    state.pbMs = total;
    saveState();
    renderHeaderAndControls();
    showToast(`PB salvo: ${formatTimeHMS(total, false)}!`, 'success');
  });

  el.copySummaryBtn.addEventListener('click', () => {
    if (!currentGame || !state) return;
    copyToClipboard(buildSummaryText());
  });

  el.exportCsvBtn.addEventListener('click', exportCsv);

  el.runNotesInput.addEventListener('input', () => {
    if (!state) return;
    state.notes = el.runNotesInput.value;
    saveState();
  });

  el.toggleAllTipsBtn.addEventListener('click', () => {
    if (!state) return;
    state.expandAllTips = !state.expandAllTips;
    saveState();
    renderTips();
  });

  document.querySelectorAll('.side-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.side-tab-btn').forEach(b => {
        const active = b.dataset.tab === target;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.side-tab-panel').forEach(panel => {
        panel.classList.toggle('hidden', panel.id !== `tab-${target}`);
      });
    });
  });

  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (!el.syncModal.classList.contains('hidden') || !el.confirmModal.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        closeSyncModal();
        closeConfirm();
      }
      return;
    }
    if (!currentGame || !state || state.mode !== 'timer') return;

    if (e.code === 'Space') {
      e.preventDefault();
      toggleStartPause();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      doSplit();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      undoSplit();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      openConfirm('Resetar Run?', 'Zerar o cronômetro e os tempos dos trechos desta run?', resetRun);
    }
  });

  // ---------- INIT ----------
  initCatalogAndGame();
  if (!rafId) {
    tick();
  }
})();
