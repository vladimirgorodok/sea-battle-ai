import { test } from 'node:test';
import assert from 'node:assert';
import { emptyProfile, applyGameResult, summarizeProfile, percent } from '../src/stats.js';

test('emptyProfile и percent', () => {
  const e = emptyProfile();
  assert.equal(e.games, 0);
  assert.equal(e.byPersona.nika.games, 0);
  assert.equal(percent(3, 10), 30);
  assert.equal(percent(0, 0), 0);
});

test('applyGameResult считает победу, поражение и серию', () => {
  let p = emptyProfile();
  p = applyGameResult(p, { date: '2026-01-01', personaId: 'nika', result: 'win', shots: 20, hits: 10, aiShots: 30, aiHits: 5, sunk: 10, lostShips: 2, turns: 50, durationSec: 120, first: 'player' });
  assert.equal(p.games, 1);
  assert.equal(p.wins, 1);
  assert.equal(p.losses, 0);
  assert.equal(p.streak, 1);
  assert.equal(p.bestStreak, 1);
  assert.equal(p.totalShots, 20);
  assert.equal(p.totalHits, 10);
  assert.equal(p.sunkByPlayer, 10);
  assert.equal(p.sunkByAi, 2);
  assert.equal(p.byPersona.nika.wins, 1);
  assert.equal(p.history.length, 1);
  assert.equal(p.history[0].first, 'player');

  p = applyGameResult(p, { date: '2026-01-02', personaId: 'yan', result: 'loss', shots: 10, hits: 2, aiShots: 25, aiHits: 8, sunk: 2, lostShips: 10, turns: 35, durationSec: 90, first: 'ai' });
  assert.equal(p.games, 2);
  assert.equal(p.wins, 1);
  assert.equal(p.losses, 1);
  assert.equal(p.streak, 0);
  assert.equal(p.byPersona.yan.losses, 1);
  assert.equal(p.history.length, 2);
});

test('история обрезается до 60 записей', () => {
  let p = emptyProfile();
  for (let i = 0; i < 70; i += 1) {
    p = applyGameResult(p, { date: `2026-01-${String(i % 28 + 1).padStart(2, '0')}`, personaId: 'nika', result: i % 2 === 0 ? 'win' : 'loss', shots: 5, hits: 2, aiShots: 5, aiHits: 1, sunk: 0, lostShips: 0, turns: 5, durationSec: 10, first: 'player' });
  }
  assert.equal(p.history.length, 60);
  assert.equal(p.games, 70);
});

test('summarizeProfile', () => {
  let p = emptyProfile();
  p = applyGameResult(p, { date: '2026-01-01', personaId: 'nika', result: 'win', shots: 20, hits: 10, aiShots: 30, aiHits: 5, sunk: 10, lostShips: 2, turns: 50, durationSec: 120, first: 'player' });
  const s = summarizeProfile(p);
  assert.equal(s.games, 1);
  assert.equal(s.winRate, 100);
  assert.equal(s.accuracy, 50);
  assert.equal(s.avgShots, 20);
  assert.equal(s.byPersona.nika.games, 1);
});
