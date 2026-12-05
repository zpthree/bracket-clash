import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createTournament, vote } from '../src/lib/domain';
import { hashToken, hostAction } from '../src/lib/server/host';
import { TournamentStore } from '../src/lib/server/store';

test('only the host can close or advance, and a tie requires an explicit choice', () => {
  const tournament = createTournament('ABC123', 'Finals', ['A', 'B'], hashToken('host-secret'));
  assert.throws(() => hostAction(tournament, 'other', { action: 'close', match: 0 }), { status: 403 });
  assert.throws(() => hostAction(tournament, 'host-secret', { action: 'advance', match: 0 }), { status: 409 });
  vote(tournament, 0, 'one', 0);
  vote(tournament, 0, 'two', 1);
  hostAction(tournament, 'host-secret', { action: 'close', match: 0 });
  assert.throws(() => vote(tournament, 0, 'three', 1), { status: 409 });
  assert.throws(() => hostAction(tournament, 'host-secret', { action: 'advance', match: 0 }), { status: 409 });
  hostAction(tournament, 'host-secret', { action: 'advance', match: 0, winner: 1 });
  assert.equal(tournament.champion, 'B');
  assert.equal(tournament.active, null);
});

test('concurrent host advances apply once and round winners feed into the final', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017');
  const code = randomBytes(3).toString('hex').toUpperCase();
  let inserted = false;
  try {
    await store.insert(createTournament(code, 'Host fixture', ['A', 'B', 'C', 'D'], hashToken('host')));
    inserted = true;
    const close = (match: number) => store.change(code, (value) => hostAction(value, 'host', { action: 'close', match }));
    const advance = (match: number, winner?: 0 | 1) =>
      store.change(code, (value) => hostAction(value, 'host', { action: 'advance', match, winner }));
    await store.change(code, (value) => vote(value, 0, 'one', 0));
    await close(0);
    await assert.rejects(advance(0, 1), { status: 409 });
    const raced = await Promise.allSettled([advance(0), advance(0)]);
    assert.equal(raced.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(raced.find((result) => result.status === 'rejected')?.reason.status, 409);
    assert.equal((await store.get(code)).active, 1);
    await close(1);
    const final = await advance(1, 1);
    assert.equal(final.active, 2);
    assert.deepEqual(final.matches[2].entrants, ['A', 'D']);
    await close(2);
    assert.equal((await advance(2, 0)).champion, 'A');
  } finally {
    if (inserted) await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});
