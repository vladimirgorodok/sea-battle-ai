import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('manifest.webmanifest валиден и описывает устанавливаемое приложение', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, 'Морской бой с характером');
  assert.ok(manifest.short_name.length > 0);
  assert.equal(manifest.lang, 'ru');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  const purposes = new Set(manifest.icons.map((icon) => icon.purpose));
  assert.ok(purposes.has('any'));
  assert.ok(purposes.has('maskable'));
  for (const icon of manifest.icons) {
    const file = join(root, icon.src.replace(/^\.\//, ''));
    assert.ok(existsSync(file), `нет иконки ${icon.src}`);
    const size = Number(icon.sizes.split('x')[0]);
    assert.ok(size >= 192);
    assert.match(icon.type, /^image\/png$/);
  }
});

test('index.html подключает манифест и apple-touch-icon', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png">/);
  assert.match(html, /id="install-btn"/);
  assert.match(html, /id="btn-peek"/);
  assert.match(html, /id="battle-mic"/);
  assert.match(html, /id="auto-mic"/);
  assert.match(html, /id="chat-toggle"/);
  assert.match(html, /id="chat-panel"/);
  assert.match(html, /id="ai-chip"/);
  assert.match(html, /github\.com\/RHVoice\/RHVoice\/releases/);
  assert.match(html, /com\.google\.android\.tts/);
  assert.match(html, /apple-mobile-web-app-capable/);
});

test('service worker кэширует всю статику, включая все модули и иконки', () => {
  const sw = read('sw.js');
  const list = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(list, 'в sw.js нет PRECACHE');
  const entries = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.includes('./'));
  assert.ok(entries.includes('./index.html'));
  assert.ok(entries.includes('./styles.css'));
  assert.ok(entries.includes('./manifest.webmanifest'));
  for (const entry of entries) {
    if (entry === './') continue;
    const file = join(root, entry.replace(/^\.\//, ''));
    assert.ok(existsSync(file), `в PRECACHE указан несуществующий файл ${entry}`);
  }
  // Все модули из src/ должны быть в precache (кроме тестовых)
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const icon of manifest.icons) {
    assert.ok(entries.includes(icon.src), `иконка ${icon.src} не в PRECACHE`);
  }
  const mainImports = [...read('src/main.js').matchAll(/from '\.\/([\w-]+\.js)'/g)].map((m) => `./src/${m[1]}`);
  for (const mod of mainImports) {
    assert.ok(entries.includes(mod), `модуль ${mod} не в PRECACHE`);
  }
  assert.match(sw, /request\.method !== 'GET'/, 'POST-запросы (LLM, TTS) не должны кэшироваться');
  assert.match(sw, /caches\.delete/, 'старые кэши должны очищаться при активации');
  assert.match(sw, /request\.mode === 'navigate'/, 'навигация должна иметь офлайн-фолбэк');
});
