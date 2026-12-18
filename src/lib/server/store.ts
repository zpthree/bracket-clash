import { MongoClient } from 'mongodb';
import {
  RuleError,
  settleAllVotedMatch,
  shouldEndMatchEarly,
  vote,
  type Slot,
  type Tournament
} from '../domain';

export class TournamentStore {
  private client: MongoClient;
  readonly collection;
  private insertion: Promise<unknown> = Promise.resolve();
  private indexes?: Promise<string>;

  constructor(uri: string, dbName = 'bracket_clash_dev', private maxRooms = 1000) {
    this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    this.collection = this.client.db(dbName).collection<Tournament>('tournaments');
  }

  async get(code: string) {
    const tournament = await this.collection.findOne({ _id: code });
    if (!tournament) throw new RuleError(404, 'Tournament code was not found.');
    return tournament;
  }

  async insert(tournament: Tournament) {
    // Serialized count+insert is atomic with respect to this single app store.
    // Multiple app instances require a shared quota/transaction design instead.
    const insertion = this.insertion.then(async () => {
      await (this.indexes ??= this.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }));
      if (await this.collection.countDocuments() >= this.maxRooms) {
        throw new RuleError(429, 'Tournament storage is full. Please try again later.', 60);
      }
      tournament.createdAt = new Date();
      tournament.expiresAt = new Date(+tournament.createdAt + 30 * 24 * 60 * 60 * 1000);
      await this.collection.insertOne(tournament);
    });
    this.insertion = insertion.catch(() => {});
    await insertion;
  }

  async castVote(code: string, id: number, voter: string, slot: Slot, now = Date.now()) {
    const tournament = await this.collection.findOneAndUpdate({
      _id: code,
      phase: 'live',
      active: id,
      [`matches.${id}.status`]: 'open',
      [`matches.${id}.ballots.voter`]: { $ne: voter },
      [`matches.${id}.ballots.9999`]: { $exists: false },
      $and: [
        {
          $or: [
            { 'participants.0': { $exists: false } },
            { 'participants.id': voter }
          ]
        },
        {
          $or: [
            { [`matches.${id}.endsAt`]: null },
            { [`matches.${id}.endsAt`]: { $exists: false } },
            { [`matches.${id}.endsAt`]: { $gt: now } }
          ]
        }
      ]
    }, {
      $push: { [`matches.${id}.ballots`]: { voter, slot } },
      $inc: { version: 1 }
    }, { returnDocument: 'after' });
    if (tournament) {
      if (shouldEndMatchEarly(tournament, id)) {
        try {
          return await this.change(code, (current) => {
            settleAllVotedMatch(current, now);
          });
        } catch {
          return await this.get(code);
        }
      }
      return tournament;
    }
    // Reuse domain validation for meaningful lobby/stale/closed/sign-in/duplicate/limit/expired errors.
    vote(await this.get(code), id, voter, slot, now);
    throw new RuleError(409, 'The matchup changed. Try again.');
  }

  async change(code: string, mutate: (tournament: Tournament) => void) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const tournament = await this.get(code);
      const version = tournament.version;
      mutate(tournament);
      tournament.version++;
      const result = await this.collection.replaceOne({ _id: code, version }, tournament);
      if (result.matchedCount === 1) return tournament;
    }
    throw new RuleError(409, 'Another update is in progress. Try again.');
  }

  async close() {
    await this.client.close();
  }
}
