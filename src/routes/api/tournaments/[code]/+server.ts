import { publicTournament } from '$lib/domain';
import { api, codeParam, reply } from '$lib/server/http';
import { settleTournament } from '$lib/server/timer';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(async () =>
  reply(publicTournament(await settleTournament(codeParam(event.params.code))))
);
