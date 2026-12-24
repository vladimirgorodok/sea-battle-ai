import { test } from 'node:test';
import assert from 'node:assert';
import { createAiBrain } from '../src/ai.js';
import { createGame, autoPlaceFleet, startBattle, playerFire, aiFire } from '../src/game.js';

test('ИИ не стреляет дважды в одну и ту же клетку', () => {
  const ai = createAiBrain(() => 0.5);
  const shots = new Set();
  for (let i = 0; i < 100; i += 1) {
    const idx = ai.chooseShot();
    assert.ok(idx !== null, `клетка ${i}: некуда стрелять`);
    assert.ok(!shots.has(idx), `повторный выстрел в ${idx}`);
    ai.record(idx, 'miss');
    shots.add(idx);
  }
  assert.equal(ai.chooseShot(), null, 'после 100 выстрелов не должно остаться целей');
});

test('после попадания в цели попадают соседние клетки', () => {
  const ai = createAiBrain(() => 0.5);
  ai.record(15, 'hit');
  const st = ai.state;
  const neighbours = [14, 16, 5, 25];
  assert.ok(neighbours.some((n) => st.pending.includes(n)), 'соседи не взяты в цель: ' + st.pending);
});

test('убит — корабль и окрестности вокруг него исключаются из цели', () => {
  const ai = createAiBrain(() => 0.5);
  ai.record(55, 'sunk', [55]);
  const st = ai.state;
  assert.ok(!st.pending.includes(55), 'потопленная клетка осталась в цели');
  assert.ok(st.blocked.includes(44), 'диагональ вокруг потопленного не заблокирована');
  assert.ok(st.blocked.includes(66), 'диагональ вокруг потопленного не заблокирована');
});

test('честная партия заканчивается победой одной из сторон', () => {
  const g = createGame();
  autoPlaceFleet(g.player);
  const ai = createAiBrain(Math.random);
  startBattle(g, 'player');
  let turns = 0;
  while (g.phase === 'battle' && turns < 1000) {
    if (g.turn === 'player') {
      // Игрок бьёт в первую необстрелянную клетку ИИ, пока флот не утонет.
      const target = g.ai.board.shots.findIndex((shot) => shot === null);
      if (target === -1) break;
      const res = playerFire(g, target);
      if (!res.ok) break;
    } else {
      const idx = ai.chooseShot();
      if (idx === null) break;
      const res = aiFire(g, idx);
      ai.record(idx, res.result, res.sunkCells);
      if (!res.ok) break;
    }
    turns += 1;
  }
  assert.equal(g.phase, 'over');
  assert.ok(g.winner === 'player' || g.winner === 'ai', 'нет победителя: ' + g.winner);
});

test('ИИ добивает раненый корабль по линии', () => {
  const g = createGame();
  // Вручную расставим один корабль и проверим, что после двух попаданий ИИ бьёт вдоль линии.
  autoPlaceFleet(g.ai);
  startBattle(g, 'player');
  const ai = createAiBrain(() => 0.9);
  // Эмуляция: попал в 22, затем в 23; следующая цель должна быть 21 или 24 (продолжение линии).
  ai.record(22, 'hit');
  const afterFirst = ai.chooseShot();
  assert.ok([12, 21, 23, 32].includes(afterFirst));
  ai.record(23, 'hit');
  const afterSecond = ai.chooseShot();
  assert.ok([21, 24].includes(afterSecond), 'ожидалось продолжение линии, получено ' + afterSecond);
});
