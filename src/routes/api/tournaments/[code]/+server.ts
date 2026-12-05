import { publicTournament } from '$lib/domain';
import { api, codeParam, database, reply } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(async () =>
  reply(publicTournament(await database().get(codeParam(event.params.code))))
);
