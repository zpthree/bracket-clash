import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTournament, publicTournament } from '../src/lib/domain';

test('creation seeds adjacent entrants, opens the first match and redacts capabilities', () => {
  const tournament = createTournament('ABC123', 'Finals', ['A', 'B', 'C', 'D'], 'private-hash');
  assert.deepEqual(tournament.matches.map(({ entrants }) => entrants), [['A', 'B'], ['C', 'D'], [null, null]]);
  assert.equal(tournament.active, 0);
  assert.equal(tournament.matches[0].status, 'open');
  assert.equal(tournament.matches[1].status, 'pending');
  assert.equal(publicTournament(tournament).matches[0].counts.join(), '0,0');
  assert.equal(JSON.stringify(publicTournament(tournament)).includes('private-hash'), false);
});

test('creation rejects unsupported sizes and duplicate or blank entrant names', () => {
  for (const entrants of [['A'], ['A', 'a'], ['A', ' ']]) {
    assert.throws(() => createTournament('ABC123', 'Finals', entrants, 'hash'));
  }
});
