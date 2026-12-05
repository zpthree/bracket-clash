export type Slot = 0 | 1;
type Status = 'pending' | 'open' | 'closed' | 'complete';

export interface Match {
  round: number;
  entrants: [string | null, string | null];
  status: Status;
  ballots: { voter: string; slot: Slot }[];
  winner: Slot | null;
}

export interface Tournament {
  _id: string;
  name: string;
  hostHash: string;
  version: number;
  active: number | null;
  champion: string | null;
  matches: Match[];
  createdAt?: Date;
  expiresAt?: Date;
}

export class RuleError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) {
    super(message);
  }
}

export function createTournament(code: string, name: unknown, entrants: unknown, hostHash: string): Tournament {
  const validName = (value: unknown, max: number): value is string =>
    typeof value === 'string' && value.length <= max && value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f]/u.test(value);
  if (!validName(name, 60)) throw new RuleError(400, 'Enter a tournament name of 1–60 characters.');
  if (!Array.isArray(entrants) || ![2, 4, 8, 16].includes(entrants.length) ||
      !entrants.every((entrant) => validName(entrant, 40))) {
    throw new RuleError(400, 'Enter 2, 4, 8 or 16 names of 1–40 characters each.');
  }
  const names: string[] = entrants.map((entrant) => entrant.trim());
  if (new Set(names.map((entrant) => entrant.toLowerCase())).size !== names.length) {
    throw new RuleError(400, 'Entrant names must be distinct.');
  }
  const matches: Match[] = [];
  for (let round = 0, size = names.length / 2; size >= 1; round++, size /= 2) {
    for (let i = 0; i < size; i++) {
      matches.push({
        round,
        entrants: round === 0 ? [names[i * 2], names[i * 2 + 1]] : [null, null],
        status: matches.length === 0 ? 'open' : 'pending',
        ballots: [],
        winner: null
      });
    }
  }
  return { _id: code, name: name.trim(), hostHash, version: 0, active: 0, champion: null, matches };
}

export function counts(match: Match): [number, number] {
  const first = match.ballots.reduce((total, ballot) => total + Number(ballot.slot === 0), 0);
  return [first, match.ballots.length - first];
}

export function publicTournament(tournament: Tournament) {
  return {
    code: tournament._id,
    name: tournament.name,
    version: tournament.version,
    active: tournament.active,
    champion: tournament.champion,
    matches: tournament.matches.map((match, id) => ({
      id,
      round: match.round,
      entrants: match.entrants,
      status: match.status,
      counts: counts(match),
      winner: match.winner
    }))
  };
}
export type PublicTournament = ReturnType<typeof publicTournament>;

export function activeMatch(tournament: Tournament, id: number): Match {
  if (tournament.active !== id) throw new RuleError(409, 'That matchup is no longer active.');
  return tournament.matches[id];
}

export function vote(tournament: Tournament, id: number, voter: string, slot: Slot) {
  const match = activeMatch(tournament, id);
  if (match.status !== 'open') throw new RuleError(409, 'Voting is closed.');
  if (match.ballots.some((ballot) => ballot.voter === voter)) {
    throw new RuleError(409, 'This browser already voted in this matchup.');
  }
  if (match.ballots.length >= 10000) throw new RuleError(409, 'This matchup has reached its ballot limit.');
  match.ballots.push({ voter, slot });
}
