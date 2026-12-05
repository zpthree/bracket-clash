import type { PublicTournament } from '../domain';

type Listener = (tournament: PublicTournament) => void;
const channels = new Map<string, Set<Listener>>();

export function publish(tournament: PublicTournament) {
  for (const listener of channels.get(tournament.code) ?? []) listener(tournament);
}

export function subscribe(code: string, listener: Listener) {
  let listeners = channels.get(code);
  if (!listeners) channels.set(code, listeners = new Set());
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) channels.delete(code);
  };
}

// Every exit path owns the same idempotent cleanup, including reader cancel.
export function liveStream(code: string, initial: PublicTournament, signal: AbortSignal,
  release: () => void, load: () => Promise<PublicTournament>,
  options: { lifetimeMs?: number; heartbeatMs?: number } = {}) {
  let cleanup = () => { release(); };
  try {
    return new ReadableStream<Uint8Array>({
      start(controller) {
        let stopped = false;
        let version = -1;
        const encoder = new TextEncoder();
        let heartbeat: ReturnType<typeof setInterval>;
        let lifetime: ReturnType<typeof setTimeout>;
        let unsubscribe = () => {};
        cleanup = () => {
          if (stopped) return;
          stopped = true;
          clearInterval(heartbeat);
          clearTimeout(lifetime);
          unsubscribe();
          signal.removeEventListener('abort', stop);
          release();
        };
        function stop() {
          if (stopped) return;
          cleanup();
          controller.close();
        }
        const enqueue = (text: string) => {
          if (stopped) return;
          if ((controller.desiredSize ?? 0) < 0) { stop(); return; }
          try { controller.enqueue(encoder.encode(text)); } catch { cleanup(); }
        };
        const send = (snapshot: PublicTournament) => {
          if (stopped || snapshot.version <= version) return;
          version = snapshot.version;
          enqueue(`id: ${version}\ndata: ${JSON.stringify(snapshot)}\n\n`);
        };
        unsubscribe = subscribe(code, send);
        heartbeat = setInterval(() => enqueue(': heartbeat\n\n'), options.heartbeatMs ?? 15000);
        lifetime = setTimeout(stop, options.lifetimeMs ?? 10 * 60 * 1000);
        signal.addEventListener('abort', stop, { once: true });
        if (signal.aborted) { stop(); return; }
        send(initial);
        // Read after subscribing to cover the initial read/subscription race.
        void Promise.resolve().then(load).then(send).catch(stop);
      },
      cancel() { cleanup(); }
    });
  } catch (error) {
    cleanup();
    throw error;
  }
}
