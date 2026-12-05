import { error } from '@sveltejs/kit';
import { publicTournament, RuleError } from '$lib/domain';
import { isHost, hashToken } from '$lib/server/host';
import { browserToken, codeParam, database, hostCookie, noCache } from '$lib/server/http';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders(noCache);
  try {
    const code = codeParam(event.params.code);
    const tournament = await database().get(code);
    const voter = hashToken(browserToken(event, true));
    const voted = tournament.matches.flatMap((match, index) =>
      match.ballots.some((ballot) => ballot.voter === voter) ? [index] : []
    );
    return {
      tournament: publicTournament(tournament),
      host: isHost(tournament, event.cookies.get(hostCookie(code))),
      voted
    };
  } catch (failure) {
    if (failure instanceof RuleError) error(failure.status, failure.message);
    error(503, 'The tournament service is temporarily unavailable.');
  }
};
