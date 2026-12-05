import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ResourceLimits } from '../src/lib/server/limits';

test('creation limits enforce client/global budgets, bounded identities, and recover after expiry', () => {
  let now = 0;
  const limits = new ResourceLimits({ creationsPerClient: 2, creationsGlobal: 3, windowMs: 1000, maxClients: 2 }, () => now);
  limits.create('a'); limits.create('a');
  assert.throws(() => limits.create('a'), { status: 429, retryAfter: 1 });
  limits.create('b');
  assert.throws(() => limits.create('c'), { status: 429 });
  now = 1000;
  limits.create('c'); limits.create('d');
  assert.throws(() => limits.create('e'), { status: 429 });
  now = 2000;
  limits.create('e');
});

test('SSE reservations enforce per-client/global caps and release idempotently', () => {
  const limits = new ResourceLimits({ streamsPerClient: 1, streamsGlobal: 2 });
  const a = limits.connect('a');
  assert.throws(() => limits.connect('a'), { status: 429 });
  const b = limits.connect('b');
  assert.throws(() => limits.connect('c'), { status: 429 });
  a(); a();
  const c = limits.connect('c');
  assert.throws(() => limits.connect('d'), { status: 429 });
  b(); c(); limits.connect('a')();
});
