import { publicTournament, RuleError } from '$lib/domain';
import { hostAction, type HostCommand } from '$lib/server/host';
import { api, codeParam, database, fields, hostCookie, matchId, readMutation, reply, slot } from '$lib/server/http';
import { publish } from '$lib/server/live';
import { scheduleTournamentTimer } from '$lib/server/timer';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  let command: HostCommand;
  if (data.action === 'start') {
    fields(data, ['action']);
    command = { action: 'start' };
  } else if (data.action === 'settings') {
    fields(data, ['action', 'timeLimitSeconds', 'endRoundWhenAllVoted', 'tieBreaker']);
    command = {
      action: 'settings',
      timeLimitSeconds: data.timeLimitSeconds,
      endRoundWhenAllVoted: data.endRoundWhenAllVoted,
      tieBreaker: data.tieBreaker
    };
  } else if (data.action === 'close') {
    fields(data, ['action', 'match']);
    command = { action: 'close', match: matchId(data.match) };
  } else if (data.action === 'advance') {
    fields(data, ['action', 'match', 'winner']);
    command = {
      action: 'advance',
      match: matchId(data.match),
      winner: data.winner === undefined ? undefined : slot(data.winner)
    };
  } else if (data.action === 'next') {
    fields(data, ['action', 'match']);
    command = { action: 'next', match: matchId(data.match) };
  } else {
    throw new RuleError(400, 'Invalid host action.');
  }
  const code = codeParam(event.params.code);
  const token = event.cookies.get(hostCookie(code));
  if (!token) throw new RuleError(403, 'Only the host can manage this tournament.');
  const tournament = await database().change(code, (value) => hostAction(value, token, command));
  scheduleTournamentTimer(tournament);
  const snapshot = publicTournament(tournament);
  publish(snapshot);
  return reply(snapshot);
});
