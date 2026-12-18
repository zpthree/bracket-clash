import { expect, test } from '@playwright/test';
import { MongoClient } from 'mongodb';

const endpoint = '/api/tournaments';

test('host opens room, guest signs in with shuffled avatar, configures settings, votes live, and crowns champion', async ({ browser, baseURL }) => {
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
    await expect(host.getByRole('heading', { name: 'Settle it in the bracket' })).toBeVisible();
    await host.getByRole('link', { name: 'Create a tournament' }).click();
    await expect(host).toHaveURL('/create');
    await host.getByLabel('Tournament name').fill('Browser fixture');
    await host.getByLabel('Your display name').fill('Zach');
    await host.getByLabel('Seed 01').fill('Orchid');
    await host.getByLabel('Seed 02').fill('Marigold');
    await expect(host.getByRole('radio', { name: 'Host breaks the tie' })).toBeChecked();
    await host.getByRole('radio', { name: 'Random selection' }).check();
    const created = host.waitForResponse((response) => response.url().endsWith(endpoint) && response.status() === 201);
    await host.getByRole('button', { name: 'Create room', exact: true }).click();
    const result = await (await created).json();
    fixtures.push(result.code);
    expect(result.tieBreaker).toBe('random');
    const api = `${endpoint}/${result.code}`;
    const room = `/t/${result.code}`;
    await expect(host).toHaveURL(room);
    await expect(host.getByTestId('room-code')).toHaveText(result.code);
    await expect(host.getByTestId('lineup-list')).toContainText('Zach');

    const hostCookie = (await hostContext.cookies()).find(({ name }) => name === `bc_host_${result.code}`)!;
    expect(hostCookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', secure: false });
    expect(JSON.stringify(result)).not.toContain(hostCookie.value);

    // A second capability in the same browser must leave the first intact.
    const other = await hostContext.request.post(endpoint, {
      headers: { origin }, data: { name: 'Second fixture', entrants: ['A', 'B'] }
    });
    expect(other.status()).toBe(201);
    fixtures.push((await other.json()).code);

    // Guest joins via dedicated /join page and signs in with a shuffled avatar.
    await guest.goto('/join');
    await guest.getByLabel('Room code').fill(result.code.toLowerCase());
    await guest.getByRole('button', { name: 'Join room' }).click();
    await expect(guest).toHaveURL(room);
    await expect(guest.getByRole('heading', { name: 'Join the room' })).toBeVisible();
    const initialMeta = await guest.locator('.mc-avatar-meta').textContent();
    await guest.getByRole('button', { name: 'Shuffle' }).click();
    const shuffledMeta = await guest.locator('.mc-avatar-meta').textContent();
    expect(shuffledMeta).not.toBe(initialMeta);
    await guest.getByLabel('Display name').fill('Mia');
    await guest.getByRole('button', { name: 'Sign in & join' }).click();

    await expect(guest.getByText('Waiting for Zach to start…')).toBeVisible();
    await expect(guest.getByText('Random tiebreaker')).toBeVisible();
    await expect(host.getByTestId('lineup-list')).toContainText('Mia');
    await expect(host.getByTestId('participant-count')).toHaveText('02');
    await expect(guest.getByText('Live', { exact: true })).toBeVisible();
    await expect(host.getByText('Live', { exact: true })).toBeVisible();
    expect((await guestContext.cookies()).find(({ name }) => name === 'bc_voter')).toMatchObject({ httpOnly: true });

    // Host configures tournament settings: turn on early-end when everyone has voted
    await host.getByRole('button', { name: 'Tournament settings' }).click();
    await expect(host.getByRole('heading', { name: 'Tournament settings' })).toBeVisible();
    await expect(host.getByRole('radio', { name: 'Random selection' })).toBeChecked();
    await host.getByRole('radio', { name: 'Host breaks the tie' }).check();
    const earlyEndSwitch = host.getByRole('switch', { name: 'End round when everyone has voted' });
    await expect(earlyEndSwitch).toHaveAttribute('aria-checked', 'false');
    await earlyEndSwitch.click();
    await expect(earlyEndSwitch).toHaveAttribute('aria-checked', 'true');
    await host.getByRole('button', { name: 'Save settings' }).click();
    await expect(guest.getByText('Host breaks ties')).toBeVisible();

    // Host starts the tournament; both host and guest transition live without navigation!
    let guestNavigations = 0;
    guest.on('framenavigated', () => guestNavigations++);
    await host.getByRole('button', { name: 'Start tournament' }).click();
    await expect(guest.getByRole('button', { name: 'Vote for Orchid' })).toBeVisible();
    await expect(host.getByRole('button', { name: 'Vote for Orchid' })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Close voting' })).toHaveCount(0);
    expect(guestNavigations).toBe(0);

    // Votes are hidden while open; only total progress updates live!
    await host.getByRole('button', { name: 'Vote for Orchid' }).click();
    await expect(guest.getByTestId('vote-progress')).toHaveText('1 of 2 voted');
    await expect(guest.getByTestId('count-0')).toHaveCount(0);
    await expect(host.getByTestId('count-0')).toHaveCount(0);
    const duplicate = await hostContext.request.post(`${api}/vote`, { headers: { origin }, data: { match: 0, slot: 0 } });
    expect(duplicate.status()).toBe(409);

    // Security checks: origin rejection, unknown fields, oversized payload
    for (const [path, data] of [
      [endpoint, { name: 'Blocked', entrants: ['A', 'B'] }],
      [`${api}/vote`, { match: 0, slot: 1 }],
      [`${api}/host`, { action: 'close', match: 0 }],
      [`${api}/join`, { name: 'Bad', avatar: { shape: 0, color: 0 } }]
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

    // Guest votes for Marigold -> 1-1 tie with all 2 participants voted & early-end ON -> closes voting & reveals counts!
    await guest.getByRole('button', { name: 'Vote for Marigold' }).click();
    await expect(guest.getByText('Voting closed', { exact: true }).first()).toBeVisible();
    await expect(guest.getByTestId('count-0')).toHaveText('1 vote');
    await expect(guest.getByTestId('count-1')).toHaveText('1 vote');
    await expect(host.getByText('The vote is tied.', { exact: false })).toBeVisible();
    await expect(guest.getByText('Waiting for the host to break the tie.')).toBeVisible();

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

    // Host resolves tie -> 5-second winner reveal plays, then transitions automatically to Champion!
    await host.getByRole('button', { name: 'Advance Marigold' }).click();
    await expect(guest.getByRole('heading', { name: 'Marigold wins!' })).toBeVisible();
    await expect(guest.getByTestId('winner-stamp')).toHaveText('Winner');
    await expect(guest.getByText('Tie broken by the host')).toBeVisible();
    await expect(guest.getByTestId('reveal-timer')).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Champion' })).toBeVisible({ timeout: 9000 });
    expect(guestNavigations).toBe(0);

    const publicResponse = await guestContext.request.get(api);
    expect(publicResponse.headers()['cache-control']).toBe('no-store');
    const publicResult = await publicResponse.json();
    expect(Object.keys(publicResult).sort()).toEqual([
      'active', 'champion', 'code', 'endRoundWhenAllVoted', 'matches',
      'name', 'participantCount', 'participants', 'phase', 'tieBreaker', 'timeLimitSeconds', 'version'
    ]);
    expect(Object.keys(publicResult.matches[0]).sort()).toEqual([
      'counts', 'endsAt', 'entrants', 'id', 'round', 'status', 'tieBreaker', 'voteCount', 'votedAvatars', 'winner'
    ]);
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
    await expect(guest.getByTestId('champion-card').locator('strong')).toHaveText('Marigold');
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

test('dynamic contender creation auto-sizes with byes, early auto-advance on all voted, timed auto-advance, and full bracket', async ({ page }) => {
  const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017', {
    serverSelectionTimeoutMS: 5000
  });
  const collection = mongo.db('bracket_clash_dev').collection<{ _id: string }>('tournaments');
  let code: string | undefined;
  try {
    await page.goto('/create');
    await page.getByLabel('Tournament name').fill('Three seed bye test');
    await page.getByRole('button', { name: 'Custom', exact: true }).click();
    await page.getByLabel('Matchup time limit in seconds').fill('5');
    await page.getByRole('button', { name: 'Add contender' }).click();
    await expect(page.getByText('3 contenders')).toBeVisible();
    await expect(page.getByText('1 first-round bye')).toBeVisible();
    await page.getByLabel('Seed 01', { exact: true }).fill('Alpha');
    await page.getByLabel('Seed 02', { exact: true }).fill('Beta');
    await page.getByLabel('Seed 03', { exact: true }).fill('Gamma');
    await page.getByRole('radio', { name: 'Random selection' }).check();
    const created = page.waitForResponse((response) => response.url().endsWith(endpoint) && response.status() === 201);
    await page.getByRole('button', { name: 'Create room', exact: true }).click();
    code = (await (await created).json()).code;
    await expect(page).toHaveURL(`/t/${code}`);

    // Host starts from the lobby!
    await page.getByRole('button', { name: 'Start tournament' }).click();

    // Shared voting view opens directly on the first real matchup (Beta vs Gamma), skipping Alpha's bye, with a live countdown.
    await expect(page.getByTestId('match-timer')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Vote for Gamma' })).toBeVisible();
    await page.getByRole('button', { name: 'Vote for Gamma' }).click();

    // Switch to full bracket view and verify the bracket tree and bye match.
    await page.getByRole('button', { name: 'View full bracket' }).click();
    await expect(page.locator('.bracket-tree')).toBeVisible();
    await expect(page.locator('.bracket-card.bye')).toContainText('Alpha');
    await expect(page.locator('.bracket-card.bye')).toContainText('BYE');
    await page.getByRole('button', { name: 'Back to voting' }).click();

    // When the 5-second timer expires, winner reveal appears for 5s, then transitions to Alpha vs Gamma in the Final!
    await expect(page.getByRole('heading', { name: 'Gamma wins!' })).toBeVisible({ timeout: 9000 });
    await expect(page.getByTestId('count-1')).toHaveText('1 vote');
    await expect(page.getByRole('button', { name: 'Vote for Alpha' })).toBeVisible({ timeout: 9000 });
    await expect(page.getByRole('button', { name: 'Vote for Gamma' })).toBeVisible();
    // A 0–0 tie goes straight to the same persisted random result for the whole room.
    await page.getByRole('button', { name: 'Close voting' }).click();
    await expect(page.getByText('Tie broken at random')).toBeVisible();
    const result = await (await page.request.get(`${endpoint}/${code}`)).json();
    const final = result.matches[2];
    expect(final.tieBreaker).toBe('random');
    const winner = final.entrants[final.winner];
    await expect(page.getByRole('heading', { name: `${winner} wins!` })).toBeVisible();
    await page.getByRole('button', { name: 'Crown champion now' }).click();
    await expect(page.getByTestId('champion-card').locator('strong')).toHaveText(winner);
  } finally {
    if (code) await collection.deleteOne({ _id: code });
    await mongo.close();
  }
});
