import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createTournament, joinParticipant, publicTournament, startTournament, vote } from '../src/lib/domain';
import { hostAction, hashToken } from '../src/lib/server/host';
import { TournamentStore } from '../src/lib/server/store';

test('real Mongo CAS preserves simultaneous ballots and accepts each identity only once', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
  const code = randomBytes(3).toString('hex').toUpperCase();
  let inserted = false;
  try {
    const fixture = createTournament(code, 'CAS fixture', ['A', 'B'], 'host-hash');
    startTournament(fixture);
    await store.insert(fixture);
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
      assert.equal(publicTournament(persisted).matches[0].voteCount, 2);
      assert.equal(publicTournament(persisted).matches[0].counts, null);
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
test('64 unique concurrent voters all persist; duplicate identities, auto-end, and closure remain safe', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
  const code = randomBytes(3).toString('hex').toUpperCase();
  const cast = (voter: string) => store.castVote(code, 0, voter, 0);
  try {
    const fixture = createTournament(code, 'Burst fixture', ['A', 'B'], hashToken('host'));
    startTournament(fixture);
    await store.insert(fixture);
    const results = await Promise.allSettled(Array.from({ length: 64 }, (_, i) => cast(`v${i}`)));
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 64);
    const duplicate = await Promise.allSettled(Array.from({ length: 8 }, () => cast('same')));
    assert.equal(duplicate.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await store.get(code)).matches[0].ballots.length, 65);
    const race = await Promise.allSettled([
      ...Array.from({ length: 32 }, (_, i) => cast(`race${i}`)),
      store.change(code, value => hostAction(value, 'host', { action: 'close', match: 0 }))
    ]);
    if (race[32].status === 'rejected') await store.change(code, value => hostAction(value, 'host', { action: 'close', match: 0 }));
    const closed = await store.get(code);
    assert.equal(closed.matches[0].status, 'closed');
    assert.equal(closed.matches[0].ballots.length, 65 + race.slice(0, 32).filter(r => r.status === 'fulfilled').length);
    await assert.rejects(cast('late'), { status: 409, message: 'Voting is closed.' });
    await store.change(code, value => hostAction(value, 'host', { action: 'advance', match: 0 }));
    await assert.rejects(cast('stale'), { status: 409 });
  } finally {
    await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});

test('castVote triggers atomic auto-advance in Mongo when endRoundWhenAllVoted is enabled', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev');
  const code = randomBytes(3).toString('hex').toUpperCase();
  try {
    const fixture = createTournament(code, 'Auto-End Mongo', ['Popcorn', 'Nachos'], hashToken('host'), {
      endRoundWhenAllVoted: true
    });
    joinParticipant(fixture, 'p1', 'Host', { shape: 0, color: 0 }, true);
    joinParticipant(fixture, 'p2', 'Guest', { shape: 2, color: 14 }, false);
    startTournament(fixture);
    await store.insert(fixture);

    // Non-participant is rejected
    await assert.rejects(store.castVote(code, 0, 'outsider', 0), { status: 403 });

    const after1 = await store.castVote(code, 0, 'p1', 1);
    assert.equal(after1.phase, 'live');
    assert.equal(after1.champion, null);

    const after2 = await store.castVote(code, 0, 'p2', 1);
    assert.equal(after2.phase, 'live');
    assert.equal(after2.matches[0].status, 'revealing');
    assert.equal(after2.matches[0].winner, 1);
    assert.deepEqual(publicTournament(after2).matches[0].counts, [0, 2]);
  } finally {
    await store.collection.deleteOne({ _id: code });
    await store.close();
  }
});

test('persistence has TTL retention and serializes its global room cap', async () => {
  const store = new TournamentStore(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', 'bracket_clash_dev', 1);
  const codes = Array.from({ length: 8 }, () => randomBytes(3).toString('hex').toUpperCase());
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
