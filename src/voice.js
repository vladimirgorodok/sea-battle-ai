// Голос: озвучка (Web Speech API или Silero-сервер) и распознавание речи (Web Speech API).

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function cleanForSpeech(text) {
  return String(text ?? '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getBrowserVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function waitForVoices(timeoutMs = 1200) {
  const existing = getBrowserVoices();
  if (existing.length) return Promise.resolve(existing);
  if (typeof window === 'undefined' || !window.speechSynthesis) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try {
        synth.removeEventListener?.('voiceschanged', onChange);
      } catch {
        // ignore
      }
      resolve(getBrowserVoices());
    };
    const onChange = () => {
      if (getBrowserVoices().length) finish();
    };
    try {
      synth.addEventListener?.('voiceschanged', onChange);
    } catch {
      finish();
      return;
    }
    if (getBrowserVoices().length) {
      finish();
      return;
    }
    timer = setTimeout(finish, timeoutMs);
  });
}

export function russianVoices(voices = getBrowserVoices()) {
  return voices.filter((voice) => /^ru([-_]|$)/i.test(voice.lang || ''));
}

export function guessVoiceGender(voice) {
  const name = String(voice?.name || '');
  if (/female|женск|alena|alyona|irina|milena|elena|katya|daria|svetlana|yuliya|anna|vasilisa|tatyana|masha|irina|jane/i.test(name)) return 'f';
  if (/male|мужск|pavel|pavlov|artem|dmitry|denis|aidar|ruslan|nikolay|yuri|maxim|ermil|zahar/i.test(name)) return 'm';
  return null;
}

export function pickBrowserVoice(persona, voiceURI, voices = getBrowserVoices()) {
  const ru = russianVoices(voices);
  if (voiceURI) {
    const exact = voices.find((voice) => voice.voiceURI === voiceURI);
    if (exact) return exact;
  }
  const wanted = persona?.gender === 'm' ? 'm' : 'f';
  return ru.find((voice) => guessVoiceGender(voice) === wanted) || ru[0] || null;
}

export class VoiceEngine {
  constructor({ getSettings, onStateChange, onNotice } = {}) {
    this.getSettings = getSettings || (() => ({}));
    this.onStateChange = onStateChange || (() => {});
    this.onNotice = onNotice || (() => {});
    this.queue = [];
    this.pumping = false;
    this.currentFinish = null;
    this.currentAbort = null;
    this.currentAudio = null;
    this.currentUrl = null;
    this.epoch = 0;
    this.primed = false;
    this.noticed = new Set();
    this.voiceWaitMs = 1200;
    this.startTimeoutMs = 4000;
    this.sileroWarnedFor = '';
    this.voices = getBrowserVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      this.refreshVoices = () => {
        this.voices = getBrowserVoices();
      };
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', this.refreshVoices);
      } catch {
        // старые браузеры без addEventListener у speechSynthesis
      }
    }
  }

  voiceFor(persona) {
    const settings = this.getSettings();
    const voices = getBrowserVoices();
    if (voices.length) this.voices = voices;
    return pickBrowserVoice(persona, settings.tts?.voiceURI, this.voices);
  }

  notifyOnce(key, message) {
    if (this.noticed.has(key)) return;
    this.noticed.add(key);
    this.onNotice(message);
  }

  reportSynthesisError(code) {
    if (code === 'not-allowed') {
      this.notifyOnce('tts-not-allowed', 'Браузер не разрешил озвучку. Коснись экрана и нажми ещё раз.');
    } else if (code === 'language-unavailable' || code === 'voice-unavailable') {
      this.notifyOnce('tts-language', 'На устройстве нет русского голоса для озвучки. Установи русский язык в настройках синтеза речи (TTS).');
    } else if (code === 'synthesis-unavailable' || code === 'synthesis-failed') {
      this.notifyOnce('tts-unavailable', 'Синтез речи на устройстве недоступен. Включи или установи TTS-движок с русским голосом в настройках Android.');
    }
  }

  // Тихий «прогрев» синтеза на первом касании: некоторые мобильные браузеры
  // не дают говорить до первого жеста пользователя.
  prime() {
    if (this.primed) return;
    this.primed = true;
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      const utterance = new SpeechSynthesisUtterance(' ');
      utterance.volume = 0;
      utterance.lang = 'ru-RU';
      synth.speak(utterance);
    } catch {
      // ignore
    }
  }

  speak(text, persona, { force = false } = {}) {
    const clean = cleanForSpeech(text);
    const settings = this.getSettings();
    if (!clean) return Promise.resolve({ ok: false, reason: 'empty' });
    if (!settings.voiceEnabled && !force) return wait(350).then(() => ({ ok: false, reason: 'disabled' }));
    return new Promise((resolve) => {
      this.queue.push({ text: clean, persona, force, resolve });
      this.pump();
    });
  }

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    while (this.queue.length) {
      const item = this.queue.shift();
      const epoch = this.epoch;
      this.onStateChange(true);
      let result = { ok: false, reason: 'cancelled' };
      try {
        result = await this.speakOne(item.text, item.persona, item.force, epoch);
      } catch {
        result = { ok: false, reason: 'error' };
      } finally {
        item.resolve(result || { ok: false, reason: 'error' });
      }
    }
    this.pumping = false;
    this.currentFinish = null;
    this.onStateChange(false);
  }

  async speakOne(text, persona, force, epoch) {
    if (epoch !== this.epoch) return { ok: false, reason: 'cancelled' };
    const settings = this.getSettings();
    const tts = settings.tts || {};
    if (tts.provider === 'silero' && tts.sileroUrl) {
      try {
        return await this.speakSilero(text, persona, epoch);
      } catch (error) {
        if (error?.name === 'CancelledError' || epoch !== this.epoch) {
          return { ok: false, reason: 'cancelled' };
        }
        const url = tts.sileroUrl;
        if (this.sileroWarnedFor !== url) {
          this.sileroWarnedFor = url;
          this.onNotice('Silero недоступен — озвучиваю голосом браузера.');
        }
      }
    }
    if (epoch !== this.epoch) return { ok: false, reason: 'cancelled' };
    return this.speakBrowser(text, persona, force, epoch);
  }

  async speakSilero(text, persona, epoch) {
    const settings = this.getSettings();
    const tts = settings.tts || {};
    const controller = new AbortController();
    let cancelled = false;
    let audioUrl = null;
    let audio = null;
    this.currentAbort = controller;
    const finish = () => {
      if (this.currentAbort === controller) this.currentAbort = null;
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        try {
          audio.pause();
        } catch {
          // ignore
        }
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (this.currentUrl === audioUrl) this.currentUrl = null;
      if (this.currentFinish === finish) this.currentFinish = null;
      this.currentAudio = null;
      controller.abort();
    };
    try {
      const response = await fetch(tts.sileroUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: persona?.gender === 'm' ? 'aidar' : 'baya',
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Silero HTTP ${response.status}`);
      const blob = await response.blob();
      if (cancelled || epoch !== this.epoch) {
        throw Object.assign(new Error('cancelled'), { name: 'CancelledError' });
      }
      audioUrl = URL.createObjectURL(blob);
      audio = new Audio(audioUrl);
      this.currentAudio = audio;
      this.currentUrl = audioUrl;
      audio.volume = clamp(Number(tts.volume ?? 1), 0, 1);
      audio.playbackRate = clamp(Number(tts.rate ?? 1) * (persona?.voice?.rate ?? 1), 0.7, 1.5);
      await new Promise((resolve, reject) => {
        if (cancelled || epoch !== this.epoch) {
          reject(Object.assign(new Error('cancelled'), { name: 'CancelledError' }));
          return;
        }
        this.currentFinish = () => {
          cancelled = true;
          finish();
          reject(Object.assign(new Error('cancelled'), { name: 'CancelledError' }));
        };
        audio.onended = () => {
          finish();
          resolve();
        };
        audio.onerror = () => {
          finish();
          reject(new Error('audio error'));
        };
        audio.play().catch((error) => {
          finish();
          reject(error);
        });
      });
      return { ok: true, source: 'silero' };
    } catch (error) {
      finish();
      if (cancelled || epoch !== this.epoch) {
        throw Object.assign(new Error('cancelled'), { name: 'CancelledError' });
      }
      throw error;
    }
  }

  async speakBrowser(text, persona, force, epoch) {
    if (epoch !== this.epoch) return { ok: false, reason: 'cancelled' };
    const settings = this.getSettings();
    const tts = settings.tts || {};
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      await wait(350);
      return { ok: false, reason: 'unsupported' };
    }
    let voices = getBrowserVoices();
    if (!voices.length) {
      voices = await waitForVoices(this.voiceWaitMs);
      if (voices.length) {
        this.voices = voices;
        this.voiceWaitMs = 1200;
      } else {
        // Повторно не ждём долго: если TTS-голосов в системе нет, следующий
        // запуск всё равно не сработает.
        this.voiceWaitMs = 200;
      }
    }
    if (epoch !== this.epoch) return { ok: false, reason: 'cancelled' };
    const ru = russianVoices(voices);
    if (voices.length && !ru.length) {
      this.notifyOnce('no-ru-voice', 'В системе не найден русский голос — озвучка может молчать. Установи русский голос в настройках синтеза речи (TTS).');
    }
    const voice = this.voiceFor(persona);
    const info = { voiceName: voice?.name || null, voices: voices.length, russianVoices: ru.length };
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'ru-RU';
    utterance.rate = clamp((persona?.voice?.rate ?? 1) * Number(tts.rate ?? 1), 0.6, 1.6);
    utterance.pitch = clamp((persona?.voice?.pitch ?? 1) * Number(tts.pitchScale ?? 1), 0.3, 2);
    utterance.volume = clamp(Number(tts.volume ?? 1), 0, 1);
    const estimatedMs = clamp((text.length / 11) * 1000 + 4500, 8000, 30000);
    return new Promise((resolve) => {
      let done = false;
      let started = false;
      let startTimer = null;
      let endTimer = null;
      const finish = (result) => {
        if (done) return;
        done = true;
        clearTimeout(startTimer);
        clearTimeout(endTimer);
        if (this.currentFinish === abort) this.currentFinish = null;
        resolve(result || { ok: true, ...info });
      };
      const abort = () => finish({ ok: false, reason: 'cancelled', ...info });
      this.currentFinish = abort;
      // Если синтез так и не начал говорить (нет TTS-движка или русского голоса),
      // не ждём длинный watchdog, а честно сообщаем об этом.
      startTimer = setTimeout(() => {
        if (started || done) return;
        finish({ ok: false, reason: 'no-start', ...info });
        this.startTimeoutMs = 900;
        this.notifyOnce('tts-no-start', 'Озвучка не запустилась: проверь, что на устройстве есть TTS-движок с русским голосом и включена громкость медиа.');
        try {
          synth.cancel();
        } catch {
          // ignore
        }
      }, this.startTimeoutMs);
      utterance.onstart = () => {
        started = true;
        this.startTimeoutMs = 4000;
        clearTimeout(startTimer);
        if (done) return;
        endTimer = setTimeout(() => {
          finish({ ok: true, ...info, reason: 'timeout' });
          try {
            synth.cancel();
          } catch {
            // ignore
          }
        }, estimatedMs);
      };
      utterance.onend = () => finish({ ok: true, ...info });
      utterance.onerror = (event) => {
        const reason = event?.error || 'error';
        if (reason !== 'aborted' && reason !== 'interrupted' && reason !== 'canceled') {
          if (reason === 'synthesis-unavailable' || reason === 'synthesis-failed') {
            this.startTimeoutMs = 900;
            this.voiceWaitMs = 200;
          }
          this.reportSynthesisError(reason);
        }
        finish({ ok: false, reason, ...info });
      };
      try {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      } catch {
        finish({ ok: false, reason: 'exception', ...info });
      }
    });
  }

  cancel() {
    this.epoch += 1;
    while (this.queue.length) {
      const item = this.queue.shift();
      item.resolve();
    }
    try {
      this.currentAbort?.abort();
    } catch {
      // ignore
    }
    if (this.currentFinish) {
      const finish = this.currentFinish;
      this.currentFinish = null;
      try {
        if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      finish();
    }
  }
}

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function recognitionErrorMessage(code) {
  const map = {
    'not-allowed': 'Нет доступа к микрофону. Разреши его в настройках браузера.',
    'service-not-allowed': 'Браузер запретил распознавание речи.',
    'no-speech': 'Я ничего не услышал. Попробуй ещё раз.',
    'audio-capture': 'Микрофон не найден.',
    network: 'Распознавание речи не отвечает. Проверь интернет или напиши текстом.',
    'language-not-supported': 'Русский язык не поддерживается распознаванием.',
  };
  return map[code] || 'Не удалось распознать речь. Попробуй ещё раз или напиши текстом.';
}

export class SpeechInput {
  constructor({ onResult, onPartial, onStateChange, onError, lang = 'ru-RU' } = {}) {
    this.onResult = onResult || (() => {});
    this.onPartial = onPartial || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this.onError = onError || (() => {});
    this.lang = lang;
    this.recognition = null;
    this.listening = false;
    this.handled = false;
  }

  get supported() {
    return Boolean(getSpeechRecognitionCtor());
  }

  toggle() {
    if (this.listening) {
      this.stop();
      return false;
    }
    return this.start();
  }

  start() {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      this.onError('unsupported');
      return false;
    }
    if (this.listening) return true;
    try {
      const recognition = new Recognition();
      recognition.lang = this.lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      this.recognition = recognition;
      this.handled = false;
      this.listening = true;
      this.onStateChange(true);
      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += transcript;
          else interim += transcript;
        }
        if (interim) this.onPartial(interim.trim());
        if (finalText.trim() && !this.handled) {
          this.handled = true;
          this.onResult(finalText.trim());
        }
      };
      recognition.onerror = (event) => {
        if (event.error && event.error !== 'aborted' && !this.handled) {
          this.onError(event.error);
        }
      };
      recognition.onend = () => {
        if (this.recognition !== recognition) return;
        this.listening = false;
        this.recognition = null;
        this.onStateChange(false);
      };
      recognition.start();
      return true;
    } catch {
      this.listening = false;
      this.onStateChange(false);
      this.onError('start-failed');
      return false;
    }
  }

  stop() {
    try {
      this.recognition?.stop();
    } catch {
      // ignore
    }
    this.listening = false;
    this.onStateChange(false);
  }
}
