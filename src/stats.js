// Статистика игрока. Чистые функции, хранилище подключается отдельно.

export function emptyProfile() {
  return {
    version: 1,
    games: 0,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    totalShots: 0,
    totalHits: 0,
    totalAiShots: 0,
    totalAiHits: 0,
    sunkByPlayer: 0,
    sunkByAi: 0,
    byPersona: {
      nika: { games: 0, wins: 0, losses: 0 },
      yan: { games: 0, wins: 0, losses: 0 },
    },
    history: [],
  };
}

export function applyGameResult(profile, game) {
  const empty = emptyProfile();
  const base = {
    ...empty,
    ...profile,
    byPersona: {
      nika: { ...empty.byPersona.nika, ...(profile?.byPersona?.nika || {}) },
      yan: { ...empty.byPersona.yan, ...(profile?.byPersona?.yan || {}) },
    },
    history: [...(profile?.history || [])],
  };
  const win = game.result === 'win';
  const personaId = game.personaId === 'yan' ? 'yan' : 'nika';
  base.games += 1;
  if (win) base.wins += 1;
  else base.losses += 1;
  base.streak = win ? base.streak + 1 : 0;
  base.bestStreak = Math.max(base.bestStreak, base.streak);
  base.totalShots += Number(game.shots) || 0;
  base.totalHits += Number(game.hits) || 0;
  base.totalAiShots += Number(game.aiShots) || 0;
  base.totalAiHits += Number(game.aiHits) || 0;
  base.sunkByPlayer += Number(game.sunk) || 0;
  base.sunkByAi += Number(game.lostShips) || 0;
  base.byPersona[personaId].games += 1;
  if (win) base.byPersona[personaId].wins += 1;
  else base.byPersona[personaId].losses += 1;
  base.history.unshift({
    date: game.date || new Date().toISOString(),
    personaId: game.personaId || 'nika',
    result: win ? 'win' : 'loss',
    shots: Number(game.shots) || 0,
    hits: Number(game.hits) || 0,
    aiShots: Number(game.aiShots) || 0,
    aiHits: Number(game.aiHits) || 0,
    sunk: Number(game.sunk) || 0,
    lostShips: Number(game.lostShips) || 0,
    turns: Number(game.turns) || 0,
    durationSec: Number(game.durationSec) || 0,
    first: game.first === 'ai' ? 'ai' : 'player',
  });
  base.history = base.history.slice(0, 60);
  return base;
}

function percent(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export function summarizeProfile(profile) {
  const data = { ...emptyProfile(), ...profile };
  const empty = emptyProfile();
  const byPersona = {};
  for (const id of ['nika', 'yan']) {
    byPersona[id] = { ...empty.byPersona[id], ...(data.byPersona?.[id] || {}) };
  }
  return {
    games: data.games,
    wins: data.wins,
    losses: data.losses,
    winRate: percent(data.wins, data.games),
    accuracy: percent(data.totalHits, data.totalShots),
    avgShots: data.games ? Math.round((data.totalShots / data.games) * 10) / 10 : 0,
    streak: data.streak,
    bestStreak: data.bestStreak,
    totalShots: data.totalShots,
    totalHits: data.totalHits,
    sunkByPlayer: data.sunkByPlayer,
    sunkByAi: data.sunkByAi,
    byPersona,
    recent: data.history.slice(0, 10),
    history: data.history,
  };
}

export { percent };
