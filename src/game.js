// Чистая игровая логика «Морского боя». Ни DOM, ни сети, ни ИИ здесь нет.

export const BOARD_SIZE = 10;
export const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'];
export const FLEET = [
  { size: 4, count: 1, name: 'Линкор' },
  { size: 3, count: 2, name: 'Крейсер' },
  { size: 2, count: 3, name: 'Эсминец' },
  { size: 1, count: 4, name: 'Катер' },
];
export const TOTAL_SHIPS = FLEET.reduce((sum, ship) => sum + ship.count, 0);

export function rowOf(index) {
  return Math.floor(index / BOARD_SIZE);
}

export function colOf(index) {
  return index % BOARD_SIZE;
}

export function cellName(index) {
  return LETTERS[colOf(index)] + (rowOf(index) + 1);
}

export function cellIndex(row, col) {
  return row * BOARD_SIZE + col;
}

export function shipName(size) {
  return (FLEET.find((ship) => ship.size === size) || FLEET[FLEET.length - 1]).name;
}

export function createBoard() {
  return {
    cells: new Array(BOARD_SIZE * BOARD_SIZE).fill(null),
    shots: new Array(BOARD_SIZE * BOARD_SIZE).fill(null),
  };
}

export function createPlacement() {
  return { board: createBoard(), ships: [], nextId: 1 };
}

export function createGame() {
  return {
    phase: 'draw',
    turn: null,
    winner: null,
    player: createPlacement(),
    ai: createPlacement(),
  };
}

export function computeShipCells(start, size, orientation) {
  if (!Number.isInteger(start) || start < 0 || start >= 100) return null;
  const row = rowOf(start);
  const col = colOf(start);
  if (orientation === 'h') {
    if (col + size > BOARD_SIZE) return null;
    return Array.from({ length: size }, (_, i) => start + i);
  }
  if (orientation === 'v') {
    if (row + size > BOARD_SIZE) return null;
    return Array.from({ length: size }, (_, i) => start + i * BOARD_SIZE);
  }
  return null;
}

export function canPlaceShip(board, cells) {
  if (!cells || cells.length === 0) return false;
  for (const index of cells) {
    if (index < 0 || index >= 100) return false;
    if (board.cells[index] !== null) return false;
    const row = rowOf(index);
    const col = colOf(index);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
        if (board.cells[cellIndex(r, c)] !== null) return false;
      }
    }
  }
  return true;
}

export function placeShip(placement, size, start, orientation) {
  const cells = computeShipCells(start, size, orientation);
  if (!canPlaceShip(placement.board, cells)) return null;
  const ship = {
    id: `s${placement.nextId++}`,
    size,
    cells,
    orientation,
    hits: 0,
    sunk: false,
  };
  placement.ships.push(ship);
  for (const index of cells) placement.board.cells[index] = ship.id;
  return ship;
}

export function removeShipAt(placement, index) {
  const shipId = placement.board.cells[index];
  if (!shipId) return null;
  const ship = placement.ships.find((item) => item.id === shipId);
  if (!ship) return null;
  for (const cell of ship.cells) placement.board.cells[cell] = null;
  placement.ships = placement.ships.filter((item) => item.id !== shipId);
  return ship;
}

export function remainingToPlace(ships) {
  return FLEET.map((type) => ({
    ...type,
    left: type.count - ships.filter((ship) => ship.size === type.size).length,
  }));
}

export function hasFullFleet(ships) {
  return remainingToPlace(ships).every((type) => type.left === 0);
}

export function autoPlaceFleet(placement, rng = Math.random) {
  const sizes = FLEET.flatMap((type) => Array.from({ length: type.count }, () => type.size));
  for (let attempt = 0; attempt < 80; attempt += 1) {
    placement.ships = [];
    placement.nextId = 1;
    placement.board = createBoard();
    let ok = true;
    for (const size of sizes) {
      let placed = false;
      for (let tries = 0; tries < 600; tries += 1) {
        const orientation = rng() < 0.5 ? 'h' : 'v';
        const start = Math.floor(rng() * 100);
        if (placeShip(placement, size, start, orientation)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (ok) return placement;
  }
  throw new Error('Не удалось расставить флот');
}

function fleetSunk(ships) {
  return ships.every((ship) => ship.sunk);
}

export function startBattle(state, first, rng = Math.random) {
  if (!hasFullFleet(state.player.ships)) return false;
  autoPlaceFleet(state.ai, rng);
  state.player.board.shots.fill(null);
  state.ai.board.shots.fill(null);
  state.phase = 'battle';
  state.turn = first === 'ai' ? 'ai' : 'player';
  state.first = first;
  state.winner = null;
  return true;
}

export function fireAt(board, ships, index) {
  if (!Number.isInteger(index) || index < 0 || index >= 100) {
    return { ok: false, reason: 'invalid' };
  }
  if (board.shots[index] !== null) return { ok: false, reason: 'already' };
  const shipId = board.cells[index];
  if (!shipId) {
    board.shots[index] = 'miss';
    return { ok: true, cell: index, result: 'miss' };
  }
  const ship = ships.find((item) => item.id === shipId);
  ship.hits += 1;
  if (ship.hits >= ship.cells.length) {
    ship.sunk = true;
    for (const cell of ship.cells) board.shots[cell] = 'sunk';
    return {
      ok: true,
      cell: index,
      result: 'sunk',
      ship: { id: ship.id, size: ship.size, cells: [...ship.cells] },
      sunkCells: [...ship.cells],
    };
  }
  board.shots[index] = 'hit';
  return { ok: true, cell: index, result: 'hit', ship: { id: ship.id, size: ship.size } };
}

export function playerFire(state, index) {
  if (state.phase !== 'battle' || state.turn !== 'player') {
    return { ok: false, reason: 'not_your_turn' };
  }
  const shot = fireAt(state.ai.board, state.ai.ships, index);
  if (!shot.ok) return shot;
  if (fleetSunk(state.ai.ships)) {
    state.phase = 'over';
    state.turn = null;
    state.winner = 'player';
  } else if (shot.result === 'miss') {
    state.turn = 'ai';
  }
  return { ...shot, turn: state.turn, winner: state.winner };
}

export function aiFire(state, index) {
  if (state.phase !== 'battle' || state.turn !== 'ai') {
    return { ok: false, reason: 'not_ai_turn' };
  }
  const shot = fireAt(state.player.board, state.player.ships, index);
  if (!shot.ok) return shot;
  if (fleetSunk(state.player.ships)) {
    state.phase = 'over';
    state.turn = null;
    state.winner = 'ai';
  } else if (shot.result === 'miss') {
    state.turn = 'player';
  }
  return { ...shot, turn: state.turn, winner: state.winner };
}

export function shipsLeft(ships) {
  return ships.filter((ship) => !ship.sunk).length;
}

export function countShots(board) {
  return board.shots.filter((shot) => shot !== null).length;
}

export function countHits(board) {
  return board.shots.filter((shot) => shot === 'hit' || shot === 'sunk').length;
}

export function surrender(state) {
  if (state.phase !== 'battle') return false;
  state.phase = 'over';
  state.turn = null;
  state.winner = 'ai';
  return true;
}
