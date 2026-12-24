import { test } from 'node:test';
import assert from 'node:assert';
import { normalizeRu, parseCoordinate, matchRiddleOption, riddleOptionWords } from '../src/commands.js';

test('normalizeRu: нижний регистр, ё→е, латиница→кириллица, очистка', () => {
  assert.equal(normalizeRu('Ёжик'), 'ежик');
  assert.equal(normalizeRu('А1'), 'а1');
  assert.equal(normalizeRu('Бэ пять'), 'бэ пять');
  assert.equal(normalizeRu('Привет!!!'), 'привет');
  assert.equal(normalizeRu('  двойной   пробел '), 'двойной пробел');
});

test('parseCoordinate разбирает кириллицу и латиницу', () => {
  assert.equal(parseCoordinate('А1'), 0);
  assert.equal(parseCoordinate('К10'), 99);
  assert.equal(parseCoordinate('бэ пять'), 41); // Б5 -> col 1, row 5 -> 41
  assert.equal(parseCoordinate('бе5'), 41);
  assert.equal(parseCoordinate('А10'), 90);
  assert.equal(parseCoordinate('бред'), null);
  assert.equal(parseCoordinate('Я1'), null); // буква Я за пределами поля
  assert.equal(parseCoordinate('пять'), null);
});

test('matchRiddleOption по подписи, алиасу и порядковому числу', () => {
  const riddle = {
    id: 'time',
    options: [
      { label: 'Время', aliases: ['часы', 'будильник'], correct: true },
      { label: 'Поезд', correct: false },
      { label: 'Черепаха', correct: false },
      { label: 'Яма', correct: false },
    ],
  };
  assert.equal(matchRiddleOption(riddle, 'время'), 0);
  assert.equal(matchRiddleOption(riddle, 'часы'), 0);
  assert.equal(matchRiddleOption(riddle, 'поезд'), 1);
  assert.equal(matchRiddleOption(riddle, 'черепаха'), 2);
  assert.equal(matchRiddleOption(riddle, 'первый'), 0);
  assert.equal(matchRiddleOption(riddle, 'второй'), 1);
  assert.equal(matchRiddleOption(riddle, 'глупость'), -1);
  assert.equal(matchRiddleOption(riddle, ''), -1);
});

test('riddleOptionWords', () => {
  assert.equal(riddleOptionWords(0), 'первый');
  assert.equal(riddleOptionWords(3), 'четвертый');
  assert.equal(riddleOptionWords(9), '10');
});
