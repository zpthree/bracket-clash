import { createHash, timingSafeEqual } from 'node:crypto';
import {
  activeMatch,
  completeRevealingMatch,
  counts,
  revealMatch,
  RuleError,
  startTournament,
  updateTournamentSettings,
  type Slot,
  type Tournament
} from '../domain';

export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

export function isHost(tournament: Tournament, token: string | undefined) {
  return !!token && timingSafeEqual(Buffer.from(hashToken(token), 'hex'), Buffer.from(tournament.hostHash, 'hex'));
}

export type HostCommand =
  | { action: 'start' }
  | { action: 'settings'; timeLimitSeconds: unknown; endRoundWhenAllVoted: unknown }
  | { action: 'close'; match: number }
  | { action: 'advance'; match: number; winner?: Slot }
  | { action: 'next'; match: number };

export function hostAction(tournament: Tournament, token: string | undefined, command: HostCommand, now = Date.now()) {
  if (!isHost(tournament, token)) throw new RuleError(403, 'Only the host can manage this tournament.');
  if (command.action === 'start') {
    startTournament(tournament, now);
    return;
  }
  if (command.action === 'settings') {
    updateTournamentSettings(tournament, command.timeLimitSeconds, command.endRoundWhenAllVoted, now);
    return;
  }
  const match = activeMatch(tournament, command.match);
  if (command.action === 'close') {
    if (match.status !== 'open') throw new RuleError(409, 'Voting is already closed.');
    match.status = 'closed';
    match.endsAt = null;
    return;
  }
  if (command.action === 'next') {
    completeRevealingMatch(tournament, command.match, now);
    return;
  }
  if (match.status !== 'closed') throw new RuleError(409, 'Close voting before advancing.');
  const [first, second] = counts(match);
  const tied = first === second;
  if (tied && command.winner === undefined) throw new RuleError(409, 'Choose a tied contender to advance.');
  if (!tied && command.winner !== undefined) throw new RuleError(409, 'The contender with more votes advances.');
  const winner = tied ? command.winner! : first > second ? 0 : 1;
  revealMatch(tournament, command.match, winner, now);
}
