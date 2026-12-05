import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createTournament, publicTournament, vote } from '../src/lib/domain';
import { hostAction, hashToken } from '../src/lib/server/host';
import { TournamentStore } from '../src/lib/server/store';

test('real Mongo CAS preserves simultaneous ballots and accepts each identity only once', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
  const code = randomBytes(3).toString('hex').toUpperCase();
  let inserted = false;
  try {
    await store.insert(createTournament(code, 'CAS fixture', ['A', 'B'], 'host-hash'));
    inserted = true;
    const cast = (voter: string, slot: 0 | 1) => store.change(code, (value) => vote(value, 0, voter, slot));
    const ballots = await Promise.allSettled([cast('one', 0), cast('two', 1), cast('one', 0)]);
    assert.equal(ballots.filter(({ status }) => status === 'fulfilled').length, 2);
    const denied = ballots.find((result) => result.status === 'rejected');
    assert.equal(denied?.reason.status, 409);
    const reopened = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
    try {
      const persisted = await reopened.get(code);
      assert.equal(persisted.version, 2);
      assert.deepEqual(publicTournament(persisted).matches[0].counts, [1, 1]);
      assert.doesNotMatch(JSON.stringify(publicTournament(persisted)), /host-hash|"one"|"two"|ballots|voter/);
    } finally {
      await reopened.close();
    }
  } finally {
    if (inserted) await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});

// Exercise the exact store operation used by the vote route, against real Mongo.
test('64 unique concurrent voters all persist; duplicate identities and closure remain safe', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
  const code = randomBytes(3).toString('hex').toUpperCase();
  const cast = (voter: string) => store.castVote(code, 0, voter, 0);
  try {
    await store.insert(createTournament(code, 'Burst fixture', ['A', 'B'], hashToken('host')));
    const results = await Promise.allSettled(Array.from({ length: 64 }, (_, i) => cast(`v${i}`)));
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 64);
    const duplicate = await Promise.allSettled(Array.from({ length: 8 }, () => cast('same')));
    assert.equal(duplicate.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await store.get(code)).matches[0].ballots.length, 65);
    const race = await Promise.allSettled([
      ...Array.from({ length: 32 }, (_, i) => cast(`race${i}`)),
      store.change(code, value => hostAction(value, 'host', { action: 'close', match: 0 }))
    ]);
    // A host CAS may retry during voting, but must eventually close without losing accepted ballots.
    if (race[32].status === 'rejected') await store.change(code, value => hostAction(value, 'host', { action: 'close', match: 0 }));
    const closed = await store.get(code);
    assert.equal(closed.matches[0].status, 'closed');
    assert.equal(closed.matches[0].ballots.length, 65 + race.slice(0,32).filter(r => r.status === 'fulfilled').length);
    await assert.rejects(cast('late'), { status: 409, message: 'Voting is closed.' });
    await store.change(code, value => hostAction(value, 'host', { action: 'advance', match: 0 }));
    await assert.rejects(cast('stale'), { status: 409 });
  } finally {
    await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});

test('persistence has TTL retention and serializes its global room cap', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev', 1);
  const codes = Array.from({ length: 8 }, () => randomBytes(3).toString('hex').toUpperCase());
  // Existing rooms are preserved: set the test cap to exactly one above the current count.
  (store as any).maxRooms = await store.collection.countDocuments() + 1;
  try {
    const results = await Promise.allSettled(codes.map(code => store.insert(createTournament(code, 'Retention fixture', ['A', 'B'], 'hash'))));
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    const docs = await store.collection.find({ _id: { $in: codes } }).toArray();
    assert.ok((docs[0] as any).createdAt instanceof Date);
    assert.equal(+(docs[0] as any).expiresAt - +(docs[0] as any).createdAt, 30 * 24 * 60 * 60 * 1000);
    const indexes = await store.collection.indexes();
    assert.ok(indexes.some(i => i.key.expiresAt === 1 && i.expireAfterSeconds === 0));
  } finally {
    await store.collection.deleteMany({ _id: { $in: codes } });
    await store.close();
  }
});
