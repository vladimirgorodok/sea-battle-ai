import { test } from 'node:test';
import assert from 'node:assert';
import {
  cleanForSpeech, getBrowserVoices, russianVoices, guessVoiceGender,
  pickBrowserVoice, recognitionErrorMessage, SpeechInput,
  waitForVoices, VoiceEngine,
} from '../src/voice.js';

test('cleanForSpeech убирает эмодзи и разметку', () => {
  assert.equal(cleanForSpeech('Привет, **капитан**! 😜'), 'Привет, капитан!');
  assert.equal(cleanForSpeech('  эмодзи 🎯 и   пробелы  '), 'эмодзи и пробелы');
  assert.equal(cleanForSpeech(null), '');
});

test('getBrowserVoices в node возвращает пустой список', () => {
  assert.deepEqual(getBrowserVoices(), []);
  assert.deepEqual(russianVoices([]), []);
});

test('подбор русского голоса под персонажа', () => {
  const voices = [
    { name: 'English US', lang: 'en-US', voiceURI: 'en' },
    { name: 'Microsoft Pavel', lang: 'ru-RU', voiceURI: 'ru-m' },
    { name: 'Microsoft Alena', lang: 'ru-RU', voiceURI: 'ru-f' },
  ];
  assert.deepEqual(russianVoices(voices).map((v) => v.voiceURI), ['ru-m', 'ru-f']);
  assert.equal(guessVoiceGender(voices[1]), 'm');
  assert.equal(guessVoiceGender(voices[2]), 'f');
  assert.equal(pickBrowserVoice({ gender: 'f' }, '', voices).voiceURI, 'ru-f');
  assert.equal(pickBrowserVoice({ gender: 'm' }, '', voices).voiceURI, 'ru-m');
  assert.equal(pickBrowserVoice({ gender: 'f' }, 'ru-m', voices).voiceURI, 'ru-m');
  assert.equal(pickBrowserVoice({ gender: 'f' }, '', [voices[0]]), null);
});

test('сообщения об ошибках распознавания', () => {
  assert.ok(recognitionErrorMessage('not-allowed').includes('микрофон'));
  assert.ok(recognitionErrorMessage('no-speech').length > 0);
  assert.ok(recognitionErrorMessage('unknown-code').length > 0);
});

test('SpeechInput без поддержки сообщает об ошибке', () => {
  let error = null;
  const input = new SpeechInput({ onError: (code) => { error = code; } });
  assert.equal(input.supported, false);
  assert.equal(input.start(), false);
  assert.equal(error, 'unsupported');
});

function fakeSpeechEnv(synth, run) {
  const prevWindow = globalThis.window;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;
  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.voice = null;
      this.lang = '';
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    }
  }
  globalThis.window = { speechSynthesis: synth };
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  return Promise.resolve()
    .then(run)
    .finally(() => {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
      if (prevUtterance === undefined) delete globalThis.SpeechSynthesisUtterance;
      else globalThis.SpeechSynthesisUtterance = prevUtterance;
    });
}

test('waitForVoices ждёт событие voiceschanged и возвращает голоса', async () => {
  assert.deepEqual(await waitForVoices(20), []);
  const listeners = new Set();
  let voices = [];
  const synth = {
    getVoices: () => voices,
    addEventListener: (type, fn) => listeners.add(fn),
    removeEventListener: (type, fn) => listeners.delete(fn),
  };
  await fakeSpeechEnv(synth, async () => {
    const pending = waitForVoices(500);
    voices = [{ name: 'Русский', lang: 'ru-RU', voiceURI: 'ru' }];
    for (const fn of listeners) fn();
    const result = await pending;
    assert.equal(result.length, 1);
    assert.equal(result[0].voiceURI, 'ru');
  });
});

test('VoiceEngine возвращает результат озвучки и выбранный голос', async () => {
  const voices = [
    { name: 'Microsoft Alena', lang: 'ru-RU', voiceURI: 'ru-f' },
    { name: 'English US', lang: 'en-US', voiceURI: 'en' },
  ];
  const synth = {
    getVoices: () => voices,
    addEventListener() {},
    pause() {},
    resume() {},
    cancel() {},
    speak(utterance) {
      setTimeout(() => {
        utterance.onstart?.();
        utterance.onend?.();
      }, 5);
    },
  };
  await fakeSpeechEnv(synth, async () => {
    const engine = new VoiceEngine({ getSettings: () => ({ voiceEnabled: true, tts: { provider: 'browser' } }) });
    const result = await engine.speak('Привет, капитан!', { gender: 'f' }, { force: true });
    assert.equal(result.ok, true);
    assert.equal(result.voiceName, 'Microsoft Alena');
    assert.equal(result.russianVoices, 1);
  });
});

test('VoiceEngine сообщает об ошибке синтеза и отсутствии русского голоса', async () => {
  const voices = [{ name: 'English US', lang: 'en-US', voiceURI: 'en' }];
  const synth = {
    getVoices: () => voices,
    addEventListener() {},
    pause() {},
    resume() {},
    cancel() {},
    speak(utterance) {
      setTimeout(() => utterance.onerror?.({ error: 'language-unavailable' }), 5);
    },
  };
  const notices = [];
  await fakeSpeechEnv(synth, async () => {
    const engine = new VoiceEngine({
      getSettings: () => ({ voiceEnabled: true, tts: { provider: 'browser' } }),
      onNotice: (message) => notices.push(message),
    });
    const first = await engine.speak('Привет', { gender: 'f' }, { force: true });
    assert.equal(first.ok, false);
    assert.equal(first.reason, 'language-unavailable');
    assert.equal(first.voices, 1);
    assert.equal(first.russianVoices, 0);
    await engine.speak('Ещё раз', { gender: 'f' }, { force: true });
    assert.equal(notices.filter((n) => n.includes('нет русского голоса')).length, 1);
    assert.equal(notices.filter((n) => n.includes('не найден русский голос')).length, 1);
  });
});

test('VoiceEngine без поддержки синтеза возвращает unsupported', async () => {
  const prevWindow = globalThis.window;
  delete globalThis.window;
  try {
    const engine = new VoiceEngine({ getSettings: () => ({ voiceEnabled: true, tts: { provider: 'browser' } }) });
    const result = await engine.speak('Привет', { gender: 'f' }, { force: true });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'unsupported');
  } finally {
    if (prevWindow !== undefined) globalThis.window = prevWindow;
  }
});
