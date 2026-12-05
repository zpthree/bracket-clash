import { expect, test } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { createTournament } from '../src/lib/domain';
import { hashToken } from '../src/lib/server/host';

test('same-browser tabs synchronize receipts, duplicate rejection refreshes eligibility, next match remains votable', async ({ browser, baseURL }) => {
  const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017');
  const collection = mongo.db('bracket_clash_dev').collection<any>('tournaments');
  const code = randomBytes(3).toString('hex').toUpperCase();
  const context = await browser.newContext({ baseURL });
  const guestContext = await browser.newContext({ baseURL });
  try {
    await collection.insertOne(createTournament(code, 'Tab regression fixture', ['Orchid', 'Marigold', 'Rose', 'Lily'], hashToken('host-token')));
    await context.addCookies([{ name: `bc_host_${code}`, value: 'host-token', url: baseURL!, httpOnly: true, sameSite: 'Strict' }]);
    const host = await context.newPage();
    await host.goto(`/t/${code}`); // Establish one shared HttpOnly voter cookie before opening tabs.
    const peer = await context.newPage();
    await peer.goto(`/t/${code}`);
    const stale = await context.newPage();
    await stale.addInitScript(() => { Object.defineProperty(window, 'BroadcastChannel', { value: undefined }); });
    await stale.goto(`/t/${code}`);
    const guest = await guestContext.newPage();
    await guest.goto(`/t/${code}`);
    for (const page of [host, peer, stale, guest]) await expect(page.getByText('Live', { exact: true })).toBeVisible();
    await host.getByRole('button', { name: 'Vote for Orchid' }).click();
    await expect(peer.getByRole('button', { name: 'Vote for Orchid' })).toBeDisabled();
    await expect(peer.getByText('This browser voted in this matchup.', { exact: true })).toBeVisible();
    await expect(guest.getByTestId('count-0')).toHaveText('1 vote');
    await expect(guest.getByRole('button', { name: 'Vote for Orchid' })).toBeEnabled();
    await stale.getByRole('button', { name: 'Vote for Marigold' }).click();
    await expect(stale.getByRole('button', { name: 'Vote for Marigold' })).toBeDisabled();
    await host.getByRole('button', { name: 'Close voting' }).click();
    await host.getByRole('button', { name: 'Advance Orchid' }).click();
    for (const page of [host, peer, stale]) {
      await expect(page.getByRole('button', { name: 'Vote for Rose' })).toBeEnabled();
      await expect(page.getByText('This browser voted in this matchup.', { exact: true })).toHaveCount(0);
    }
    await expect(host.getByRole('heading', { name: 'Live matchup', exact: true })).toBeVisible();
    await expect(host.getByRole('heading', { name: 'Tournament bracket', exact: true })).toBeVisible();
    await host.screenshot({ path: 'evidence/room-desktop.png', fullPage: true });
    await host.setViewportSize({ width: 390, height: 844 });
    await host.screenshot({ path: 'evidence/room-mobile.png', fullPage: true });
    expect(await host.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    await Promise.all([context.close(), guestContext.close()]);
    await collection.deleteOne({ _id: code });
    await mongo.close();
  }
});
