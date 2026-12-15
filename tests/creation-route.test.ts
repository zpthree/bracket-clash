import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import { MongoClient } from 'mongodb';

test('actual creation route returns friendly 429 and Retry-After despite cookie/header resets', async () => {
  process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017';
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  const mongo = new MongoClient(process.env.MONGODB_URI);
  const collection = mongo.db('bracket_clash_dev').collection<any>('tournaments');
  const fixtures: string[] = [];
  let store: any;
  try {
    const route = await vite.ssrLoadModule('/src/routes/api/tournaments/+server.ts');
    const http = await vite.ssrLoadModule('/src/lib/server/http.ts');
    store = http.database();
    const origin = 'http://localhost';
    for (let i = 0; i <= 10; i++) {
      const request = new Request(origin + '/api/tournaments', {
        method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${i}`, cookie: `bc_voter=reset${i}` },
        body: JSON.stringify({ name: 'Route quota fixture', entrants: ['A', 'B'] })
      });
      const response = await route.POST({ request, url: new URL(request.url), getClientAddress: () => 'route-test-client', cookies: { set() {} } });
      if (i < 10) {
        assert.equal(response.status, 201);
        fixtures.push((await response.json()).code);
      } else {
        assert.equal(response.status, 429);
        assert.ok(Number(response.headers.get('retry-after')) > 0);
        assert.match((await response.json()).error, /try again later/);
      }
    }
    assert.equal(fixtures.length, 10);
  } finally {
    await collection.deleteMany({ _id: { $in: fixtures } });
    await Promise.all([mongo.close(), store?.close(), vite.close()]);
  }
});

test('preview mutations require the HTTPS origin for the requested preview host', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const http = await vite.ssrLoadModule('/src/lib/server/http.ts');
    for (const host of ['5173--main--bracket-clash--zach.redtail.codes', '43210--preview.redtail.codes']) {
      const url = new URL(`http://${host}/api/tournaments`);
      const send = (origin?: string) => http.readMutation({
        url,
        request: new Request(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
          body: '{}'
        })
      });
      assert.deepEqual(await send(`https://${host}`), {});
      for (const origin of [undefined, url.origin, 'https://other.redtail.codes', 'https://unrelated.example']) {
        await assert.rejects(send(origin), { status: 403 });
      }
    }
  } finally {
    await vite.close();
  }
});
