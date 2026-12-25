import { test } from 'node:test';
import assert from 'node:assert';
import {
  SETTINGS_KEY, PROFILE_KEY, DEFAULT_SETTINGS, mergeSettings,
  loadSettings, saveSettings, loadProfile, saveProfile,
} from '../src/storage.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
    dump() { return Object.fromEntries(map); },
  };
}

test('mergeSettings подставляет дефолты и защищает от мусора', () => {
  const s = mergeSettings(null);
  assert.equal(s.personaId, 'nika');
  assert.equal(s.playerName, 'Капитан');
  assert.equal(s.voiceEnabled, true);
  assert.equal(s.hintsEnabled, true);
  assert.equal(s.autoMic, true);
  assert.equal(s.llm.baseUrl, DEFAULT_SETTINGS.llm.baseUrl);
  assert.equal(s.tts.provider, 'browser');

  const bad = mergeSettings({
    personaId: 'hacker', playerName: '   ', voiceEnabled: 'no',
    llm: { temperature: 99, enabled: 0 }, tts: { provider: 'silero', rate: 100 },
  });
  assert.equal(bad.personaId, 'nika');
  assert.equal(bad.playerName, 'Капитан');
  assert.equal(bad.voiceEnabled, true);
  assert.equal(bad.llm.temperature, 1.5);
  assert.equal(bad.llm.enabled, true);
  assert.equal(bad.tts.provider, 'silero');
  assert.equal(bad.tts.rate, 1.4);
});

test('сохранение и загрузка настроек через хранилище', () => {
  const storage = fakeStorage();
  assert.equal(loadSettings(storage).personaId, 'nika');
  const saved = saveSettings({ ...mergeSettings({}), personaId: 'yan', playerName: 'Адмирал' }, storage);
  assert.equal(saved, true);
  const raw = JSON.parse(storage.getItem(SETTINGS_KEY));
  assert.equal(raw.personaId, 'yan');
  const loaded = loadSettings(storage);
  assert.equal(loaded.personaId, 'yan');
  assert.equal(loaded.playerName, 'Адмирал');
});

test('битый JSON не роняет загрузку', () => {
  const storage = fakeStorage({ [SETTINGS_KEY]: '{не json', [PROFILE_KEY]: 'oops' });
  assert.equal(loadSettings(storage).personaId, 'nika');
  assert.equal(loadProfile(storage).games, 0);
});

test('профиль сохраняется и читается с валидацией byPersona/history', () => {
  const storage = fakeStorage();
  const saved = saveProfile({ games: 2, wins: 1, losses: 1, history: [{ result: 'win' }], byPersona: { nika: { games: 2, wins: 1, losses: 1 } } }, storage);
  assert.equal(saved, true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.games, 2);
  assert.equal(loaded.history.length, 1);
  assert.equal(loaded.byPersona.nika.games, 2);
  assert.equal(loaded.byPersona.yan.games, 0);
});

test('без хранилища операции безопасны', () => {
  assert.equal(saveSettings(mergeSettings({}), { setItem() { throw new Error('quota'); } }), false);
  assert.equal(typeof saveProfile({}, null), 'boolean'); // localStorage может отсутствовать в node — не должно бросать
});
