import {
  createTournament, joinParticipant, publicTournament, settleAllVotedMatch,
  settleExpiredMatch, startTournament, vote, type Slot
} from './domain';
import type { Avatar } from './avatars';

const players = [
  { name: 'Mia', avatar: { shape: 5, color: 2 } },
  { name: 'Jay', avatar: { shape: 1, color: 3 } },
  { name: 'Sam', avatar: { shape: 4, color: 5 } },
  { name: 'Zoe', avatar: { shape: 3, color: 4 } }
];

export class DemoRoom {
  private room = createTournament('DEMO', 'Snack Showdown', ['Popcorn', 'Nachos', 'Fries', 'Pretzel'], '', {
    timeLimitSeconds: null,
    endRoundWhenAllVoted: true
  });
  private startAt: number | null = null;

  constructor() {
    players.forEach(({ name, avatar }, index) => joinParticipant(this.room, name, name, avatar, index === 0));
  }

  private snapshot() {
    return structuredClone(publicTournament(this.room));
  }

  initialData() {
    return { tournament: this.snapshot(), me: null, host: false, voted: [] };
  }

  join(name: string, avatar: Avatar, now = Date.now()) {
    joinParticipant(this.room, 'guest', name, avatar, false, now);
    this.startAt ??= now + 3000;
    const tournament = this.snapshot();
    return { tournament, me: tournament.participants[players.length] };
  }

  vote(match: number, slot: Slot, now = Date.now()) {
    vote(this.room, match, 'guest', slot, now);
    settleAllVotedMatch(this.room, now);
    return this.snapshot();
  }

  tick(now: number) {
    if (this.startAt === null || now < this.startAt) return;
    if (this.room.phase === 'lobby') {
      startTournament(this.room, now);
    } else if (!settleExpiredMatch(this.room, now)) {
      return;
    }

    // Publish each matchup only after all four simulated players have voted.
    const id = this.room.active;
    if (id !== null) {
      const ballots: Slot[] = id === 1 ? [0, 1, 1, 1] : [0, 1, 0, 1];
      players.forEach(({ name }, index) => vote(this.room, id, name, ballots[index], now));
    }
    return this.snapshot();
  }
}
