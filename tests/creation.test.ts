import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AVATAR_COLOR_COUNT,
  AVATAR_SHAPE_COUNT,
  cycleAvatarColor,
  cycleAvatarShape,
  isValidAvatar,
  shuffleAvatar
} from '../src/lib/avatars';
import {
  createTournament,
  isByeMatch,
  joinParticipant,
  MAX_PUBLIC_PARTICIPANTS,
  publicParticipantsSlice,
  publicTournament,
  startTournament
} from '../src/lib/domain';

test('avatars support decoupled shapes and expanded colors with full shuffling', () => {
  assert.equal(AVATAR_SHAPE_COUNT, 10);
  assert.ok(AVATAR_COLOR_COUNT >= 20);
  assert.equal(isValidAvatar({ shape: 2, color: 0 }), true);
  assert.equal(isValidAvatar({ shape: 2, color: 19 }), true);
  assert.equal(isValidAvatar({ shape: -1, color: 0 }), false);
  assert.equal(isValidAvatar({ shape: 0, color: AVATAR_COLOR_COUNT }), false);

  let current = { shape: 2, color: 2 }; // Square + Electric Violet
  for (let i = 0; i < 25; i++) {
    const next = shuffleAvatar(current);
    assert.notEqual(next.shape, current.shape, 'shuffle must change shape');
    assert.notEqual(next.color, current.color, 'shuffle must change color');
    assert.equal(isValidAvatar(next), true);
    current = next;
  }

  assert.deepEqual(cycleAvatarShape({ shape: 9, color: 5 }, 1), { shape: 0, color: 5 });
  assert.deepEqual(cycleAvatarColor({ shape: 2, color: AVATAR_COLOR_COUNT - 1 }, 1), { shape: 2, color: 0 });
});

test('creation opens a room in lobby phase, seeds contenders, and redacts capabilities', () => {
  const tournament = createTournament('ABC123', 'Finals', ['A', 'B', 'C', 'D'], 'private-hash', {
    hostParticipant: { id: 'host-voter', name: 'Zach', avatar: { shape: 2, color: 11 } }
  });
  assert.equal(tournament.phase, 'lobby');
  assert.equal(tournament.active, null);
  assert.deepEqual(tournament.matches.map(({ entrants }) => entrants), [['A', 'B'], ['C', 'D'], [null, null]]);
  assert.equal(tournament.matches[0].status, 'pending');
  assert.equal(tournament.participants.length, 1);
  assert.deepEqual(tournament.participants[0].avatar, { shape: 2, color: 11 });
  assert.equal(tournament.endRoundWhenAllVoted, false);

  const snap = publicTournament(tournament);
  assert.equal(snap.phase, 'lobby');
  assert.equal(snap.participantCount, 1);
  assert.equal(snap.participants[0].name, 'Zach');
  assert.equal(JSON.stringify(snap).includes('private-hash'), false);
  assert.equal(JSON.stringify(snap).includes('host-voter'), false);

  startTournament(tournament);
  assert.equal(tournament.phase, 'live');
  assert.equal(tournament.active, 0);
  assert.equal(tournament.matches[0].status, 'open');
  assert.equal(tournament.matches[1].status, 'pending');
});

test('creation auto-sizes non-power-of-two counts with first-round byes and starts on first real match', () => {
  const three = createTournament('BYE003', 'Three-way', ['Alpha', 'Beta', 'Gamma'], 'hash');
  assert.equal(three.matches.length, 3);
  assert.equal(isByeMatch(three.matches[0]), true);
  assert.deepEqual(three.matches[0].entrants, ['Alpha', null]);
  assert.equal(three.matches[0].winner, 0);
  assert.equal(three.phase, 'lobby');
  assert.equal(three.active, null);

  startTournament(three);
  assert.equal(three.active, 1);
  assert.equal(three.matches[1].status, 'open');
  assert.deepEqual(three.matches[1].entrants, ['Beta', 'Gamma']);
  assert.deepEqual(three.matches[2].entrants, ['Alpha', null]);

  const six = createTournament('BYE006', 'Six-way', ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], 'hash');
  assert.equal(six.matches.length, 7);
  assert.equal(isByeMatch(six.matches[0]), true);
  assert.equal(isByeMatch(six.matches[2]), true);
  startTournament(six);
  assert.equal(six.active, 1);
  assert.equal(six.matches[1].status, 'open');
  assert.deepEqual(six.matches[1].entrants, ['S3', 'S4']);
  assert.deepEqual(six.matches[3].entrants, ['S5', 'S6']);
  assert.deepEqual(six.matches[4].entrants, ['S1', null]);
  assert.deepEqual(six.matches[5].entrants, ['S2', null]);
});

test('creation supports up to 64 contenders across 4 quadrants and distributes byes evenly', () => {
  const full64 = createTournament('MM0064', 'March Madness', Array.from({ length: 64 }, (_, i) => `Team ${i + 1}`), 'hash');
  assert.equal(full64.matches.length, 63);
  assert.equal(full64.endRoundWhenAllVoted, false);
  startTournament(full64);
  assert.equal(full64.active, 0);
  assert.equal(full64.matches.filter((m) => m.round === 0).length, 32);

  const fortyEight = createTournament('MM0048', 'Forty-eight', Array.from({ length: 48 }, (_, i) => `Team ${i + 1}`), 'hash');
  assert.equal(fortyEight.matches.length, 63);
  const round0 = fortyEight.matches.filter((m) => m.round === 0);
  for (let q = 0; q < 4; q++) {
    const quadrantMatches = round0.slice(q * 8, (q + 1) * 8);
    assert.equal(quadrantMatches.filter(isByeMatch).length, 4);
  }
});

test('creation rejects unsupported sizes, duplicate/blank names, bad time limits, and bad round rules', () => {
  const tooMany = Array.from({ length: 65 }, (_, i) => `P${i + 1}`);
  for (const entrants of [['A'], tooMany, ['A', 'a'], ['A', ' ']]) {
    assert.throws(() => createTournament('ABC123', 'Finals', entrants, 'hash'));
  }
  for (const badLimit of [0, 4, 3601, 1.5, '60']) {
    assert.throws(() => createTournament('ABC123', 'Finals', ['A', 'B'], 'hash', { timeLimitSeconds: badLimit }));
  }
  assert.throws(() => createTournament('ABC123', 'Finals', ['A', 'B', 'C', 'D'], 'hash', { endRoundWhenAllVoted: 'yes' }));
});

test('starting a timed room sets endsAt on the first active match when host starts', () => {
  const createdAt = 1_700_000_000_000;
  const startedAt = 1_700_000_060_000;
  const timed = createTournament('TIME01', 'Timed', ['Alpha', 'Beta', 'Gamma'], 'hash', { timeLimitSeconds: 30 }, createdAt);
  assert.equal(timed.timeLimitSeconds, 30);
  assert.equal(timed.matches[1].endsAt, null);

  startTournament(timed, startedAt);
  assert.equal(timed.matches[0].endsAt, null); // bye match
  assert.equal(timed.matches[1].endsAt, startedAt + 30_000); // first open match
  assert.equal(timed.matches[2].endsAt, null); // pending final
});

test('rooms scale cleanly to thousands of participants with capped public snapshots and pagination', () => {
  const tournament = createTournament('BIG001', 'Mega Clash', ['A', 'B'], 'hash');
  for (let i = 0; i < 1500; i++) {
    joinParticipant(tournament, `user-${i}`, `Player ${i + 1}`, { shape: i % 10, color: (i * 3) % 20 }, i === 0);
  }
  const snap = publicTournament(tournament);
  assert.equal(snap.participantCount, 1500);
  assert.equal(snap.participants.length, MAX_PUBLIC_PARTICIPANTS);
  assert.equal(snap.participants[0].index, 1);

  const page2 = publicParticipantsSlice(tournament, 60, 50);
  assert.equal(page2.total, 1500);
  assert.equal(page2.items.length, 50);
  assert.equal(page2.items[0].index, 61);
  assert.equal(page2.items[0].name, 'Player 61');

  const search = publicParticipantsSlice(tournament, 0, 20, 'Player 1499');
  assert.equal(search.total, 1);
  assert.equal(search.items[0].index, 1499);
});
