import { publicTournament, RuleError } from '$lib/domain';
import { hashToken } from '$lib/server/host';
import { api, browserToken, codeParam, database, fields, matchId, readMutation, reply, slot } from '$lib/server/http';
import { publish } from '$lib/server/live';
import { scheduleTournamentTimer, settleTournament } from '$lib/server/timer';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  fields(data, ['match', 'slot']);
  const match = matchId(data.match);
  const entrant = slot(data.slot);
  const voter = hashToken(browserToken(event));
  const code = codeParam(event.params.code);
  try {
    const tournament = await database().castVote(code, match, voter, entrant);
    scheduleTournamentTimer(tournament);
    const snapshot = publicTournament(tournament);
    publish(snapshot);
    return reply(snapshot);
  } catch (error) {
    if (error instanceof RuleError && error.message === 'Voting time has expired.') {
      await settleTournament(code).catch(() => {});
    }
    throw error;
  }
});
