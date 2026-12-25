// Подсказки пустых клеток на поле соперника: только по видимым выстрелам,
// без использования скрытой расстановки кораблей.

import { BOARD_SIZE } from './game.js';

export function computeHints(board) {
  const hints = new Set();
  const shots = board?.shots || [];
  const id = (row, col) => row * BOARD_SIZE + col;
  const inside = (row, col) => row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
  const add = (row, col) => {
    if (!inside(row, col)) return;
    const index = id(row, col);
    if (shots[index] === null || shots[index] === undefined) hints.add(index);
  };

  for (let index = 0; index < BOARD_SIZE * BOARD_SIZE; index += 1) {
    const shot = shots[index];
    if (shot !== 'sunk' && shot !== 'hit') continue;
    const row = Math.floor(index / BOARD_SIZE);
    const col = index % BOARD_SIZE;
    if (shot === 'sunk') {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr || dc) add(row + dr, col + dc);
        }
      }
    } else {
      // Диагональ от раненой клетки не может быть частью того же корабля
      // и не может принадлежать соседнему кораблю.
      add(row - 1, col - 1);
      add(row - 1, col + 1);
      add(row + 1, col - 1);
      add(row + 1, col + 1);
    }
  }

  // Два соседних ранения задают направление корабля: клетки сбоку от них пусты.
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    let col = 0;
    while (col < BOARD_SIZE) {
      if (shots[id(row, col)] !== 'hit') { col += 1; continue; }
      const start = col;
      while (col < BOARD_SIZE && shots[id(row, col)] === 'hit') col += 1;
      if (col - start >= 2) {
        for (let c = start; c < col; c += 1) {
          add(row - 1, c);
          add(row + 1, c);
        }
      }
    }
  }
  for (let col = 0; col < BOARD_SIZE; col += 1) {
    let row = 0;
    while (row < BOARD_SIZE) {
      if (shots[id(row, col)] !== 'hit') { row += 1; continue; }
      const start = row;
      while (row < BOARD_SIZE && shots[id(row, col)] === 'hit') row += 1;
      if (row - start >= 2) {
        for (let r = start; r < row; r += 1) {
          add(r, col - 1);
          add(r, col + 1);
        }
      }
    }
  }

  return hints;
}
