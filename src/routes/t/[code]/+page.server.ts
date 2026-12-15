import { error } from '@sveltejs/kit';
import { publicTournament, RuleError, type PublicParticipant } from '$lib/domain';
import { isHost, hashToken } from '$lib/server/host';
import { browserToken, codeParam, hostCookie, noCache } from '$lib/server/http';
import { settleTournament } from '$lib/server/timer';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders(noCache);
  try {
    const code = codeParam(event.params.code);
    const tournament = await settleTournament(code);
    const voter = hashToken(browserToken(event, true));
    const voted = tournament.matches.flatMap((match, index) =>
      match.ballots.some((ballot) => ballot.voter === voter) ? [index] : []
    );
    const participants = Array.isArray(tournament.participants) ? tournament.participants : [];
    const meIndex = participants.findIndex((entry) => entry.id === voter);
    const me: PublicParticipant | null = meIndex === -1
      ? null
      : {
          index: meIndex + 1,
          name: participants[meIndex].name,
          avatar: participants[meIndex].avatar,
          isHost: participants[meIndex].isHost
        };
    return {
      tournament: publicTournament(tournament),
      host: isHost(tournament, event.cookies.get(hostCookie(code))),
      me,
      voted
    };
  } catch (failure) {
    if (failure instanceof RuleError) error(failure.status, failure.message);
    error(503, 'The tournament service is temporarily unavailable.');
  }
};
