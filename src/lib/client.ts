import type { PublicTournament } from './domain';

export class RequestFailure extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function tournamentRequest(path: string, data?: object): Promise<PublicTournament> {
  const response = await fetch(path, data === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new RequestFailure(response.status, result?.error ?? 'The tournament service is temporarily unavailable.');
  return result;
}

export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
