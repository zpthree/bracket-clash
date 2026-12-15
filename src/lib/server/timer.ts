import { isMatchExpired, publicTournament, settleExpiredMatch, tournamentPhase, type Tournament } from '../domain';
import { database } from './http';
import { publish } from './live';

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function clearTournamentTimer(code: string) {
  const existing = timers.get(code);
  if (existing) {
    clearTimeout(existing);
    timers.delete(code);
  }
}

export function scheduleTournamentTimer(tournament: Tournament) {
  const code = tournament._id;
  clearTournamentTimer(code);
  if (tournamentPhase(tournament) !== 'live' || tournament.active === null) return;
  const match = tournament.matches[tournament.active];
  if ((match.status !== 'open' && match.status !== 'revealing') || typeof match.endsAt !== 'number') return;
  const delay = Math.max(0, match.endsAt - Date.now());
  const timer = setTimeout(() => {
    timers.delete(code);
    void settleTournament(code).catch(() => {});
  }, delay);
  timer.unref?.();
  timers.set(code, timer);
}

export async function settleTournament(code: string): Promise<Tournament> {
  const store = database();
  let changed = false;
  let current = await store.get(code);
  if (isMatchExpired(current)) {
    current = await store.change(code, (tournament) => {
      changed = settleExpiredMatch(tournament);
    });
    if (changed) publish(publicTournament(current));
  }
  scheduleTournamentTimer(current);
  return current;
}
