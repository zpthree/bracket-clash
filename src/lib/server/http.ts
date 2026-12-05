import { randomBytes } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { json, type RequestEvent } from '@sveltejs/kit';
import { RuleError } from '../domain';
import { TournamentStore } from './store';

export const noCache = { 'cache-control': 'no-store' };
let store: TournamentStore | undefined;
export function database() {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  return store ??= new TournamentStore(env.MONGODB_URI);
}

export function codeParam(value: string | undefined) {
  if (!value || !/^[A-Z0-9]{6}$/.test(value)) throw new RuleError(404, 'Tournament code was not found.');
  return value;
}

export const opaqueToken = () => randomBytes(32).toString('base64url');
export const hostCookie = (code: string) => `bc_host_${code}`;
const voterCookie = 'bc_voter';

export function setCookie(event: RequestEvent, name: string, value: string, path: string) {
  event.cookies.set(name, value, {
    path, httpOnly: true, sameSite: 'strict', secure: event.url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365
  });
}

export function browserToken(event: RequestEvent, initialize = false) {
  const current = event.cookies.get(voterCookie);
  if (current && /^[A-Za-z0-9_-]{43}$/.test(current)) return current;
  if (!initialize) throw new RuleError(403, 'Open the matchup page to enable browser voting.');
  const token = opaqueToken();
  setCookie(event, voterCookie, token, '/');
  return token;
}

export function reply(data: unknown, status = 200) {
  return json(data, { status, headers: noCache });
}

export async function api(handler: () => Promise<Response>) {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof RuleError) return json({ error: error.message }, { status: error.status, headers: { ...noCache, ...(error.retryAfter ? { 'retry-after': String(error.retryAfter) } : {}) } });
    console.error('Tournament request failed', error instanceof Error ? error.name : 'Unknown error');
    return reply({ error: 'The tournament service is temporarily unavailable.' }, 503);
  }
}

export async function readMutation(event: RequestEvent) {
  const { request, url } = event;
  if (request.headers.get('origin') !== url.origin) throw new RuleError(403, 'Request origin is not allowed.');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RuleError(415, 'Send an application/json request.');
  }
  const max = 4096;
  if (Number(request.headers.get('content-length')) > max) throw new RuleError(413, 'Request is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new RuleError(400, 'Expected a JSON object.');
  let length = 0;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > max) {
        void reader.cancel().catch(() => {});
        throw new RuleError(413, 'Request is too large.');
      }
      body += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(body + decoder.decode());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data as Record<string, unknown>;
  } catch (error) {
    if (error instanceof RuleError) throw error;
    throw new RuleError(400, 'Expected a valid JSON object.');
  } finally {
    reader.releaseLock();
  }
}

export function fields(data: Record<string, unknown>, keys: string[]) {
  if (Object.keys(data).some((key) => !keys.includes(key))) throw new RuleError(400, 'Unexpected JSON field.');
}

export function matchId(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 14) {
    throw new RuleError(400, 'Invalid matchup.');
  }
  return value;
}

export function slot(value: unknown) {
  if (value !== 0 && value !== 1) throw new RuleError(400, 'Invalid entrant.');
  return value;
}
