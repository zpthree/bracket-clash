import { publicTournament } from '$lib/domain';
import { hashToken } from '$lib/server/host';
import { api, browserToken, codeParam, database, fields, matchId, readMutation, reply, slot } from '$lib/server/http';
import { publish } from '$lib/server/live';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  fields(data, ['match', 'slot']);
  const match = matchId(data.match);
  const entrant = slot(data.slot);
  const voter = hashToken(browserToken(event));
  const tournament = await database().castVote(codeParam(event.params.code), match, voter, entrant);
  const snapshot = publicTournament(tournament);
  publish(snapshot);
  return reply(snapshot);
});
