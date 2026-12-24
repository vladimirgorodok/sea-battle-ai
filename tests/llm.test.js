import { test } from 'node:test';
import assert from 'node:assert';
import { isLlmConfigured, cleanModelText, generateBanter, testLlm, LlmError } from '../src/llm.js';

const persona = {
  id: 'nika',
  name: 'Ника',
  gender: 'f',
  systemPrompt: 'Ты Ника, штурман. Кратко и по делу.',
};

const llmLocal = { enabled: true, baseUrl: 'http://localhost:11434/v1', model: 'dolphin3:8b', apiKey: '', temperature: 0.9 };
const llmKey = { enabled: true, baseUrl: 'https://openrouter.ai/api/v1', model: 'cognitivecomputations/dolphin-mistral-24b-venice-edition', apiKey: 'sk-or-v1-test', temperature: 0.9 };
const llmEmpty = { enabled: false, baseUrl: '', model: '', apiKey: '' };

test('cleanModelText чистит разметку, эмодзи и обрезает длинный текст', () => {
  assert.equal(cleanModelText('Привет, **капитан**!'), 'Привет, капитан!');
  assert.equal(cleanModelText('Привет ☀️ świat'), 'Привет świat');
  const long = 'x'.repeat(300);
  const cut = cleanModelText(long);
  assert.ok(cut.length <= 260, 'длина после обрезки: ' + cut.length);
  assert.equal(cleanModelText('Ника: привет!'), 'привет!');
  assert.ok(cut.endsWith('…'));
});

test('isLlmConfigured: ключ — всегда, localhost — без ключа, иначе нет', () => {
  assert.equal(isLlmConfigured(llmEmpty), false);
  assert.equal(isLlmConfigured({ enabled: true, baseUrl: 'http://localhost:11434/v1', model: 'dolphin3:8b', apiKey: '' }), true);
  assert.equal(isLlmConfigured({ enabled: true, baseUrl: 'https://openrouter.ai/api/v1', model: 'x', apiKey: '' }), false);
  assert.equal(isLlmConfigured(llmKey), true);
  assert.equal(isLlmConfigured(null), false);
});

test('generateBanter с моком fetch возвращает ответ модели', async () => {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, body: opts.body });
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'Привет, капитан!' } }] }),
    };
  };
  const text = await generateBanter({ llm: llmLocal, persona, event: 'chatGreeting', context: { name: 'капитан' } });
  assert.ok(text);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('/chat/completions'));
  const payload = JSON.parse(calls[0].body);
  assert.equal(payload.model, 'dolphin3:8b');
  assert.equal(payload.stream, false);
  assert.ok(Array.isArray(payload.messages));
  assert.ok(payload.messages.some((m) => m.role === 'system'));
});

test('generateBanter бросает LlmError при неконфигурированной LLM', async () => {
  await assert.rejects(
    generateBanter({ llm: llmEmpty, persona, event: 'chat', context: {} }),
    (err) => err instanceof LlmError && err.code === 'not_configured'
  );
});

test('testLlm с моком fetch возвращает короткий ответ', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: 'на связи' } }] }),
  });
  const text = await testLlm(llmLocal);
  assert.ok(text);
});

test('generateBanter пробрасывает ошибку сети', async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(
    generateBanter({ llm: llmLocal, persona, event: 'chat', context: {} }),
    (err) => err instanceof LlmError && err.code === 'network'
  );
});
