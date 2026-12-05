import { publicTournament } from '$lib/domain';
import { api, codeParam, database } from '$lib/server/http';
import { liveStream } from '$lib/server/live';
import { resourceLimits, maxStreamLifetimeMs } from '$lib/server/limits';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) => api(async () => {
  const code = codeParam(event.params.code);
  const release = resourceLimits.connect(event.getClientAddress());
  try {
    const initial = publicTournament(await database().get(code));
    const body = liveStream(code, initial, event.request.signal, release,
      async () => publicTournament(await database().get(code)), { lifetimeMs: maxStreamLifetimeMs });
    return new Response(body, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store, no-transform',
        'x-accel-buffering': 'no'
      }
    });
  } catch (error) {
    release();
    throw error;
  }
});
