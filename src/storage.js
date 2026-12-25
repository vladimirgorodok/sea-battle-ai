// localStorage: настройки и профиль. Все чтения защищены от битых данных.

import { emptyProfile } from './stats.js';

export const SETTINGS_KEY = 'seabattle.settings.v1';
export const PROFILE_KEY = 'seabattle.profile.v1';

export const DEFAULT_SETTINGS = {
  personaId: 'nika',
  playerName: 'Капитан',
  voiceEnabled: true,
  sfxEnabled: true,
  animations: true,
  hintsEnabled: true,
  autoMic: true,
  llm: {
    enabled: true,
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'cognitivecomputations/dolphin-mistral-24b-venice-edition',
    apiKey: '',
    temperature: 0.9,
  },
  tts: {
    provider: 'browser',
    voiceURI: '',
    rate: 1,
    pitchScale: 1,
    volume: 1,
    sileroUrl: 'http://localhost:8765/tts',
  },
};

function store(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function readJson(storage, key) {
  try {
    const raw = store(storage)?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  try {
    const target = store(storage);
    if (!target) return false;
    target.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const numberOr = (value, fallback, min, max) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

const stringOr = (value, fallback) => (typeof value === 'string' ? value : fallback);

export function mergeSettings(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const llm = data.llm && typeof data.llm === 'object' ? data.llm : {};
  const tts = data.tts && typeof data.tts === 'object' ? data.tts : {};
  return {
    personaId: data.personaId === 'yan' ? 'yan' : 'nika',
    playerName: stringOr(data.playerName, DEFAULT_SETTINGS.playerName).trim().slice(0, 24) || 'Капитан',
    voiceEnabled: data.voiceEnabled !== false,
    sfxEnabled: data.sfxEnabled !== false,
    animations: data.animations !== false,
    hintsEnabled: data.hintsEnabled !== false,
    autoMic: data.autoMic !== false,
    llm: {
      enabled: llm.enabled !== false,
      baseUrl: stringOr(llm.baseUrl, DEFAULT_SETTINGS.llm.baseUrl).trim(),
      model: stringOr(llm.model, DEFAULT_SETTINGS.llm.model).trim(),
      apiKey: stringOr(llm.apiKey, ''),
      temperature: numberOr(llm.temperature, DEFAULT_SETTINGS.llm.temperature, 0, 1.5),
    },
    tts: {
      provider: tts.provider === 'silero' ? 'silero' : 'browser',
      voiceURI: stringOr(tts.voiceURI, ''),
      rate: numberOr(tts.rate, 1, 0.7, 1.4),
      pitchScale: numberOr(tts.pitchScale, 1, 0.7, 1.3),
      volume: numberOr(tts.volume, 1, 0, 1),
      sileroUrl: stringOr(tts.sileroUrl, DEFAULT_SETTINGS.tts.sileroUrl).trim(),
    },
  };
}

export function loadSettings(storage) {
  return mergeSettings(readJson(storage, SETTINGS_KEY));
}

export function saveSettings(settings, storage) {
  return writeJson(storage, SETTINGS_KEY, mergeSettings(settings));
}

export function loadProfile(storage) {
  const data = readJson(storage, PROFILE_KEY);
  if (!data || typeof data !== 'object') return emptyProfile();
  const empty = emptyProfile();
  return {
    ...empty,
    ...data,
    history: Array.isArray(data.history) ? data.history.slice(0, 60) : [],
    byPersona: {
      nika: { ...empty.byPersona.nika, ...(data.byPersona?.nika || {}) },
      yan: { ...empty.byPersona.yan, ...(data.byPersona?.yan || {}) },
    },
  };
}

export function saveProfile(profile, storage) {
  return writeJson(storage, PROFILE_KEY, profile);
}
