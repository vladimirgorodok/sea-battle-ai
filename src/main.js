// Сборка интерфейса и управление сессией игры.

import {
  createGame, TOTAL_SHIPS, FLEET, BOARD_SIZE, LETTERS, cellName, rowOf, colOf,
  createPlacement, startBattle, autoPlaceFleet, placeShip, playerFire, aiFire, surrender,
  hasFullFleet, countShots, countHits, remainingToPlace, shipName,
} from './game.js';
import { createAiBrain } from './ai.js';
import { pickRiddle } from './riddles.js';
import { parseCoordinate, matchRiddleOption } from './commands.js';
import {
  PERSONAS, getPersona, buildContext, fillTemplate, pickPhrase, offlineReply,
  emotionInfo, EVENT_EMOTIONS, describeEventForLlm,
} from './personas.js';
import { LLM_PRESETS, isLlmConfigured, generateBanter, testLlm } from './llm.js';
import {
  VoiceEngine, SpeechInput, getBrowserVoices, russianVoices,
  cleanForSpeech, recognitionErrorMessage,
} from './voice.js';
import { Sfx } from './sfx.js';
import { computeHints } from './hints.js';
import { loadSettings, saveSettings, loadProfile, saveProfile } from './storage.js';
import { emptyProfile, applyGameResult, summarizeProfile, percent } from './stats.js';

let settings = loadSettings(localStorage);
let profile = loadProfile(localStorage);
let persona = getPersona(settings.personaId);

let engine, speech, sfx;
let game = null, ai = null;
let riddleCurrent = null;
let riddleLastId = null;
let firstByRiddle = null;
let activeComposer = null;
let voiceSpeaking = false;
let lastEventPhrase = {};
let lastChatSpeak = null;
let peekOwn = false;
let boardFocus = 'enemy';
let chatPreviewText = '';
let shotBusy = false;
let heldFocus = null;
let autoMic = false;
let autoMicBlocked = false;
const SHOT_HOLD_MS = 850;

const els = {
  tabBtn: (id) => document.getElementById(`tab-btn-${id}`),
  panel: (id) => document.getElementById(`tab-${id}`),
  personaKicker: document.getElementById('persona-kicker'),
  personaName: document.getElementById('persona-name'),
  personaRole: document.getElementById('persona-role'),
  personaTagline: document.getElementById('persona-tagline'),
  personaAvatar: document.getElementById('persona-avatar'),
  personaInitial: document.getElementById('persona-initial'),
  moodEmoji: document.getElementById('mood-emoji'),
  moodLabel: document.getElementById('mood-label'),
  moodDot: document.getElementById('mood-dot'),
  moodPill: document.getElementById('mood-pill'),
  voiceWave: document.getElementById('voice-wave'),
  aiChip: document.getElementById('ai-chip'),
  aiChipText: document.getElementById('ai-chip-text'),
  soundToggle: document.getElementById('sound-toggle'),
  resultBanner: document.getElementById('result-banner'),
  resultSymbol: document.getElementById('result-symbol'),
  resultTitle: document.getElementById('result-title'),
  resultSubtitle: document.getElementById('result-subtitle'),
  gameoverModal: document.getElementById('gameover-modal'),
  gameoverEmoji: document.getElementById('gameover-emoji'),
  gameoverKicker: document.getElementById('gameover-kicker'),
  gameoverTitle: document.getElementById('gameover-title'),
  gameoverSubtitle: document.getElementById('gameover-subtitle'),
  gameoverStats: document.getElementById('gameover-stats'),
  riddleText: document.getElementById('riddle-text'),
  riddleOptions: document.getElementById('riddle-options'),
  riddleVerdict: document.getElementById('riddle-verdict'),
  verdictIcon: document.getElementById('verdict-icon'),
  verdictTitle: document.getElementById('verdict-title'),
  verdictText: document.getElementById('verdict-text'),
  riddleContinue: document.getElementById('riddle-continue'),
  riddleMic: document.getElementById('riddle-mic'),
  riddleForm: document.getElementById('riddle-form'),
  riddleAnswer: document.getElementById('riddle-answer'),
  riddleReplay: document.getElementById('riddle-replay'),
  riddleFirstNote: document.getElementById('riddle-first-note'),
  setupProgress: document.getElementById('setup-progress'),
  setupBoard: document.getElementById('setup-board'),
  fleetDock: document.getElementById('fleet-dock'),
  btnRotate: document.getElementById('btn-rotate'),
  orientationLabel: document.getElementById('orientation-label'),
  btnRandom: document.getElementById('btn-random'),
  btnClear: document.getElementById('btn-clear'),
  btnStartBattle: document.getElementById('btn-start-battle'),
  setupHint: document.getElementById('setup-hint'),
  turnStatus: document.getElementById('turn-status'),
  turnTitle: document.getElementById('turn-title'),
  turnSubtitle: document.getElementById('turn-subtitle'),
  scorePlayer: document.getElementById('score-player'),
  scoreAi: document.getElementById('score-ai'),
  scoreAiLabel: document.getElementById('score-ai-label'),
  btnSurrender: document.getElementById('btn-surrender'),
  btnRematchTop: document.getElementById('btn-rematch-top'),
  btnPeek: document.getElementById('btn-peek'),
  boards: document.getElementById('boards'),
  enemyCard: document.getElementById('enemy-card'),
  playerCard: document.getElementById('player-card'),
  enemyBoard: document.getElementById('enemy-board'),
  playerBoard: document.getElementById('player-board'),
  enemyCover: document.getElementById('enemy-cover'),
  playerCover: document.getElementById('player-cover'),
  enemyBadge: document.getElementById('enemy-badge'),
  playerBadge: document.getElementById('player-badge'),
  enemyBoardTitle: document.getElementById('enemy-board-title'),
  enemyFoot: document.getElementById('enemy-foot'),
  playerBoardTitle: document.getElementById('player-board-title'),
  playerFoot: document.getElementById('player-foot'),
  chatAvatar: document.getElementById('chat-avatar'),
  chatInitial: document.getElementById('chat-initial'),
  chatName: document.getElementById('chat-name'),
  chatStatus: document.getElementById('chat-status'),
  chatWave: document.getElementById('chat-wave'),
  chatLog: document.getElementById('chat-log'),
  chatSuggestions: document.getElementById('chat-suggestions'),
  chatMic: document.getElementById('chat-mic'),
  battleMic: document.getElementById('battle-mic'),
  autoMic: document.getElementById('auto-mic'),
  chatPanel: document.getElementById('chat-panel'),
  chatBody: document.getElementById('chat-body'),
  chatToggle: document.getElementById('chat-toggle'),
  chatToggleLabel: document.getElementById('chat-toggle-label'),
  chatPreview: document.getElementById('chat-preview'),
  chatForm: document.getElementById('chat-form'),
  chatInput: document.getElementById('chat-input'),
  statsContent: document.getElementById('stats-content'),
  settingsForm: document.getElementById('settings-form'),
  presetSelect: document.getElementById('llm-preset'),
  presetNote: document.getElementById('llm-preset-note'),
  llmStatusChip: document.getElementById('llm-status-chip'),
  llmTest: document.getElementById('llm-test'),
  llmTestStatus: document.getElementById('llm-test-status'),
  voiceTest: document.getElementById('voice-test'),
  voiceTestStatus: document.getElementById('voice-test-status'),
  saveStatus: document.getElementById('save-status'),
  resetStats: document.getElementById('reset-stats'),
  statsNewGame: document.getElementById('stats-new-game'),
  btnRematchModal: document.getElementById('btn-rematch-modal'),
  btnInspect: document.getElementById('btn-inspect'),
};

function $all(selector) { return [...document.querySelectorAll(selector)]; }

function textEls(selector, value) {
  $all(selector).forEach((el) => { el.textContent = value; });
}

function setSettingInput(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.type === 'checkbox') el.checked = !!value;
  else if (el.type === 'radio') { if (el.value === String(value)) el.checked = true; }
  else el.value = value ?? '';
}

function updateTtsVoiceList() {
  const select = els.presetSelect.closest('.settings-card') ? document.getElementById('tts-voice') : null;
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">Авто — подобрать под персонажа</option>';
  const voices = getBrowserVoices();
  const ru = russianVoices(voices);
  ru.forEach((voice) => {
    const option = document.createElement('option');
    option.value = voice.voiceURI;
    option.textContent = `${voice.name} (${voice.lang})`;
    select.appendChild(option);
  });
  if (!ru.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Русский голос не найден — системный по умолчанию';
    option.disabled = true;
    select.appendChild(option);
  }
  select.value = current;
  if (!select.value) select.value = '';
  const diag = document.getElementById('tts-diagnostics');
  if (diag) {
    const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    if (!supported) {
      diag.textContent = 'Этот браузер не поддерживает синтез речи — озвучка недоступна.';
      diag.dataset.tone = 'error';
    } else if (!voices.length) {
      diag.textContent = 'Система пока не сообщила ни одного голоса. Нажми «Проверить голос»: если тишина — включи TTS и русский голос в настройках устройства.';
      diag.dataset.tone = 'warning';
    } else if (!ru.length) {
      diag.textContent = `В системе ${voices.length} голос(ов), но русского нет — озвучка будет молчать. Установи русский голос в настройках синтеза речи (TTS) устройства.`;
      diag.dataset.tone = 'warning';
    } else {
      diag.textContent = `Доступно русских голосов: ${ru.length} из ${voices.length}.`;
      diag.dataset.tone = 'ok';
    }
  }
}

function showToast(message, tone = 'info', ms = 4000) {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.tone = tone;
  el.innerHTML = `<strong>${escapeHtml(message)}</strong><button class="close" aria-label="Закрыть">×</button>`;
  el.querySelector('.close').onclick = () => el.remove();
  stack.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function setSpeaking(speaking) {
  voiceSpeaking = speaking;
  els.voiceWave.classList.toggle('speaking', speaking);
  if (els.chatWave) els.chatWave.classList.toggle('speaking', speaking);
}

function setListening(listening) {
  for (const id of ['riddle-mic', 'chat-mic', 'battle-mic']) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('is-listening', listening);
  }
  const hint = document.getElementById('riddle-mic-hint');
  if (hint) hint.textContent = listening ? 'Говори…' : '';
}

function applyPersonaUI() {
  const p = persona;
  document.documentElement.style.setProperty('--avatar-a', p.avatarColors[0]);
  document.documentElement.style.setProperty('--avatar-b', p.avatarColors[1]);
  document.documentElement.style.setProperty('--persona-accent', p.accent);
  els.personaInitial.textContent = p.name[0] || 'Н';
  els.chatInitial.textContent = p.name[0] || 'Н';
  els.personaName.textContent = p.name;
  els.personaRole.textContent = p.role;
  els.personaTagline.textContent = p.tagline;
  textEls('[data-persona-name]', p.name);
  textEls('[data-persona-genitive]', p.genitive || 'Ники');
  els.personaKicker.textContent = p.gender === 'm' ? 'Твой соперник' : 'Твоя соперница';
  setMood('chat', false);
  updateScoreLabels();
  els.chatName.textContent = p.name;
  setAiChip();
}

function setAiChip() {
  const configured = isLlmConfigured(settings.llm) && settings.llm.enabled !== false;
  const preset = LLM_PRESETS.find((pr) => pr.baseUrl === settings.llm.baseUrl && pr.model === settings.llm.model);
  els.aiChip.classList.toggle('ai-active', configured);
  els.aiChipText.textContent = configured ? `ИИ: ${preset ? preset.label : settings.llm.model}` : 'Локальные реплики';
  els.llmStatusChip.textContent = configured ? 'ИИ подключён' : 'Локальные реплики';
}

function setMood(eventId, speak = true) {
  const emotion = EVENT_EMOTIONS[eventId] || 'neutral';
  const info = emotionInfo(emotion, persona);
  els.moodEmoji.textContent = info.emoji;
  els.moodLabel.textContent = info.label;
  els.moodLabel.style.color = info.color;
  els.moodDot.style.backgroundColor = info.color;
  if (speak && els.personaAvatar) els.personaAvatar.classList.add('active');
  setTimeout(() => els.personaAvatar.classList.remove('active'), 900);
}

function updateScoreLabels() {
  const f = persona.gender === 'm' ? 'потопил' : 'потопила';
  els.scoreAiLabel.textContent = `${persona.name} ${f}`;
}

function setSoundIcon(on) {
  els.soundToggle.setAttribute('aria-pressed', String(on));
}

async function speak(text, { eventId = 'chat', force = false, log = true } = {}) {
  const line = cleanForSpeech(text);
  if (!line) return;
  if (eventId && EVENT_EMOTIONS[eventId]) setMood(eventId, false);
  if (log) appendChatMessage('ai', line, EVENT_EMOTIONS[eventId] || 'neutral', '');
  await engine.speak(line, persona, { force });
}

async function sayEvent(eventId, context = {}, force = false) {
  const now = Date.now();
  if (lastEventPhrase[eventId] && now - lastEventPhrase[eventId].time < 1500) return;
  const ctx = battleContext(context);
  let line;
  const significant = ['riddleCorrect', 'riddleWrong', 'playerStarts', 'aiStarts', 'playerSunk', 'aiSunk', 'win', 'lose'];
  if (isLlmConfigured(settings.llm) && settings.llm.enabled !== false) {
    try {
      line = await generateBanter({
        llm: settings.llm, persona, event: eventId, context: ctx,
      });
    } catch (error) {
      if (error.code === 'not_configured') line = pickPhrase(persona, eventId, ctx, lastEventPhrase[eventId]?.text);
      else {
        line = pickPhrase(persona, eventId, ctx, lastEventPhrase[eventId]?.text);
        console.warn('LLM event skipped', error.code);
      }
    }
  } else {
    line = pickPhrase(persona, eventId, ctx, lastEventPhrase[eventId]?.text);
  }
  lastEventPhrase[eventId] = { time: now, text: line };
  await speak(line, { eventId, force, log: significant.includes(eventId) });
  return line;
}

function battleContext(extra = {}) {
  const aiSunk = TOTAL_SHIPS - (game ? aiShipsLeft(game) : TOTAL_SHIPS);
  const playerSunk = TOTAL_SHIPS - (game ? playerShipsLeft(game) : TOTAL_SHIPS);
  return buildContext({
    name: settings.playerName,
    playerSunk,
    aiSunk,
    ...extra,
  });
}

function aiShipsLeft(g) { return g.ai.ships.filter((s) => !s.sunk).length; }
function playerShipsLeft(g) { return g.player.ships.filter((s) => !s.sunk).length; }

async function appendChatMessage(side, text, emotion = 'neutral', source = '') {
  const info = emotionInfo(emotion, persona);
  const el = document.createElement('div');
  el.className = `chat-msg ${side}`;
  const initial = side === 'ai' ? persona.name[0] : 'Т';
  el.innerHTML = `
    <span class="chat-avatar-mini" aria-hidden="true">${initial}</span>
    <div class="chat-bubble ${source === 'system' ? 'is-system' : ''} ${source === 'thinking' ? 'is-thinking' : ''}">
      <span class="chat-msg-text">${escapeHtml(text)}</span>
      ${source ? `<span class="chat-meta">${escapeHtml(source)}</span>` : ''}
    </div>`;
  els.chatLog.appendChild(el);
  els.chatLog.scrollTop = els.chatLog.scrollHeight;
  if (source !== 'thinking' && side !== 'system') {
    chatPreviewText = `${side === 'player' ? 'Ты' : persona.name}: ${text}`;
    if (els.chatPreview) {
      els.chatPreview.textContent = chatPreviewText;
      els.chatPreview.hidden = !els.chatPanel?.classList.contains('is-collapsed');
    }
  }
  return el;
}

function setChatExpanded(expanded) {
  if (!els.chatPanel) return;
  els.chatPanel.classList.toggle('is-collapsed', !expanded);
  if (els.chatBody) els.chatBody.hidden = !expanded;
  if (els.chatToggle) {
    els.chatToggle.setAttribute('aria-expanded', String(expanded));
    els.chatToggle.title = expanded ? 'Свернуть диалог' : 'Развернуть диалог';
  }
  if (els.chatToggleLabel) els.chatToggleLabel.textContent = expanded ? 'Свернуть' : 'Диалог';
  if (els.chatPreview) els.chatPreview.hidden = expanded || !chatPreviewText;
}

function applyBoardFocus() {
  if (!els.enemyCard || !els.playerCard) return;
  const inBattle = Boolean(game && game.phase === 'battle');
  const playerTurn = Boolean(game && game.turn === 'player');
  let focus = boardFocus;
  if (inBattle && heldFocus) focus = heldFocus;
  else if (focus !== 'both' && inBattle) {
    if (inBattle && playerTurn && peekOwn) focus = 'player';
    else focus = playerTurn ? 'enemy' : 'player';
  }
  els.enemyCard.hidden = focus === 'player';
  els.playerCard.hidden = focus === 'enemy';
  els.boards.dataset.focus = focus;
  els.enemyCover.hidden = true;
  els.playerCover.hidden = true;
  if (els.btnPeek) {
    const canPeek = inBattle && playerTurn;
    els.btnPeek.hidden = !canPeek;
    els.btnPeek.textContent = peekOwn ? 'К полю соперника' : 'Своё поле';
    els.btnPeek.setAttribute('aria-pressed', String(canPeek && peekOwn));
  }
}

function setStatus(whose, subtitle) {
  const player = whose === 'player';
  peekOwn = false;
  boardFocus = 'enemy';
  els.turnStatus.dataset.turn = whose;
  els.turnTitle.textContent = player ? 'Твой ход' : `Ходит ${persona.name}`;
  els.turnSubtitle.textContent = subtitle || (player ? 'Выбери клетку на поле соперника или скажи «Бэ пять»' : `${persona.name} целится…`);
  els.enemyBadge.textContent = player ? 'Твой ход' : 'Соперник целится';
  els.playerBadge.textContent = player ? 'Твоя очередь' : 'Под прицелом';
  $all('.board-card').forEach((card) => {
    card.classList.toggle('enemy-active', player && card.id === 'enemy-card');
    card.classList.toggle('ai-active', !player && card.id === 'player-card');
  });
  applyBoardFocus();
}

function renderCell(boardEl, index, state) {
  const cell = boardEl.querySelector(`button[data-cell="${index}"]`);
  if (!cell) return;
  cell.className = '';
  cell.dataset.state = state || '';
  cell.classList.add(`is-${state || 'empty'}`);
  if (state === 'ship') cell.classList.add('is-ship');
}

function renderBoards() {
  if (!game) return;
  renderGrid(els.enemyBoard, game.ai.board, game.ai.ships, false);
  renderGrid(els.playerBoard, game.player.board, game.player.ships, true);
  applyHintMarks();
}

function applyHintMarks() {
  if (!els.enemyBoard) return;
  const hints = settings.hintsEnabled && game && game.phase === 'battle'
    ? computeHints(game.ai.board)
    : new Set();
  els.enemyBoard.querySelectorAll('button[data-cell]').forEach((cell) => {
    cell.classList.toggle('is-no-target', hints.has(Number(cell.dataset.cell)));
  });
}

function renderGrid(boardEl, board, ships, own) {
  for (let index = 0; index < 100; index += 1) {
    const cell = boardEl.querySelector(`button[data-cell="${index}"]`);
    if (!cell) continue;
    cell.className = '';
    const shot = board.shots[index];
    if (shot === 'miss') cell.classList.add('is-miss');
    else if (shot === 'hit') cell.classList.add('is-hit');
    else if (shot === 'sunk') cell.classList.add('is-sunk');
    else if (own && board.cells[index]) cell.classList.add('is-ship');
    cell.classList.remove('is-target');
  }
}

function buildBoard(boardEl, onCellClick, onCellEnter, onCellLeave) {
  boardEl.innerHTML = '';
  boardEl.appendChild(document.createElement('span')).className = 'coord coord-corner';
  LETTERS.forEach((letter) => {
    const span = document.createElement('span'); span.className = 'coord col'; span.textContent = letter; boardEl.appendChild(span);
  });
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const num = document.createElement('span'); num.className = 'coord row'; num.textContent = row + 1; boardEl.appendChild(num);
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const index = row * 10 + col;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.cell = String(index);
      button.title = `${LETTERS[col]}${row + 1}`;
      button.addEventListener('click', () => onCellClick(index));
      if (onCellEnter) button.addEventListener('pointerenter', () => onCellEnter(index));
      if (onCellLeave) button.addEventListener('pointerleave', () => onCellLeave(index));
      boardEl.appendChild(button);
    }
  }
}

// ---------- жеребьёвка ----------

function setupRiddle() {
  riddleCurrent = pickRiddle(Math.random, riddleLastId);
  riddleLastId = riddleCurrent.id;
  firstByRiddle = null;
  els.riddleText.textContent = riddleCurrent.text;
  els.riddleOptions.innerHTML = '';
  els.riddleVerdict.hidden = true;
  els.riddleAnswer.value = '';
  els.riddleAnswer.disabled = false;
  els.riddleContinue.disabled = true;
  riddleCurrent.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'riddle-option';
    button.dataset.index = String(index);
    button.innerHTML = `<span class="option-art" aria-hidden="true">${option.emoji}</span><span class="option-label">${escapeHtml(option.label)}</span><span class="option-mark"></span>`;
    button.onclick = () => selectRiddleOption(index);
    els.riddleOptions.appendChild(button);
  });
  const noteF = persona.gender === 'f' ? 'соперница' : 'соперник';
  els.riddleFirstNote.textContent = `Угадаешь — первый ход твой. Не угадаешь — первой стреляет ${noteF}. Жеребьёвка честная, без поддавков.`;
  setMood('riddleIntro');
  (async () => {
    await engine.speak(pickPhrase(persona, 'riddleIntro', battleContext()), persona, { force: false });
    await engine.speak(riddleCurrent.text, persona, { force: false });
  })();
}

async function selectRiddleOption(index) {
  if (riddleCurrent.options.some((o) => o.selected)) return;
  const correct = riddleCurrent.options[index].correct;
  riddleCurrent.options.forEach((option, i) => {
    const button = els.riddleOptions.children[i];
    option.selected = true;
    button.disabled = true;
    if (i === index) button.classList.add(correct ? 'is-selected' : 'is-wrong');
    if (correct && i !== index) button.classList.add('is-correct');
  });
  firstByRiddle = correct ? 'player' : 'ai';
  const eventId = correct ? 'riddleCorrect' : 'riddleWrong';
  const ctx = battleContext({});
  els.riddleVerdict.hidden = false;
  els.riddleVerdict.dataset.ok = String(correct);
  els.verdictIcon.textContent = correct ? '✓' : '✗';
  els.verdictTitle.textContent = correct
    ? 'Верно! Первый ход твой.'
    : `Не угадал. Первый ход у ${persona.name}.`;
  els.verdictText.textContent = `${riddleCurrent.explain} Правильный ответ: ${riddleCurrent.options.find((o) => o.correct).emoji} ${escapeHtml(riddleCurrent.options.find((o) => o.correct).label)}.`;
  els.riddleContinue.disabled = false;
  await sayEvent(eventId, ctx);
  sfx.play(correct ? 'win' : 'lose');
}

function setPlayPhase(phase) {
  const panel = document.getElementById('tab-play');
  if (panel) panel.dataset.phase = phase;
}

els.riddleContinue.onclick = async () => {
  setPlayPhase('setup');
  document.getElementById('phase-draw').hidden = true;
  document.getElementById('phase-setup').hidden = false;
  renderSetup();
  setMood('playerStarts');
};

els.riddleReplay.onclick = async () => {
  await engine.speak(riddleCurrent.text, persona, { force: true });
};

els.riddleForm.onsubmit = (event) => {
  event.preventDefault();
  processRiddleTextAnswer(els.riddleAnswer.value.trim());
};

async function processRiddleTextAnswer(text) {
  if (!riddleCurrent || riddleCurrent.options.some((o) => o.selected)) return;
  const index = matchRiddleOption(riddleCurrent, text);
  if (index === -1) {
    showToast('Такой вариант не подходит. Выбери картинку или повтори ответ.', 'error');
    return;
  }
  await selectRiddleOption(index);
}

// ---------- расстановка ----------

let setupSelectedSize = null;
let setupOrientation = 'h';
let setupHoverIndex = null;

function renderSetup() {
  const remaining = remainingToPlace(game.player.ships);
  els.fleetDock.innerHTML = '';
  let placed = 0;
  FLEET.forEach((type) => {
    const left = type.count - game.player.ships.filter((s) => s.size === type.size).length;
    placed += type.count - left;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `fleet-card ${left === 0 ? 'is-done' : ''} ${setupSelectedSize === type.size && !left ? '' : setupSelectedSize === type.size ? 'is-active' : ''}`;
    card.dataset.size = String(type.size);
    card.innerHTML = `
      <div class="fleet-segs">${Array.from({ length: type.size }, () => '<span class="fleet-seg"></span>').join('')}</div>
      <span class="fleet-name">${escapeHtml(type.name)}</span>
      <span class="fleet-count">×${type.count} / осталось ${left}</span>
    `;
    card.onclick = () => {
      setupSelectedSize = left === 0 ? null : type.size;
      renderSetup();
      if (setupSelectedSize) showToast(`Выбран ${shipName(type.size)} (${type.size} клетки)`, 'info', 1500);
    };
    els.fleetDock.appendChild(card);
  });
  els.setupProgress.textContent = `${placed} / ${TOTAL_SHIPS} кораблей`;
  els.btnStartBattle.disabled = placed < TOTAL_SHIPS;
  renderPlacementBoard();
  renderSetupHover();
}

function renderPlacementBoard() {
  const board = game.player.board;
  for (let index = 0; index < 100; index += 1) {
    const cell = els.setupBoard.querySelector(`button[data-cell="${index}"]`);
    cell.classList.toggle('is-ship', !!board.cells[index]);
  }
}

function renderSetupHover() {
  if (setupHoverIndex === null || !setupSelectedSize) return;
  const cells = computeCandidateCells(setupHoverIndex, setupSelectedSize, setupOrientation);
  const valid = cells && canPlaceCells(cells);
  for (let index = 0; index < 100; index += 1) {
    const cell = els.setupBoard.querySelector(`button[data-cell="${index}"]`);
    cell.classList.toggle('is-hover', valid && cells.includes(index));
    cell.classList.toggle('place-bad', !valid && cells && cells.includes(index));
  }
}

function computeCandidateCells(start, size, orientation) {
  if (orientation === 'h') {
    const row = rowOf(start), col = colOf(start);
    if (col + size > BOARD_SIZE) return null;
    return Array.from({ length: size }, (_, i) => row * BOARD_SIZE + col + i);
  }
  if (orientation === 'v') {
    const row = rowOf(start), col = colOf(start);
    if (row + size > BOARD_SIZE) return null;
    return Array.from({ length: size }, (_, i) => (row + i) * BOARD_SIZE + col);
  }
  return null;
}

function canPlaceCells(cells) {
  if (!cells) return false;
  for (const index of cells) {
    if (game.player.board.cells[index] !== null) return false;
    const row = rowOf(index), col = colOf(index);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr, c = col + dc;
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
        if (game.player.board.cells[r * BOARD_SIZE + c] !== null) return false;
      }
    }
  }
  return true;
}

function setupCellClick(index) {
  const occupied = game.player.board.cells[index];
  if (occupied) {
    removeShipAtCell(index);
    renderSetup();
    return;
  }
  if (!setupSelectedSize) {
    showToast('Сначала выбери корабль в доке.', 'info');
    return;
  }
  const cells = computeCandidateCells(index, setupSelectedSize, setupOrientation);
  if (!canPlaceCells(cells)) {
    showToast('Тут не поставить: не хватает места или корабли соприкасаются.', 'error');
    sfx.play('click');
    return;
  }
  placeShip(game.player, setupSelectedSize, index, setupOrientation);
  renderSetup();
  sfx.play('click');
}

function removeShipAtCell(index) {
  const shipId = game.player.board.cells[index];
  if (!shipId) return;
  const ship = game.player.ships.find((s) => s.id === shipId);
  for (const cell of ship.cells) game.player.board.cells[cell] = null;
  game.player.ships = game.player.ships.filter((s) => s.id !== shipId);
}

els.btnRotate.onclick = () => {
  setupOrientation = setupOrientation === 'h' ? 'v' : 'h';
  els.orientationLabel.textContent = setupOrientation === 'h' ? 'Горизонтально' : 'Вертикально';
  renderSetupHover();
  sfx.play('click');
};

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if ((event.key === 'r' || event.key === 'R' || event.key === 'к' || event.key === 'К') && !document.getElementById('phase-setup').hidden) {
    event.preventDefault();
    els.btnRotate.click();
  }
});

els.btnRandom.onclick = () => {
  autoPlaceFleet(game.player);
  renderSetup();
  sfx.play('click');
};

els.btnClear.onclick = () => {
  game.player = createPlacement();
  renderSetup();
  sfx.play('click');
};

els.btnStartBattle.onclick = async () => {
  if (!hasFullFleet(game.player.ships)) {
    showToast('Расставь все 10 кораблей.', 'error');
    return;
  }
  await startBattleFromSetup();
};

async function startBattleFromSetup() {
  const first = firstByRiddle || 'player';
  startBattle(game, first);
  showBattle();
  renderBoards();
  setStatus(first, first === 'player' ? 'Выбери клетку на поле соперника или скажи «Бэ пять»' : `${persona.name} целится…`);
  if (first === 'ai') {
    await sayEvent('aiStarts', battleContext());
    await delay(400);
    triggerAiShot();
  } else {
    await sayEvent('playerStarts', battleContext());
  }
}

// ---------- бой ----------

function showBattle() {
  setPlayPhase('battle');
  document.getElementById('phase-setup').hidden = true;
  document.getElementById('phase-battle').hidden = false;
  document.getElementById('btn-surrender').hidden = false;
  document.getElementById('btn-rematch-top').hidden = true;
  renderBoards();
  setStatus(game.turn, game.turn === 'player' ? 'Выбери клетку на поле соперника или скажи «Бэ пять»' : `${persona.name} целится…`);
}

function handleEnemyCellClick(index) {
  if (shotBusy || game.phase !== 'battle' || game.turn !== 'player') return;
  const cell = els.enemyBoard.querySelector(`button[data-cell="${index}"]`);
  if (cell.classList.contains('is-miss') || cell.classList.contains('is-hit') || cell.classList.contains('is-sunk')) return;
  void firePlayerShot(index);
}

async function firePlayerShot(index) {
  if (shotBusy) return;
  const g = game;
  if (els.enemyBoard.querySelector(`button[data-cell="${index}"]`)?.classList.contains('is-no-target')) {
    showToast('Сюда стрелять не нужно — клетка точно пустая.', 'info', 2000);
    return;
  }
  const result = playerFire(game, index);
  if (!result.ok) return;
  if (speech?.listening) speech.stop();
  autoMic = false;
  shotBusy = true;
  heldFocus = 'enemy';
  peekOwn = false;
  applyBoardFocus();
  applyShotVisuals(els.enemyBoard, result, 'ai');
  applyHintMarks();
  sfx.play(result.result === 'miss' ? 'miss' : result.result === 'sunk' ? 'sunk' : 'hit');
  showResultBanner(result.result, index, 'player');
  void sayEvent(result.result === 'miss' ? 'playerMiss' : result.result === 'hit' ? 'playerHit' : 'playerSunk', battleContext({ cell: cellName(index), ship: result.ship?.size }));
  updateScores();
  await delay(SHOT_HOLD_MS);
  shotBusy = false;
  heldFocus = null;
  if (game !== g) return;
  if (g.phase === 'over') { endGame(); return; }
  if (game.turn === 'ai') {
    setStatus('ai', `${persona.name} целится…`);
    void triggerAiShotAfter(500);
  } else {
    applyBoardFocus();
  }
}

function applyShotVisuals(boardEl, shot, owner) {
  const mark = (index, cls) => {
    const cell = boardEl.querySelector(`button[data-cell="${index}"]`);
    if (cell) cell.classList.add(cls);
  };
  mark(shot.cell, `is-${shot.result}`);
  mark(shot.cell, 'is-shot');
  if (shot.result === 'sunk' && shot.sunkCells) {
    for (const index of shot.sunkCells) mark(index, 'is-sunk');
  }
}

function updateScores() {
  els.scorePlayer.textContent = TOTAL_SHIPS - aiShipsLeft(game);
  els.scoreAi.textContent = TOTAL_SHIPS - playerShipsLeft(game);
}

function triggerAiShotAfter(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms)).then(triggerAiShot);
}

async function triggerAiShot() {
  if (shotBusy || game.phase !== 'battle' || game.turn !== 'ai') return;
  const g = game;
  shotBusy = true;
  heldFocus = 'player';
  setStatus('ai', `${persona.name} целится…`);
  const available = [];
  for (let i = 0; i < 100; i += 1) {
    if (game.player.board.shots[i] === null) available.push(i);
  }
  if (!available.length) { shotBusy = false; heldFocus = null; return; }
  let index = ai.chooseShot();
  if (!available.includes(index)) index = available[Math.floor(Math.random() * available.length)];

  const target = els.playerBoard.querySelector(`button[data-cell="${index}"]`);
  if (target) target.classList.add('is-target');

  await delay(450);
  if (game !== g || g.phase !== 'battle') { shotBusy = false; heldFocus = null; return; }
  const result = aiFire(game, index);
  ai.record(index, result.result, result.sunkCells);
  if (target) target.classList.remove('is-target');
  applyShotVisuals(els.playerBoard, result, 'player');
  sfx.play(result.result === 'miss' ? 'miss' : result.result === 'sunk' ? 'sunk' : 'hit');
  showResultBanner(result.result, index, 'ai');
  const speech = sayEvent(result.result === 'miss' ? 'aiMiss' : result.result === 'hit' ? 'aiHit' : 'aiSunk', battleContext({ cell: cellName(index), ship: result.ship?.size }));
  updateScores();
  await Promise.all([delay(SHOT_HOLD_MS), speech]);
  shotBusy = false;
  heldFocus = null;
  if (game !== g) return;
  if (g.phase === 'over') { endGame(); return; }
  if (game.turn === 'player') {
    setStatus('player', 'Твой ход — выбирай клетку на поле соперника.');
    autoStartMic();
  } else {
    applyBoardFocus();
    await triggerAiShotAfter(550);
  }
}

function endGame() {
  const winner = game.winner;
  const result = winner === 'player' ? 'win' : 'loss';
  const durationSec = Math.max(0, Math.round((Date.now() - gameStartTime) / 1000));
  const shots = countShots(game.player.board);
  const hits = countHits(game.player.board);
  const aiShots = countShots(game.ai.board);
  const aiHits = countHits(game.ai.board);
  profile = applyGameResult(profile, {
    date: new Date().toISOString(),
    personaId: persona.id,
    result,
    shots, hits, aiShots, aiHits,
    sunk: TOTAL_SHIPS - aiShipsLeft(game),
    lostShips: TOTAL_SHIPS - playerShipsLeft(game),
    turns: shots + aiShots,
    durationSec,
    first: game.first || (game.turn === 'ai' ? 'ai' : 'player'),
  });
  saveProfile(profile);

  const win = result === 'win';
  const sunkVerb = persona.gender === 'm' ? 'потопил' : 'потопила';
  els.gameoverEmoji.textContent = win ? '🏆' : '🏳️';
  els.gameoverKicker.textContent = win ? 'Победа!' : 'Поражение!';
  els.gameoverTitle.textContent = win
    ? `Ты потопил весь флот ${persona.genitive}.`
    : `${persona.name} ${sunkVerb} твой флот.`;
  els.gameoverSubtitle.textContent = win
    ? 'Хорошая игра. Соперник не отделался — будет реванш.'
    : 'Не расстраивайся: с таким собеседником всегда интересно реваншироваться.';
  els.gameoverStats.innerHTML = `
    <div class="stat-row"><strong>Твои выстрелы</strong><span>${shots} выстрелов, ${hits} попаданий (${percent(hits, shots)}%)</span></div>
    <div class="stat-row"><strong>Выстрелы соперника</strong><span>${aiShots} выстрелов, ${aiHits} попаданий (${percent(aiHits, aiShots)}%)</span></div>
    <div class="stat-row"><strong>Потоплено кораблей</strong><span>${TOTAL_SHIPS - aiShipsLeft(game)} / 10</span></div>
    <div class="stat-row"><strong>Потеряно твоих кораблей</strong><span>${TOTAL_SHIPS - playerShipsLeft(game)} / 10</span></div>
    <div class="stat-row"><strong>Время партии</strong><span>${Math.floor(durationSec / 60)} мин ${durationSec % 60} сек</span></div>
  `;
  els.gameoverModal.hidden = false;
  document.getElementById('btn-surrender').hidden = true;
  document.getElementById('btn-rematch-top').hidden = true;
  peekOwn = false;
  boardFocus = 'both';
  applyBoardFocus();
  applyHintMarks();

  setMood(win ? 'lose' : 'win'); // отношение к исходу от лица соперника
  void sayEvent(win ? 'lose' : 'win', battleContext());
  if (win) burstConfetti(['#49e6ff', '#ff5f9e', '#ffd45e', '#6bf0a5']);
  renderStats();
}

els.btnSurrender.onclick = () => {
  if (game.phase !== 'battle') return;
  if (!window.confirm('Сдаться и засчитать поражение?')) return;
  shotBusy = false;
  surrender(game);
  endGame();
};

els.btnRematchTop.onclick = startNewGame;
els.btnPeek.onclick = () => {
  if (!game || game.phase !== 'battle' || game.turn !== 'player') return;
  peekOwn = !peekOwn;
  applyBoardFocus();
  sfx.play('click');
};
els.btnRematchModal.onclick = () => {
  els.gameoverModal.hidden = true;
  startNewGame();
};
els.btnInspect.onclick = () => {
  els.gameoverModal.hidden = true;
  renderBoards();
};

// ---------- голос и чат ----------

async function handleSpeechResult(text) {
  if (voiceSpeaking) engine.cancel();
  if (document.getElementById('phase-draw') && !document.getElementById('phase-draw').hidden && !riddleCurrent.options.some((o) => o.selected)) {
    await processRiddleTextAnswer(text);
    return;
  }
  if (game && game.phase === 'battle') {
    const index = parseCoordinate(text);
    if (index !== null) {
      if (game.turn === 'player') firePlayerShot(index);
      else showToast('Сейчас ход соперника — подожди.', 'info', 2000);
      return;
    }
    await sendChatMessage(text);
    return;
  }
  if (document.getElementById('phase-setup').hidden === false) {
    showToast('Сначала расставь корабли, потом поговорим.', 'info', 2200);
    return;
  }
  await sendChatMessage(text);
}

function autoStartMic() {
  if (!settings.autoMic || autoMicBlocked || !speech || !speech.supported || speech.listening) return;
  if (shotBusy || !game || game.phase !== 'battle' || game.turn !== 'player') return;
  autoMic = true;
  setActiveComposer('battle');
  if (!speech.start()) autoMic = false;
}

function setActiveComposer(composer) {
  activeComposer = composer;
  els.chatInput.placeholder = composer === 'chat' ? 'Скажи координату или просто поболтай…' : 'Скажи координату или просто поболтай…';
  if (composer === 'chat') els.chatInput.focus();
}

els.soundToggle.onclick = () => {
  const next = !settings.voiceEnabled;
  settings = { ...settings, voiceEnabled: next };
  saveSettings(settings, localStorage);
  const box = document.getElementById('voice-enabled');
  if (box) box.checked = next;
  setSoundIcon(next);
  if (!next) engine?.cancel();
  showToast(next ? 'Озвучка включена' : 'Озвучка выключена', 'info', 1800);
};

els.chatMic.onclick = () => {
  autoMic = false;
  setActiveComposer('chat');
  speech.toggle();
};
els.battleMic.onclick = () => {
  autoMic = false;
  autoMicBlocked = false;
  setActiveComposer('battle');
  speech.toggle();
};
els.riddleMic.onclick = () => {
  autoMic = false;
  setActiveComposer('riddle');
  speech.toggle();
};
els.chatToggle.onclick = () => {
  setChatExpanded(els.chatPanel.classList.contains('is-collapsed'));
};

els.chatForm.onsubmit = async (event) => {
  event.preventDefault();
  const text = els.chatInput.value.trim();
  els.chatInput.value = '';
  if (!text) return;
  await sendChatMessage(text);
};

async function sendChatMessage(text) {
  engine.cancel();
  appendChatMessage('player', text, 'neutral', 'ты');
  const context = battleContext();
  let reply, emotion = 'neutral', source = 'offline';
  if (isLlmConfigured(settings.llm) && settings.llm.enabled !== false) {
    try {
      const recent = chatHistory.map((item) => `${item.side === 'ai' ? persona.name : 'Игрок'}: ${item.text}`).slice(-6);
      reply = await generateBanter({
        llm: settings.llm, persona, event: 'chat', context, playerMessage: text, recent,
      });
      emotion = 'playful';
      source = 'LLM';
    } catch (error) {
      const offline = offlineReply(persona, text, context, lastChatSpeak);
      reply = offline.text;
      emotion = offline.emotion;
      source = 'офлайн';
      console.warn('LLM chat skipped', error.code);
    }
  } else {
    const offline = offlineReply(persona, text, context, lastChatSpeak);
    reply = offline.text;
    emotion = offline.emotion;
    source = 'офлайн';
  }
  lastChatSpeak = reply;
  chatHistory = [...chatHistory, { side: 'player', text }, { side: 'ai', text: reply }].slice(-24);
  appendChatMessage('ai', reply, emotion, source);
  await speak(reply, { eventId: 'chat' });
}

// ---------- настройки ----------

function readSettingsForm() {
  const formData = new FormData(els.settingsForm);
  const llmPreset = LLM_PRESETS.find((pr) => pr.id === formData.get('llm-preset')) || null;
  const baseUrl = llmPreset ? llmPreset.baseUrl : document.getElementById('llm-base-url').value.trim();
  const model = llmPreset ? llmPreset.model : document.getElementById('llm-model').value.trim();
  return {
    personaId: formData.get('personaId') || 'nika',
    playerName: document.getElementById('player-name').value.trim() || 'Капитан',
    voiceEnabled: document.getElementById('voice-enabled').checked,
    sfxEnabled: document.getElementById('sfx-enabled').checked,
    animations: document.getElementById('animations-enabled').checked,
    hintsEnabled: document.getElementById('hints-enabled').checked,
    llm: {
      enabled: document.getElementById('llm-enabled').checked,
      baseUrl,
      model,
      apiKey: document.getElementById('llm-api-key').value,
      temperature: Number(document.getElementById('llm-temperature').value) || 0.9,
    },
    tts: {
      provider: document.getElementById('tts-provider').value,
      voiceURI: document.getElementById('tts-voice').value,
      rate: Number(document.getElementById('tts-rate').value) || 1,
      pitchScale: Number(document.getElementById('tts-pitch').value) || 1,
      volume: 1,
      sileroUrl: document.getElementById('silero-url').value.trim(),
    },
  };
}

function applySettings() {
  const next = { ...readSettingsForm(), autoMic: settings.autoMic };
  const changedPersona = next.personaId !== settings.personaId;
  const changedName = next.playerName !== settings.playerName;
  settings = next;
  saveSettings(settings, localStorage);
  if (changedPersona) persona = getPersona(settings.personaId);
  applyPersonaUI();
  document.body.classList.toggle('no-anim', !settings.animations);
  setSoundIcon(settings.voiceEnabled);
  updateTtsVoiceList();
  setAiChip();
  applyHintMarks();
  if (changedName || changedPersona) {
    void engine.speak(pickPhrase(persona, 'chatGreeting', battleContext()), persona);
  }
  els.saveStatus.textContent = 'Сохранено';
  setTimeout(() => { els.saveStatus.textContent = 'Изменения сохраняются автоматически'; }, 1500);
}

function bindSettings() {
  const inputs = els.settingsForm.querySelectorAll('input, select');
  let timer = null;
  inputs.forEach((input) => {
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(applySettings, 300);
    });
    input.addEventListener('change', () => {
      clearTimeout(timer);
      timer = setTimeout(applySettings, 300);
    });
  });

  els.presetSelect.innerHTML = '<option value="">Выбери готовый вариант…</option>' + LLM_PRESETS.map((pr) => `<option value="${escapeHtml(pr.id)}">${escapeHtml(pr.label)}</option>`).join('');
  const currentPreset = LLM_PRESETS.find((pr) => pr.baseUrl === settings.llm.baseUrl && pr.model === settings.llm.model);
  els.presetSelect.value = currentPreset ? currentPreset.id : '';
  els.presetNote.textContent = currentPreset ? currentPreset.note : 'Пользовательский адрес и модель.';
  els.presetSelect.onchange = () => {
    const pr = LLM_PRESETS.find((p) => p.id === els.presetSelect.value);
    if (!pr) return;
    document.getElementById('llm-base-url').value = pr.baseUrl;
    document.getElementById('llm-model').value = pr.model;
    els.presetNote.textContent = pr.note;
    applySettings();
  };

  const ttsProvider = document.getElementById('tts-provider');
  const sileroFields = document.getElementById('silero-fields');
  const browserFields = document.getElementById('browser-tts-fields');
  ttsProvider.onchange = () => {
    const silero = ttsProvider.value === 'silero';
    sileroFields.hidden = !silero;
    browserFields.hidden = silero;
    applySettings();
  };
  ttsProvider.onchange();

  document.getElementById('voice-test').onclick = async () => {
    const btn = els.voiceTest;
    const status = els.voiceTestStatus;
    btn.disabled = true;
    status.textContent = 'Говорит…';
    status.dataset.tone = 'info';
    try {
      const result = await engine.speak('Привет! Это проверка твоего голоса.', persona, { force: true });
      if (result?.ok) {
        const source = result.source === 'silero' ? 'Silero' : (result.voiceName ? `голос: ${result.voiceName}` : 'системный голос');
        status.textContent = `Голос работает (${source}).`;
        status.dataset.tone = 'success';
      } else {
        const reasons = {
          unsupported: 'Браузер не поддерживает синтез речи.',
          disabled: 'Озвучка выключена в настройках.',
          'no-start': `Озвучка не началась. Голосов в системе: ${result?.voices ?? 0}, русских: ${result?.russianVoices ?? 0}. Установи TTS-движок с русским голосом.`,
          'language-unavailable': 'В системе нет русского голоса — установи русский язык в настройках TTS.',
          'voice-unavailable': 'Выбранный голос недоступен — выбери «Авто» или установи русский голос.',
          'synthesis-unavailable': 'Синтез речи на устройстве недоступен — установи или включи TTS.',
          'synthesis-failed': 'Синтез речи завершился ошибкой — проверь TTS и громкость медиа.',
          'not-allowed': 'Браузер не разрешил озвучку — коснись экрана и попробуй ещё раз.',
        };
        status.textContent = reasons[result?.reason] || `Не удалось озвучить (${result?.reason || 'ошибка'}).`;
        status.dataset.tone = 'error';
      }
    } catch (error) {
      status.textContent = 'Не удалось озвучить: ' + error.message;
      status.dataset.tone = 'error';
    } finally {
      btn.disabled = false;
      setTimeout(() => { status.textContent = ''; }, 6000);
    }
  };

  els.llmTest.onclick = async () => {
    const next = readSettingsForm();
    const tempLlm = { ...next.llm, enabled: true };
    const status = els.llmTestStatus;
    els.llmTest.disabled = true;
    status.textContent = 'Проверяю…';
    status.dataset.tone = 'info';
    try {
      const reply = await testLlm(tempLlm);
      status.textContent = `Ответ: ${escapeHtml(reply)}`;
      status.dataset.tone = 'success';
    } catch (error) {
      status.textContent = error.message || 'Ошибка подключения.';
      status.dataset.tone = 'error';
    } finally {
      els.llmTest.disabled = false;
    }
  };

  els.resetStats.onclick = () => {
    if (!window.confirm('Очистить всю статистику партий? Это нельзя отменить.')) return;
    profile = emptyProfile();
    saveProfile(profile, localStorage);
    renderStats();
    showToast('Статистика очищена.', 'info');
  };
}

function initSettingsForm() {
  const personaRadio = document.querySelector(`input[name="personaId"][value="${settings.personaId}"]`);
  if (personaRadio) personaRadio.checked = true;
  document.getElementById('player-name').value = settings.playerName;
  setSettingInput('voice-enabled', settings.voiceEnabled);
  setSettingInput('sfx-enabled', settings.sfxEnabled);
  setSettingInput('animations-enabled', settings.animations);
  setSettingInput('hints-enabled', settings.hintsEnabled);
  setSettingInput('llm-enabled', settings.llm.enabled);
  if (els.autoMic) {
    els.autoMic.checked = settings.autoMic;
    els.autoMic.onchange = () => {
      settings = { ...settings, autoMic: els.autoMic.checked };
      saveSettings(settings, localStorage);
      autoMicBlocked = false;
      if (!settings.autoMic && autoMic && speech?.listening) speech.stop();
      showToast(settings.autoMic ? 'Микрофон будет включаться сам после хода соперника' : 'Автовключение микрофона выключено', 'info', 2200);
    };
  }
  document.getElementById('llm-base-url').value = settings.llm.baseUrl;
  document.getElementById('llm-model').value = settings.llm.model;
  document.getElementById('llm-api-key').value = settings.llm.apiKey;
  document.getElementById('llm-temperature').value = settings.llm.temperature;
  document.getElementById('llm-temperature-value').textContent = `${settings.llm.temperature.toFixed(2)}`;
  document.getElementById('tts-provider').value = settings.tts.provider;
  document.getElementById('tts-voice').value = settings.tts.voiceURI;
  document.getElementById('tts-rate').value = settings.tts.rate;
  document.getElementById('tts-pitch').value = settings.tts.pitchScale;
  document.getElementById('tts-rate-value').textContent = `${settings.tts.rate.toFixed(2)}×`;
  document.getElementById('tts-pitch-value').textContent = `${settings.tts.pitchScale.toFixed(2)}×`;
  document.getElementById('silero-url').value = settings.tts.sileroUrl;
  document.body.classList.toggle('no-anim', !settings.animations);
  bindSettings();
}

// ---------- статистика ----------

function renderStats() {
  const s = summarizeProfile(profile);
  const container = els.statsContent;
  if (!s.games) {
    container.innerHTML = `
      <div class="panel empty-state">
        <div class="empty-art">📓</div>
        <h2>Журнал пока пуст</h2>
        <p>Сыграй первую партию — и здесь появятся победы, точность и серии.</p>
        <button class="btn btn-primary" id="stats-to-play" type="button">Сыграть первую партию <span aria-hidden="true">→</span></button>
      </div>`;
    document.getElementById('stats-to-play').onclick = () => {
      document.getElementById('tab-btn-play').click();
      startNewGame();
    };
    return;
  }
  container.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="big">${s.games}</div><div class="label">Партий</div><div class="sub">${s.wins} побед · ${s.losses} поражений</div></div>
      <div class="donut-wrap" style="--success:var(--accent); --deg:${s.winRate}deg"><div class="donut-val">${s.winRate}%</div></div>
      <div class="stat-card"><div class="big">${s.accuracy}%</div><div class="label">Точность выстрелов</div><div class="sub">${s.totalHits} из ${s.totalShots}</div></div>
      <div class="stat-card"><div class="big">${s.bestStreak}</div><div class="label">Лучшая серия побед</div><div class="sub">Текущая: ${s.streak}</div></div>
      <div class="stat-card"><div class="big">${s.sunkByPlayer}</div><div class="label">Потоплено кораблей соперника</div><div class="sub">Потеряно своих: ${s.sunkByAi}</div></div>
      <div class="stat-card"><div class="big">${s.avgShots}</div><div class="label">Средних выстрелов за партию</div><div class="sub">Всего выстрелов: ${s.totalShots}</div></div>
    </div>

    <div class="panel">
      <div><span class="kicker">Последние партии</span><h3>Лента</h3></div>
      <div class="timeline" aria-label="Последние партии">
        ${s.recent.map((item) => {
          const date = new Date(item.date).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
          const p = getPersona(item.personaId);
          return `<span class="pill ${item.result}" title="${date}">${item.result === 'win' ? 'Победа' : 'Поражение'} — ${p.name} · ${item.sunk}/10</span>`;
        }).join('')}
      </div>
    </div>

    <div class="panel">
      <div><span class="kicker">Соперники</span><h3>По персонажам</h3></div>
      <div class="by-persona">
        ${['nika', 'yan'].map((id) => {
          const p = getPersona(id);
          const d = s.byPersona[id];
          const rate = d.games ? percent(d.wins, d.games) : 0;
          return `<div class="persona-row"><span class="persona-avatar-mini" style="--avatar-a:${p.avatarColors[0]};--avatar-b:${p.avatarColors[1]}">${p.name[0]}</span><div><div class="name">${p.name}</div><div class="sub">${d.games} партий · ${d.wins} побед · ${d.losses} поражений</div><div class="progress"><div class="progress-bar" style="width:${rate}%"></div></div></div><span style="font-variant-numeric:tabular-nums;font-weight:700;color:#fff">${rate}%</span></div>`;
        }).join('')}
      </div>
    </div>

    <div class="panel">
      <div><span class="kicker">История</span><h3>Журнал партий</h3></div>
      <div class="history-wrap">
        <table>
          <thead><tr><th>Дата</th><th>Соперник</th><th>Первый</th><th>Результат</th><th>Твои выстрелы</th><th>Точность</th><th>Потоплено / потеряно</th></tr></thead>
          <tbody>
            ${s.history.map((item) => {
              const p = getPersona(item.personaId);
              const date = new Date(item.date).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
              const acc = item.shots ? percent(item.hits, item.shots) : '—';
              return `<tr><td>${escapeHtml(date)}</td><td>${escapeHtml(p.name)}</td><td>${item.first === 'player' ? 'Ты' : p.name}</td><td><span class="result-badge ${item.result}">${item.result === 'win' ? 'Победа' : 'Поражение'}</span></td><td>${item.shots} (${item.hits})</td><td>${acc}%</td><td>${item.sunk} / ${item.lostShips}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
  document.getElementById('stats-new-game').onclick = startNewGame;
}

// ---------- прочее ----------

function showResultBanner(result, cellIndex, whose) {
  const cfg = {
    miss: { title: 'МИМО', symbol: '❌', tone: 'error' },
    hit: { title: 'РАНЕН', symbol: '🎯', tone: 'success' },
    sunk: { title: 'УБИТ', symbol: '💥', tone: 'success' },
  }[result];
  if (!cfg) return;
  const clearTimer = () => window.clearTimeout(window.__bannerTimer);
  clearTimer();
  els.resultBanner.dataset.result = result;
  els.resultSymbol.textContent = cfg.symbol;
  els.resultTitle.textContent = cfg.title;
  els.resultSubtitle.textContent = `${cellName(cellIndex)} · ${whose === 'player' ? 'твой выстрел' : 'выстрел соперника'}`;
  els.resultBanner.hidden = false;
  void els.resultBanner.offsetHeight;
  els.resultBanner.classList.add('is-visible');
  window.__bannerTimer = setTimeout(() => {
    els.resultBanner.classList.remove('is-visible');
    setTimeout(() => { els.resultBanner.hidden = true; }, 300);
  }, 1600);
}

function burstConfetti(colors) {
  const layer = document.getElementById('confetti-layer');
  const count = 70;
  for (let i = 0; i < count; i += 1) {
    const particle = document.createElement('div');
    particle.style.position = 'absolute';
    particle.style.left = `${45 + Math.random() * 10}%`;
    particle.style.top = '0';
    particle.style.width = '8px';
    particle.style.height = '8px';
    particle.style.background = colors[Math.floor(Math.random() * colors.length)];
    particle.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    particle.style.opacity = '.9';
    particle.style.pointerEvents = 'none';
    particle.style.animation = `confetti ${700 + Math.random() * 900}ms ease-out forwards`;
    layer.appendChild(particle);
    setTimeout(() => particle.remove(), 1800);
  }
}

function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function startNewGame() {
  shotBusy = false;
  heldFocus = null;
  game = createGame();
  ai = createAiBrain(Math.random);
  riddleCurrent = null;
  riddleLastId = null;
  firstByRiddle = null;
  lastEventPhrase = {};
  lastChatSpeak = null;
  setupSelectedSize = null;
  setupHoverIndex = null;
  peekOwn = false;
  boardFocus = 'enemy';
  gameStartTime = Date.now();

  setPlayPhase('draw');
  document.getElementById('phase-draw').hidden = false;
  document.getElementById('phase-setup').hidden = true;
  document.getElementById('phase-battle').hidden = true;
  els.gameoverModal.hidden = true;
  document.getElementById('btn-surrender').hidden = true;
  document.getElementById('btn-rematch-top').hidden = true;
  els.resultBanner.hidden = true;
  els.resultBanner.classList.remove('is-visible');
  els.chatLog.innerHTML = '';
  chatHistory = [];
  chatPreviewText = '';
  if (els.chatPreview) {
    els.chatPreview.textContent = '';
    els.chatPreview.hidden = true;
  }
  setChatExpanded(false);
  applyBoardFocus();
  document.getElementById('tab-btn-play').click();
  setupRiddle();
}

let gameStartTime = Date.now();

let chatHistory = [];

function initGameBoards() {
  buildBoard(els.setupBoard, setupCellClick, renderSetupHoverEnter, renderSetupHoverLeave);
  buildBoard(els.enemyBoard, handleEnemyCellClick);
  buildBoard(els.playerBoard, null);
  renderBoards();
}

function renderSetupHoverEnter(index) { setupHoverIndex = index; renderSetupHover(); }
function renderSetupHoverLeave() { setupHoverIndex = null; renderSetupHover(); }

// ---------- инициализация ----------

function initTabs() {
  ['play', 'stats', 'settings'].forEach((id) => {
    const btn = els.tabBtn(id);
    btn.onclick = () => {
      ['play', 'stats', 'settings'].forEach((other) => {
        const b = els.tabBtn(other);
        const p = els.panel(other);
        b.classList.toggle('is-active', other === id);
        b.setAttribute('aria-selected', String(other === id));
        b.tabIndex = other === id ? 0 : -1;
        p.classList.toggle('is-active', other === id);
        p.hidden = other !== id;
      });
      if (id === 'stats') renderStats();
      if (id === 'play' && !game) startNewGame();
      if (id === 'settings') {
        updateTtsVoiceList();
        setAiChip();
      }
    };
  });
  els.tabBtn('play').click();
}

async function initVoice() {
  speech = new SpeechInput({
    onResult: handleSpeechResult,
    onPartial: (text) => {
      const input = activeComposer === 'chat' ? els.chatInput : activeComposer === 'riddle' ? els.riddleAnswer : null;
      if (input) input.value = text;
    },
    onStateChange: (listening) => {
      setListening(listening);
      if (listening) engine.cancel();
      else autoMic = false;
    },
    onError: (code) => {
      const silent = autoMic && (code === 'no-speech' || code === 'aborted');
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'start-failed') autoMicBlocked = true;
      autoMic = false;
      if (!silent) showToast(recognitionErrorMessage(code), 'error', 5000);
    },
  });
  engine = new VoiceEngine({
    getSettings: () => settings,
    onStateChange: setSpeaking,
    onNotice: (msg) => showToast(msg, 'info', 4000),
  });
  sfx = new Sfx({ getSettings: () => settings });
  updateTtsVoiceList();
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.addEventListener('voiceschanged', updateTtsVoiceList);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', () => engine.prime(), { once: true, capture: true, passive: true });
  }
  if (!speech.supported) {
    for (const id of ['riddle-mic', 'chat-mic', 'battle-mic']) {
      const el = document.getElementById(id);
      if (el) { el.disabled = true; el.title = 'Голосовой ввод недоступен в этом браузере'; }
    }
  }
}

function initStickyOffsets() {
  const topbar = document.querySelector('.topbar');
  if (!topbar) return;
  const update = () => {
    const height = Math.round(topbar.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--topbar-h', `${height}px`);
  };
  update();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(topbar);
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
}

function initPwa() {
  if ('serviceWorker' in navigator) {
    const register = () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  const button = document.getElementById('install-btn');
  if (!button) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    button.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    button.hidden = true;
    showToast('Приложение установлено', 'success', 2500);
  });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) button.hidden = false;

  button.onclick = async () => {
    if (!deferredPrompt) {
      showToast('Установка: в меню браузера выбери «Установить приложение» (на iPhone: «Поделиться» → «На экран „Домой“»).', 'info', 6000);
      return;
    }
    const prompt = deferredPrompt;
    deferredPrompt = null;
    button.hidden = true;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice?.outcome !== 'accepted') button.hidden = false;
  };
}

(async () => {
  persona = getPersona(settings.personaId);
  applyPersonaUI();
  initSettingsForm();
  initGameBoards();
  await initVoice();
  setSoundIcon(settings.voiceEnabled);
  initStickyOffsets();
  setChatExpanded(false);
  els.statsNewGame.onclick = startNewGame;
  initTabs();
  initPwa();
  if (!game) startNewGame();
})();
