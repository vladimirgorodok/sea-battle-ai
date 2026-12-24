import { test } from 'node:test';
import assert from 'node:assert';
import {
  cleanForSpeech, getBrowserVoices, russianVoices, guessVoiceGender,
  pickBrowserVoice, recognitionErrorMessage, SpeechInput,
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
