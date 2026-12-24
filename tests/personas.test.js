import { test } from 'node:test';
import assert from 'node:assert';
import { PERSONA_IDS, getPersona, buildContext, fillTemplate, pickPhrase, offlineReply, detectChatIntent, emotionInfo, EVENT_EMOTIONS } from '../src/personas.js';

test('персонажи и эмоции', () => {
  assert.deepEqual(PERSONA_IDS, ['nika', 'yan']);
  const nika = getPersona('nika');
  const yan = getPersona('yan');
  assert.equal(nika.name, 'Ника');
  assert.equal(yan.name, 'Ян');
  const info = emotionInfo(EVENT_EMOTIONS.playerHit, nika);
  assert.ok(info.emoji && info.label && info.color);
  const missing = getPersona('нет takogo');
  assert.equal(missing.name, 'Ника');
});

test('fillTemplate подставляет поля контекста', () => {
  assert.equal(fillTemplate('Привет, {name}!', { name: 'капитан' }), 'Привет, капитан!');
  assert.equal(fillTemplate('эска {miss} {x}', { x: '5' }), 'эска 5');
  assert.equal(fillTemplate('без ключей'), 'без ключей');
});

test('buildContext нормализует корабль к названию в нижнем регистре', () => {
  const ctx = buildContext({ name: 'Капитан', cell: 'Б5', ship: 4, playerSunk: 2, aiSunk: 1 });
  assert.equal(ctx.name, 'Капитан');
  assert.equal(ctx.cell, 'Б5');
  assert.equal(ctx.ship, 'линкор');
  assert.equal(ctx.playerSunk, 2);
  assert.equal(ctx.aiSunk, 1);
});

test('pickPhrase возвращает реплику события и не повторяет предыдущую подряд', () => {
  const persona = getPersona('nika');
  const ctx = buildContext();
  const a = pickPhrase(persona, 'riddleCorrect', ctx);
  const b = pickPhrase(persona, 'riddleCorrect', ctx, a);
  assert.ok(a && typeof a === 'string');
  assert.ok(b && typeof b === 'string');
  assert.notEqual(a, b);
  const empty = pickPhrase(persona, 'нетТакогоСобытия', ctx);
  assert.ok(empty.length > 0, 'фолбэк на chatDefault');
});

test('offlineReply определяет интенты', () => {
  const persona = getPersona('nika');
  const ctx = buildContext();
  const hi = offlineReply(persona, 'привет, как дела?', ctx);
  assert.equal(hi.intent, 'greeting');
  const threat = offlineReply(persona, 'тебя разнесу', ctx);
  assert.equal(threat.intent, 'threat');
  assert.equal(threat.emotion, 'neutral');
  const insult = offlineReply(persona, 'ты дура', ctx);
  assert.equal(insult.intent, 'insult');
  assert.equal(insult.emotion, 'annoyed');
  const flirt = offlineReply(persona, 'ты красивая', ctx);
  assert.equal(flirt.emotion, 'playful');
  const def = offlineReply(persona, 'квадратный круг', ctx);
  assert.equal(def.intent, 'default');
  assert.ok(def.text);
});

test('detectChatIntent', () => {
  assert.equal(detectChatIntent('кто ты?').event, 'chatWhoAreYou');
  assert.equal(detectChatIntent('ты молодец').event, 'chatPraise');
  assert.equal(detectChatIntent('фуфел').event, 'chatDefault');
});
