// Клиент OpenAI-совместимых LLM (OpenRouter, Ollama, LM Studio, свой прокси).

import { describeEventForLlm, emotionInfo, EVENT_EMOTIONS } from './personas.js';

export const LLM_PRESETS = [
  {
    id: 'openrouter-venice',
    label: 'OpenRouter • Venice Uncensored',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'cognitivecomputations/dolphin-mistral-24b-venice-edition',
    note: 'Нужен API-ключ OpenRouter. Модель без цензуры, платно (очень дёшево).',
  },
  {
    id: 'ollama-local',
    label: 'Ollama • локально (dolphin3)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'dolphin3:8b',
    note: 'Ключ не нужен. Запусти Ollama с OLLAMA_ORIGINS=* и скачай dolphin3.',
  },
  {
    id: 'lmstudio-local',
    label: 'LM Studio • локально',
    baseUrl: 'http://localhost:1234/v1',
    model: 'local-model',
    note: 'Ключ не нужен. Укажи ID загруженной модели и включи CORS в LM Studio.',
  },
];

export class LlmError extends Error {
  constructor(message, code = 'llm_error') {
    super(message);
    this.name = 'LlmError';
    this.code = code;
  }
}

function isLocalHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '[::1]' ||
    hostname === '::1' ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

export function isLlmConfigured(llm) {
  if (!llm || llm.enabled === false) return false;
  const baseUrl = String(llm.baseUrl || '').trim();
  const model = String(llm.model || '').trim();
  if (!baseUrl || !model) return false;
  if (String(llm.apiKey || '').trim()) return true;
  try {
    return isLocalHost(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

export function chatEndpoint(baseUrl) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

export function cleanModelText(raw) {
  let text = String(raw ?? '');
  text = text.replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-z]*\n?/gi, ' '));
  text = text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  text = text.replace(/^[«"']+|[»"']+$/g, '').trim();
  text = text.replace(/^(Ника|Ян)\s*:\s*/i, '').trim();
  text = text.replace(/^[-—–]\s*/, '').trim();
  if (text.length > 260) {
    const cut = text.slice(0, 259);
    const lastSpace = cut.lastIndexOf(' ');
    text = `${cut.slice(0, lastSpace > 160 ? lastSpace : 259).replace(/[,;:.!?\-—]+$/, '')}…`;
  }
  return text;
}

function friendlyMessage(status, detail) {
  if (status === 401 || status === 403) return 'Ключ не подошёл или нет доступа к модели.';
  if (status === 402) return 'На балансе провайдера нет средств.';
  if (status === 404) return 'Модель или адрес не найдены. Проверь название модели и base URL.';
  if (status === 429) return 'Слишком много запросов. Попробуй через минуту.';
  if (status >= 500) return `Сервер ИИ перегружен или недоступен (HTTP ${status}).`;
  if (status === 400) return detail ? `Провайдер отклонил запрос: ${detail}` : 'Провайдер отклонил запрос.';
  return detail || `Ошибка LLM (HTTP ${status}).`;
}

async function requestChat(llm, messages, { maxTokens = 140, timeoutMs = 14000, temperature } = {}) {
  if (!isLlmConfigured(llm)) {
    throw new LlmError('LLM не настроена: укажи base URL, модель и ключ (или локальный сервер).', 'not_configured');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { 'Content-Type': 'application/json' };
  if (String(llm.apiKey || '').trim()) headers.Authorization = `Bearer ${llm.apiKey.trim()}`;
  try {
    if (new URL(llm.baseUrl).hostname.endsWith('openrouter.ai')) headers['X-Title'] = 'Morskoy Boy AI';
  } catch {
    // URL проверит fetch; здесь просто не добавляем заголовок.
  }
  const temp = Number.isFinite(Number(temperature ?? llm.temperature)) ? Number(temperature ?? llm.temperature) : 0.9;
  try {
    const response = await fetch(chatEndpoint(llm.baseUrl), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: String(llm.model).trim(),
        messages,
        temperature: Math.min(1.6, Math.max(0, temp)),
        max_tokens: maxTokens,
        stream: false,
      }),
    });
    if (!response.ok) {
      let detail = '';
      try {
        const data = await response.json();
        detail = data?.error?.message || data?.message || '';
      } catch {
        detail = '';
      }
      throw new LlmError(friendlyMessage(response.status, detail), `http_${response.status}`);
    }
    const data = await response.json();
    let content = data?.choices?.[0]?.message?.content;
    if (Array.isArray(content)) {
      content = content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join(' ');
    }
    return String(content ?? '');
  } catch (error) {
    if (error instanceof LlmError) throw error;
    if (error?.name === 'AbortError') {
      throw new LlmError('ИИ думает слишком долго. Проверь соединение или выбери модель побыстрее.', 'timeout');
    }
    throw new LlmError('Не удалось связаться с LLM. Проверь адрес, интернет и CORS.', 'network');
  } finally {
    clearTimeout(timer);
  }
}

export function buildBanterMessages({ persona, event = 'chat', context = {}, playerMessage = null, recent = [] }) {
  const mood = emotionInfo(EVENT_EMOTIONS[event] || 'playful', persona);
  const situation = describeEventForLlm(event, context, persona);
  const recentBlock = recent.length
    ? `\nПоследние реплики беседы (не повторяй их дословно):\n${recent.slice(-6).join('\n')}`
    : '';
  let user;
  if (playerMessage) {
    const cleanMessage = String(playerMessage).slice(0, 500);
    user =
      `Ситуация: ${situation} Твоё настроение: ${mood.label}.${recentBlock}\n\n` +
      `Игрок говорит: «${cleanMessage}»\n` +
      'Ответь одной короткой живой репликой в своём характере. Без кавычек и пояснений.';
  } else {
    user = `Событие: ${situation}\nТвоё настроение: ${mood.label}.\nСкажи одну короткую реплику в своём характере. Без кавычек и пояснений.`;
  }
  return [
    { role: 'system', content: `${persona.systemPrompt}\nИмя игрока: ${context.name || 'капитан'}.` },
    { role: 'user', content: user },
  ];
}

export async function generateBanter({ llm, persona, event = 'chat', context = {}, playerMessage = null, recent = [], timeoutMs = 14000 }) {
  const messages = buildBanterMessages({ persona, event, context, playerMessage, recent });
  const raw = await requestChat(llm, messages, { maxTokens: 140, timeoutMs });
  const text = cleanModelText(raw);
  if (!text) throw new LlmError('Модель вернула пустой ответ.', 'empty');
  return text;
}

export async function testLlm(llm) {
  const raw = await requestChat(
    llm,
    [
      { role: 'system', content: 'Отвечай предельно коротко.' },
      { role: 'user', content: 'Ответь одним словом: на связи' },
    ],
    { maxTokens: 24, timeoutMs: 16000, temperature: 0 },
  );
  const text = cleanModelText(raw);
  if (!text) throw new LlmError('Сервер ответил, но текст пустой.', 'empty');
  return text;
}
