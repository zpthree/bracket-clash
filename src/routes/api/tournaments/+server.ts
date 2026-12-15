import { randomInt } from 'node:crypto';
import { MongoServerError } from 'mongodb';
import { randomAvatar } from '$lib/avatars';
import { createTournament, publicTournament, RuleError } from '$lib/domain';
import { hashToken } from '$lib/server/host';
import { api, browserToken, database, fields, hostCookie, opaqueToken, readMutation, reply, setCookie } from '$lib/server/http';
import { resourceLimits } from '$lib/server/limits';
import { scheduleTournamentTimer } from '$lib/server/timer';
import type { RequestHandler } from './$types';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  fields(data, ['name', 'entrants', 'timeLimitSeconds', 'endRoundWhenAllVoted', 'hostName', 'hostAvatar']);

  const hostAvatar = data.hostAvatar === undefined ? randomAvatar() : data.hostAvatar;
  const validationOptions = {
    timeLimitSeconds: data.timeLimitSeconds,
    endRoundWhenAllVoted: data.endRoundWhenAllVoted,
    hostParticipant: {
      id: 'CHECK_HOST',
      name: data.hostName,
      avatar: hostAvatar
    }
  };

  // Validate before consuming a creation budget. Cookie resets cannot reset address budgets.
  createTournament('CHECK0', data.name, data.entrants, '', validationOptions);
  resourceLimits.create(event.getClientAddress());

  const token = opaqueToken();
  const voterId = hashToken(browserToken(event, true));
  const createOptions = {
    timeLimitSeconds: data.timeLimitSeconds,
    endRoundWhenAllVoted: data.endRoundWhenAllVoted,
    hostParticipant: {
      id: voterId,
      name: data.hostName,
      avatar: hostAvatar
    }
  };

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    const tournament = createTournament(code, data.name, data.entrants, hashToken(token), createOptions);
    try {
      await database().insert(tournament);
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) continue;
      throw error;
    }
    scheduleTournamentTimer(tournament);
    setCookie(event, hostCookie(code), token, '/');
    return reply(publicTournament(tournament), 201);
  }
  throw new RuleError(503, 'Could not allocate a tournament code. Try again.');
});
