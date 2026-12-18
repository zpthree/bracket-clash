import { joinParticipant, publicTournament } from '$lib/domain';
import { hashToken, isHost } from '$lib/server/host';
import { api, browserToken, codeParam, database, fields, hostCookie, readMutation, reply } from '$lib/server/http';
import { publish } from '$lib/server/live';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => api(async () => {
  const data = await readMutation(event);
  fields(data, ['name', 'avatar']);
  const code = codeParam(event.params.code);
  const participantId = hashToken(browserToken(event, true));
  const token = event.cookies.get(hostCookie(code));
  let me: { index: number; name: string; avatar: { shape: number; color: number }; isHost: boolean } | undefined;

  const tournament = await database().change(code, (current) => {
    const host = isHost(current, token);
    const joined = joinParticipant(current, participantId, data.name, data.avatar, host);
    const index = current.participants.findIndex((entry) => entry.id === participantId) + 1;
    me = {
      index,
      name: joined.name,
      avatar: joined.avatar,
      isHost: joined.isHost
    };
  });

  const snapshot = publicTournament(tournament);
  publish(snapshot);
  return reply({ tournament: snapshot, me });
});
