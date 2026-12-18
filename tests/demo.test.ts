import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DemoRoom } from '../src/lib/demo';

test('the guest joins fifth and casts the last vote in both semifinals and the final', () => {
  const demo = new DemoRoom();
  const lobby = demo.initialData();
  assert.equal(lobby.host, false);
  assert.equal(lobby.tournament.participantCount, 4);
  assert.equal(demo.tick(10000), undefined);
  const guest = demo.join('Guest', { shape: 0, color: 1 }, 10000);
  assert.equal(guest.me.index, 5);
  assert.equal(guest.me.isHost, false);
  assert.equal(guest.tournament.matches.length, 3);
  assert.equal(demo.join('Alex', guest.me.avatar, 11000).tournament.participantCount, 5);

  let now = 13000;
  for (let id = 0; id < 3; id++) {
    const room = demo.tick(now)!;
    assert.equal(room.active, id);
    assert.equal(room.matches[id].voteCount, 4);
    assert.equal(room.matches[id].counts, null);
    assert.equal(demo.tick(now + 60000), undefined);
    const result = demo.vote(id, 0, now + 60000).matches[id];
    assert.equal(result.voteCount, 5);
    assert.equal(result.status, 'revealing');
    assert.throws(() => demo.vote(id, 1, now + 60001));
    now = result.endsAt!;
  }
  const finished = demo.tick(now)!;
  assert.equal(finished.phase, 'complete');
  assert.deepEqual(finished.matches[2].entrants, ['Popcorn', 'Pretzel']);
  assert.equal(finished.champion, 'Popcorn');
});
