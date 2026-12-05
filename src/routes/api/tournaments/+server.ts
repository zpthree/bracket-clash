import { randomInt } from 'node:crypto';
import { MongoServerError } from 'mongodb';
import { createTournament, publicTournament, RuleError } from '$lib/domain';
import { hashToken } from '$lib/server/host';
import { api, database, fields, hostCookie, opaqueToken, readMutation, reply, setCookie } from '$lib/server/http';
import { resourceLimits } from '$lib/server/limits';
import type { RequestHandler } from './$types';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  fields(data, ['name', 'entrants']);
  // Validate before consuming a creation budget. Cookie resets cannot reset address budgets.
  createTournament('CHECK0', data.name, data.entrants, '');
  resourceLimits.create(event.getClientAddress());
  const token = opaqueToken();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    const tournament = createTournament(code, data.name, data.entrants, hashToken(token));
    try {
      await database().insert(tournament);
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) continue;
      throw error;
    }
    setCookie(event, hostCookie(code), token, '/');
    return reply(publicTournament(tournament), 201);
  }
  throw new RuleError(503, 'Could not allocate a tournament code. Try again.');
});
