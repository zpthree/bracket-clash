import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTournament, publicTournament } from '../src/lib/domain';
import { liveStream, publish } from '../src/lib/server/live';
import { ResourceLimits } from '../src/lib/server/limits';

const initial = publicTournament(createTournament('STREAM', 'Stream', ['A', 'B'], 'hash'));
for (const reason of ['cancel', 'abort', 'already-aborted', 'read-error', 'lifetime', 'backpressure'] as const) {
  test(`SSE releases reservation and timers on ${reason}`, async () => {
    const limits = new ResourceLimits({ streamsPerClient: 1 });
    const abort = new AbortController();
    if (reason === 'already-aborted') abort.abort();
    const body = liveStream(initial.code, initial, abort.signal, limits.connect('client'),
      () => reason === 'read-error' ? Promise.reject(new Error('DB unavailable')) : Promise.resolve(initial),
      { lifetimeMs: 30, heartbeatMs: 5 });
    if (reason === 'cancel') await body.cancel();
    if (reason === 'abort') abort.abort();
    if (reason === 'backpressure') for (let i = 1; i < 5; i++) publish({ ...initial, version: i });
    await new Promise(resolve => setTimeout(resolve, 60));
    // Failure here proves leaked reservations; a second release must not underflow.
    const release = limits.connect('client');
    abort.abort();
    assert.throws(() => limits.connect('client'), { status: 429 });
    release();
    if (reason !== 'cancel') {
      const reader = body.getReader();
      let done = false;
      for (let i = 0; i < 6 && !done; i++) {
        const result = await Promise.race([reader.read(), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Stream did not terminate')), 100))]);
        done = result.done;
      }
      assert.equal(done, true);
    }
  });
}
