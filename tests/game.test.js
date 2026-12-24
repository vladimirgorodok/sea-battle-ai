import { test } from 'node:test';
import assert from 'node:assert';
import {
  createGame, TOTAL_SHIPS, FLEET, createPlacement, placeShip, autoPlaceFleet,
  startBattle, playerFire, aiFire, fireAt, hasFullFleet, countShots, countHits,
  remainingToPlace, cellName, computeShipCells, canPlaceShip, removeShipAt,
  shipsLeft, surrender,
} from '../src/game.js';

test('игра создаётся с двумя полями по 100 клеток и флотом из 10 кораблей', () => {
  const g = createGame();
  assert.equal(g.phase, 'draw');
  assert.equal(g.player.board.cells.length, 100);
  assert.equal(g.ai.board.cells.length, 100);
  assert.equal(TOTAL_SHIPS, 10);
  assert.equal(FLEET.reduce((s, f) => s + f.count, 0), 10);
});

test('autoPlaceFleet расставляет все корабли без касаний даже углами', () => {
  const p = createPlacement();
  autoPlaceFleet(p);
  assert.equal(hasFullFleet(p.ships), true);
  assert.equal(p.ships.length, 10);
  const idOf = (i) => p.board.cells[i];
  for (let i = 0; i < 100; i += 1) {
    const id = idOf(i);
    if (!id) continue;
    const r = Math.floor(i / 10);
    const c = i % 10;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || rr >= 10 || cc < 0 || cc >= 10) continue;
        const other = idOf(rr * 10 + cc);
        assert.ok(!other || other === id, 'корабли не могут касаться');
      }
    }
  }
});

test('computeShipCells / cellName / placeShip валидация', () => {
  assert.equal(cellName(0), 'А1');
  assert.equal(cellName(99), 'К10');
  assert.deepEqual(computeShipCells(0, 3, 'h'), [0, 1, 2]);
  assert.deepEqual(computeShipCells(0, 3, 'v'), [0, 10, 20]);
  assert.equal(computeShipCells(9, 3, 'h'), null);
  assert.equal(computeShipCells(0, 11, 'v'), null);

  const p = createPlacement();
  const ship = placeShip(p, 4, 0, 'h');
  assert.equal(ship.size, 4);
  assert.equal(ship.cells.length, 4);
  // касание к поставленному — запрещено
  assert.equal(placeShip(p, 1, 10, 'h'), null);
  assert.equal(placeShip(p, 1, 100, 'h'), null);
  // можно снять свой корабль
  assert.equal(removeShipAt(p, 0)?.size, 4);
  assert.equal(hasFullFleet(p.ships), false);
});

test('fireAt: мимо, попадание, убит, повторный выстрел', () => {
  const p = createPlacement();
  placeShip(p, 1, 5, 'h'); // катер на одной клетке
  const miss = fireAt(p.board, p.ships, 0);
  assert.equal(miss.ok, true);
  assert.equal(miss.result, 'miss');
  const hit = fireAt(p.board, p.ships, 5);
  assert.equal(hit.result, 'sunk');
  assert.equal(p.ships[0].sunk, true);
  const again = fireAt(p.board, p.ships, 5);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'already');
});

test('startBattle требует полный флот и переключает ходы', () => {
  const g = createGame();
  assert.equal(startBattle(g, 'player'), false);
  autoPlaceFleet(g.player);
  autoPlaceFleet(g.ai);
  assert.equal(startBattle(g, 'player'), true);
  assert.equal(g.phase, 'battle');
  assert.equal(g.turn, 'player');
  assert.equal(g.first, 'player');

  // Клетка выбирается ПОСЛЕ startBattle: он заново расставляет флот ИИ.
  const empty = g.ai.board.cells.findIndex((id) => id === null);
  const m = playerFire(g, empty);
  assert.equal(m.result, 'miss');
  assert.equal(g.turn, 'ai');

  assert.equal(playerFire(g, 0).ok, false, 'не ход игрока');
  const playerEmpty = g.player.board.cells.findIndex((id) => id === null);
  const res = aiFire(g, playerEmpty);
  assert.equal(res.result, 'miss');
  assert.equal(g.turn, 'player');
});

test('победа при потоплении всего флота', () => {
  const g = createGame();
  autoPlaceFleet(g.player);
  startBattle(g, 'player');
  // Потопим все корабли ИИ: бьём по клеткам с кораблями, а после промаха — по пустым клеткам ИИ
  // и по пустым клеткам игрока, чтобы вернуть ход.
  let guard = 0;
  while (g.phase === 'battle' && guard < 500) {
    guard += 1;
    if (g.turn === 'player') {
      const target = g.ai.board.cells.findIndex((id, i) => id !== null && g.ai.board.shots[i] === null);
      if (target === -1) break;
      const res = playerFire(g, target);
      if (!res.ok) break;
    } else {
      const aEmpty = g.player.board.cells.findIndex((id, i) => id === null && g.player.board.shots[i] === null);
      if (aEmpty === -1) break;
      const res = aiFire(g, aEmpty);
      if (!res.ok) break;
    }
  }
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 'player');
});

test('сдаётся — победа ИИ', () => {
  const g = createGame();
  autoPlaceFleet(g.player);
  autoPlaceFleet(g.ai);
  startBattle(g, 'player');
  assert.equal(surrender(g), true);
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 'ai');
  assert.equal(surrender(g), false);
});

test('подсчёт выстрелов и попаданий', () => {
  const g = createGame();
  autoPlaceFleet(g.player);
  startBattle(g, 'player');
  const empty = g.ai.board.cells.findIndex((id) => id === null);
  playerFire(g, empty);
  assert.equal(countShots(g.ai.board), 1);
  assert.equal(countHits(g.ai.board), 0);
  assert.equal(shipsLeft(g.ai.ships), 10);
});
