// Мозг соперника. Знает только собственные выстрелы и ответы на них:
// «мимо», «ранен», «убит» (+ клетки потопленного корабля). Поле игрока сюда не передаётся.

import { BOARD_SIZE, colOf, rowOf } from './game.js';

function inside(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function neighbors(index, diagonals) {
  const row = rowOf(index);
  const col = colOf(index);
  const result = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      if (!diagonals && dr !== 0 && dc !== 0) continue;
      if (inside(row + dr, col + dc)) result.push((row + dr) * BOARD_SIZE + (col + dc));
    }
  }
  return result;
}

export function createAiBrain(rng = Math.random) {
  const shots = new Set();
  const blocked = new Set();
  const pending = new Set();
  const openHits = new Set();
  const history = [];

  const available = (index) => !shots.has(index) && !blocked.has(index);
  const pick = (items) => items[Math.floor(rng() * items.length)];

  function rebuildPending() {
    pending.clear();
    for (const hit of openHits) {
      for (const cell of neighbors(hit, false)) {
        if (available(cell)) pending.add(cell);
      }
    }
  }

  function alignedCandidates() {
    const seen = new Set();
    const result = [];
    for (const start of openHits) {
      if (seen.has(start)) continue;
      const component = [];
      const stack = [start];
      seen.add(start);
      while (stack.length) {
        const current = stack.pop();
        component.push(current);
        for (const cell of neighbors(current, false)) {
          if (openHits.has(cell) && !seen.has(cell)) {
            seen.add(cell);
            stack.push(cell);
          }
        }
      }
      if (component.length < 2) continue;
      const rows = new Set(component.map(rowOf));
      const cols = new Set(component.map(colOf));
      if (rows.size === 1) {
        const row = rowOf(component[0]);
        const min = Math.min(...component.map(colOf));
        const max = Math.max(...component.map(colOf));
        for (const col of [min - 1, max + 1]) {
          if (inside(row, col)) {
            const cell = row * BOARD_SIZE + col;
            if (available(cell)) result.push(cell);
          }
        }
      } else if (cols.size === 1) {
        const col = colOf(component[0]);
        const min = Math.min(...component.map(rowOf));
        const max = Math.max(...component.map(rowOf));
        for (const row of [min - 1, max + 1]) {
          if (inside(row, col)) {
            const cell = row * BOARD_SIZE + col;
            if (available(cell)) result.push(cell);
          }
        }
      }
    }
    return result;
  }

  function chooseShot() {
    const aligned = alignedCandidates();
    if (aligned.length) return pick(aligned);

    const targets = [...pending].filter(available);
    if (targets.length) return pick(targets);

    const parity = [];
    const rest = [];
    for (let index = 0; index < BOARD_SIZE * BOARD_SIZE; index += 1) {
      if (!available(index)) continue;
      if ((rowOf(index) + colOf(index)) % 2 === 0) parity.push(index);
      else rest.push(index);
    }
    if (parity.length) return pick(parity);
    if (rest.length) return pick(rest);
    return null;
  }

  function record(index, result, sunkCells = []) {
    history.push({ index, result });
    shots.add(index);
    pending.delete(index);

    if (result === 'hit') {
      openHits.add(index);
      rebuildPending();
    } else if (result === 'sunk') {
      const cells = sunkCells.length ? sunkCells : [index];
      for (const cell of cells) {
        shots.add(cell);
        openHits.delete(cell);
        pending.delete(cell);
      }
      // Корабли не соприкасаются: всё вокруг потопленного — гарантированно пусто.
      for (const cell of cells) {
        for (const near of neighbors(cell, true)) {
          if (!shots.has(near)) blocked.add(near);
        }
      }
      rebuildPending();
    } else {
      rebuildPending();
    }
  }

  return {
    chooseShot,
    record,
    get state() {
      return {
        shots: [...shots],
        blocked: [...blocked],
        pending: [...pending],
        openHits: [...openHits],
        history: [...history],
      };
    },
  };
}
