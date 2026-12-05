import { expect, test } from '@playwright/test';
import { MongoClient } from 'mongodb';

const endpoint = '/api/tournaments';

test('two browser contexts vote live, reject abuse, resolve a tie and reload the champion', async ({ browser, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', {
    serverSelectionTimeoutMS: 5000
  });
  const collection = mongo.db('bracket_clash_dev').collection<{ _id: string }>('tournaments');
  const hostContext = await browser.newContext({ baseURL });
  const guestContext = await browser.newContext({ baseURL });
  const fixtures: string[] = [];
  try {
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();
    await host.goto('/');
    await host.getByLabel('Tournament name').fill('Browser fixture');
    await host.getByRole('radio', { name: '2', exact: true }).check();
    await host.getByLabel('Seed 01').fill('Orchid');
    await host.getByLabel('Seed 02').fill('Marigold');
    const created = host.waitForResponse((response) => response.url().endsWith(endpoint) && response.status() === 201);
    await host.getByRole('button', { name: 'Create tournament', exact: true }).click();
    const result = await (await created).json();
    fixtures.push(result.code);
    const api = `${endpoint}/${result.code}`;
    const room = `/t/${result.code}`;
    await expect(host).toHaveURL(room);
    const hostCookie = (await hostContext.cookies()).find(({ name }) => name === `bc_host_${result.code}`)!;
    expect(hostCookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', secure: false });
    expect(JSON.stringify(result)).not.toContain(hostCookie.value);

    // A second capability in the same browser must leave the first intact.
    const other = await hostContext.request.post(endpoint, {
      headers: { origin }, data: { name: 'Second fixture', entrants: ['A', 'B'] }
    });
    expect(other.status()).toBe(201);
    fixtures.push((await other.json()).code);

    await guest.goto('/');
    await guest.getByLabel('Tournament code').fill(result.code.toLowerCase());
    await guest.getByRole('button', { name: 'Join tournament' }).click();
    await expect(guest).toHaveURL(room);
    await expect(guest.getByText('Live', { exact: true })).toBeVisible();
    await expect(host.getByText('Live', { exact: true })).toBeVisible();
    expect((await guestContext.cookies()).find(({ name }) => name === 'bc_voter')).toMatchObject({ httpOnly: true });
    await expect(guest.getByRole('button', { name: 'Close voting' })).toHaveCount(0);
    let guestNavigations = 0;
    guest.on('framenavigated', () => guestNavigations++);

    await host.getByRole('button', { name: 'Vote for Orchid' }).click();
    await expect(guest.getByTestId('count-0')).toHaveText('1 vote');
    expect(guestNavigations).toBe(0);
    const duplicate = await hostContext.request.post(`${api}/vote`, { headers: { origin }, data: { match: 0, slot: 0 } });
    expect(duplicate.status()).toBe(409);

    for (const [path, data] of [
      [endpoint, { name: 'Blocked', entrants: ['A', 'B'] }],
      [`${api}/vote`, { match: 0, slot: 1 }],
      [`${api}/host`, { action: 'close', match: 0 }]
    ] as const) {
      for (const header of [undefined, 'https://foreign.invalid']) {
        const response = await hostContext.request.post(path, {
          headers: header ? { origin: header } : {}, data
        });
        expect(response.status()).toBe(403);
      }
    }
    const unknown = await hostContext.request.post(`${api}/vote`, {
      headers: { origin }, data: { match: 0, slot: 1, voter: 'injected' }
    });
    expect(unknown.status()).toBe(400);
    const oversized = await hostContext.request.post(endpoint, {
      headers: { origin }, data: { name: 'X'.repeat(4100), entrants: ['A', 'B'] }
    });
    expect(oversized.status()).toBe(413);

    await guest.getByRole('button', { name: 'Vote for Marigold' }).click();
    await expect(host.getByTestId('count-1')).toHaveText('1 vote');
    await host.getByRole('button', { name: 'Close voting' }).click();
    await expect(guest.getByText('Voting closed', { exact: true })).toBeVisible();
    const closed = await guestContext.request.post(`${api}/vote`, {
      headers: { origin }, data: { match: 0, slot: 1 }
    });
    expect(closed.status()).toBe(409);
    const unauthorized = await guestContext.request.post(`${api}/host`, {
      headers: { origin }, data: { action: 'advance', match: 0, winner: 0 }
    });
    expect(unauthorized.status()).toBe(403);
    const unresolved = await hostContext.request.post(`${api}/host`, {
      headers: { origin }, data: { action: 'advance', match: 0 }
    });
    expect(unresolved.status()).toBe(409);
    await expect(host.getByText('The vote is tied.', { exact: false })).toBeVisible();
    await host.getByRole('button', { name: 'Advance Marigold' }).click();
    await expect(guest.getByRole('heading', { name: 'Champion' })).toBeVisible();
    expect(guestNavigations).toBe(0);

    const publicResponse = await guestContext.request.get(api);
    expect(publicResponse.headers()['cache-control']).toBe('no-store');
    const publicResult = await publicResponse.json();
    expect(Object.keys(publicResult).sort()).toEqual(['active', 'champion', 'code', 'matches', 'name', 'version']);
    expect(Object.keys(publicResult.matches[0]).sort()).toEqual(['counts', 'entrants', 'id', 'round', 'status', 'winner']);
    expect(publicResult.champion).toBe('Marigold');
    expect(await publicResponse.text()).not.toContain(hostCookie.value);
    expect(await guest.content()).not.toContain(hostCookie.value);

    const eventResponse = await fetch(origin + api + '/events');
    expect(eventResponse.headers.get('content-type')).toContain('text/event-stream');
    const reader = eventResponse.body!.getReader();
    try {
      const { value } = await reader.read();
      const event = new TextDecoder().decode(value);
      expect(event).toContain('"champion":"Marigold"');
      expect(event).not.toMatch(/hostHash|ballots|voter/);
      expect(event).not.toContain(hostCookie.value);
    } finally {
      await reader.cancel();
    }

    await guest.reload();
    await expect(guest.getByRole('heading', { name: 'Champion' })).toBeVisible();
    await expect(guest.locator('.champion strong')).toHaveText('Marigold');
    expect(await collection.findOne({ _id: result.code })).toMatchObject({ champion: 'Marigold', version: 4 });
    console.log(`Verified and cleaning exact E2E fixtures: ${fixtures.join(', ')}`);
  } finally {
    await Promise.allSettled([hostContext.close(), guestContext.close()]);
    try {
      for (const id of fixtures) await collection.deleteOne({ _id: id });
    } finally {
      await mongo.close();
    }
  }
});
