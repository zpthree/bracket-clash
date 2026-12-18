import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import {
  createTournament,
  joinParticipant,
  publicTournament,
  REVEAL_DURATION_SECONDS,
  settleAllVotedMatch,
  settleExpiredMatch,
  vote
} from '../src/lib/domain';
import { hashToken, hostAction } from '../src/lib/server/host';
import { TournamentStore } from '../src/lib/server/store';

test('only the host can start, update settings, close, advance, or skip reveal; votes stay hidden until closed', () => {
  const start = 1_700_000_000_000;
  const tournament = createTournament('ABC123', 'Finals', ['A', 'B'], hashToken('host-secret'), {}, start);
  joinParticipant(tournament, 'one', 'One', { shape: 0, color: 0 }, true, start);
  joinParticipant(tournament, 'two', 'Two', { shape: 1, color: 5 }, false, start);

  assert.throws(() => hostAction(tournament, 'other', { action: 'start' }), { status: 403 });
  assert.throws(() => vote(tournament, 0, 'one', 0), { status: 409 });

  hostAction(tournament, 'host-secret', { action: 'start' }, start);
  assert.equal(tournament.phase, 'live');
  assert.equal(tournament.active, 0);

  assert.throws(() => hostAction(tournament, 'other', { action: 'close', match: 0 }), { status: 403 });
  assert.throws(() => hostAction(tournament, 'host-secret', { action: 'advance', match: 0 }), { status: 409 });

  vote(tournament, 0, 'one', 0, start);
  vote(tournament, 0, 'two', 1, start);
  // While open, public snapshot hides per-contender split but exposes total voteCount!
  const openSnap = publicTournament(tournament);
  assert.equal(openSnap.matches[0].voteCount, 2);
  assert.equal(openSnap.matches[0].counts, null);

  hostAction(tournament, 'host-secret', { action: 'close', match: 0 }, start);
  // Once closed, counts are revealed!
  assert.deepEqual(publicTournament(tournament).matches[0].counts, [1, 1]);
  assert.throws(() => vote(tournament, 0, 'three', 1), { status: 409 });
  assert.throws(() => hostAction(tournament, 'host-secret', { action: 'advance', match: 0 }), { status: 409 });

  // Host resolves tie -> enters 5-second winner reveal
  hostAction(tournament, 'host-secret', { action: 'advance', match: 0, winner: 1 }, start);
  assert.equal(tournament.matches[0].status, 'revealing');
  assert.equal(tournament.matches[0].winner, 1);
  assert.equal(tournament.matches[0].endsAt, start + REVEAL_DURATION_SECONDS * 1000);
  assert.equal(tournament.champion, null);

  // After 5 seconds, reveal settles into champion!
  assert.equal(settleExpiredMatch(tournament, start + REVEAL_DURATION_SECONDS * 1000 - 1), false);
  assert.equal(settleExpiredMatch(tournament, start + REVEAL_DURATION_SECONDS * 1000), true);
  assert.equal(tournament.champion, 'B');
  assert.equal(tournament.phase, 'complete');
  assert.equal(tournament.active, null);
});

test('tournament-wide endRoundWhenAllVoted triggers 5s winner reveal on clear winner and closes voting on tie', () => {
  const t0 = 1_700_000_000_000;
  const tournament = createTournament('ALL001', 'Auto End', ['A', 'B', 'C', 'D'], hashToken('host'), {
    endRoundWhenAllVoted: true
  }, t0);
  joinParticipant(tournament, 'p1', 'Host', { shape: 0, color: 0 }, true, t0);
  joinParticipant(tournament, 'p2', 'Mia', { shape: 1, color: 4 }, false, t0);
  joinParticipant(tournament, 'p3', 'Theo', { shape: 2, color: 14 }, false, t0);

  hostAction(tournament, 'host', { action: 'start' }, t0);

  // Match 0 (auto-end ON): 2 of 3 vote -> stays open
  vote(tournament, 0, 'p1', 0, t0);
  vote(tournament, 0, 'p2', 0, t0);
  assert.equal(settleAllVotedMatch(tournament, t0), false);
  assert.equal(tournament.active, 0);

  // 3rd participant votes -> clear winner (A: 2, B: 1) -> enters 5s reveal!
  vote(tournament, 0, 'p3', 1, t0);
  assert.equal(settleAllVotedMatch(tournament, t0), true);
  assert.equal(tournament.matches[0].status, 'revealing');
  assert.equal(tournament.matches[0].winner, 0);
  assert.deepEqual(publicTournament(tournament).matches[0].counts, [2, 1]);
  assert.equal(tournament.active, 0);

  // After 5 seconds -> transitions to Match 1!
  assert.equal(settleExpiredMatch(tournament, t0 + 5_000), true);
  assert.equal(tournament.matches[0].status, 'complete');
  assert.equal(tournament.active, 1);

  // Add a 4th participant so Match 1 can tie 2-2
  joinParticipant(tournament, 'p4', 'Sam', { shape: 3, color: 18 }, false, t0 + 5_000);
  vote(tournament, 1, 'p1', 0, t0 + 5_000);
  vote(tournament, 1, 'p2', 0, t0 + 5_000);
  vote(tournament, 1, 'p3', 1, t0 + 5_000);
  vote(tournament, 1, 'p4', 1, t0 + 5_000);
  assert.equal(settleAllVotedMatch(tournament, t0 + 5_000), true);
  // Tied -> voting closes immediately for host tiebreaker
  assert.equal(tournament.matches[1].status, 'closed');
  hostAction(tournament, 'host', { action: 'advance', match: 1, winner: 1 }, t0 + 6_000);
  assert.equal(tournament.matches[1].status, 'revealing');
  hostAction(tournament, 'host', { action: 'next', match: 1 }, t0 + 7_000);
  assert.equal(tournament.active, 2);

  // Host turns auto-end OFF -> Match 2 stays open even when all 4 vote
  hostAction(tournament, 'host', {
    action: 'settings',
    timeLimitSeconds: 60,
    endRoundWhenAllVoted: false
  }, t0 + 7_000);
  vote(tournament, 2, 'p1', 0, t0 + 7_000);
  vote(tournament, 2, 'p2', 0, t0 + 7_000);
  vote(tournament, 2, 'p3', 0, t0 + 7_000);
  vote(tournament, 2, 'p4', 1, t0 + 7_000);
  assert.equal(settleAllVotedMatch(tournament, t0 + 7_000), false);
  assert.equal(tournament.matches[2].status, 'open');

  // Host toggles auto-end ON -> enters reveal immediately, then completes after 5s!
  hostAction(tournament, 'host', {
    action: 'settings',
    timeLimitSeconds: 60,
    endRoundWhenAllVoted: true
  }, t0 + 8_000);
  assert.equal(tournament.matches[2].status, 'revealing');
  assert.equal(settleExpiredMatch(tournament, t0 + 13_000), true);
  assert.equal(tournament.champion, 'A');
  assert.equal(tournament.phase, 'complete');
});

test('concurrent host advances apply once and round winners feed into the final', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017');
  const code = randomBytes(3).toString('hex').toUpperCase();
  let inserted = false;
  try {
    const fixture = createTournament(code, 'Host fixture', ['A', 'B', 'C', 'D'], hashToken('host'));
    joinParticipant(fixture, 'one', 'One', { shape: 0, color: 0 }, true);
    hostAction(fixture, 'host', { action: 'start' });
    await store.insert(fixture);
    inserted = true;
    const close = (match: number) => store.change(code, (value) => hostAction(value, 'host', { action: 'close', match }));
    const advance = (match: number, winner?: 0 | 1) =>
      store.change(code, (value) => hostAction(value, 'host', { action: 'advance', match, winner }));
    const next = (match: number) =>
      store.change(code, (value) => hostAction(value, 'host', { action: 'next', match }));

    await store.change(code, (value) => vote(value, 0, 'one', 0));
    await close(0);
    await assert.rejects(advance(0, 1), { status: 409 });
    const raced = await Promise.allSettled([advance(0), advance(0)]);
    assert.equal(raced.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(raced.find((result) => result.status === 'rejected')?.reason.status, 409);
    assert.equal((await store.get(code)).matches[0].status, 'revealing');
    await next(0);
    assert.equal((await store.get(code)).active, 1);

    await close(1);
    await advance(1, 1);
    const final = await next(1);
    assert.equal(final.active, 2);
    assert.deepEqual(final.matches[2].entrants, ['A', 'D']);

    await close(2);
    await advance(2, 0);
    assert.equal((await next(2)).champion, 'A');
  } finally {
    if (inserted) await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});

test('host advances skip first-round byes and play through to a champion', () => {
  const tournament = createTournament('BYE006', 'Six-way', ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], hashToken('host'));
  hostAction(tournament, 'host', { action: 'start' });
  assert.equal(tournament.active, 1);
  vote(tournament, 1, 'v1', 0); // S3 beats S4
  hostAction(tournament, 'host', { action: 'close', match: 1 });
  hostAction(tournament, 'host', { action: 'advance', match: 1 });
  hostAction(tournament, 'host', { action: 'next', match: 1 });
  assert.equal(tournament.active, 3);
  assert.deepEqual(tournament.matches[4].entrants, ['S1', 'S3']);

  vote(tournament, 3, 'v2', 1); // S6 beats S5
  hostAction(tournament, 'host', { action: 'close', match: 3 });
  hostAction(tournament, 'host', { action: 'advance', match: 3 });
  hostAction(tournament, 'host', { action: 'next', match: 3 });
  assert.equal(tournament.active, 4);
  assert.deepEqual(tournament.matches[5].entrants, ['S2', 'S6']);

  vote(tournament, 4, 'v3', 0); // S1 beats S3
  hostAction(tournament, 'host', { action: 'close', match: 4 });
  hostAction(tournament, 'host', { action: 'advance', match: 4 });
  hostAction(tournament, 'host', { action: 'next', match: 4 });
  assert.equal(tournament.active, 5);

  vote(tournament, 5, 'v4', 1); // S6 beats S2
  hostAction(tournament, 'host', { action: 'close', match: 5 });
  hostAction(tournament, 'host', { action: 'advance', match: 5 });
  hostAction(tournament, 'host', { action: 'next', match: 5 });
  assert.equal(tournament.active, 6);
  assert.deepEqual(tournament.matches[6].entrants, ['S1', 'S6']);

  vote(tournament, 6, 'v5', 1); // S6 wins final
  hostAction(tournament, 'host', { action: 'close', match: 6 });
  hostAction(tournament, 'host', { action: 'advance', match: 6 });
  hostAction(tournament, 'host', { action: 'next', match: 6 });
  assert.equal(tournament.champion, 'S6');
  assert.equal(tournament.active, null);
});

test('expired timed matchups reveal winner for 5s, then auto-advance and open the next timer', () => {
  const start = 1_700_000_000_000;
  const tournament = createTournament('CLK001', 'Clocked', ['Alpha', 'Beta', 'Gamma'], hashToken('host'), { timeLimitSeconds: 15 }, start);
  hostAction(tournament, 'host', { action: 'start' }, start);
  assert.equal(tournament.active, 1);
  vote(tournament, 1, 'v1', 1, start + 5_000); // Gamma leads
  assert.throws(() => vote(tournament, 1, 'v2', 0, start + 15_000), { status: 409 });

  // At 15s, voting expires into 5-second winner reveal
  assert.equal(settleExpiredMatch(tournament, start + 14_999), false);
  assert.equal(settleExpiredMatch(tournament, start + 15_000), true);
  assert.equal(tournament.matches[1].status, 'revealing');
  assert.equal(tournament.matches[1].winner, 1);
  assert.equal(tournament.matches[1].endsAt, start + 20_000);

  // At 20s (5s later), reveal finishes and Match 2 opens with a 15s timer
  assert.equal(settleExpiredMatch(tournament, start + 19_999), false);
  assert.equal(settleExpiredMatch(tournament, start + 20_000), true);
  assert.equal(tournament.matches[1].status, 'complete');
  assert.equal(tournament.active, 2);
  assert.deepEqual(tournament.matches[2].entrants, ['Alpha', 'Gamma']);
  assert.equal(tournament.matches[2].endsAt, start + 35_000);

  // A 0–0 tie on the clock waits for the host, just like a manual close.
  assert.equal(settleExpiredMatch(tournament, start + 35_000), true);
  assert.equal(tournament.matches[2].status, 'closed');
  assert.equal(tournament.matches[2].winner, null);
  assert.equal(tournament.matches[2].endsAt, null);
  assert.equal(settleExpiredMatch(tournament, start + 40_000), false);
  hostAction(tournament, 'host', { action: 'advance', match: 2, winner: 1 }, start + 40_000);
  assert.equal(settleExpiredMatch(tournament, start + 45_000), true);
  assert.equal(tournament.champion, 'Gamma');
  assert.equal(tournament.active, null);
});

test('tiebreaker settings validate, preserve other rules and default older rooms to host', () => {
  const room = createTournament('RULE01', 'Test', ['A', 'B'], hashToken('host'), { timeLimitSeconds: 15 });
  assert.equal(room.tieBreaker, 'host');
  delete room.tieBreaker;
  assert.equal(publicTournament(room).tieBreaker, 'host');
  assert.throws(() => createTournament('RULE02', 'Test', ['A', 'B'], '', { tieBreaker: 'seed' }), { status: 400 });
  assert.throws(() => hostAction(room, 'guest', { action: 'settings', tieBreaker: 'random' }), { status: 403 });
  assert.throws(() => hostAction(room, 'host', { action: 'settings', tieBreaker: null }), { status: 400 });
  hostAction(room, 'host', { action: 'settings', tieBreaker: 'random' });
  assert.equal(room.timeLimitSeconds, 15);
  hostAction(room, 'host', { action: 'settings', endRoundWhenAllVoted: true });
  assert.equal(publicTournament(room).tieBreaker, 'random');
});

for (const source of ['timer', 'all voted', 'manual'] as const) {
  test(`random selection resolves a tie once on ${source} closure`, (t) => {
    const now = 1_700_000_000_000;
    const room = createTournament('DRAW01', 'Draw', ['A', 'B'], hashToken('host'), {
      timeLimitSeconds: 5, endRoundWhenAllVoted: source === 'all voted', tieBreaker: 'random'
    });
    joinParticipant(room, 'p1', 'One', { shape: 0, color: 1 });
    joinParticipant(room, 'p2', 'Two', { shape: 1, color: 2 });
    hostAction(room, 'host', { action: 'start' }, now);
    vote(room, 0, 'p1', 0, now);
    vote(room, 0, 'p2', 1, now);
    assert.equal(publicTournament(room).matches[0].counts, null);

    const byte = source === 'manual' ? 127 : 128;
    const draw = t.mock.method(crypto, 'getRandomValues', () => new Uint8Array([byte]));
    const closeAt = source === 'timer' ? now + 5000 : now;
    if (source === 'manual') hostAction(room, 'host', { action: 'close', match: 0 }, closeAt);
    if (source === 'timer') assert.equal(settleExpiredMatch(room, closeAt), true);
    if (source === 'all voted') assert.equal(settleAllVotedMatch(room, closeAt), true);

    const match = publicTournament(room).matches[0];
    assert.deepEqual(match.counts, [1, 1]);
    assert.equal(match.status, 'revealing');
    assert.equal(match.tieBreaker, 'random');
    assert.equal(match.winner, source === 'manual' ? 0 : 1);
    assert.throws(() => hostAction(room, 'host', { action: 'advance', match: 0, winner: 0 }), { status: 409 });
    hostAction(room, 'host', { action: 'settings', tieBreaker: 'host' }, closeAt);
    assert.equal(publicTournament(room).matches[0].tieBreaker, 'random');
    assert.equal(settleAllVotedMatch(room, closeAt), false);
    assert.equal(settleExpiredMatch(room, closeAt + REVEAL_DURATION_SECONDS * 1000), true);
    assert.equal(room.champion, match.entrants[match.winner!]);
    assert.equal(draw.mock.callCount(), 1);
  });
}

test('switching a pending tie to random resolves it, but a clear winner still needs manual confirmation', () => {
  const room = createTournament('DRAW02', 'Draw', ['A', 'B', 'C', 'D'], hashToken('host'));
  hostAction(room, 'host', { action: 'start' });
  hostAction(room, 'host', { action: 'close', match: 0 });
  hostAction(room, 'host', { action: 'settings', tieBreaker: 'random' });
  assert.equal(room.matches[0].status, 'revealing');
  assert.equal(room.matches[0].tieBreaker, 'random');
  hostAction(room, 'host', { action: 'next', match: 0 });
  vote(room, 1, 'a', 1);
  hostAction(room, 'host', { action: 'close', match: 1 });
  assert.equal(room.matches[1].status, 'closed');
  hostAction(room, 'host', { action: 'advance', match: 1 });
  assert.equal(room.matches[1].winner, 1);
  assert.equal(publicTournament(room).matches[1].tieBreaker, null);
});
