import { test } from 'node:test';
import assert from 'node:assert';
import { pickRiddle } from '../src/riddles.js';

test('pickRiddle возвращает загадку с вариантами и правильным ответом', () => {
  const riddle = pickRiddle(() => 0.5);
  assert.ok(riddle.id);
  assert.ok(riddle.text);
  assert.equal(riddle.options.length, 3);
  assert.ok(riddle.options.some((o) => o.correct));
  assert.ok(riddle.options.every((o) => o.emoji && o.label));
});

test('pickRiddle с excludeId не возвращает исключённую загадку', () => {
  const first = pickRiddle(() => 0).id;
  const second = pickRiddle(() => 0, first).id;
  assert.notEqual(first, second);
  assert.equal(pickRiddle(() => 0, 'неизвестно').id, first);
});
