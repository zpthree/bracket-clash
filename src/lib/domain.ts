import { isValidAvatar, normalizeAvatar, type Avatar } from './avatars';

export type Slot = 0 | 1;
export type TieBreaker = 'host' | 'random';
export const DEFAULT_TIE_BREAKER: TieBreaker = 'host';
export type MatchStatus = 'pending' | 'open' | 'closed' | 'revealing' | 'complete';
export type TournamentPhase = 'lobby' | 'live' | 'complete';

export interface Participant {
  id: string;
  name: string;
  avatar: Avatar;
  isHost: boolean;
  joinedAt: number;
}

export interface PublicParticipant {
  index: number;
  name: string;
  avatar: Avatar;
  isHost: boolean;
}

export interface Match {
  round: number;
  entrants: [string | null, string | null];
  status: MatchStatus;
  ballots: { voter: string; slot: Slot }[];
  winner: Slot | null;
  tieBreaker?: TieBreaker;
  endsAt: number | null;
}

export interface Tournament {
  _id: string;
  name: string;
  hostHash: string;
  version: number;
  phase: TournamentPhase;
  active: number | null;
  champion: string | null;
  timeLimitSeconds: number | null;
  endRoundWhenAllVoted: boolean;
  tieBreaker?: TieBreaker;
  participants: Participant[];
  matches: Match[];
  createdAt?: Date;
  expiresAt?: Date;
}

export interface TournamentSettings {
  timeLimitSeconds?: unknown;
  endRoundWhenAllVoted?: unknown;
  tieBreaker?: unknown;
}

export interface CreateTournamentOptions extends TournamentSettings {
  hostParticipant?: {
    id: string;
    name?: unknown;
    avatar?: unknown;
  };
}

export class RuleError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) {
    super(message);
  }
}

export const MIN_ENTRANTS = 2;
export const MAX_ENTRANTS = 64;
export const MIN_TIME_LIMIT_SECONDS = 5;
export const MAX_TIME_LIMIT_SECONDS = 3600;
export const DEFAULT_TIME_LIMIT_SECONDS = 60;
export const REVEAL_DURATION_SECONDS = 5;
export const MAX_PARTICIPANTS = 10000;
export const MAX_PUBLIC_PARTICIPANTS = 60;
export const MAX_VOTED_AVATARS = 8;

export function bracketSizeFor(count: number): number {
  let size = 2;
  while (size < count) size *= 2;
  return size;
}

export function totalRoundsForCount(entrantCount: number): number {
  return Math.round(Math.log2(bracketSizeFor(Math.max(MIN_ENTRANTS, entrantCount))));
}

export function totalRoundsFor(tournament: Pick<Tournament, 'matches'>): number {
  let maxRound = 0;
  for (const match of tournament.matches) {
    if (match.round > maxRound) maxRound = match.round;
  }
  return maxRound + 1;
}

export function roundLabel(round: number, totalRounds: number): string {
  const remaining = totalRounds - round;
  return remaining === 1 ? 'Final'
    : remaining === 2 ? 'Semifinals'
    : remaining === 3 ? 'Quarterfinals'
    : `Round of ${1 << remaining}`;
}

export function isByeMatch(match: Pick<Match, 'round' | 'status' | 'entrants'>): boolean {
  return match.round === 0 && match.status === 'complete' && match.entrants[1] === null;
}

function byeOrder(firstRoundMatches: number): number[] {
  const bits = Math.round(Math.log2(firstRoundMatches));
  return Array.from({ length: firstRoundMatches }, (_, i) => {
    let reversed = 0;
    for (let b = 0; b < bits; b++) reversed = (reversed << 1) | ((i >> b) & 1);
    return reversed;
  });
}

function validText(value: unknown, max: number): value is string {
  return (
    typeof value === 'string' &&
    value.length <= max &&
    value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

export function parseDisplayName(value: unknown): string {
  if (!validText(value, 24)) {
    throw new RuleError(400, 'Enter a display name of 1–24 characters.');
  }
  return value.trim();
}

export function parseAvatar(value: unknown): Avatar {
  if (!isValidAvatar(value)) {
    throw new RuleError(400, 'Choose a valid avatar shape and color.');
  }
  return { shape: value.shape, color: value.color };
}

export function parseTimeLimit(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_TIME_LIMIT_SECONDS ||
    value > MAX_TIME_LIMIT_SECONDS
  ) {
    throw new RuleError(400, `Enter a matchup time limit between ${MIN_TIME_LIMIT_SECONDS} and ${MAX_TIME_LIMIT_SECONDS} seconds.`);
  }
  return value;
}

export function parseEndRoundWhenAllVoted(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value !== 'boolean') {
    throw new RuleError(400, 'End round when everyone has voted must be true or false.');
  }
  return value;
}

function parseTieBreaker(value: unknown = DEFAULT_TIE_BREAKER): TieBreaker {
  if (value !== 'host' && value !== 'random') {
    throw new RuleError(400, 'Choose host or random selection for ties.');
  }
  return value;
}

export function createTournament(
  code: string,
  name: unknown,
  entrants: unknown,
  hostHash: string,
  options: CreateTournamentOptions = {},
  now = Date.now()
): Tournament {
  if (!validText(name, 60)) throw new RuleError(400, 'Enter a tournament name of 1–60 characters.');
  if (
    !Array.isArray(entrants) ||
    entrants.length < MIN_ENTRANTS ||
    entrants.length > MAX_ENTRANTS ||
    !entrants.every((entrant) => validText(entrant, 40))
  ) {
    throw new RuleError(400, `Enter ${MIN_ENTRANTS}–${MAX_ENTRANTS} contender names of 1–40 characters each.`);
  }
  const names: string[] = entrants.map((entrant) => entrant.trim());
  if (new Set(names.map((entrant) => entrant.toLowerCase())).size !== names.length) {
    throw new RuleError(400, 'Contender names must be distinct.');
  }
  const limit = parseTimeLimit(options.timeLimitSeconds);
  const bracketSize = bracketSizeFor(names.length);
  const firstRoundMatches = bracketSize / 2;
  const endRoundWhenAllVoted = parseEndRoundWhenAllVoted(options.endRoundWhenAllVoted);
  const tieBreaker = parseTieBreaker(options.tieBreaker);

  const byes = bracketSize - names.length;
  const byeSlots = new Map<number, string>();
  const order = byeOrder(firstRoundMatches);
  for (let i = 0; i < byes; i++) {
    byeSlots.set(order[i], names[i]);
  }

  const matches: Match[] = [];
  let playInCursor = byes;
  for (let round = 0, size = firstRoundMatches; size >= 1; round++, size /= 2) {
    for (let i = 0; i < size; i++) {
      if (round === 0 && byeSlots.has(i)) {
        matches.push({
          round: 0,
          entrants: [byeSlots.get(i)!, null],
          status: 'complete',
          ballots: [],
          winner: 0,
          endsAt: null
        });
      } else {
        const pair: [string | null, string | null] =
          round === 0 ? [names[playInCursor++], names[playInCursor++]] : [null, null];
        matches.push({
          round,
          entrants: pair,
          status: 'pending',
          ballots: [],
          winner: null,
          endsAt: null
        });
      }
    }
  }

  if (byes > 0) {
    const nextRoundStart = firstRoundMatches;
    for (let i = 0; i < firstRoundMatches; i++) {
      const byeEntrant = byeSlots.get(i);
      if (byeEntrant !== undefined) {
        matches[nextRoundStart + Math.floor(i / 2)].entrants[(i % 2) as Slot] = byeEntrant;
      }
    }
  }

  const participants: Participant[] = [];
  if (options.hostParticipant) {
    const hostDisplayName =
      options.hostParticipant.name === undefined ? 'Host' : parseDisplayName(options.hostParticipant.name);
    const hostAvatar =
      options.hostParticipant.avatar === undefined
        ? normalizeAvatar(undefined, now)
        : parseAvatar(options.hostParticipant.avatar);
    participants.push({
      id: options.hostParticipant.id,
      name: hostDisplayName,
      avatar: hostAvatar,
      isHost: true,
      joinedAt: now
    });
  }

  return {
    _id: code,
    name: name.trim(),
    hostHash,
    version: 0,
    phase: 'lobby',
    active: null,
    champion: null,
    timeLimitSeconds: limit,
    endRoundWhenAllVoted,
    tieBreaker,
    participants,
    matches
  };
}

export function tournamentPhase(tournament: Tournament): TournamentPhase {
  if (tournament.phase) return tournament.phase;
  if (tournament.champion !== null) return 'complete';
  if (tournament.active !== null) return 'live';
  return 'lobby';
}

export function normalizedEndRoundWhenAllVoted(tournament: Tournament): boolean {
  const raw = tournament.endRoundWhenAllVoted as unknown;
  if (typeof raw === 'boolean') return raw;
  if (Array.isArray(raw)) return raw.some(Boolean);
  return false;
}

export function joinParticipant(
  tournament: Tournament,
  participantId: string,
  name: unknown,
  avatar: unknown,
  isHost = false,
  now = Date.now()
): Participant {
  const displayName = parseDisplayName(name);
  const parsedAvatar = parseAvatar(avatar);
  if (!Array.isArray(tournament.participants)) tournament.participants = [];
  const existing = tournament.participants.find((entry) => entry.id === participantId);
  if (existing) {
    existing.name = displayName;
    existing.avatar = parsedAvatar;
    if (isHost) existing.isHost = true;
    return existing;
  }
  if (tournament.participants.length >= MAX_PARTICIPANTS) {
    throw new RuleError(409, 'This room has reached its participant limit.');
  }
  const created: Participant = {
    id: participantId,
    name: displayName,
    avatar: parsedAvatar,
    isHost,
    joinedAt: now
  };
  tournament.participants.push(created);
  return created;
}

export function startTournament(tournament: Tournament, now = Date.now()) {
  if (tournamentPhase(tournament) !== 'lobby') {
    throw new RuleError(409, 'This tournament has already started.');
  }
  const first = tournament.matches.findIndex((match) => match.status === 'pending');
  if (first === -1) throw new RuleError(409, 'No playable matchups remain.');
  tournament.phase = 'live';
  tournament.active = first;
  tournament.matches[first].status = 'open';
  const limit = tournament.timeLimitSeconds ?? null;
  tournament.matches[first].endsAt = limit === null ? null : now + limit * 1000;
}

export function updateTournamentSettings(
  tournament: Tournament,
  settings: TournamentSettings,
  now = Date.now()
) {
  if (tournamentPhase(tournament) === 'complete') {
    throw new RuleError(409, 'Settings cannot be changed after a tournament is complete.');
  }
  const {
    timeLimitSeconds = tournament.timeLimitSeconds,
    endRoundWhenAllVoted = normalizedEndRoundWhenAllVoted(tournament),
    tieBreaker = tournament.tieBreaker
  } = settings;
  const limit = parseTimeLimit(timeLimitSeconds);
  const endWhenAllVoted = parseEndRoundWhenAllVoted(endRoundWhenAllVoted);
  const rule = parseTieBreaker(tieBreaker);
  tournament.timeLimitSeconds = limit;
  tournament.endRoundWhenAllVoted = endWhenAllVoted;
  tournament.tieBreaker = rule;

  if (tournamentPhase(tournament) === 'live' && tournament.active !== null) {
    const match = tournament.matches[tournament.active];
    if (match.status === 'open') {
      if (limit === null) {
        match.endsAt = null;
      } else if (match.endsAt === null) {
        match.endsAt = now + limit * 1000;
      } else {
        match.endsAt = Math.min(match.endsAt, now + limit * 1000);
      }
      settleAllVotedMatch(tournament, now);
    } else if (match.status === 'closed' && rule === 'random') {
      const [first, second] = counts(match);
      if (first === second) revealRandomWinner(tournament, tournament.active, now);
    }
  }
}

export function counts(match: Match): [number, number] {
  const first = match.ballots.reduce((total, ballot) => total + Number(ballot.slot === 0), 0);
  return [first, match.ballots.length - first];
}

export function publicParticipantsSlice(
  tournament: Tournament,
  offset = 0,
  limit = MAX_PUBLIC_PARTICIPANTS,
  query = ''
): { total: number; offset: number; items: PublicParticipant[] } {
  const list = Array.isArray(tournament.participants) ? tournament.participants : [];
  const normalizedQuery = query.trim().toLowerCase();
  const indexed = list.map((entry, idx) => ({
    index: idx + 1,
    name: entry.name,
    avatar: entry.avatar,
    isHost: entry.isHost
  }));
  const filtered = normalizedQuery
    ? indexed.filter((entry) => entry.name.toLowerCase().includes(normalizedQuery))
    : indexed;
  const safeOffset = Math.max(0, offset);
  const safeLimit = Math.min(Math.max(1, limit), 100);
  return {
    total: filtered.length,
    offset: safeOffset,
    items: filtered.slice(safeOffset, safeOffset + safeLimit)
  };
}

export function publicTournament(tournament: Tournament) {
  const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
  const avatarById = new Map<string, Avatar>();
  for (const entry of participants) avatarById.set(entry.id, entry.avatar);

  return {
    code: tournament._id,
    name: tournament.name,
    version: tournament.version,
    phase: tournamentPhase(tournament),
    active: tournament.active,
    champion: tournament.champion,
    timeLimitSeconds: tournament.timeLimitSeconds ?? null,
    endRoundWhenAllVoted: normalizedEndRoundWhenAllVoted(tournament),
    tieBreaker: tournament.tieBreaker ?? DEFAULT_TIE_BREAKER,
    participantCount: participants.length,
    participants: participants.slice(0, MAX_PUBLIC_PARTICIPANTS).map((entry, idx) => ({
      index: idx + 1,
      name: entry.name,
      avatar: entry.avatar,
      isHost: entry.isHost
    })),
    matches: tournament.matches.map((match, id) => {
      const votedAvatars: Avatar[] = [];
      for (const ballot of match.ballots) {
        if (votedAvatars.length >= MAX_VOTED_AVATARS) break;
        const avatar = avatarById.get(ballot.voter);
        if (avatar) votedAvatars.push(avatar);
      }
      const votesRevealed = match.status === 'closed' || match.status === 'revealing' || match.status === 'complete';
      return {
        id,
        round: match.round,
        entrants: match.entrants,
        status: match.status,
        voteCount: match.ballots.length,
        counts: votesRevealed ? counts(match) : null,
        winner: match.winner,
        tieBreaker: match.tieBreaker ?? null,
        endsAt: match.endsAt ?? null,
        votedAvatars
      };
    })
  };
}

export type PublicTournament = ReturnType<typeof publicTournament>;

export function activeMatch(tournament: Tournament, id: number): Match {
  if (tournamentPhase(tournament) === 'lobby') {
    throw new RuleError(409, 'The tournament has not started yet.');
  }
  if (tournament.active !== id) throw new RuleError(409, 'That matchup is no longer active.');
  return tournament.matches[id];
}

export function revealMatch(
  tournament: Tournament,
  id: number,
  winner: Slot,
  now = Date.now(),
  tieBreaker?: TieBreaker
) {
  const match = activeMatch(tournament, id);
  match.status = 'revealing';
  match.winner = winner;
  if (tieBreaker) match.tieBreaker = tieBreaker;
  match.endsAt = now + REVEAL_DURATION_SECONDS * 1000;
}

function revealRandomWinner(tournament: Tournament, id: number, now: number) {
  const [draw] = crypto.getRandomValues(new Uint8Array(1));
  revealMatch(tournament, id, draw < 128 ? 0 : 1, now, 'random');
}

export function closeVoting(tournament: Tournament, id: number, source: 'manual' | 'automatic', now: number) {
  const match = activeMatch(tournament, id);
  if (match.status !== 'open') throw new RuleError(409, 'Voting is already closed.');
  const [first, second] = counts(match);
  if (first === second && tournament.tieBreaker === 'random') {
    revealRandomWinner(tournament, id, now);
  } else if (first !== second && source === 'automatic') {
    revealMatch(tournament, id, first > second ? 0 : 1, now);
  } else {
    // Manual closes still let the host confirm a clear winner or resolve a tie.
    match.status = 'closed';
    match.endsAt = null;
  }
}

export function advanceMatch(tournament: Tournament, id: number, winner: Slot, now = Date.now()) {
  const match = activeMatch(tournament, id);
  match.status = 'complete';
  match.winner = winner;
  match.endsAt = null;
  const entrant = match.entrants[winner]!;
  const rounds = tournament.matches;
  if (id === rounds.length - 1) {
    tournament.champion = entrant;
    tournament.active = null;
    tournament.phase = 'complete';
    return;
  }
  const roundStart = rounds.findIndex((candidate) => candidate.round === match.round);
  const nextRound = rounds.findIndex((candidate) => candidate.round === match.round + 1);
  const position = id - roundStart;
  rounds[nextRound + Math.floor(position / 2)].entrants[(position % 2) as Slot] = entrant;
  const nextActive = rounds.findIndex((candidate, index) => index > id && candidate.status === 'pending');
  tournament.active = nextActive === -1 ? null : nextActive;
  if (tournament.active !== null) {
    rounds[tournament.active].status = 'open';
    const limit = tournament.timeLimitSeconds ?? null;
    rounds[tournament.active].endsAt = limit === null ? null : now + limit * 1000;
  }
}

export function completeRevealingMatch(tournament: Tournament, id: number, now = Date.now()) {
  const match = activeMatch(tournament, id);
  if (match.status !== 'revealing' || match.winner === null) {
    throw new RuleError(409, 'That matchup is not currently revealing a winner.');
  }
  advanceMatch(tournament, id, match.winner, now);
}

export function isMatchExpired(tournament: Tournament, now = Date.now()): boolean {
  if (tournamentPhase(tournament) !== 'live' || tournament.active === null) return false;
  const match = tournament.matches[tournament.active];
  return (
    (match.status === 'open' || match.status === 'revealing') &&
    typeof match.endsAt === 'number' &&
    now >= match.endsAt
  );
}

export function settleExpiredMatch(tournament: Tournament, now = Date.now()): boolean {
  if (!isMatchExpired(tournament, now)) return false;
  const id = tournament.active!;
  const match = tournament.matches[id];
  if (match.status === 'revealing') {
    completeRevealingMatch(tournament, id, now);
    return true;
  }
  closeVoting(tournament, id, 'automatic', now);
  return true;
}

export function shouldEndMatchEarly(tournament: Tournament, matchId: number): boolean {
  if (tournamentPhase(tournament) !== 'live' || tournament.active !== matchId) return false;
  const match = tournament.matches[matchId];
  if (!match || match.status !== 'open') return false;
  if (!normalizedEndRoundWhenAllVoted(tournament)) return false;
  const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
  if (participants.length === 0) return false;
  if (match.ballots.length < participants.length) return false;
  const votedIds = new Set(match.ballots.map((b) => b.voter));
  return participants.every((participant) => votedIds.has(participant.id));
}

export function settleAllVotedMatch(tournament: Tournament, now = Date.now()): boolean {
  if (tournament.active === null) return false;
  const id = tournament.active;
  if (!shouldEndMatchEarly(tournament, id)) return false;
  closeVoting(tournament, id, 'automatic', now);
  return true;
}

export function vote(tournament: Tournament, id: number, voter: string, slot: Slot, now = Date.now()) {
  const match = activeMatch(tournament, id);
  if (match.status !== 'open') throw new RuleError(409, 'Voting is closed.');
  if (typeof match.endsAt === 'number' && now >= match.endsAt) {
    throw new RuleError(409, 'Voting time has expired.');
  }
  const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
  if (participants.length > 0 && !participants.some((entry) => entry.id === voter)) {
    throw new RuleError(403, 'Sign in to the room before voting.');
  }
  if (match.ballots.some((ballot) => ballot.voter === voter)) {
    throw new RuleError(409, 'You already voted in this matchup.');
  }
  if (match.ballots.length >= 10000) throw new RuleError(409, 'This matchup has reached its ballot limit.');
  match.ballots.push({ voter, slot });
}
