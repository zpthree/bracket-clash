import { publicTournament, RuleError } from '$lib/domain';
import { hostAction, type HostCommand } from '$lib/server/host';
import { api, codeParam, database, fields, hostCookie, matchId, readMutation, reply, slot } from '$lib/server/http';
import { publish } from '$lib/server/live';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  const match = matchId(data.match);
  let command: HostCommand;
  if (data.action === 'close') {
    fields(data, ['action', 'match']);
    command = { action: 'close', match };
  } else if (data.action === 'advance') {
    fields(data, ['action', 'match', 'winner']);
    command = { action: 'advance', match, winner: data.winner === undefined ? undefined : slot(data.winner) };
  } else {
    throw new RuleError(400, 'Invalid host action.');
  }
  const code = codeParam(event.params.code);
  const token = event.cookies.get(hostCookie(code));
  if (!token) throw new RuleError(403, 'Only the host can change this matchup.');
  const tournament = await database().change(code, (value) => hostAction(value, token, command));
  const snapshot = publicTournament(tournament);
  publish(snapshot);
  return reply(snapshot);
});
