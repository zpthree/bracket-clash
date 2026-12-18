import { expect, test } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { createTournament } from '../src/lib/domain';

test('SSE route enforces address quota despite spoofed headers and recovers after abort', async ({ baseURL }) => {
  const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017');
  const collection = mongo.db('bracket_clash_dev').collection<any>('tournaments');
  const code = randomBytes(3).toString('hex').toUpperCase();
  const streams: { abort: AbortController; response: Response }[] = [];
  try {
    await collection.insertOne(createTournament(code, 'SSE limits', ['A', 'B'], 'hash'));
    const url = `${baseURL}/api/tournaments/${code}/events`;
    for (let i = 0; i < 4; i++) {
      const abort = new AbortController();
      const response = await fetch(url, { signal: abort.signal });
      streams.push({ abort, response });
      expect(response.status).toBe(200);
      expect(new TextDecoder().decode((await response.body!.getReader().read()).value)).not.toMatch(/ballots|hostHash|voter/);
    }
    const rejected = await fetch(url, { headers: { 'x-forwarded-for': '198.51.100.99', cookie: 'bc_voter=fresh' } });
    if (rejected.status === 200) await rejected.body?.cancel();
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get('retry-after')).toBe('10');
    expect((await rejected.json()).error).toContain('Close another tournament tab');
    streams.shift()!.abort.abort();
    await expect.poll(async () => {
      const response = await fetch(url);
      if (response.status === 200) await response.body?.cancel();
      return response.status;
    }).toBe(200);
  } finally {
    for (const stream of streams) stream.abort.abort();
    await collection.deleteOne({ _id: code });
    await mongo.close();
  }
});
