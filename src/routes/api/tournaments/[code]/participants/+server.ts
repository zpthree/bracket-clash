import { publicParticipantsSlice } from '$lib/domain';
import { api, codeParam, database, reply } from '$lib/server/http';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(async () => {
  const code = codeParam(event.params.code);
  const offsetParam = Number(event.url.searchParams.get('offset') ?? '0');
  const limitParam = Number(event.url.searchParams.get('limit') ?? '60');
  const query = event.url.searchParams.get('q') ?? '';
  const offset = Number.isFinite(offsetParam) && offsetParam >= 0 ? Math.floor(offsetParam) : 0;
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.floor(limitParam) : 60;
  const tournament = await database().get(code);
  return reply(publicParticipantsSlice(tournament, offset, limit, query));
});
