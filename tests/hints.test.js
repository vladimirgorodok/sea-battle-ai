import { test } from 'node:test';
import assert from 'node:assert';
import { computeHints } from '../src/hints.js';

const emptyBoard = () => ({ shots: new Array(100).fill(null) });
const idx = (r, c) => r * 10 + c;

test('промах и пустые клетки не подсказываются, диагонали от ранения — да', () => {
  const board = emptyBoard();
  board.shots[idx(4, 4)] = 'hit';
  board.shots[idx(0, 0)] = 'miss';
  const hints = computeHints(board);
  for (const [r, c] of [[3, 3], [3, 5], [5, 3], [5, 5]]) assert.ok(hints.has(idx(r, c)));
  assert.ok(!hints.has(idx(4, 4)));
  assert.ok(!hints.has(idx(0, 0)));
  // Ортогональные соседи одного ранения ещё могут быть частью корабля.
  for (const [r, c] of [[3, 4], [5, 4], [4, 3], [4, 5]]) assert.ok(!hints.has(idx(r, c)));
});

test('два соседних ранения по горизонтали открывают пустые клетки сверху и снизу', () => {
  const board = emptyBoard();
  board.shots[idx(5, 2)] = 'hit';
  board.shots[idx(5, 3)] = 'hit';
  const hints = computeHints(board);
  for (const c of [1, 2, 3, 4]) {
    assert.ok(hints.has(idx(4, c)), `сверху (4,${c})`);
    assert.ok(hints.has(idx(6, c)), `снизу (6,${c})`);
  }
  // Продолжение корабля по линии не подсказывается.
  assert.ok(!hints.has(idx(5, 1)));
  assert.ok(!hints.has(idx(5, 4)));
});

test('два соседних ранения по вертикали открывают пустые клетки слева и справа', () => {
  const board = emptyBoard();
  board.shots[idx(2, 6)] = 'hit';
  board.shots[idx(3, 6)] = 'hit';
  const hints = computeHints(board);
  for (const r of [1, 2, 3, 4]) {
    assert.ok(hints.has(idx(r, 5)), `слева (${r},5)`);
    assert.ok(hints.has(idx(r, 7)), `справа (${r},7)`);
  }
  assert.ok(!hints.has(idx(1, 6)));
  assert.ok(!hints.has(idx(4, 6)));
});

test('вокруг потопленного корабля подсказываются все соседние клетки, включая диагонали', () => {
  const board = emptyBoard();
  for (const c of [4, 5, 6]) board.shots[idx(5, c)] = 'sunk';
  const hints = computeHints(board);
  for (let r = 4; r <= 6; r += 1) {
    for (const c of [3, 4, 5, 6, 7]) {
      const index = idx(r, c);
      if (r === 5 && c >= 4 && c <= 6) assert.ok(!hints.has(index), 'клетка корабля не подсказка');
      else assert.ok(hints.has(index), `вокруг (${r},${c})`);
    }
  }
});

test('граница поля не ломает подсказки', () => {
  const board = emptyBoard();
  board.shots[idx(0, 0)] = 'hit';
  board.shots[idx(1, 0)] = 'hit';
  const hints = computeHints(board);
  assert.ok(hints.has(idx(0, 1)));
  assert.ok(hints.has(idx(1, 1)));
  assert.ok(hints.has(idx(2, 1)));
  assert.ok(!hints.has(idx(2, 0)));
});
