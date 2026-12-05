import { createHash, timingSafeEqual } from 'node:crypto';
import { activeMatch, counts, RuleError, type Slot, type Tournament } from '../domain';

export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

export function isHost(tournament: Tournament, token: string | undefined) {
  return !!token && timingSafeEqual(Buffer.from(hashToken(token), 'hex'), Buffer.from(tournament.hostHash, 'hex'));
}

export type HostCommand =
  | { action: 'close'; match: number }
  | { action: 'advance'; match: number; winner?: Slot };

export function hostAction(tournament: Tournament, token: string | undefined, command: HostCommand) {
  if (!isHost(tournament, token)) throw new RuleError(403, 'Only the host can change this matchup.');
  const match = activeMatch(tournament, command.match);
  if (command.action === 'close') {
    if (match.status !== 'open') throw new RuleError(409, 'Voting is already closed.');
    match.status = 'closed';
    return;
  }
  if (match.status !== 'closed') throw new RuleError(409, 'Close voting before advancing.');
  const [first, second] = counts(match);
  const tied = first === second;
  if (tied && command.winner === undefined) throw new RuleError(409, 'Choose a tied entrant to advance.');
  if (!tied && command.winner !== undefined) throw new RuleError(409, 'The entrant with more votes advances.');
  const winner = tied ? command.winner! : first > second ? 0 : 1;
  match.status = 'complete';
  match.winner = winner;
  const entrant = match.entrants[winner]!;
  const rounds = tournament.matches;
  if (command.match === rounds.length - 1) {
    tournament.champion = entrant;
    tournament.active = null;
    return;
  }
  const roundStart = rounds.findIndex((candidate) => candidate.round === match.round);
  const nextRound = rounds.findIndex((candidate) => candidate.round === match.round + 1);
  const position = command.match - roundStart;
  rounds[nextRound + Math.floor(position / 2)].entrants[position % 2 as Slot] = entrant;
  tournament.active = command.match + 1;
  rounds[tournament.active].status = 'open';
}
