import { RuleError } from '../domain';

const defaults = {
  creationsPerClient: 10, creationsGlobal: 100, windowMs: 60 * 60 * 1000,
  maxClients: 4096, streamsPerClient: 4, streamsGlobal: 128
};

// Single-process budgets keyed only by the adapter's trusted client address.
// No background sweep timers: every creation sweeps expired entries.
export class ResourceLimits {
  private options;
  private creations = new Map<string, { count: number; expires: number }>();
  private global = { count: 0, expires: 0 };
  private streams = new Map<string, number>();
  private totalStreams = 0;

  constructor(options: Partial<typeof defaults> = {}, private now = Date.now) {
    this.options = { ...defaults, ...options };
  }

  create(client: string) {
    const now = this.now();
    for (const [key, entry] of this.creations) if (entry.expires <= now) this.creations.delete(key);
    if (this.global.expires <= now) this.global = { count: 0, expires: now + this.options.windowMs };
    const entry = this.creations.get(client);
    const expires = entry?.expires ?? this.global.expires;
    if (this.global.count >= this.options.creationsGlobal ||
        (entry?.count ?? 0) >= this.options.creationsPerClient ||
        (!entry && this.creations.size >= this.options.maxClients)) {
      throw new RuleError(429, 'Tournament creation is busy. Please try again later.', Math.max(1, Math.ceil((expires - now) / 1000)));
    }
    this.creations.set(client, { count: (entry?.count ?? 0) + 1, expires });
    this.global.count++;
  }

  connect(client: string) {
    const current = this.streams.get(client) ?? 0;
    if (current >= this.options.streamsPerClient || this.totalStreams >= this.options.streamsGlobal) {
      throw new RuleError(429, 'Too many live connections. Close another tournament tab and retry.', 10);
    }
    this.streams.set(client, current + 1);
    this.totalStreams++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.totalStreams--;
      const count = (this.streams.get(client) ?? 1) - 1;
      if (count === 0) this.streams.delete(client);
      else this.streams.set(client, count);
    };
  }
}

export const resourceLimits = new ResourceLimits();
export const maxStreamLifetimeMs = 10 * 60 * 1000;
